import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnterpriseAuthApiService, MfaComplianceRow, SettingsApiService } from '@core';
import { icons } from '../../../../icons-provider';
import { graceRemaining, MfaComplianceReportComponent } from './mfa-compliance-report.component';

const rows: MfaComplianceRow[] = [
  { user_id: 'u1', name: 'Anna Rossi', email: 'anna@acme.example', role: 'accountant', mfa_required: true, mfa_enrolled: false, methods: [], status: 'grace', grace_ends_at: '2099-01-02T10:00:00Z', last_login_at: '2026-11-20T08:00:00Z' },
  { user_id: 'u2', name: 'Bruno Verdi', email: 'bruno@acme.example', role: 'admin', mfa_required: true, mfa_enrolled: false, methods: [], status: 'non_compliant', grace_ends_at: null, last_login_at: null },
  { user_id: 'u3', name: 'Carla Neri', email: 'carla@acme.example', role: 'member', mfa_required: false, mfa_enrolled: true, methods: ['totp'], status: 'compliant', grace_ends_at: null, last_login_at: null },
];

const page = (data: MfaComplianceRow[]) => ({ success: true, message: '', data, meta: { current_page: 1, per_page: 25, total: data.length, last_page: 1 } });

describe('graceRemaining', () => {
  const now = new Date('2026-11-30T10:00:00Z');

  it('splits the time left into days and hours', () => {
    expect(graceRemaining('2026-12-02T14:00:00Z', now)).toEqual({ days: 2, hours: 4 });
  });

  it('rounds a partial hour up', () => {
    expect(graceRemaining('2026-11-30T10:20:00Z', now)).toEqual({ days: 0, hours: 1 });
  });

  it('is null without a grace period or once it is over', () => {
    expect(graceRemaining(null, now)).toBeNull();
    expect(graceRemaining('2026-11-30T09:59:00Z', now)).toBeNull();
    expect(graceRemaining('not a date', now)).toBeNull();
  });
});

describe('MfaComplianceReportComponent', () => {
  const api = { getMfaReport: vi.fn() };
  const settings = { resetUserTwoFactor: vi.fn() };
  const modal = { confirm: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getMfaReport.mockReturnValue(of(page(rows)));
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: EnterpriseAuthApiService, useValue: api },
        { provide: SettingsApiService, useValue: settings },
        { provide: NzModalService, useValue: modal },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(MfaComplianceReportComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('lists the members and shows the grace countdown only for members in grace', () => {
    const { el } = create();

    expect(el.querySelectorAll('[data-testid^="mfa-row-"]')).toHaveLength(3);
    expect(el.querySelectorAll('[data-testid="mfa-grace"]')).toHaveLength(1);
    expect(api.getMfaReport).toHaveBeenCalledWith({ page: 1, per_page: 25 });
  });

  it('offers the reset only for members who have a factor', () => {
    const { el } = create();

    expect(el.querySelector('[data-testid="mfa-reset-u3"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="mfa-reset-u1"]')).toBeNull();
  });

  it('filters by status from the first page', () => {
    const { fixture } = create();

    fixture.componentInstance['setStatus']('non_compliant');

    expect(api.getMfaReport).toHaveBeenLastCalledWith({ page: 1, per_page: 25, status: 'non_compliant' });
  });

  it('sends the search text trimmed', () => {
    const { fixture } = create();

    fixture.componentInstance['search'].set('  anna ');
    fixture.componentInstance['applySearch']();

    expect(api.getMfaReport).toHaveBeenLastCalledWith({ page: 1, per_page: 25, search: 'anna' });
  });

  it('asks for a confirmation and resets the factor of the member once confirmed', async () => {
    settings.resetUserTwoFactor.mockReturnValue(of({ success: true, message: '', data: { user_id: 'u3', two_factor_enabled: false } }));
    const { el } = create();

    (el.querySelector('[data-testid="mfa-reset-u3"]') as HTMLButtonElement).click();
    expect(modal.confirm).toHaveBeenCalledTimes(1);
    expect(settings.resetUserTwoFactor).not.toHaveBeenCalled();

    const options = modal.confirm.mock.calls[0][0] as { nzOkDanger: boolean; nzOnOk: () => Promise<void> };
    expect(options.nzOkDanger).toBe(true);
    await options.nzOnOk();

    expect(settings.resetUserTwoFactor).toHaveBeenCalledWith('u3');
    expect(message.success).toHaveBeenCalled();
    expect(api.getMfaReport).toHaveBeenCalledTimes(2);
  });
});
