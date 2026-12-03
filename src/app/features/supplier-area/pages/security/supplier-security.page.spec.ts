import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierAuthRepository } from '../../data-access/repositories/supplier-auth.repository';
import { FUTURE_EXPIRY, httpError, i18nStub, messageStub, portalUser } from '../../testing/supplier-area-fixtures';
import { SupplierSecurityPageComponent } from './supplier-security.page';

describe('SupplierSecurityPageComponent', () => {
  let repository: {
    setupTwoFactor: ReturnType<typeof vi.fn>;
    enableTwoFactor: ReturnType<typeof vi.fn>;
    sendDisableCode: ReturnType<typeof vi.fn>;
    disableTwoFactor: ReturnType<typeof vi.fn>;
  };

  async function setup(user = portalUser()): Promise<ComponentFixture<SupplierSecurityPageComponent>> {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [SupplierSecurityPageComponent],
      providers: [
        { provide: SupplierAuthRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
      ],
    });
    TestBed.inject(SupplierSessionService).start('tok', FUTURE_EXPIRY, user);
    const fixture = TestBed.createComponent(SupplierSecurityPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function enterCode(fixture: ComponentFixture<SupplierSecurityPageComponent>, code: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#security-code');
    input.value = code;
    input.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    repository = {
      setupTwoFactor: vi.fn().mockReturnValue(
        of({ method: 'totp', secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP', sent: false, expiresInSeconds: null }),
      ),
      enableTwoFactor: vi.fn().mockReturnValue(of(portalUser({ twoFactorEnabled: true, twoFactorMethod: 'totp' }))),
      sendDisableCode: vi.fn().mockReturnValue(of(undefined)),
      disableTwoFactor: vi.fn().mockReturnValue(of(portalUser({ twoFactorEnabled: false }))),
    };
  });

  it('shows the factor as off and offers to enable it', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelector('[data-testid="two-factor-status"]').textContent).toContain(
      'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLED',
    );
  });

  it('shows the authenticator secret and enables the factor with the first code', async () => {
    const fixture = await setup();
    (fixture.nativeElement.querySelector('button[nzType="primary"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.setupTwoFactor).toHaveBeenCalledWith('totp');
    expect(fixture.nativeElement.querySelector('[data-testid="two-factor-secret"]').textContent).toBe('JBSWY3DPEHPK3PXP');

    enterCode(fixture, '123456');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.enableTwoFactor).toHaveBeenCalledWith('totp', '123456');
    expect(fixture.nativeElement.querySelector('[data-testid="two-factor-status"]').textContent).toContain(
      'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLED',
    );
  });

  it('refuses a malformed code without calling the API', async () => {
    const fixture = await setup();
    (fixture.nativeElement.querySelector('button[nzType="primary"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    enterCode(fixture, '12');
    expect(repository.enableTwoFactor).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.field-error').textContent).toContain('SUPPLIER_AREA.VALIDATION.CODE');
  });

  it('shows the server refusal of a wrong code', async () => {
    repository.enableTwoFactor.mockReturnValue(throwError(() => httpError(422, { detail: 'Wrong code' })));
    const fixture = await setup();
    (fixture.nativeElement.querySelector('button[nzType="primary"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    enterCode(fixture, '000000');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Wrong code');
  });

  it('switches the factor off with a code', async () => {
    const fixture = await setup(portalUser({ twoFactorEnabled: true, twoFactorMethod: 'totp' }));
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.sendDisableCode).not.toHaveBeenCalled();
    enterCode(fixture, '654321');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.disableTwoFactor).toHaveBeenCalledWith('654321');
    expect(fixture.nativeElement.querySelector('[data-testid="two-factor-status"]').textContent).toContain(
      'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLED',
    );
  });
});
