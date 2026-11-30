import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnterpriseAuthApiService, SecurityPolicy } from '@core';
import { icons } from '../../../../icons-provider';
import { ADMIN_FINANCE_ROLES, cidrListValidator, SecurityPolicyFormComponent } from './security-policy-form.component';

const envelope = <T>(data: T) => ({ success: true, message: '', data });

const policy: SecurityPolicy = {
  password: { min_length: 12, require_mixed_case: true, require_numbers: true, require_symbols: true, check_breached: true, history_count: 5, max_age_days: null },
  lockout: { max_attempts: 5, minutes: 15, backoff: false, max_minutes: 1440 },
  session: { idle_timeout_minutes: 30, max_concurrent_sessions: null, absolute_timeout_hours: 12 },
  two_factor: { require_for: 'all', roles: [], allowed_methods: ['webauthn', 'totp'], grace_period_hours: 48 },
  conditional_access: { allowed_countries: ['CH', 'IT'], allowed_ips: ['203.0.113.0/24'] },
  sso_only: false,
  sso_ready: false,
};

describe('cidrListValidator', () => {
  it('accepts a list of valid addresses and networks, and an empty list', () => {
    expect(cidrListValidator(new FormControl(['203.0.113.0/24', '2001:db8::/32', '10.0.0.1']))).toBeNull();
    expect(cidrListValidator(new FormControl([]))).toBeNull();
  });

  it('names the entries that are not valid', () => {
    expect(cidrListValidator(new FormControl(['203.0.113.0/24', 'office', '1.2.3.4/40']))).toEqual({ cidr: ['office', '1.2.3.4/40'] });
  });
});

describe('SecurityPolicyFormComponent conditional access and second factor settings', () => {
  const api = { getPolicy: vi.fn(), updatePolicy: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getPolicy.mockReturnValue(of(envelope(policy)));
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: EnterpriseAuthApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(SecurityPolicyFormComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('loads and sends the new groups with the policy', () => {
    const payload = create().componentInstance.payload();

    expect(payload.session?.absolute_timeout_hours).toBe(12);
    expect(payload.two_factor).toEqual({ require_for: 'all', roles: [], allowed_methods: ['webauthn', 'totp'], grace_period_hours: 48 });
    expect(payload.conditional_access).toEqual({ allowed_countries: ['CH', 'IT'], allowed_ips: ['203.0.113.0/24'] });
  });

  it('does not save while an address or network is invalid', () => {
    const fixture = create();
    fixture.componentInstance.form.controls.conditional_access.controls.allowed_ips.setValue(['not-an-ip']);

    fixture.componentInstance.save();

    expect(api.updatePolicy).not.toHaveBeenCalled();
    expect(fixture.componentInstance.form.controls.conditional_access.invalid).toBe(true);
  });

  it('shows the server refusal of a rule that would lock the administrator out', () => {
    api.updatePolicy.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'This rule would lock you out' } })));
    const fixture = create();

    fixture.componentInstance.save();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('This rule would lock you out');
  });

  it('applies the administrators and finance preset to the roles', () => {
    const fixture = create();
    fixture.componentInstance.form.controls.two_factor.controls.require_for.setValue('roles');

    fixture.componentInstance['applyAdminFinancePreset']();

    expect(fixture.componentInstance.form.controls.two_factor.controls.roles.value).toEqual([...ADMIN_FINANCE_ROLES]);
  });

  it('treats an empty method list as every method and ticks all again as an empty list', () => {
    const fixture = create();
    const control = fixture.componentInstance.form.controls.two_factor.controls.allowed_methods;
    control.setValue([]);

    expect(fixture.componentInstance['methodAllowed']('sms')).toBe(true);

    fixture.componentInstance['toggleMethod']('sms', false);
    expect(control.value).toEqual(['totp', 'webauthn', 'email', 'push']);

    fixture.componentInstance['toggleMethod']('sms', true);
    expect(control.value).toEqual([]);
  });
});
