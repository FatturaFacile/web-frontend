import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CiPolicy, CorporateInsuranceApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { PoliciesComponent } from './policies.component';

/** Stand-in of the translation service: keys come back unchanged so the spec can assert on them. */
function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });
const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 20, total: data.length, last_page: 1 },
  });

const policy = (id: string, changes: Partial<CiPolicy> = {}): CiPolicy =>
  ({
    id,
    policy_number: `POL-${id}`,
    internal_protocol: `P-2028-00000${id}`,
    category: 'PROPERTY_ALL_RISKS',
    status: 'ACTIVE',
    insurer_name: 'Helvetia',
    broker_name: 'Broker AG',
    effective_date: '2028-01-01',
    expiration_date: '2028-12-31',
    tacit_renewal: true,
    currency: 'CHF',
    ceiling_amount: 1_000_000,
    deductible_fixed: 500,
    uncovered_percentage: 10,
    uncovered_min: 250,
    gross_premium: 1050,
    renewal: {
      notice_deadline: '2028-11-01',
      days_to_deadline: 25,
      days_to_expiration: 55,
      alert_level: 30,
      lapsed: false,
      tacit_renewal: true,
    },
    ...changes,
  }) as CiPolicy;

describe('PoliciesComponent', () => {
  let fixture: ComponentFixture<PoliciesComponent>;
  let api: {
    listPolicies: ReturnType<typeof vi.fn>;
    getDictionaries: ReturnType<typeof vi.fn>;
    deletePolicy: ReturnType<typeof vi.fn>;
  };

  const root = () => fixture.nativeElement as HTMLElement;

  async function render(rows: CiPolicy[]): Promise<void> {
    api.listPolicies.mockReturnValue(paged(rows));
    fixture = TestBed.createComponent(PoliciesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      listPolicies: vi.fn(),
      getDictionaries: vi.fn().mockReturnValue(
        wrap({
          locale: 'en',
          texts: {},
          catalogs: { tax_presets: { rates: {}, kinds: {}, vat_exemptions: {} } },
        }),
      ),
      deletePolicy: vi.fn().mockReturnValue(wrap(null)),
    };

    TestBed.configureTestingModule({
      imports: [PoliciesComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: CorporateInsuranceApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('loads the first page and shows a row per policy with its status and insurer', async () => {
    await render([policy('1'), policy('2', { status: 'EXPIRED', insurer_name: 'Zurich' })]);

    expect(api.listPolicies).toHaveBeenCalledWith({ page: 1, per_page: 20 });
    const rows = root().querySelectorAll('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('POL-1');
    expect(rows[0].textContent).toContain('Helvetia');
    expect(rows[0].textContent).toContain('corporate_insurance.enum.policy_status.ACTIVE');
    expect(rows[1].textContent).toContain('corporate_insurance.enum.policy_status.EXPIRED');
  });

  it('shows the cancellation countdown of an active policy', async () => {
    await render([policy('1')]);

    expect(root().querySelector('tbody')?.textContent).toContain('25');
  });

  it('shows the empty state when there is no policy', async () => {
    await render([]);

    expect(root().querySelector('tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toBeNull();
    expect(root().textContent).toContain('corporate_insurance.label.empty');
  });

  it('asks the API for the policies expiring within 90 days when the toggle is on', async () => {
    await render([policy('1')]);

    root().querySelector<HTMLButtonElement>('nz-switch button')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api.listPolicies).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, expiring_within_days: 90 }),
    );
  });

  it('deletes a policy after the confirmation and reloads the list', async () => {
    await render([policy('1')]);
    const component = fixture.componentInstance as unknown as {
      remove: (item: CiPolicy) => Promise<void>;
    };

    await component.remove(policy('1'));

    expect(api.deletePolicy).toHaveBeenCalledWith('1');
    expect(api.listPolicies).toHaveBeenCalledTimes(2);
  });
});
