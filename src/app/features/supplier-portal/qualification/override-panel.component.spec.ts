import { TestBed } from '@angular/core/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { ComplianceOverride } from '@domain/supplier-portal/qualification.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, screenProviders, settle } from '../../../../testing/supplier-portal';
import { OverridePanelComponent } from './override-panel.component';
import { QualificationStore } from './qualification.store';

const override = (patch: Partial<ComplianceOverride> = {}): ComplianceOverride => ({
  id: 'o-1',
  supplierId: 's-1',
  scope: 'BOTH',
  reason: 'Urgent delivery',
  grantedBy: null,
  grantedAt: null,
  expiresAt: '2099-01-01T10:00:00Z',
  revokedAt: null,
  revokeReason: null,
  isActive: true,
  useCount: 2,
  lastUsedAt: null,
  ...patch,
});

describe('OverridePanelComponent', () => {
  const api = { overrides: vi.fn(), grantOverride: vi.fn(), revokeOverride: vi.fn() };
  const message = messageSpy();

  async function render() {
    const fixture = TestBed.createComponent(OverridePanelComponent);
    fixture.componentRef.setInput('supplierId', 's-1');
    TestBed.inject(QualificationStore).loadOverrides('s-1');
    await settle(fixture);
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.overrides.mockReturnValue(of([override(), override({ id: 'o-2', isActive: false, revokeReason: 'Not needed' })]));
    api.grantOverride.mockImplementation(() => of(override({ id: 'o-3' })));
    api.revokeOverride.mockImplementation(() => of(override({ isActive: false })));
    TestBed.configureTestingModule({ providers: [...screenProviders(message), QualificationStore, { provide: QualificationApiService, useValue: api }, { provide: NzMessageService, useValue: message }] });
  });

  it('lists the overrides with their use counter and offers revoking only the active ones', async () => {
    const fixture = await render();

    const rows = bodyRows(fixture.nativeElement);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('SUPPLIER_QUALIFICATION.OVERRIDE.ACTIVE');
    expect(rows[0].querySelector('[data-testid="revoke-button"]')).not.toBeNull();
    expect(rows[1].textContent).toContain('SUPPLIER_QUALIFICATION.OVERRIDE.INACTIVE');
    expect(rows[1].textContent).toContain('Not needed');
    expect(rows[1].querySelector('[data-testid="revoke-button"]')).toBeNull();
  });

  it('shows the empty state without overrides', async () => {
    api.overrides.mockReturnValue(of([]));
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_QUALIFICATION.OVERRIDE.EMPTY');
  });

  it('refuses a grant without a reason of at least 5 characters or with an expiry in the past', async () => {
    const fixture = await render();
    const panel = fixture.componentInstance;
    panel.openGrant();

    panel.form.patchValue({ reason: 'abc', expiresAt: '2099-01-01T10:00' });
    expect(panel.form.controls.reason.invalid).toBe(true);
    panel.grant();

    panel.form.patchValue({ reason: 'Enough reason', expiresAt: '2001-01-01T10:00' });
    expect(panel.form.controls.expiresAt.hasError('pastDate')).toBe(true);
    panel.grant();

    panel.form.patchValue({ reason: 'Enough reason', expiresAt: '' });
    expect(panel.form.controls.expiresAt.hasError('required')).toBe(true);
    panel.grant();

    expect(api.grantOverride).not.toHaveBeenCalled();
    expect(panel.grantVisible()).toBe(true);
  });

  it('grants an override with reason and future expiry, closes the modal and tells the user', async () => {
    const fixture = await render();
    const panel = fixture.componentInstance;
    panel.openGrant();
    panel.form.patchValue({ scope: 'PAYMENT', reason: 'Strategic supplier', expiresAt: '2099-05-01T10:00' });

    panel.grant();

    expect(api.grantOverride).toHaveBeenCalledWith({
      supplierId: 's-1',
      scope: 'PAYMENT',
      reason: 'Strategic supplier',
      expiresAt: new Date('2099-05-01T10:00').toISOString(),
    });
    expect(panel.grantVisible()).toBe(false);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('revokes an override and tells the user', async () => {
    const fixture = await render();

    fixture.componentInstance.revoke('o-1');

    expect(api.revokeOverride).toHaveBeenCalledWith('o-1', null);
    expect(message.success).toHaveBeenCalledTimes(1);
  });
});
