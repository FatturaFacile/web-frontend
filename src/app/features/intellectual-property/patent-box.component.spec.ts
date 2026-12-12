import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import {
  italianCompute,
  ledger,
  pageMeta,
  swissCompute,
  translateSpy,
  wrap,
} from './intellectual-property.testing';
import { PatentBoxComponent } from './patent-box.component';

describe('PatentBoxComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listFamilies: vi.fn(() =>
        of(wrap([{ id: 'fam-1', code: 'FAM-1', title: 'Widget' }], pageMeta)),
      ),
      getDictionary: vi.fn(() =>
        of(wrap({ lists: {}, nice_classes: [], parameters: { ch_max_relief_pct: 90 } })),
      ),
      listLedgers: vi.fn(() =>
        of(
          wrap([
            ledger(),
            ledger({
              id: 'lg-2',
              penalty_protection_dossier_status: 'TIMESTAMPED_ARCHIVED',
              digital_timestamp_qualified: false,
            }),
          ]),
        ),
      ),
      getLedger: vi.fn(() =>
        of(
          wrap(
            ledger({
              id: 'lg-2',
              penalty_protection_dossier_status: 'TIMESTAMPED_ARCHIVED',
              digital_timestamp_provider: 'local-clock',
              digital_timestamp_qualified: false,
            }),
          ),
        ),
      ),
      computePatentBox: vi.fn(() => of(wrap(italianCompute))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: IntellectualPropertyApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(PatentBoxComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  async function compute(fixture: Awaited<ReturnType<typeof render>>) {
    fixture.componentInstance.store.setScope({ familyId: 'fam-1' });
    await fixture.componentInstance.store.compute();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  it('shows the nexus gauge at the ratio of the buckets', async () => {
    const fixture = await render();
    await compute(fixture);

    expect(fixture.componentInstance.percent()).toBe(100);

    fixture.componentInstance.setOverride('qualifying_rd_internal_costs', 60);
    fixture.componentInstance.setOverride('qualifying_rd_unrelated_outsourced_costs', 0);
    fixture.componentInstance.setOverride('non_qualifying_related_party_rd_costs', 40);
    fixture.componentInstance.setOverride('ip_acquisition_costs', 0);

    expect(fixture.componentInstance.percent()).toBe(78);
    expect(fixture.componentInstance.color()).toBe('#faad14');
  });

  it('renders the Italian super deduction with the recapture tracker', async () => {
    const fixture = await render();
    await compute(fixture);
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('intellectualProperty.patentBox.italian');
    expect(text).toContain('intellectualProperty.recapture.UNLOCKED');
    expect(text).toContain('intellectualProperty.recapture.ACCUMULATING');
    expect(text).toContain('intellectualProperty.recapture.EXPIRED');
    expect(text).toContain('44,000.00');
    expect(text).not.toContain('intellectualProperty.patentBox.swiss');
  });

  it('renders the Swiss relief calculator after the regime switch', async () => {
    api['computePatentBox'].mockReturnValue(of(wrap(swissCompute)));
    const fixture = await render();
    await compute(fixture);
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('intellectualProperty.patentBox.swiss');
    // CHF follows the Swiss grouping (apostrophe), which varies with the ICU data of the runtime.
    expect(text).toMatch(/135[\u2019\u0027,\u202f\u00a0 ]000\.00/);
    expect(text).toContain('intellectualProperty.field.reliefPercentage');
    expect(text).not.toContain('intellectualProperty.patentBox.recapture');
  });

  it('shows whether the stamp of an archived dossier is qualified or a local clock', async () => {
    const fixture = await render();
    await fixture.componentInstance.store.openLedger('lg-2');
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('SHA-256');
    expect(text).toContain('intellectualProperty.patentBox.stampLocal');
    expect(text).toContain('intellectualProperty.patentBox.stampLocalHint');
    expect(text).not.toContain('intellectualProperty.patentBox.stampQualified');
  });
});
