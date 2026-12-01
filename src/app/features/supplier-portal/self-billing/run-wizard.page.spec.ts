import { TestBed } from '@angular/core/testing';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, pageOf, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { previousMonth, RunWizardPageComponent } from './run-wizard.page';

const source = (id: string) => ({ sourceId: id, reference: `GR-${id}`, description: 'Goods', performanceDate: null, quantity: 1, uom: 'PZ', unitPrice: '50.00', netAmount: '50.00', currency: 'EUR', vatRate: 22, vatNature: null });
const preview = {
  agreementId: 'ag-1',
  supplierId: 's-1',
  currency: 'EUR',
  items: [source('a'), source('b')],
  totalNet: '100.00',
  totalTax: '22.00',
  totalGross: '122.00',
  vatBreakdown: [{ rate: 22, nature: null, legalReference: null, taxable: '100.00', tax: '22.00' }],
};
const run = (patch: Record<string, unknown> = {}) => ({
  id: 'run-1',
  status: 'DRAFT',
  fiscalRegime: 'IT',
  currency: 'EUR',
  totalGross: '122.00',
  documentNumber: null,
  artifacts: { hasXml: false, hasPdf: false },
  lines: [],
  ...patch,
});

describe('previousMonth', () => {
  it('spans the whole previous month, also across a year end and in a leap year', () => {
    expect(previousMonth(new Date(2028, 2, 15))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(previousMonth(new Date(2028, 0, 5))).toEqual({ from: '2027-12-01', to: '2027-12-31' });
  });
});

describe('RunWizardPageComponent', () => {
  const api = { agreements: vi.fn(), sources: vi.fn(), preview: vi.fn(), createRun: vi.fn(), runAction: vi.fn(), run: vi.fn(), downloadRun: vi.fn() };
  const message = messageSpy();

  async function start() {
    const fixture = TestBed.createComponent(RunWizardPageComponent);
    await settle(fixture);
    const wizard = fixture.componentInstance;
    wizard.form.patchValue({ agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31' });
    return { fixture, wizard };
  }
  const has = (root: HTMLElement, id: string): boolean => root.querySelector(`[data-testid="${id}"]`) !== null;

  beforeEach(() => {
    vi.clearAllMocks();
    api.agreements.mockReturnValue(of(pageOf([{ id: 'ag-1', agreementNumber: 'AG-1', supplierName: 'Alfa Srl', status: 'ACTIVE' }])));
    api.sources.mockReturnValue(of([{ items: [source('a'), source('b')] }]));
    api.preview.mockReturnValue(of(preview));
    api.createRun.mockReturnValue(of(run()));
    api.runAction.mockImplementation((_id: string, action: string) => of(run({ status: action === 'generate' ? 'GENERATED' : 'ISSUED', documentNumber: 'SB/0001', artifacts: { hasXml: true, hasPdf: true } })));
    api.run.mockReturnValue(of(run({ status: 'GENERATED' })));
    TestBed.configureTestingModule({ providers: [...screenProviders(message), { provide: SelfBillingApiService, useValue: api }, { provide: NzMessageService, useValue: message }] });
  });

  it('starts on the agreement step with the previous month and the active agreements', async () => {
    const { fixture, wizard } = await start();

    expect(api.agreements).toHaveBeenCalledWith({ status: 'ACTIVE', perPage: 100 });
    expect(wizard.step()).toBe(0);
    expect(has(fixture.nativeElement, 'step-agreement')).toBe(true);
  });

  it('does not continue without an agreement or with an inverted period', async () => {
    const { fixture, wizard } = await start();

    wizard.form.patchValue({ agreementId: '' });
    wizard.toSources();
    expect(wizard.step()).toBe(0);

    wizard.form.patchValue({ agreementId: 'ag-1', periodFrom: '2028-04-01', periodTo: '2028-03-01' });
    await settle(fixture);
    expect(has(fixture.nativeElement, 'period-error')).toBe(true);
    wizard.toSources();
    expect(wizard.step()).toBe(0);
    expect(api.sources).not.toHaveBeenCalled();
  });

  it('loads the unbilled sources of the period and selects them all', async () => {
    const { wizard } = await start();

    wizard.toSources();

    expect(api.sources).toHaveBeenCalledWith({ agreementId: 'ag-1', from: '2028-03-01', to: '2028-03-31' });
    expect(wizard.step()).toBe(1);
    TestBed.tick();
    expect(wizard.selection()).toEqual(['a', 'b']);
  });

  it('bills the whole period when everything is selected and only the picked sources otherwise', async () => {
    const { wizard } = await start();
    wizard.toSources();
    TestBed.tick();

    wizard.toPreview();
    expect(api.preview).toHaveBeenLastCalledWith(expect.objectContaining({ agreementId: 'ag-1', sourceIds: [] }));

    wizard.selection.set(['a']);
    wizard.toPreview();
    expect(api.preview).toHaveBeenLastCalledWith(expect.objectContaining({ sourceIds: ['a'] }));
  });

  it('shows the dry run with the totals and the VAT per rate and writes nothing', async () => {
    const { fixture, wizard } = await start();
    wizard.toSources();
    TestBed.tick();

    wizard.toPreview();
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(wizard.step()).toBe(2);
    expect(root.querySelector('[data-testid="preview-gross"]')?.textContent).toContain('122');
    expect(root.querySelectorAll('[data-testid="preview-vat-row"]')).toHaveLength(1);
    expect(api.createRun).not.toHaveBeenCalled();
  });

  it('stays on the sources when the dry run is refused', async () => {
    api.preview.mockReturnValue(throwError(() => problemError(422, { code: 'NO_SOURCES' })));
    const { wizard } = await start();
    wizard.toSources();
    TestBed.tick();

    wizard.toPreview();

    expect(wizard.step()).toBe(1);
  });

  it('creates the run without generating, then generates and issues it', async () => {
    const { fixture, wizard } = await start();
    wizard.toSources();
    TestBed.tick();
    wizard.toPreview();

    wizard.createRun();
    expect(api.createRun).toHaveBeenCalledWith(expect.objectContaining({ generate: false }));
    expect(wizard.step()).toBe(3);

    wizard.generate();
    expect(api.runAction).toHaveBeenCalledWith('run-1', 'generate');
    expect(wizard.step()).toBe(4);
    await settle(fixture);
    expect(has(fixture.nativeElement, 'issue')).toBe(false);

    wizard.issue();
    expect(api.runAction).toHaveBeenLastCalledWith('run-1', 'issue');
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('stays on the preview when the sources were billed meanwhile', async () => {
    api.createRun.mockReturnValue(throwError(() => problemError(422, { detail: 'A source was already billed.' })));
    const { wizard } = await start();
    wizard.toSources();
    TestBed.tick();
    wizard.toPreview();

    wizard.createRun();

    expect(wizard.step()).toBe(2);
  });

  it('reloads the run when the issue is refused so the SDI error shows', async () => {
    const { wizard } = await start();
    wizard.toSources();
    TestBed.tick();
    wizard.toPreview();
    wizard.createRun();
    wizard.generate();
    api.runAction.mockReturnValue(throwError(() => problemError(422, { code: 'SDI_TRANSMISSION_FAILED' })));

    wizard.issue();

    expect(message.success).not.toHaveBeenCalled();
    expect(api.run).toHaveBeenCalledWith('run-1');
  });

  it('goes back to the start and drops the preview when the sources are requested again', async () => {
    const { wizard } = await start();
    wizard.toSources();
    TestBed.tick();
    wizard.toPreview();

    wizard.step.set(0);
    wizard.toSources();

    expect(api.sources).toHaveBeenCalledTimes(2);
    expect(wizard.step()).toBe(1);
  });
});
