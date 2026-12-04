import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { I18nService } from '@core';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { PayrollReconciliationApiService } from './payroll-reconciliation-api.service';
import { PayrollReconciliationComponent } from './payroll-reconciliation.component';
import {
  cleanReconciliation,
  envelopeFixture,
  lockResultFixture,
  problemError,
  reconciliationFixture,
} from './payroll-reconciliation.fixtures';
import { ExportFile } from './payroll-reconciliation.models';
import { PayrollReconciliationStore } from './payroll-reconciliation.store';

interface Internals {
  periodControl: { value: Date | null; setValue(value: Date | null): void };
  lockForm: { patchValue(value: object): void };
  check(): void;
  filterSeverity(value: string | null): void;
  filterCode(value: string | null): void;
  filterEmployee(value: string | null): void;
  changePage(page: number): void;
  changePageSize(size: number): void;
  openLock(): void;
  confirmLock(): void;
  changeFormat(format: string): void;
  download(): void;
}

const message = { success: vi.fn(), error: vi.fn() };

describe('PayrollReconciliationComponent', () => {
  let api: {
    reconciliation: ReturnType<typeof vi.fn>;
    lock: ReturnType<typeof vi.fn>;
    export: ReturnType<typeof vi.fn>;
  };
  let clicked: { download: string }[];

  function configure(queryParams: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: PayrollReconciliationApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        {
          provide: I18nService,
          useValue: {
            translate: (key: string, params?: Record<string, string | number>) =>
              params ? `${key}|${Object.values(params).join(',')}` : key,
          },
        },
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        provideNzIcons(icons),
      ],
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    clicked = [];
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ download: this.download });
    });
    api = {
      reconciliation: vi.fn(() => of(envelopeFixture())),
      lock: vi.fn(() => of({ success: true, message: '', data: lockResultFixture() })),
      export: vi.fn(() => of<ExportFile>({ blob: new Blob(['x']), filename: 'lul_attendance_2026-10.csv', certified: false })),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((overlay) => (overlay.innerHTML = ''));
  });

  async function render(queryParams: Record<string, string> = {}) {
    configure(queryParams);
    const fixture = TestBed.createComponent(PayrollReconciliationComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const internals = fixture.componentInstance as unknown as Internals;
    const store = TestBed.inject(PayrollReconciliationStore);
    const settle = async (): Promise<void> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    return { fixture, el, internals, store, settle };
  }

  const q = (el: ParentNode, id: string): HTMLElement | null => el.querySelector(`[data-testid="${id}"]`);

  /** Goes through the period step with a month, so the wizard shows the anomaly check. */
  async function toAnomalies(month = new Date(2026, 9, 1)) {
    const view = await render();
    view.internals.periodControl.setValue(month);
    view.internals.check();
    await view.settle();

    return view;
  }

  describe('period step', () => {
    it('starts on the period step with translated step titles and the previous month preselected', async () => {
      const { el, internals } = await render();
      const text = el.textContent ?? '';

      expect(q(el, 'step-period')).not.toBeNull();
      expect(text).toContain('HCM_RECON.TITLE');
      expect(text).toContain('HCM_WIZ.STEP_PERIOD');
      expect(text).toContain('HCM_WIZ.STEP_ANOMALIES');
      expect(text).toContain('HCM_WIZ.STEP_LOCK');
      expect(text).toContain('HCM_WIZ.STEP_EXPORT');
      expect(text).toContain('HCM_RECON.PERIOD');
      expect(internals.periodControl.value).toBeInstanceOf(Date);
      expect(api.reconciliation).not.toHaveBeenCalled();
    });

    it('loads the chosen month and goes to the anomaly check', async () => {
      const { el, store } = await toAnomalies(new Date(2026, 8, 1));

      expect(api.reconciliation).toHaveBeenCalledWith(2026, 9, expect.objectContaining({ page: 1, perPage: 25 }));
      expect(store.step()).toBe('anomalies');
      expect(q(el, 'step-anomalies')).not.toBeNull();
    });

    it('stays on the period step and reports a failed load', async () => {
      api.reconciliation.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

      const { el, store } = await toAnomalies();

      expect(store.step()).toBe('period');
      expect(message.error).toHaveBeenCalledWith('HCM_RECON.LOAD_ERROR');
      expect(q(el, 'load-error')?.textContent).toContain('HCM_RECON.LOAD_ERROR');
    });

    it('cannot check a month when the picker is empty', async () => {
      const { el, internals, settle } = await render();

      internals.periodControl.setValue(null);
      await settle();

      expect((q(el, 'check') as HTMLButtonElement).disabled).toBe(true);
    });

    it('opens the month of the query string straight on the anomaly check', async () => {
      const { store } = await render({ year: '2026', month: '9' });

      expect(api.reconciliation).toHaveBeenCalledWith(2026, 9, expect.anything());
      expect(store.step()).toBe('anomalies');
    });

    it('ignores a malformed month in the query string', async () => {
      const { store } = await render({ year: '2026', month: '13' });

      expect(api.reconciliation).not.toHaveBeenCalled();
      expect(store.step()).toBe('period');
    });
  });

  describe('anomaly check step', () => {
    it('shows the summary, the anomaly rows with severity, label, employee, day and readable details', async () => {
      const { el } = await toAnomalies();
      const row = q(el, 'anomaly-row') as HTMLElement;

      expect(q(el, 'kpi-employees')?.textContent).toContain('1');
      expect(q(el, 'kpi-blocking')?.textContent).toContain('1');
      expect(q(el, 'kpi-warning')?.textContent).toContain('0');
      expect(q(el, 'period-label')?.textContent).toContain('2026-10');
      expect(q(el, 'status')?.textContent).toContain('HCM_RECON.STATUS_OPEN');
      expect(row.textContent).toContain('HCM_RECON.SEVERITY_BLOCKING');
      expect(row.textContent).toContain('HCM_RECON.ANOMALY_MISSING_CLOCK_OUT');
      expect(row.textContent).toContain('Mario Rossi');
      expect(row.textContent).toContain('2026-10-06');
      expect(row.textContent).toContain('HCM_WIZ.DETAIL_AT: 08:00');
      expect(row.textContent).not.toContain('clock_in_without_clock_out');
      expect(row.textContent).not.toContain('r1');
    });

    it('shows the "no anomalies" text when the month is clean', async () => {
      api.reconciliation.mockReturnValue(of(envelopeFixture(cleanReconciliation())));

      const { el } = await toAnomalies();

      expect(q(el, 'anomaly-row')).toBeNull();
      expect(q(el, 'anomalies')?.textContent).toContain('HCM_RECON.NO_ANOMALIES');
    });

    it('shows the per-employee payable hours and the totals', async () => {
      const { el } = await toAnomalies();
      const hours = q(el, 'hours') as HTMLElement;
      const total = q(el, 'hours-total') as HTMLElement;

      expect(hours.textContent).toContain('HCM_RECON.HOURS_PAYABLE');
      expect(hours.textContent).toContain('HCM_WIZ.HOURS_WORKED');
      expect(q(el, 'hours-e1')?.textContent).toContain('Mario Rossi');
      expect(q(el, 'hours-e1')?.textContent).toContain('10.00');
      expect(q(el, 'hours-e1')?.textContent).toContain('8.00');
      expect(total.textContent).toContain('HCM_RECON.HOURS_TOTAL');
      expect(total.textContent).toContain('10.00');
    });

    it('reloads from the first page with the severity, code and employee filters', async () => {
      const { internals, store } = await toAnomalies();
      store.setPage(3);

      internals.filterSeverity('blocking');
      expect(api.reconciliation).toHaveBeenLastCalledWith(2026, 10, expect.objectContaining({ severity: 'blocking', page: 1 }));

      internals.filterCode('break_missing');
      expect(api.reconciliation).toHaveBeenLastCalledWith(
        2026,
        10,
        expect.objectContaining({ severity: 'blocking', code: 'break_missing' }),
      );

      internals.filterEmployee('e1');
      expect(api.reconciliation).toHaveBeenLastCalledWith(2026, 10, expect.objectContaining({ employeeId: 'e1' }));

      internals.filterSeverity(null);
      expect(api.reconciliation).toHaveBeenLastCalledWith(2026, 10, expect.objectContaining({ severity: null, code: 'break_missing' }));
    });

    it('paginates on the server with the page and the page size', async () => {
      const { internals } = await toAnomalies();
      const calls = api.reconciliation.mock.calls.length;

      internals.changePage(2);
      expect(api.reconciliation).toHaveBeenLastCalledWith(2026, 10, expect.objectContaining({ page: 2, perPage: 25 }));

      internals.changePageSize(50);
      expect(api.reconciliation).toHaveBeenLastCalledWith(2026, 10, expect.objectContaining({ page: 1, perPage: 50 }));
      expect(api.reconciliation).toHaveBeenCalledTimes(calls + 2);

      internals.changePageSize(50);
      expect(api.reconciliation).toHaveBeenCalledTimes(calls + 2);
    });

    it('shows the spinner while the month loads', async () => {
      const { fixture, internals, store } = await render();
      api.reconciliation.mockReturnValue(new Subject());

      internals.periodControl.setValue(new Date(2026, 9, 1));
      internals.check();
      store.goTo('anomalies');
      fixture.detectChanges();

      expect(store.loading()).toBe(true);
      expect(fixture.nativeElement.querySelector('.ant-spin-spinning')).not.toBeNull();
    });

    it('goes forward to the lock step and back to the period step', async () => {
      const { el, store, settle } = await toAnomalies();

      (q(el, 'next') as HTMLButtonElement).click();
      await settle();
      expect(store.step()).toBe('lock');

      (q(el, 'back') as HTMLButtonElement).click();
      await settle();
      expect(store.step()).toBe('anomalies');

      (q(el, 'back') as HTMLButtonElement).click();
      await settle();
      expect(store.step()).toBe('period');
    });
  });

  describe('lock step', () => {
    async function toLock() {
      const view = await toAnomalies();
      view.store.goTo('lock');
      await view.settle();

      return view;
    }

    it('warns about blocking anomalies and cannot go on before the lock', async () => {
      const { el } = await toLock();

      expect(q(el, 'step-lock')?.textContent).toContain('HCM_RECON.LOCK_BLOCKED');
      expect(q(el, 'step-lock')?.textContent).toContain('HCM_RECON.LOCK_CONFIRM|2026-10');
      expect((q(el, 'next') as HTMLButtonElement).disabled).toBe(true);
    });

    it('asks for the acknowledgement and a reason of at least 10 characters when anomalies are blocking', async () => {
      const { internals, settle, store } = await toLock();

      internals.openLock();
      await settle();

      expect(document.body.textContent).toContain('HCM_RECON.OVERRIDE_ACK');
      expect(document.body.textContent).toContain('HCM_RECON.OVERRIDE_REASON|10');
      expect(q(document.body, 'acknowledge')).not.toBeNull();

      internals.confirmLock();
      expect(api.lock).not.toHaveBeenCalled();

      internals.lockForm.patchValue({ acknowledge: true, reason: 'too short' });
      internals.confirmLock();
      expect(api.lock).not.toHaveBeenCalled();

      internals.lockForm.patchValue({ acknowledge: false, reason: 'a long enough reason' });
      internals.confirmLock();
      expect(api.lock).not.toHaveBeenCalled();
      expect(store.locking()).toBe(false);
    });

    it('shows the reason error once the user typed too little', async () => {
      const { internals, settle } = await toLock();

      internals.openLock();
      await settle();

      const reason = q(document.body, 'reason') as HTMLTextAreaElement;
      reason.value = 'short';
      reason.dispatchEvent(new Event('input'));
      await settle();

      expect(q(document.body, 'reason-error')?.textContent).toContain('hrmCommon.tooShort|10');
    });

    it('locks with the acknowledgement and the trimmed reason, then moves on to the export', async () => {
      const { internals, settle, store } = await toLock();

      internals.openLock();
      await settle();
      internals.lockForm.patchValue({ acknowledge: true, reason: '  Approved by the HR director  ', transfer: true });
      internals.confirmLock();
      await settle();

      expect(api.lock).toHaveBeenCalledWith(2026, 10, {
        acknowledge_blocking_anomalies: true,
        override_reason: 'Approved by the HR director',
        transfer_to_payroll: true,
      });
      expect(message.success).toHaveBeenCalledWith('HCM_RECON.LOCK_DONE');
      expect(store.step()).toBe('export');
      expect(store.locked()).toBe(true);
    });

    it('needs no acknowledgement when nothing blocks, and sends only the transfer choice', async () => {
      api.reconciliation.mockReturnValue(of(envelopeFixture(cleanReconciliation())));
      const { internals, settle } = await toLock();

      internals.openLock();
      await settle();
      expect(q(document.body, 'acknowledge')).toBeNull();
      expect(q(document.body, 'reason')).toBeNull();

      internals.confirmLock();
      await settle();

      expect(api.lock).toHaveBeenCalledWith(2026, 10, { transfer_to_payroll: false });
    });

    it('shows the problem details of a refused lock (422) inside the dialog and stays on the lock step', async () => {
      api.lock.mockReturnValue(throwError(() => problemError(422, 'The override reason is too short')));
      const { internals, settle, store } = await toLock();

      internals.openLock();
      await settle();
      internals.lockForm.patchValue({ acknowledge: true, reason: 'a long enough reason' });
      internals.confirmLock();
      await settle();

      expect(q(document.body, 'lock-error')?.textContent).toContain('The override reason is too short');
      expect(store.step()).toBe('lock');
      expect(store.locked()).toBe(false);
    });

    it('translates a conflict (409) without detail, and reloads the month', async () => {
      api.lock.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: null })));
      const { internals, settle } = await toLock();
      const loads = api.reconciliation.mock.calls.length;

      internals.openLock();
      await settle();
      internals.lockForm.patchValue({ acknowledge: true, reason: 'a long enough reason' });
      internals.confirmLock();
      await settle();

      expect(q(document.body, 'lock-error')?.textContent).toContain('HCM_WIZ.LOCK_CONFLICT');
      expect(api.reconciliation.mock.calls.length).toBe(loads + 1);
    });

    it('translates an unexpected failure', async () => {
      api.lock.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: null })));
      const { internals, settle } = await toLock();

      internals.openLock();
      await settle();
      internals.lockForm.patchValue({ acknowledge: true, reason: 'a long enough reason' });
      internals.confirmLock();
      await settle();

      expect(q(document.body, 'lock-error')?.textContent).toContain('HCM_WIZ.LOCK_FAILED');
    });

    it('shows an already locked month as locked, with the override note, and lets the user go on', async () => {
      const locked = cleanReconciliation();
      locked.closing_status = 'closed';
      locked.summary = { ...locked.summary, locked: true, can_lock: false };
      api.reconciliation.mockReturnValue(of(envelopeFixture(locked)));

      const { el, store } = await toLock();

      expect(q(el, 'locked')?.textContent).toContain('HCM_RECON.LOCK_DONE');
      expect(q(el, 'open-lock')).toBeNull();
      expect((q(el, 'next') as HTMLButtonElement).disabled).toBe(false);
      expect(store.exportable()).toBe(true);
    });
  });

  describe('export step', () => {
    async function toExport(locked: boolean) {
      const data = locked
        ? reconciliationFixture({
            closing_status: 'closed',
            summary: { employees: 1, blocking_anomalies: 0, warning_anomalies: 0, can_lock: false, locked: true },
          })
        : reconciliationFixture();
      api.reconciliation.mockReturnValue(of(envelopeFixture(data)));
      const view = await toAnomalies();
      view.store.goTo('export');
      await view.settle();

      return view;
    }

    it('tells to lock the month first and disables the download while it is open', async () => {
      const { el, internals } = await toExport(false);

      expect(q(el, 'lock-first')?.textContent).toContain('HCM_RECON.EXPORT_LOCK_FIRST');
      expect((q(el, 'download') as HTMLButtonElement).disabled).toBe(true);

      internals.download();
      expect(api.export).not.toHaveBeenCalled();
    });

    it('downloads the chosen format and jurisdiction as a file', async () => {
      const { el, internals, settle } = await toExport(true);

      expect(q(el, 'lock-first')).toBeNull();
      expect((q(el, 'download') as HTMLButtonElement).disabled).toBe(false);
      expect(el.textContent).toContain('HCM_RECON.EXPORT_FORMAT');
      expect(el.textContent).toContain('HCM_RECON.EXPORT_JURISDICTION');

      internals.download();
      await settle();

      expect(api.export).toHaveBeenCalledWith(2026, 10, { format: 'lul_csv', jurisdiction: 'IT' });
      expect(clicked).toEqual([{ download: 'lul_attendance_2026-10.csv' }]);
      expect(message.success).toHaveBeenCalledWith('HCM_WIZ.EXPORT_DONE');
    });

    it('shows the non-certified notice for Swissdec only, and switches the jurisdiction to CH', async () => {
      const { el, internals, store, settle } = await toExport(true);

      expect(q(el, 'not-certified')).toBeNull();

      internals.changeFormat('swissdec_elm');
      await settle();

      expect(store.jurisdiction()).toBe('CH');
      expect(q(el, 'not-certified')?.textContent).toContain('HCM_RECON.EXPORT_NOT_CERTIFIED');

      internals.download();
      expect(api.export).toHaveBeenLastCalledWith(2026, 10, { format: 'swissdec_elm', jurisdiction: 'CH' });

      internals.changeFormat('lul_xml');
      await settle();
      expect(q(el, 'not-certified')).toBeNull();
    });

    it('shows the problem details of a failed download, read from the Blob body', async () => {
      const body = new Blob([JSON.stringify({ detail: 'The month is not locked' })], { type: 'application/json' });
      api.export.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: body })));
      const { internals } = await toExport(true);

      internals.download();
      await vi.waitFor(() => expect(message.error).toHaveBeenCalledWith('The month is not locked'));
      expect(clicked).toEqual([]);
    });

    it('translates a failed download without a readable body per status', async () => {
      const { internals } = await toExport(true);

      api.export.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: null })));
      internals.download();
      await vi.waitFor(() => expect(message.error).toHaveBeenLastCalledWith('HCM_RECON.EXPORT_LOCK_FIRST'));

      api.export.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: null })));
      internals.download();
      await vi.waitFor(() => expect(message.error).toHaveBeenLastCalledWith('HCM_WIZ.EXPORT_INVALID'));

      api.export.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: null })));
      internals.download();
      await vi.waitFor(() => expect(message.error).toHaveBeenLastCalledWith('HCM_WIZ.EXPORT_FAILED'));
    });

    it('does not start a second download while one runs', async () => {
      api.export.mockReturnValue(new Subject());
      const { internals } = await toExport(true);

      internals.download();
      internals.download();

      expect(api.export).toHaveBeenCalledTimes(1);
    });
  });
});
