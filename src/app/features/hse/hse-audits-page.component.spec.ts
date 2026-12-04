import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { HseApiService } from './hse-api.service';
import { HseAuditsPageComponent } from './hse-audits-page.component';
import { AuditsOverview } from './hse.models';
import { HseStore } from './hse.store';

/** The protected members the template binds to. */
interface Internals {
  auditForm: { patchValue(value: Record<string, unknown>): void; invalid: boolean };
  dvrForm: { patchValue(value: Record<string, unknown>): void; invalid: boolean };
  saveAudit(): void;
  registerDvr(): void;
}

const overview: AuditsOverview = {
  mssl_audits: [
    {
      id: 'a1',
      audit_date: '2027-03-01',
      score_percent: 80,
      status: 'closed',
      answers: [],
      corrective_actions: [{ point: 3, description: 'x' }],
    },
  ],
  dvr_revisions: [
    {
      id: 'd1',
      revision_number: 4,
      issued_at: '2027-01-10',
      review_due_at: '2028-01-10',
      signatures: [
        { signed_by: 'Employer', signed_at: '2027-01-10' },
        { signed_by: 'RSPP', signed_at: '2027-01-10' },
      ],
      status: 'signed',
    },
  ],
};

const wrap = <T>(data: T) => ({ success: true, message: '', data });

describe('HseAuditsPageComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      audits: vi.fn(() => of(wrap(overview))),
      saveMsslAudit: vi.fn(() => of(wrap({}))),
      registerDvr: vi.fn(() => of(wrap({}))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: HseApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HseAuditsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, internals: fixture.componentInstance as unknown as Internals };
  }

  it('shows the ten audit points, the registered audits and the DVR revisions as translation keys', async () => {
    const { fixture } = await render();
    const el = fixture.nativeElement as HTMLElement;
    const content = el.textContent as string;

    expect(api['audits']).toHaveBeenCalledTimes(1);
    expect(content).toContain('HSE.AUDIT_TITLE');
    expect(content).toContain('HSE.AUDIT_MSSL');
    expect(content).toContain('HSE.AUDIT_DVR');
    expect(content).toContain('HSE.AUDIT_SAVE');
    expect(content).toContain('HSE.AUDIT_ANSWER_PARTIAL');
    expect(el.querySelectorAll('.audit-point')).toHaveLength(10);
    expect(el.querySelector('[data-testid="point-10"]')?.textContent).toContain('HSE.AUDIT_POINT_10');
    expect(el.querySelector('[data-testid="audit-a1"]')?.textContent).toContain('HSE.AUDIT_SCORE');
    expect(el.querySelector('[data-testid="dvr-d1"]')?.textContent).toContain('#4');
  });

  it('shows no audit and no revision before the first one is registered', async () => {
    api['audits'].mockReturnValue(of(wrap({ mssl_audits: [], dvr_revisions: [] })));

    const { fixture } = await render();

    expect(fixture.nativeElement.querySelector('[data-testid^="audit-a"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid^="dvr-d"]')).toBeNull();
  });

  it('is loading until the register answers', () => {
    api['audits'].mockReturnValue(new Subject<unknown>());

    const fixture = TestBed.createComponent(HseAuditsPageComponent);
    fixture.detectChanges();

    expect(TestBed.inject(HseStore).loading()).toBe(true);
  });

  it('reports a failed load with a translated message', async () => {
    api['audits'].mockReturnValue(throwError(() => new Error('down')));

    await render();

    expect(messageSpy.error).toHaveBeenCalledWith('HSE.LOAD_ERROR');
    expect(TestBed.inject(HseStore).loading()).toBe(false);
  });

  it('saves an audit that is fully met without corrective actions and reloads the register', async () => {
    const { internals } = await render();

    internals.auditForm.patchValue({ auditDate: '2027-04-01' });
    internals.saveAudit();

    expect(api['saveMsslAudit']).toHaveBeenCalledWith({
      audit_date: '2027-04-01',
      answers: Array.from({ length: 10 }, () => 'yes'),
      corrective_actions: [],
    });
    expect(api['audits']).toHaveBeenCalledTimes(2);
  });

  it('opens a corrective action for every point that is not fully met', async () => {
    const { internals } = await render();

    internals.auditForm.patchValue({ answer3: 'no', answer5: 'partial' });
    internals.saveAudit();

    expect(api['saveMsslAudit']).toHaveBeenCalledWith(
      expect.objectContaining({
        answers: ['yes', 'yes', 'no', 'yes', 'partial', 'yes', 'yes', 'yes', 'yes', 'yes'],
        corrective_actions: [
          { point: 3, description: 'HSE.AUDIT_POINT_3' },
          { point: 5, description: 'HSE.AUDIT_POINT_5' },
        ],
      }),
    );
  });

  it('does not save an audit without a date', async () => {
    const { internals } = await render();

    internals.auditForm.patchValue({ auditDate: '' });
    expect(internals.auditForm.invalid).toBe(true);
    internals.saveAudit();

    expect(api['saveMsslAudit']).not.toHaveBeenCalled();
  });

  it('registers a DVR revision with one signature per signatory', async () => {
    const { internals } = await render();

    internals.dvrForm.patchValue({
      issuedAt: '2027-05-02',
      reviewDueAt: '2028-05-02',
      signedBy: 'Employer, RSPP , ,RLS',
    });
    internals.registerDvr();

    expect(api['registerDvr']).toHaveBeenCalledWith({
      issued_at: '2027-05-02',
      review_due_at: '2028-05-02',
      signatures: [
        { signed_by: 'Employer', signed_at: '2027-05-02' },
        { signed_by: 'RSPP', signed_at: '2027-05-02' },
        { signed_by: 'RLS', signed_at: '2027-05-02' },
      ],
    });
  });

  it('registers a revision without a review date or signatures', async () => {
    const { internals } = await render();

    internals.dvrForm.patchValue({ issuedAt: '2027-05-02' });
    internals.registerDvr();

    expect(api['registerDvr']).toHaveBeenCalledWith({
      issued_at: '2027-05-02',
      review_due_at: null,
      signatures: [],
    });
  });

  it('does not register a revision without an issue date', async () => {
    const { internals } = await render();

    internals.dvrForm.patchValue({ issuedAt: '' });
    internals.registerDvr();

    expect(api['registerDvr']).not.toHaveBeenCalled();
  });

  it('shows the detail of the API on a failed save and a translated message otherwise', async () => {
    const { internals } = await render();

    api['saveMsslAudit'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Audit already exists' } })),
    );
    internals.saveAudit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('Audit already exists');

    api['registerDvr'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: null })),
    );
    internals.registerDvr();
    expect(messageSpy.error).toHaveBeenLastCalledWith('HSE.SAVE_ERROR');
  });
});
