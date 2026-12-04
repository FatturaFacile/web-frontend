import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { DockSchedulingApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { certificate, dwellRecord, pageMeta, translateSpy, wrap } from './dock-scheduling.testing';
import { DwellComplianceComponent } from './dwell-compliance.component';

describe('DwellComplianceComponent', () => {
  let fixture: ComponentFixture<DwellComplianceComponent>;
  const api = { listDwellRecords: vi.fn(), getDwellKpis: vi.fn(), getCertificate: vi.fn() };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): HTMLElement[] =>
    Array.from(root().querySelectorAll<HTMLElement>(selector));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDwellRecords.mockReturnValue(
      of(
        wrap(
          [
            dwellRecord('a'),
            dwellRecord('b', {
              excess_dwell_minutes: 25,
              total_yard_dwell_minutes: 115,
              liability_classification: 'facility_delay_demurrage_risk',
              chain_valid: false,
            }),
            dwellRecord('c', {
              is_carrier_out_of_window: true,
              carrier_delay_minutes: 40,
              liability_classification: 'carrier_late_arrival_excluded',
            }),
          ],
          { ...pageMeta, total: 3 },
        ),
      ),
    );
    api.getDwellKpis.mockReturnValue(
      of(
        wrap({
          total_records: 3,
          on_time_carrier_rate: 66.7,
          average_dwell_minutes: 88,
          breaches_over_grace: 1,
          demurrage_claims_rejected_late_arrival: 1,
          facility_delay_count: 1,
        }),
      ),
    );
    api.getCertificate.mockReturnValue(of(wrap(certificate())));
    await TestBed.configureTestingModule({
      imports: [DwellComplianceComponent],
      providers: [
        provideNzDateFnsAdapter(),
        { provide: DockSchedulingApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DwellComplianceComponent);
    fixture.detectChanges();
    await settle();
  });

  it('loads the last thirty days with the KPIs', () => {
    const filters = api.listDwellRecords.mock.calls[0][0] as Record<string, unknown>;

    expect(filters['date_from']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(filters['date_to']).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(api.getDwellKpis).toHaveBeenCalled();
    expect(root().querySelector('[data-test="kpis"]')).not.toBeNull();
    expect(all('[data-test="kpis"] nz-card')).toHaveLength(6);
  });

  it('lists a row per visit with the liability badge', () => {
    const rows = all('[data-test="dwell-row"]');
    const tags = all('[data-test="liability-tag"]').map((tag) => tag.textContent?.trim());

    expect(rows).toHaveLength(3);
    expect(tags).toEqual([
      'DOCK_SCHEDULING.UI.LIABILITY.within_grace_period',
      'DOCK_SCHEDULING.UI.LIABILITY.facility_delay_demurrage_risk',
      'DOCK_SCHEDULING.UI.LIABILITY.carrier_late_arrival_excluded',
    ]);
  });

  it('flags a visit whose chain of timestamps is broken', () => {
    expect(all('[data-test="chain-broken"]')).toHaveLength(1);
  });

  it('shows the breakdown of the milestones when the details are opened', () => {
    expect(root().querySelector('[data-test="breakdown"]')).toBeNull();

    (all('[data-test="toggle"]')[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    const breakdown = root().querySelector('[data-test="breakdown"]');
    expect(breakdown?.querySelectorAll('dt')).toHaveLength(5);
    expect(breakdown?.textContent).toContain('2026-06-10 08:55:00');
  });

  it('filters by carrier and liability and goes back to the first page', async () => {
    const component = fixture.componentInstance as unknown as {
      carrier: string;
      liability: string | null;
      reload(page: number): Promise<void>;
    };
    component.carrier = 'Trans';
    component.liability = 'facility_delay_demurrage_risk';

    await component.reload(1);

    expect(api.listDwellRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({
        carrier: 'Trans',
        liability: 'facility_delay_demurrage_risk',
        page: 1,
      }),
    );
  });

  it('opens the certificate of a visit in a modal with print and export', async () => {
    (all('[data-test="certificate"]')[0] as HTMLButtonElement).click();
    await settle();

    expect(api.getCertificate).toHaveBeenCalledWith('a');
    expect(document.body.querySelector('[data-test="cert-body"]')?.textContent).toContain(
      'DWL-2026-0001',
    );
    expect(document.body.querySelector('[data-test="cert-print"]')).not.toBeNull();
    expect(document.body.querySelector('[data-test="cert-export"]')).not.toBeNull();
    expect(document.body.querySelector('[data-test="cert-hash"]')?.textContent).toContain(
      'deadbeef',
    );
  });
});
