import { TestBed } from '@angular/core/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { PortalUser } from '@domain/supplier-portal/qualification.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { PortalUsersPanelComponent } from './portal-users-panel.component';
import { QualificationStore } from './qualification.store';

const user = (patch: Partial<PortalUser> = {}): PortalUser => ({
  id: 'u-1',
  supplierId: 's-1',
  name: 'Mario Rossi',
  email: 'mario@example.test',
  orgRole: 'ACCOUNTING',
  status: 'ACTIVE',
  locale: null,
  twoFactorEnabled: false,
  twoFactorMethod: null,
  invitedAt: null,
  suspendedAt: null,
  lastLoginAt: null,
  ...patch,
});

describe('PortalUsersPanelComponent', () => {
  const api = { portalUsers: vi.fn(), invitePortalUser: vi.fn(), suspendPortalUser: vi.fn(), reactivatePortalUser: vi.fn(), resendInvitation: vi.fn() };
  const message = messageSpy();

  async function render() {
    const fixture = TestBed.createComponent(PortalUsersPanelComponent);
    fixture.componentRef.setInput('supplierId', 's-1');
    TestBed.inject(QualificationStore).loadPortalUsers('s-1');
    await settle(fixture);
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.portalUsers.mockReturnValue(of([user(), user({ id: 'u-2', status: 'SUSPENDED' }), user({ id: 'u-3', status: 'INVITED' })]));
    api.invitePortalUser.mockImplementation(() => of(user({ id: 'u-4', status: 'INVITED' })));
    api.suspendPortalUser.mockImplementation(() => of(user({ status: 'SUSPENDED' })));
    api.reactivatePortalUser.mockImplementation(() => of(user({ id: 'u-2' })));
    api.resendInvitation.mockImplementation(() => of(user()));
    TestBed.configureTestingModule({ providers: [...screenProviders(message), QualificationStore, { provide: QualificationApiService, useValue: api }, { provide: NzMessageService, useValue: message }] });
  });

  it('offers the action that fits the status of each user', async () => {
    const fixture = await render();

    const [active, suspended, invited] = bodyRows(fixture.nativeElement);
    expect(active.querySelector('[data-testid="suspend-button"]')).not.toBeNull();
    expect(active.querySelector('[data-testid="resend-button"]')).toBeNull();
    expect(suspended.querySelector('[data-testid="reactivate-button"]')).not.toBeNull();
    expect(suspended.querySelector('[data-testid="suspend-button"]')).toBeNull();
    expect(invited.querySelector('[data-testid="resend-button"]')).not.toBeNull();
  });

  it('shows the empty state without users', async () => {
    api.portalUsers.mockReturnValue(of([]));
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_QUALIFICATION.PORTAL.USERS.EMPTY');
  });

  it('refuses an invitation with an invalid e-mail address', async () => {
    const fixture = await render();
    const panel = fixture.componentInstance;
    panel.openInvite();

    panel.form.patchValue({ name: 'Anna', email: 'not-an-email' });
    panel.invite();

    expect(api.invitePortalUser).not.toHaveBeenCalled();
    expect(panel.inviteVisible()).toBe(true);
  });

  it('invites a user, closes the modal and tells the user', async () => {
    const fixture = await render();
    const panel = fixture.componentInstance;
    panel.openInvite();
    panel.form.patchValue({ name: 'Anna Bianchi', email: 'anna@example.test', orgRole: 'ADMIN' });

    panel.invite();

    expect(api.invitePortalUser).toHaveBeenCalledWith('s-1', { name: 'Anna Bianchi', email: 'anna@example.test', orgRole: 'ADMIN', locale: null });
    expect(panel.inviteVisible()).toBe(false);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('keeps the modal open and the problem when the API refuses the invitation', async () => {
    api.invitePortalUser.mockReturnValue(throwError(() => problemError(422, { code: 'portal_user_email_taken' })));
    const fixture = await render();
    const panel = fixture.componentInstance;
    panel.openInvite();
    panel.form.patchValue({ name: 'Anna', email: 'anna@example.test' });

    panel.invite();

    expect(panel.inviteVisible()).toBe(true);
    expect(TestBed.inject(QualificationStore).error()?.code).toBe('portal_user_email_taken');
    expect(message.success).not.toHaveBeenCalled();
  });

  it('suspends, reactivates and resends the invitation', async () => {
    const fixture = await render();
    const panel = fixture.componentInstance;

    panel.suspend(user());
    panel.reactivate(user({ id: 'u-2' }));
    panel.resend(user({ id: 'u-3' }));

    expect(api.suspendPortalUser).toHaveBeenCalledWith('u-1');
    expect(api.reactivatePortalUser).toHaveBeenCalledWith('u-2');
    expect(api.resendInvitation).toHaveBeenCalledWith('u-3');
    expect(message.success).toHaveBeenCalledTimes(3);
  });
});
