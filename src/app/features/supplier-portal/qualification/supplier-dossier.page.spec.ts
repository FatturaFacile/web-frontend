import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { Dossier } from '@domain/supplier-portal/qualification.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, screenProviders } from '../../../../testing/supplier-portal';
import { SupplierDossierPageComponent } from './supplier-dossier.page';

const dossierOf = (isBlocked: boolean): Dossier =>
  ({
    supplier: { id: 's-9', companyName: 'Gamma SA' },
    summary: {
      completenessPercent: 50,
      approvedCount: 1,
      requiredCount: 2,
      warningCount: 0,
      isBlocked,
      blockingIssues: isBlocked ? [{ requirementId: 'r-1', code: 'DURC', reason: 'expired' }] : [],
    },
    rows: [],
  }) as unknown as Dossier;

describe('SupplierDossierPageComponent', () => {
  const api = { dossier: vi.fn(), overrides: vi.fn(), portalUsers: vi.fn(), history: vi.fn() };
  const message = messageSpy();

  async function open(): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dossier/s-9', SupplierDossierPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.dossier.mockReturnValue(of(dossierOf(true)));
    api.overrides.mockReturnValue(of([]));
    api.portalUsers.mockReturnValue(of([]));
    api.history.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'dossier/:supplierId', component: SupplierDossierPageComponent }]), { provide: QualificationApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  it('loads the dossier of the supplier of the route and names the page after it', async () => {
    const root = await open();

    expect(api.dossier).toHaveBeenCalledWith('s-9');
    expect(api.overrides).toHaveBeenCalledWith('s-9');
    expect(api.portalUsers).toHaveBeenCalledWith('s-9');
    expect(root.textContent).toContain('Gamma SA');
  });

  it('shows the blocking documents and the blocked tag', async () => {
    const root = await open();

    expect(root.querySelector('[data-testid="blocked-tag"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="blocking-issues"]')?.textContent).toContain('DURC: SUPPLIER_QUALIFICATION.REASON.expired');
  });

  it('shows a banner for the active override only', async () => {
    api.dossier.mockReturnValue(of(dossierOf(false)));
    api.overrides.mockReturnValue(
      of([
        { id: 'o-1', supplierId: 's-9', scope: 'BOTH', reason: 'x', isActive: true, expiresAt: '2099-01-01T00:00:00Z', useCount: 0 },
        { id: 'o-2', supplierId: 's-9', scope: 'BOTH', reason: 'y', isActive: false, expiresAt: '2020-01-01T00:00:00Z', useCount: 1 },
      ]),
    );
    const root = await open();

    expect(root.querySelectorAll('[data-testid="override-banner"]')).toHaveLength(1);
    expect(root.querySelector('[data-testid="blocked-tag"]')).toBeNull();
    expect(root.querySelector('[data-testid="blocking-issues"]')).toBeNull();
  });
});
