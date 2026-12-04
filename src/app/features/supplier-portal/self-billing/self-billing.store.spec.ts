import { TestBed } from '@angular/core/testing';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { Agreement, Run, RunPreview } from '@domain/supplier-portal/self-billing.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { pageOf, problemError } from '../../../../testing/supplier-portal';
import { SelfBillingStore } from './self-billing.store';

const agreement = (patch: Partial<Agreement> = {}): Agreement => ({ id: 'ag-1', status: 'DRAFT', ...patch }) as Agreement;
const run = (patch: Partial<Run> = {}): Run => ({ id: 'run-1', status: 'DRAFT', lines: [], ...patch }) as Run;
const request = { agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31', sourceIds: [] };

function setup(api: Partial<Record<keyof SelfBillingApiService, unknown>>) {
  TestBed.configureTestingModule({ providers: [SelfBillingStore, { provide: SelfBillingApiService, useValue: api }] });
  return TestBed.inject(SelfBillingStore);
}

describe('SelfBillingStore', () => {
  it('loads the agreements and an agreement with its history', () => {
    const store = setup({
      agreements: vi.fn(() => of(pageOf([agreement(), agreement({ id: 'ag-2' })]))),
      agreement: vi.fn(() => of(agreement())),
      agreementHistory: vi.fn(() => of([{ id: 'e-1', event: 'agreement_created' }])),
    });

    store.loadAgreements({ status: 'DRAFT' });
    store.loadAgreement('ag-1');

    expect(store.agreements()).toHaveLength(2);
    expect(store.agreement()?.id).toBe('ag-1');
    expect(store.history()).toHaveLength(1);
  });

  it('keeps the updated agreement in the list after a workflow action', () => {
    const store = setup({
      agreements: vi.fn(() => of(pageOf([agreement(), agreement({ id: 'ag-2' })]))),
      transition: vi.fn(() => of(agreement({ status: 'PENDING_APPROVAL' }))),
    });
    store.loadAgreements({});

    store.transition('ag-1', 'submit').subscribe();

    expect(store.agreement()?.status).toBe('PENDING_APPROVAL');
    expect(store.agreements()[0].status).toBe('PENDING_APPROVAL');
    expect(store.agreements()[1].status).toBe('DRAFT');
  });

  it('keeps the maker-checker refusal as a problem the screen shows', () => {
    const store = setup({ transition: vi.fn(() => throwError(() => problemError(422, { title: 'Business Rule Violation', detail: 'Another user must approve.' }))) });
    let ok = true;

    store.transition('ag-1', 'approve').subscribe((value) => (ok = value));

    expect(ok).toBe(false);
    expect(store.error()?.detail).toBe('Another user must approve.');
    expect(store.saving()).toBe(false);
  });

  it('creates an agreement when there is no id and replaces the draft when there is one', () => {
    const create = vi.fn(() => of(agreement()));
    const update = vi.fn(() => of(agreement()));
    const store = setup({ createAgreement: create, updateAgreement: update });
    const input = {} as never;

    store.saveAgreement(null, input).subscribe();
    store.saveAgreement('ag-1', input).subscribe();

    expect(create).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('ag-1', input);
  });

  it('removes a deleted agreement from the list', () => {
    const store = setup({ agreements: vi.fn(() => of(pageOf([agreement(), agreement({ id: 'ag-2' })]))), deleteAgreement: vi.fn(() => of(undefined)) });
    store.loadAgreements({});

    store.deleteAgreement('ag-1').subscribe();

    expect(store.agreements().map((entry) => entry.id)).toEqual(['ag-2']);
  });

  it('keeps the dry run and drops it with the sources when the wizard starts over', () => {
    const preview = { totalGross: '152.50', vatBreakdown: [] } as unknown as RunPreview;
    const store = setup({ sources: vi.fn(() => of([{ items: [] }])), preview: vi.fn(() => of(preview)) });

    store.loadSources({ agreementId: 'ag-1' });
    store.previewRun(request).subscribe();
    expect(store.preview()).toBe(preview);
    expect(store.sources()).toHaveLength(1);

    store.clearPreview();
    expect(store.preview()).toBeNull();
    expect(store.sources()).toEqual([]);
  });

  it('answers the created run, or null with the problem when a source was already billed', () => {
    const create = vi.fn().mockReturnValueOnce(of(run())).mockReturnValueOnce(throwError(() => problemError(422, { detail: 'A source was already billed.' })));
    const store = setup({ createRun: create });
    let first: Run | null = null;
    let second: Run | null = run();

    store.createRun(request).subscribe((value) => (first = value));
    store.createRun(request).subscribe((value) => (second = value));

    expect((first as Run | null)?.id).toBe('run-1');
    expect(second).toBeNull();
    expect(store.error()?.detail).toBe('A source was already billed.');
  });

  it('runs generate, issue and cancel and keeps the run in the list', () => {
    const store = setup({
      runs: vi.fn(() => of(pageOf([run()]))),
      runAction: vi.fn((_id: string, action: string) => of(run({ status: action === 'generate' ? 'GENERATED' : 'ISSUED' }))),
      cancelRun: vi.fn(() => of(run({ status: 'CANCELLED' }))),
      recordSdiOutcome: vi.fn(() => of(run({ status: 'ISSUED' }))),
    });
    store.loadRuns({});

    store.runAction('run-1', 'generate').subscribe();
    expect(store.run()?.status).toBe('GENERATED');
    expect(store.runs()[0].status).toBe('GENERATED');

    store.runAction('run-1', 'issue').subscribe();
    expect(store.run()?.status).toBe('ISSUED');

    store.recordSdiOutcome('run-1', 'ACCEPTED', null).subscribe();
    store.cancelRun('run-1', 'Wrong period').subscribe();
    expect(store.run()?.status).toBe('CANCELLED');
  });

  it('refuses the cancellation after SDI with the problem of the API and reloads a refused issue without losing the error', () => {
    const store = setup({
      cancelRun: vi.fn(() => throwError(() => problemError(422, { detail: 'Invoice already received by SDI.' }))),
      run: vi.fn(() => of(run({ status: 'GENERATED' }))),
    });

    store.cancelRun('run-1', 'Oops').subscribe();
    store.refreshRun('run-1');

    expect(store.error()?.detail).toBe('Invoice already received by SDI.');
    expect(store.run()?.status).toBe('GENERATED');
  });
});
