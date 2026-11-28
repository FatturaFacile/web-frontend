import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CrmApiService,
  OliveMillApiService,
  OmTank,
  PermissionsService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { OliveMillDashboardComponent } from './olive-mill-dashboard.component';
import { OliveMillDeliveriesComponent } from './olive-mill-deliveries.component';
import { OliveMillSianComponent } from './olive-mill-sian.component';
import { OliveMillTanksComponent } from './olive-mill-tanks.component';
import {
  byproduct,
  delivery,
  movement,
  pageMeta,
  stats,
  tank,
  translateSpy,
  wrap,
} from './olive-mill.testing';
import { OLIVE_MILL_MODULE } from './olive-mill.util';

describe('olive mill screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let writeChecks: string[];

  beforeEach(() => {
    writeChecks = [];
    api = {
      getStats: vi.fn(() => of(wrap(stats({ yield_trend: [] })))),
      getReference: vi.fn(() =>
        of(
          wrap({
            constants: {
              density_kg_per_l: 0.916,
              cold_extraction_max_c: 27,
              sian_deadline_days: 6,
              sian_alert_days: 2,
              sms_lead_minutes: 45,
              vegetation_water_max_m3_per_ha: 50,
              default_service_vat_rate: 22,
              default_oil_purchase_vat_rate: 4,
            },
          }),
        ),
      ),
      listDeliveries: vi.fn(() =>
        of(
          wrap(
            [delivery('1'), delivery('2', { status: 'MILLED', farmer_name: 'Azienda Bianchi' })],
            pageMeta,
          ),
        ),
      ),
      saveDelivery: vi.fn(() => of(wrap(delivery('3')))),
      sendSmsReminder: vi.fn(() => of(wrap(delivery('1', { sms_status: 'SENT' })))),
      listTanks: vi.fn(() =>
        of(
          wrap([
            tank('1', { zone_label: 'Cantina' }),
            tank('2', {
              category: null,
              stock_kg: '0.000',
              fill_percent: 0,
              lot_composition: null,
            }),
            tank('3', { category: 'DOP' }),
          ]),
        ),
      ),
      listMovements: vi.fn(() =>
        of(
          wrap(
            [
              movement('m-1', { days_left: -2, alert_level: 'overdue' }),
              movement('m-2', {
                status: 'ACK_OK',
                days_left: null,
                alert_level: 'none',
                sian_protocol: 'SBX-9',
              }),
            ],
            pageMeta,
          ),
        ),
      ),
      getAlerts: vi.fn(() => of(wrap({ overdue: 1, due_soon: 0, items: [] }))),
      listByproducts: vi.fn(() => of(wrap([byproduct('b-1')], pageMeta))),
      transmit: vi.fn(() =>
        of(wrap({ accepted: true, protocol: 'SBX-1', transmitted: 1, skipped: [], message: null })),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OliveMillApiService, useValue: api },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: PermissionsService,
          useValue: {
            canWrite: (module: string) => {
              writeChecks.push(module);
              return true;
            },
          },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const text = (root: HTMLElement) => root.textContent ?? '';

  it('shows the KPI cards and the SIAN overdue banner of the dashboard', async () => {
    const fixture = await render(OliveMillDashboardComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="kpi-quintals"]')?.textContent).toContain('120');
    expect(root.querySelector('[data-test="kpi-yield"]')?.textContent).toContain('15');
    expect(root.querySelector('[data-test="sian-overdue-banner"]')).not.toBeNull();
    expect(text(root)).toContain('oliveMill.empty.trend');
    expect(text(root)).toContain('L1');
  });

  it('lists the deliveries with the farmer, the net weight and the status', async () => {
    const fixture = await render(OliveMillDeliveriesComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="delivery-1"]')?.textContent).toContain('Azienda Rossi');
    expect(root.querySelector('[data-test="delivery-1"]')?.textContent).toContain(
      'oliveMill.deliveryStatus.WEIGHED',
    );
    expect(root.querySelector('[data-test="delivery-2"]')?.textContent).toContain(
      'oliveMill.deliveryStatus.MILLED',
    );
    // A milled lot can no longer be edited, cancelled or reminded.
    expect(root.querySelector('[data-test="edit-1"]')).not.toBeNull();
    expect(root.querySelector('[data-test="edit-2"]')).toBeNull();
    expect(writeChecks).toContain(OLIVE_MILL_MODULE);
  });

  it('computes the live tare and net weight of the weighbridge form from the crates', async () => {
    const fixture = await render(OliveMillDeliveriesComponent);
    const component = fixture.componentInstance as unknown as {
      form: { patchValue: (value: Record<string, unknown>) => void };
      net: () => number;
      tare: () => number;
    };

    component.form.patchValue({
      weigh_now: true,
      gross_weight_kg: 1200,
      tare_kg: 400,
      crate_count: 10,
      crate_unit_tare_kg: 2,
    });

    expect(component.tare()).toBe(420);
    expect(component.net()).toBe(780);
  });

  it('sends the SMS reminder of a booking', async () => {
    const fixture = await render(OliveMillDeliveriesComponent);
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-test="sms-1"]',
    );

    button?.click();
    await fixture.whenStable();

    expect(api['sendSmsReminder']).toHaveBeenCalledWith('1');
  });

  it('draws the tank cards with the category, the fill and the quick actions', async () => {
    const fixture = await render(OliveMillTanksComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="tank-T-1"]')?.textContent).toContain(
      'oliveMill.category.EVO',
    );
    expect(root.querySelector('[data-test="tank-T-1"]')?.textContent).toContain('2027-OL-00001');
    expect(root.querySelector('[data-test="tank-T-3"]')?.textContent).toContain(
      'oliveMill.category.DOP',
    );
    expect(root.querySelector('[data-test="tank-T-2"]')?.textContent).toContain(
      'oliveMill.tag.empty',
    );
    // An empty tank has nothing to transfer, bottle or rectify.
    expect(root.querySelector<HTMLButtonElement>('[data-test="transfer-T-2"]')?.disabled).toBe(
      true,
    );
    expect(root.querySelector<HTMLButtonElement>('[data-test="transfer-T-1"]')?.disabled).toBe(
      false,
    );
  });

  it('warns about the downgrade and blocks a protected blend in the transfer form', async () => {
    const fixture = await render(OliveMillTanksComponent);
    const component = fixture.componentInstance as unknown as {
      open: (kind: string, target: OmTank) => void;
      transferForm: { patchValue: (value: Record<string, unknown>) => void };
      blend: () => string;
    };

    component.open('transfer', tank('1'));
    component.transferForm.patchValue({ to_tank_id: '3' });
    expect(component.blend()).toBe('blocked');

    component.transferForm.patchValue({ to_tank_id: '2' });
    expect(component.blend()).toBe('ok');
  });

  it('lists the register with the countdown and offers the batch transmission', async () => {
    const fixture = await render(OliveMillSianComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="overdue-alert"]')).not.toBeNull();
    expect(root.querySelector('[data-test="countdown-m-1"]')?.textContent).toContain(
      'oliveMill.label.daysOverdue',
    );
    // The acknowledged operation cannot be picked and has no countdown.
    expect(root.querySelector('[data-test="pick-m-1"]')).not.toBeNull();
    expect(root.querySelector('[data-test="pick-m-2"]')).toBeNull();
    expect(root.querySelector('[data-test="countdown-m-2"]')).toBeNull();

    root.querySelector<HTMLButtonElement>('[data-test="transmit"]')?.click();
    await fixture.whenStable();

    expect(api['transmit']).toHaveBeenCalledWith({ movement_ids: null });
  });
});
