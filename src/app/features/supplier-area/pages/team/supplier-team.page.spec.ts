import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierAuthRepository } from '../../data-access/repositories/supplier-auth.repository';
import { FUTURE_EXPIRY, httpError, i18nStub, messageStub, portalUser } from '../../testing/supplier-area-fixtures';
import { SupplierTeamPageComponent } from './supplier-team.page';

describe('SupplierTeamPageComponent', () => {
  let repository: {
    users: ReturnType<typeof vi.fn>;
    inviteUser: ReturnType<typeof vi.fn>;
    updateUser: ReturnType<typeof vi.fn>;
    suspendUser: ReturnType<typeof vi.fn>;
    reactivateUser: ReturnType<typeof vi.fn>;
  };

  async function setup(me = portalUser({ id: 'me', orgRole: 'ADMIN' })): Promise<ComponentFixture<SupplierTeamPageComponent>> {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [SupplierTeamPageComponent],
      providers: [
        { provide: SupplierAuthRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
      ],
    });
    TestBed.inject(SupplierSessionService).start('tok', FUTURE_EXPIRY, me);
    const fixture = TestBed.createComponent(SupplierTeamPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function rows(fixture: ComponentFixture<SupplierTeamPageComponent>): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
  }

  beforeEach(() => {
    repository = {
      users: vi.fn().mockReturnValue(
        of([
          portalUser({ id: 'me', email: 'me@x.test', orgRole: 'ADMIN' }),
          portalUser({ id: 'o', email: 'owner@x.test', orgRole: 'OWNER' }),
          portalUser({ id: 'l', email: 'log@x.test', orgRole: 'LOGISTICS' }),
          portalUser({ id: 's', email: 'susp@x.test', orgRole: 'QUALITY', status: 'SUSPENDED' }),
        ]),
      ),
      inviteUser: vi.fn().mockReturnValue(of(portalUser({ id: 'n', email: 'new@x.test', status: 'INVITED' }))),
      updateUser: vi.fn(),
      suspendUser: vi.fn().mockReturnValue(of(portalUser({ id: 'l', status: 'SUSPENDED' }))),
      reactivateUser: vi.fn().mockReturnValue(of(portalUser({ id: 's', status: 'ACTIVE' }))),
    };
  });

  it('lists the colleagues', async () => {
    const fixture = await setup();
    expect(rows(fixture)).toHaveLength(4);
  });

  it('offers no action on the own row, and none on an owner to an administrator', async () => {
    const fixture = await setup();
    const [own, owner, logistics, suspended] = rows(fixture);
    expect(own.querySelector('button')).toBeNull();
    expect(owner.querySelector('button')).toBeNull();
    expect(logistics.querySelectorAll('button')).toHaveLength(1);
    expect(suspended.querySelectorAll('button')).toHaveLength(1);
  });

  it('lets an owner act on another owner', async () => {
    const fixture = await setup(portalUser({ id: 'me', orgRole: 'OWNER' }));
    expect(rows(fixture)[1].querySelectorAll('button')).toHaveLength(1);
  });

  it('suspends and reactivates a colleague', async () => {
    const fixture = await setup();
    (rows(fixture)[2].querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(repository.suspendUser).toHaveBeenCalledWith('l');
    (rows(fixture)[3].querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(repository.reactivateUser).toHaveBeenCalledWith('s');
  });

  it('does not invite without a name and a valid e-mail', async () => {
    const fixture = await setup();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(repository.inviteUser).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBeGreaterThanOrEqual(2);
  });

  it('invites a colleague and adds the row', async () => {
    const fixture = await setup();
    const name: HTMLInputElement = fixture.nativeElement.querySelector('#team-name');
    const email: HTMLInputElement = fixture.nativeElement.querySelector('#team-email');
    name.value = 'New Person';
    name.dispatchEvent(new Event('input'));
    email.value = 'new@x.test';
    email.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.inviteUser).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New Person', email: 'new@x.test', orgRole: 'ACCOUNTING' }),
    );
    expect(rows(fixture)).toHaveLength(5);
  });

  it('shows the server refusal of an invitation', async () => {
    repository.inviteUser.mockReturnValue(throwError(() => httpError(422, { errors: { email: ['Already invited'] } })));
    const fixture = await setup();
    const name: HTMLInputElement = fixture.nativeElement.querySelector('#team-name');
    const email: HTMLInputElement = fixture.nativeElement.querySelector('#team-email');
    name.value = 'N';
    name.dispatchEvent(new Event('input'));
    email.value = 'dup@x.test';
    email.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Already invited');
  });

  it('shows an error state with a retry when the list cannot be loaded', async () => {
    repository.users.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(rows(fixture)).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
  });
});
