import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { IpDashboardComponent } from './dashboard.component';
import {
  coverage,
  dashboard,
  traceability,
  translateSpy,
  wrap,
} from './intellectual-property.testing';

describe('IpDashboardComponent', () => {
  beforeEach(() => {
    const api = {
      getDashboard: vi.fn(() => of(wrap(dashboard))),
      getCoverageMap: vi.fn(() => of(wrap(coverage))),
      getTraceability: vi.fn(() => of(wrap(traceability))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: IntellectualPropertyApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(IpDashboardComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.store.loading()).toBe(false));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('shows the KPI cards with the amounts per currency', async () => {
    const text = ((await render()).nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('intellectualProperty.kpi.activeFamilies');
    expect(text).toContain('intellectualProperty.kpi.alertWindow');
    expect(text).toContain('120,000.00');
    expect(text).toContain('50,000.00');
    expect(text).toContain('9,000.00');
    expect(text).toContain('7,000.00');
  });

  it('lists the upcoming deadlines with their status', async () => {
    const text = ((await render()).nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('EP123');
    expect(text).toContain('intellectualProperty.annuityStatus.DUE_SOON');
    expect(text).toContain('intellectualProperty.feeType.PATENT_ANNUITY');
  });

  it('draws a tile per country and colours it by its coverage status', async () => {
    const root = (await render()).nativeElement as HTMLElement;
    const tiles = Array.from(root.querySelectorAll('svg .tile'));

    expect(tiles).toHaveLength(11);
    const fills = Object.fromEntries(
      tiles.map((tile) => [
        tile.querySelector('text')?.textContent?.trim(),
        tile.querySelector('rect')?.getAttribute('fill'),
      ]),
    );
    expect(fills['CH']).toBe('#52c41a');
    expect(fills['IT']).toBe('#fa541c');
    expect(fills['DE']).toBe('#d9d9d9');
  });

  it('filters the filings table when a tile is clicked', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    const tile = Array.from(root.querySelectorAll('svg .tile')).find(
      (entry) => entry.querySelector('text')?.textContent?.trim() === 'CH',
    ) as SVGElement;

    tile.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    const rows = Array.from(root.querySelectorAll('nz-card tbody tr')).map(
      (row) => row.textContent,
    );
    expect(rows.some((row) => row?.includes('CH0001'))).toBe(true);
    expect(rows.some((row) => row?.includes('IT0001'))).toBe(false);
  });

  it('shows the traceability matrix with the nexus badge and the fallback for other countries', async () => {
    const text = ((await render()).nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('SKU-1');
    expect(text).toContain('85%');
    expect(text).toContain('BR');
  });
});
