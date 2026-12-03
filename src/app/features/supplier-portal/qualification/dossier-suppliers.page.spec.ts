import { TestBed } from '@angular/core/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { ComplianceSupplierSummary } from '@domain/supplier-portal/qualification.models';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { DossierSuppliersPageComponent } from './dossier-suppliers.page';

const summary = (patch: Partial<ComplianceSupplierSummary>): ComplianceSupplierSummary => ({
  supplierId: 's-1',
  companyName: 'Alfa Srl',
  country: 'IT',
  onboardingStatus: 'approved',
  isBlocked: false,
  blockingIssues: [],
  completenessPercent: 100,
  warningCount: 0,
  hasActiveOverride: false,
  ...patch,
});

describe('DossierSuppliersPageComponent', () => {
  const api = { suppliers: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.suppliers.mockReturnValue(of(pageOf([summary({}), summary({ supplierId: 's-2', companyName: 'Beta Sagl', isBlocked: true, completenessPercent: 40, hasActiveOverride: true, blockingIssues: [{ requirementId: 'r-1', code: 'DURC', reason: 'expired' }] })])));
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), { provide: QualificationApiService, useValue: api }] });
  });

  it('lists the suppliers with their compliance state, blocking documents and active override', async () => {
    const fixture = TestBed.createComponent(DossierSuppliersPageComponent);
    await settle(fixture);

    const rows = bodyRows(fixture.nativeElement);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Alfa Srl');
    expect(rows[0].textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.COMPLIANT');
    expect(rows[1].textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.BLOCKED');
    expect(rows[1].textContent).toContain('DURC: SUPPLIER_QUALIFICATION.REASON.expired');
    expect(rows[1].textContent).toContain('SUPPLIER_QUALIFICATION.OVERRIDE.ACTIVE');
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/qualification/dossier/s-2');
  });

  it('asks only for the blocked suppliers when the filter is switched on', async () => {
    const fixture = TestBed.createComponent(DossierSuppliersPageComponent);
    await settle(fixture);

    fixture.componentInstance.setOnlyBlocked(true);

    expect(api.suppliers).toHaveBeenLastCalledWith({ blocked: true, page: 1, perPage: 25 });
    fixture.componentInstance.setOnlyBlocked(false);
    expect(api.suppliers).toHaveBeenLastCalledWith({ blocked: null, page: 1, perPage: 25 });
  });

  it('shows the empty state when there is no supplier', async () => {
    api.suppliers.mockReturnValue(of(pageOf([])));
    const fixture = TestBed.createComponent(DossierSuppliersPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.NO_SUPPLIERS');
  });

  it('shows the problem of a failed load as an alert', async () => {
    api.suppliers.mockReturnValue(throwError(() => problemError(403, { detail: 'Forbidden for your role' })));
    const fixture = TestBed.createComponent(DossierSuppliersPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="problem-alert"]')?.textContent).toContain('Forbidden for your role');
  });
});
