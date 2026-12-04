import { TestBed } from '@angular/core/testing';
import { KpiResult } from '@domain/supplier-portal/vendor-rating.models';
import { beforeEach, describe, expect, it } from 'vitest';
import { messageSpy, screenProviders, settle } from '../../../../testing/supplier-portal';
import { KpiBreakdownComponent } from './kpi-breakdown.component';

const kpi = (patch: Partial<KpiResult>): KpiResult => ({ key: 'delivery', value: 88.5, weight: 40, effectiveWeight: 50, dataAvailable: true, sample: { otif_lines: 12, ncr_count: null }, ...patch });

describe('KpiBreakdownComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: screenProviders(messageSpy()) }));

  async function render(kpis: KpiResult[]): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(KpiBreakdownComponent);
    fixture.componentRef.setInput('kpis', kpis);
    await settle(fixture);
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the weight, the effective weight and the counts of every KPI with a bar for its value', async () => {
    const root = await render([kpi({}), kpi({ key: 'quality', weight: 30, effectiveWeight: 50 })]);

    expect(root.querySelectorAll('li')).toHaveLength(2);
    const delivery = root.querySelector('[data-testid="kpi-delivery"]') as HTMLElement;
    expect(delivery.textContent).toContain('VENDOR_RATING.KPI.DATA_AVAILABLE');
    expect(delivery.querySelector('nz-progress')).not.toBeNull();
    expect(delivery.querySelector('[data-testid="weight"]')?.textContent).toContain('40');
    expect(delivery.querySelector('[data-testid="effective-weight"]')?.textContent).toContain('50');
  });

  it('shows a KPI without data without a bar and without an effective weight, and hides null counts', async () => {
    const root = await render([kpi({ value: null, effectiveWeight: null, dataAvailable: false, sample: { otif_lines: null } })]);

    const card = root.querySelector('[data-testid="kpi-delivery"]') as HTMLElement;
    expect(card.textContent).toContain('VENDOR_RATING.KPI.NO_DATA');
    expect(card.querySelector('nz-progress')).toBeNull();
    expect(card.querySelector('[data-testid="effective-weight"]')?.textContent?.trim()).toBe('-');
    expect(card.querySelector('.samples')?.children).toHaveLength(0);
  });
});
