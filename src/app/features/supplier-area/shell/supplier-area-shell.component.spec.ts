import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierSessionService } from '../core/supplier-session.service';
import { SupplierAuthRepository } from '../data-access/repositories/supplier-auth.repository';
import { FUTURE_EXPIRY, i18nStub, portalUser } from '../testing/supplier-area-fixtures';
import { SupplierAreaShellComponent } from './supplier-area-shell.component';

describe('SupplierAreaShellComponent', () => {
  let repository: {
    session: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;

  async function setup(role: 'OWNER' | 'LOGISTICS'): Promise<ComponentFixture<SupplierAreaShellComponent>> {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [SupplierAreaShellComponent],
      providers: [
        provideRouter([]),
        { provide: SupplierAuthRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
    TestBed.inject(SupplierSessionService).start('tok', FUTURE_EXPIRY, portalUser({ orgRole: role }));
    const fixture = TestBed.createComponent(SupplierAreaShellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function links(fixture: ComponentFixture<SupplierAreaShellComponent>): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('nav a')).map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? '');
  }

  beforeEach(() => {
    repository = {
      session: vi.fn().mockReturnValue(
        of({
          authMethod: 'session',
          user: portalUser({ orgRole: 'OWNER', name: 'Giulia Rossi' }),
          supplier: { id: 's1', companyName: 'Acme SA', tenantId: null },
          expiresAt: null,
          twoFactorVerified: null,
        }),
      ),
      logout: vi.fn().mockReturnValue(of(undefined)),
    };
  });

  it('shows the supplier company once the session is read', async () => {
    const fixture = await setup('OWNER');
    expect(fixture.nativeElement.querySelector('.company').textContent).toContain('Acme SA');
  });

  it('shows the colleagues page only to owners and administrators', async () => {
    const owner = await setup('OWNER');
    expect(links(owner)).toContain('/supplier-area/team');
    expect(links(owner)).toContain('/supplier-area/security');
    TestBed.resetTestingModule();
    repository.session.mockReturnValue(throwError(() => new Error('offline')));
    const logistics = await setup('LOGISTICS');
    expect(links(logistics)).not.toContain('/supplier-area/team');
  });

  it('logs out: ends the session and goes to the supplier login', async () => {
    const fixture = await setup('OWNER');
    const logout = Array.from(fixture.nativeElement.querySelectorAll('button')).find((button) =>
      (button as HTMLElement).textContent?.includes('SUPPLIER_QUALIFICATION.PORTAL.LOGIN.LOGOUT'),
    ) as HTMLButtonElement;
    logout.click();
    expect(repository.logout).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SupplierSessionService).isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/supplier-area/login']);
  });

  it('leaves the area when the logout call fails too', async () => {
    repository.logout.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = await setup('OWNER');
    (fixture.componentInstance as unknown as { logout(): void }).logout();
    expect(TestBed.inject(SupplierSessionService).isAuthenticated()).toBe(false);
  });

  it('goes back to the login when the session ends by itself', async () => {
    const fixture = await setup('OWNER');
    navigate.mockClear();
    TestBed.inject(SupplierSessionService).expire();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/supplier-area/login']);
  });
});
