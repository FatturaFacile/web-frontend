import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { AuthStore, CrmApiService, TranslateService, WorkshopTireShopApiService } from '@core';
import { icons } from '../../icons-provider';
import {
  apiMock,
  inspection,
  invoiceResult,
  label,
  lookupResult,
  planner,
  translateSpy,
  workOrder,
  wrap,
} from './workshop-tire-shop.testing';
import { WtsBookingComponent } from './wts-booking.component';
import { WtsCampaignsComponent } from './wts-campaigns.component';
import { WtsDamageMapComponent } from './wts-damage-map.component';
import { WtsDashboardComponent } from './wts-dashboard.component';
import { WtsDepositDocumentsComponent } from './wts-deposit-documents.component';
import { WtsInspectionBadgeComponent } from './wts-inspection-badge.component';
import { WtsPickingComponent } from './wts-picking.component';
import { WtsPlannerComponent } from './wts-planner.component';
import { WtsTariffsComponent } from './wts-tariffs.component';
import { WtsTireHotelComponent } from './wts-tire-hotel.component';
import { WtsTireWidgetComponent } from './wts-tire-widget.component';
import { WtsVehicleDetailComponent } from './wts-vehicle-detail.component';
import { WtsVehiclesComponent } from './wts-vehicles.component';
import { WtsWarehouseMapComponent } from './wts-warehouse-map.component';
import { WtsWorkOrderComponent } from './wts-work-order.component';
import { WtsWorkOrdersComponent } from './wts-work-orders.component';

const problem = (code: string, detail: string, status = 409) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

describe('workshop tire shop screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const route = {
    snapshot: {
      paramMap: convertToParamMap({}),
      queryParamMap: convertToParamMap({}),
    },
  };

  beforeEach(() => {
    api = apiMock();
    route.snapshot.paramMap = convertToParamMap({});
    route.snapshot.queryParamMap = convertToParamMap({});
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: WorkshopTireShopApiService, useValue: api },
        { provide: CrmApiService, useValue: { getContacts: vi.fn(() => of({ data: [] })) } },
        { provide: AuthStore, useValue: { user: signal({ id: 'u-1', name: 'Tina Technician' }) } },
        { provide: ActivatedRoute, useValue: route },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await flush(fixture);
    await flush(fixture);
    return fixture;
  }

  /** Lets the promises of the async handlers settle, then renders what they set. */
  async function flush(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  /** Tick of the zone so the signals set by an async handler reach the template. */
  async function settle(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) {
    fixture.detectChanges();
    await flush(fixture);
    await flush(fixture);
  }

  const q = (root: ParentNode, selector: string) =>
    root.querySelector(selector) as HTMLElement | null;
  const all = (root: ParentNode, selector: string) =>
    Array.from(root.querySelectorAll(selector)) as HTMLElement[];
  const text = (root: ParentNode) => (root as HTMLElement).textContent ?? '';
  /** Overlays (modals, drawers) are rendered in the body, not in the fixture. */
  const overlay = (selector: string) => document.body.querySelector(selector) as HTMLElement | null;
  const click = (element: HTMLElement | null) => element?.click();
  const call = <T>(fixture: { componentInstance: unknown }, name: string, ...args: unknown[]): T =>
    (fixture.componentInstance as Record<string, (...input: unknown[]) => T>)[name](...args);

  describe('four corner tire widget', () => {
    it('lists a live alert for every corner below the thresholds and colours its tire', async () => {
      const fixture = TestBed.createComponent(WtsTireWidgetComponent);
      fixture.componentRef.setInput('depths', { fl: 1.2, fr: 3.5, rl: 6, rr: null });
      fixture.componentRef.setInput('season', 'winter');
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '.tire-corner')).toHaveLength(4);
      expect(q(root, '[data-wheel="fl"]')?.dataset['severity']).toBe('danger');
      expect(q(root, '[data-wheel="fr"]')?.dataset['severity']).toBe('warning');
      expect(q(root, '[data-wheel="rl"]')?.dataset['severity']).toBeUndefined();
      expect(all(root, '.tire-alert')).toHaveLength(2);
      expect(text(q(root, '[data-test="tire-alerts"]')!)).toContain(
        'workshopTireShop.warning.tread.below_legal_minimum',
      );
      expect(text(q(root, '[data-test="tire-alerts"]')!)).toContain(
        'workshopTireShop.warning.tread.below_winter_recommended',
      );
    });

    it('does not warn about the winter recommendation on a summer set and uses the thresholds it is given', async () => {
      const fixture = TestBed.createComponent(WtsTireWidgetComponent);
      fixture.componentRef.setInput('depths', { fl: 3, fr: 2.5, rl: null, rr: null });
      fixture.componentRef.setInput('season', 'summer');
      fixture.componentRef.setInput('thresholds', {
        legal_minimum_mm: 2.8,
        winter_recommended_mm: 4,
      });
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '.tire-alert')).toHaveLength(1);
      expect(q(root, '[data-wheel="fr"]')?.dataset['severity']).toBe('danger');
    });

    it('writes the typed depth back to the model', async () => {
      const fixture = TestBed.createComponent(WtsTireWidgetComponent);
      await settle(fixture);

      call(fixture, 'set', 'rr', 1.1);
      await settle(fixture);

      expect(fixture.componentInstance.depths().rr).toBe(1.1);
      expect(q(fixture.nativeElement, '[data-wheel="rr"]')?.dataset['severity']).toBe('danger');
    });
  });

  describe('damage map', () => {
    it('drops a marker with the zone under the point and edits it', async () => {
      const fixture = TestBed.createComponent(WtsDamageMapComponent);
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      fixture.componentInstance.dropAt(50, 8);
      await settle(fixture);

      expect(fixture.componentInstance.marks()).toEqual([
        { zone: 'front', x: 50, y: 8, type: 'scratch', photo_urls: [] },
      ]);
      expect(q(root, '[data-test="marker-0"]')).not.toBeNull();
      expect(q(root, '[data-test="damage-editor"]')).not.toBeNull();
      expect(text(q(root, '[data-test="damage-summary"]')!)).toContain(
        'workshopTireShop.damage.front',
      );

      call(fixture, 'patch', { type: 'dent', zone: 'left' });
      expect(fixture.componentInstance.marks()[0]).toMatchObject({ type: 'dent', zone: 'left' });
    });

    it('keeps the photo links of a marker, only valid links and at most ten', async () => {
      const fixture = TestBed.createComponent(WtsDamageMapComponent);
      await settle(fixture);
      fixture.componentInstance.dropAt(10, 50);
      await settle(fixture);

      (fixture.componentInstance as unknown as { photo: { set(value: string): void } }).photo.set(
        'not a link',
      );
      call(fixture, 'addPhoto');
      expect(fixture.componentInstance.marks()[0].photo_urls).toEqual([]);

      (fixture.componentInstance as unknown as { photo: { set(value: string): void } }).photo.set(
        'https://photos.example.test/1.jpg',
      );
      call(fixture, 'addPhoto');
      expect(fixture.componentInstance.marks()[0].photo_urls).toEqual([
        'https://photos.example.test/1.jpg',
      ]);

      call(fixture, 'removePhoto', 0);
      expect(fixture.componentInstance.marks()[0].photo_urls).toEqual([]);
    });

    it('removes the selected marker and ignores clicks when it is read only', async () => {
      const fixture = TestBed.createComponent(WtsDamageMapComponent);
      fixture.componentRef.setInput('marks', [
        { zone: 'rear', x: 40, y: 90, type: 'crack', photo_urls: [] },
      ]);
      await settle(fixture);
      call(fixture, 'select', 0, new MouseEvent('click'));
      await settle(fixture);

      click(q(fixture.nativeElement, '[data-test="damage-remove"]'));
      await settle(fixture);
      expect(fixture.componentInstance.marks()).toEqual([]);

      fixture.componentRef.setInput('readonly', true);
      call(fixture, 'drop', new MouseEvent('click', { clientX: 10, clientY: 10 }));
      expect(fixture.componentInstance.marks()).toEqual([]);
    });
  });

  describe('deposit documents', () => {
    it('previews the four labels and downloads them as one .zpl file', async () => {
      const created = vi.fn(() => 'blob:zpl');
      Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() });
      const anchor = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      const fixture = TestBed.createComponent(WtsDepositDocumentsComponent);
      fixture.componentRef.setInput('labels', [label('AS'), label('AD'), label('PS'), label('PD')]);
      fixture.componentRef.setInput('receiptHtml', '<p>Receipt</p>');
      fixture.componentRef.setInput('depositCode', 'HG-2026-00001');
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-label]').map((card) => card.dataset['label'])).toEqual([
        'AS',
        'AD',
        'PS',
        'PD',
      ]);
      expect(text(q(root, '[data-label="PD"]')!)).toContain('HG-2026-00001');

      click(q(root, '[data-test="download-zpl"]'));

      expect(created).toHaveBeenCalledTimes(1);
      const blob = (created.mock.calls[0] as unknown as [Blob])[0];
      expect(blob.size).toBeGreaterThan(40);
      expect(blob.type).toContain('zpl');
      expect(anchor).toHaveBeenCalledTimes(1);
      anchor.mockRestore();
    });
  });

  describe('inspection badge', () => {
    it('shows the status, the days left and the rule of the country', async () => {
      const fixture = TestBed.createComponent(WtsInspectionBadgeComponent);
      const data = inspection();
      fixture.componentRef.setInput('dueDate', data.due_date);
      fixture.componentRef.setInput('status', data.status);
      fixture.componentRef.setInput('days', data.days_left);
      fixture.componentRef.setInput('ruleLabelKey', data.rule_label_key);
      fixture.componentRef.setInput('country', 'CH');
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(q(root, '[data-status="critical"]')).not.toBeNull();
      expect(text(root)).toContain('workshopTireShop.inspection.status.critical');
      expect(text(root)).toContain('workshopTireShop.vehicle.inspectionIn');
      expect(text(q(root, '[data-test="inspection-rule"]')!)).toContain(
        'workshopTireShop.rule.ch_mfk_5_3_2',
      );
    });

    it('computes the status from the date when the API sends none and handles a missing date', async () => {
      const fixture = TestBed.createComponent(WtsInspectionBadgeComponent);
      fixture.componentRef.setInput('dueDate', '2000-01-01');
      fixture.componentRef.setInput('ruleCode', 'it_revisione_4_2');
      await settle(fixture);

      expect(q(fixture.nativeElement, '[data-status="overdue"]')).not.toBeNull();
      expect(text(fixture.nativeElement)).toContain('workshopTireShop.vehicle.inspectionOverdue');

      fixture.componentRef.setInput('dueDate', null);
      await settle(fixture);
      expect(q(fixture.nativeElement, '[data-test="inspection-unknown"]')).not.toBeNull();
    });
  });

  describe('dashboard', () => {
    it('shows the counters with the alert tiles and provisions the workshop', async () => {
      const fixture = await render(WtsDashboardComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-test^="tile-"]')).toHaveLength(8);
      expect(q(root, '[data-test="tile-inspectionsOverdue"]')?.classList.contains('alert')).toBe(
        true,
      );
      expect(q(root, '[data-test="tile-vehicles"]')?.classList.contains('alert')).toBe(false);
      expect(text(q(root, '[data-test="last-run"]')!)).toContain(
        'workshopTireShop.dashboard.lastRun',
      );
      expect(all(root, '[data-test="shortcuts"] a')).toHaveLength(9);

      click(q(root, '[data-test="provision"]'));
      await settle(fixture);

      expect(api['provision']).toHaveBeenCalledTimes(1);
      expect(text(q(root, '[data-test="feedback"]')!)).toContain(
        'workshopTireShop.message.provisioned',
      );
    });
  });

  describe('vehicle registry and lookup', () => {
    it('lists the vehicles with the inspection countdown', async () => {
      const fixture = await render(WtsVehiclesComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-test="vehicles"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);
      expect(all(root, '[data-test="inspection-badge"]')).toHaveLength(1);
      expect(all(root, '[data-test="inspection-unknown"]')).toHaveLength(1);
    });

    it('looks a plate up, shows the demo-data note and creates the vehicle from the result', async () => {
      const fixture = await render(WtsVehiclesComponent);
      const root = fixture.nativeElement as HTMLElement;
      const input = q(root, '[data-test="lookup-input"]') as HTMLInputElement;

      input.value = 'zh 123456';
      input.dispatchEvent(new Event('input'));
      await settle(fixture);
      click(q(root, '[data-test="lookup-run"]'));
      await settle(fixture);

      expect(api['lookupVehicle']).toHaveBeenCalledWith({ query: 'zh 123456', refresh: false });
      expect(q(root, '[data-test="lookup-result"]')).not.toBeNull();
      expect(q(root, '[data-test="mock-note"]')).not.toBeNull();
      expect(q(root, '[data-test="from-cache"]')).not.toBeNull();
      expect(text(q(root, '[data-test="lookup-result"]')!)).toContain(
        'workshopTireShop.typeApproval.too_short',
      );

      click(q(root, '[data-test="create-from-lookup"]'));
      await settle(fixture);

      expect(api['createVehicle']).toHaveBeenCalledTimes(1);
      expect(
        (api['createVehicle'].mock.calls[0][0] as { license_plate: string }).license_plate,
      ).toBe('ZH123456');
    });

    it('points to the existing vehicle instead of creating a duplicate and reports an unknown key', async () => {
      api['lookupVehicle'].mockReturnValueOnce(
        of(wrap({ ...lookupResult(), existing_vehicle_id: 'v-9' })),
      );
      const fixture = await render(WtsVehiclesComponent);
      const root = fixture.nativeElement as HTMLElement;
      (fixture.componentInstance as unknown as { query: { set(value: string): void } }).query.set(
        'ZH1',
      );
      await call<Promise<void>>(fixture, 'lookup');
      await settle(fixture);

      expect(q(root, '[data-test="already-registered"]')).not.toBeNull();
      expect(q(root, '[data-test="create-from-lookup"]')).toBeNull();

      api['lookupVehicle'].mockReturnValueOnce(
        of(
          wrap({
            found: false,
            key: { type: 'plate', value: 'X' },
            from_cache: false,
            source: null,
            vehicle: null,
            existing_vehicle_id: null,
            type_approval: null,
          }),
        ),
      );
      await call<Promise<void>>(fixture, 'lookup');
      await settle(fixture);

      expect(q(root, '[data-test="lookup-empty"]')).not.toBeNull();
    });

    it('creates a vehicle by hand with the plate normalised and refuses a taken plate', async () => {
      const fixture = await render(WtsVehiclesComponent);
      call(fixture, 'openForm', {
        plate: 'zh 55',
        vin: '',
        typeApproval: '',
        country: 'IT',
        vehicleClass: 'passenger',
        make: 'Fiat',
        model: 'Panda',
        version: '',
        engineCode: '',
        fuel: '',
        power: null,
        firstRegistration: null,
        mileage: 1000,
        tireSizes: ['185/65 R15'],
        customerId: null,
      });
      await settle(fixture);

      api['createVehicle'].mockReturnValueOnce(problem('plate_taken', 'Plate ZH55 taken', 422));
      await call<Promise<void>>(fixture, 'save');
      await settle(fixture);
      expect(overlay('[data-test="feedback"]')?.textContent).toContain('Plate ZH55 taken');

      await call<Promise<void>>(fixture, 'save');
      expect(api['createVehicle'].mock.calls[1][0]).toMatchObject({
        license_plate: 'ZH55',
        country_code: 'IT',
        make: 'Fiat',
        current_mileage_km: 1000,
        approved_tire_sizes: ['185/65 R15'],
      });
    });
  });

  describe('vehicle 360', () => {
    it('shows the specs, the countdown, the stored sets and the service book timeline', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: 'v-1' });
      const fixture = await render(WtsVehicleDetailComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(api['getVehicleOverview']).toHaveBeenCalledWith('v-1');
      expect(text(q(root, '[data-test="specs"]')!)).toContain('VW');
      expect(q(root, '[data-status="critical"]')).not.toBeNull();
      expect(all(root, '[data-test^="deposit-HG"]')).toHaveLength(1);
      expect(all(root, '[data-test^="order-WO"]')).toHaveLength(1);
      expect(all(root, '[data-test^="entry-"]')).toHaveLength(2);
      expect(text(q(root, '[data-test="entry-e-1"]')!)).toContain('L-778');
      expect(text(q(root, '[data-test="entry-e-1"]')!)).toContain('Brake fluid');
    });

    it('saves a new service book entry from the modal', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: 'v-1' });
      const fixture = await render(WtsVehicleDetailComponent);
      click(q(fixture.nativeElement, '[data-test="new-entry"]'));
      await settle(fixture);

      call(fixture, 'patch', { type: 'tire_change', mileage: 61000, notes: ' wheels ' });
      call(fixture, 'addPart');
      call(fixture, 'patchPart', 0, { description: 'Valve', quantity: 4 });
      call(fixture, 'addLot');
      call(fixture, 'patchLot', 0, { description: 'Tires', batch_lot: 'DOT2321' });
      call(fixture, 'addDeadline');
      call(fixture, 'patchDeadline', 0, { label: 'Next change', dueMileage: 70000 });
      call(fixture, 'addPart');
      await call<Promise<void>>(fixture, 'saveEntry');

      const payload = api['addServiceEntry'].mock.calls[0];
      expect(payload[0]).toBe('v-1');
      expect(payload[1]).toMatchObject({
        entry_type: 'tire_change',
        mileage_km: 61000,
        technician_notes: 'wheels',
        parts: [{ description: 'Valve', quantity: 4 }],
        batch_lots: [{ description: 'Tires', batch_lot: 'DOT2321' }],
        next_deadlines: [{ label: 'Next change', due_mileage_km: 70000 }],
      });
      expect(api['getVehicleOverview']).toHaveBeenCalledTimes(2);
    });
  });

  describe('tire hotel', () => {
    it('lists the sets and enables the actions of the allowed transitions only', async () => {
      const fixture = await render(WtsTireHotelComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-test="deposits"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);
      expect(q(root, '[data-test="picking-HG-2026-00001"]')).not.toBeNull();
      expect(q(root, '[data-test="prepare-HG-2026-00001"]')).toBeNull();
      expect(q(root, '[data-test="dispose-HG-2026-00001"]')).not.toBeNull();
      expect(q(root, '[data-test="prepare-HG-2026-00002"]')).not.toBeNull();
      expect(q(root, '[data-test="return-HG-2026-00002"]')).not.toBeNull();
      expect(q(root, '[data-test="picking-HG-2026-00002"]')).toBeNull();
    });

    it('requests the picking and prepares a set', async () => {
      const fixture = await render(WtsTireHotelComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="picking-HG-2026-00001"]'));
      await settle(fixture);
      expect(api['requestPicking']).toHaveBeenCalledWith('1', {});
      expect(text(q(root, '[data-test="feedback"]')!)).toContain(
        'workshopTireShop.message.picking_requested',
      );

      click(q(root, '[data-test="prepare-HG-2026-00002"]'));
      await settle(fixture);
      expect(api['prepareDeposit']).toHaveBeenCalledWith('2');
    });

    it('colours the tread of each corner from the thresholds of the dictionary', async () => {
      const fixture = await render(WtsTireHotelComponent);
      const row = q(fixture.nativeElement, '[data-test="deposit-HG-2026-00001"]')!;
      const tags = all(row, '[data-wheel]');

      // 6.0 and 5.5 are fine, 3.5 is below the winter recommendation, 1.2 below the legal minimum.
      expect(tags.map((tag) => text(tag).trim())).toEqual(['6.0', '5.5', '3.5', '1.2']);
      expect(tags.map((tag) => tag.dataset['severity'])).toEqual([
        undefined,
        undefined,
        'warning',
        'danger',
      ]);
    });

    it('checks a set in with the four depths and opens the labels and the receipt', async () => {
      const fixture = await render(WtsTireHotelComponent);
      call(fixture, 'openCheckIn', 'v-1');
      await settle(fixture);
      expect(api['getWarehouseMap']).toHaveBeenCalledTimes(1);

      call(fixture, 'patch', {
        size: '205/55 R16',
        season: 'winter',
        depths: { fl: 6, fr: 6, rl: 3, rr: 1.2 },
        withRims: true,
        rimType: 'steel',
        binId: null,
      });
      await call<Promise<void>>(fixture, 'checkIn');
      await settle(fixture);

      expect(api['checkIn'].mock.calls[0][0]).toMatchObject({
        vehicle_id: 'v-1',
        season_type: 'winter',
        tire_size: '205/55 R16',
        tread_depth_fl_mm: 6,
        tread_depth_rr_mm: 1.2,
        with_rims: true,
        rim_type: 'steel',
        warehouse_location_bin_id: null,
      });
      expect(overlay('[data-test="checked-in"]')).not.toBeNull();
      expect(overlay('[data-test="checkin-warning"]')).not.toBeNull();
      expect(document.body.querySelectorAll('[data-label]')).toHaveLength(4);
    });

    it('needs a vehicle and a size and shows the refusal of the API in the drawer', async () => {
      const fixture = await render(WtsTireHotelComponent);
      call(fixture, 'openCheckIn', null);
      await settle(fixture);

      await call<Promise<void>>(fixture, 'checkIn');
      expect(api['checkIn']).not.toHaveBeenCalled();

      call(fixture, 'patch', { vehicleId: 'v-1', size: '205/55 R16' });
      api['checkIn'].mockReturnValueOnce(problem('bin_full', 'The bin is full'));
      await call<Promise<void>>(fixture, 'checkIn');
      await settle(fixture);

      expect(overlay('[data-test="feedback"]')?.textContent).toContain('The bin is full');
    });

    it('opens the check-in drawer for the vehicle of the link', async () => {
      route.snapshot.queryParamMap = convertToParamMap({ checkIn: 'v-7' });
      const fixture = await render(WtsTireHotelComponent);

      expect(
        (fixture.componentInstance as unknown as { form(): { vehicleId: string } | null }).form()
          ?.vehicleId,
      ).toBe('v-7');
    });
  });

  describe('warehouse map', () => {
    it('draws the bins with their state and the totals', async () => {
      const fixture = await render(WtsWarehouseMapComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '.bin').map((bin) => bin.dataset['state'])).toEqual([
        'free',
        'partial',
        'full',
        'locked',
      ]);
      expect(all(root, '.shelf')).toHaveLength(2);
      expect(q(root, '[data-test="utilisation"]')).not.toBeNull();
      expect(q(root, '[data-test="unassigned"]')).not.toBeNull();
      expect(all(root, '[data-test="map-legend"] .legend-item')).toHaveLength(4);
    });

    it('highlights the bins that match a filter and shows the sets of a bin', async () => {
      const fixture = await render(WtsWarehouseMapComponent);
      const root = fixture.nativeElement as HTMLElement;
      (fixture.componentInstance as unknown as { search: { set(value: string): void } }).search.set(
        'zh10000',
      );

      await call<Promise<void>>(fixture, 'apply');
      await settle(fixture);

      expect(api['getWarehouseMap']).toHaveBeenLastCalledWith({
        q: 'zh10000',
        season_type: undefined,
        customer_id: undefined,
      });
      expect(q(root, '[data-test="map-matches"]')).not.toBeNull();
      expect(all(root, '.bin.match').length).toBeGreaterThan(0);
      expect(all(root, '.bin.dim').length).toBeGreaterThan(0);

      click(q(root, '[data-bin="A-2"]'));
      await settle(fixture);

      expect(text(q(root, '[data-test="bin-detail"]')!)).toContain('HG-2026-00001');
    });
  });

  describe('picking queue', () => {
    it('shows how soon or late each appointment is and marks a set prepared', async () => {
      const fixture = await render(WtsPickingComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-test="picking"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);
      expect(
        q(root, '[data-test="pick-HG-2026-00001"] [data-test="timing-upcoming"]'),
      ).not.toBeNull();
      expect(q(root, '[data-test="pick-HG-2026-00002"] [data-test="timing-late"]')).not.toBeNull();
      expect(q(root, '[data-test="prepare-HG-2026-00001"]')).not.toBeNull();
      expect(q(root, '[data-test="checkout-HG-2026-00002"]')).not.toBeNull();

      click(q(root, '[data-test="prepare-HG-2026-00001"]'));
      await settle(fixture);

      expect(api['prepareDeposit']).toHaveBeenCalledWith('1');
      expect(api['getPickingQueue']).toHaveBeenCalledTimes(2);
    });

    it('says when there is nothing to pick', async () => {
      api['getPickingQueue'].mockReturnValue(of(wrap([])));
      const fixture = await render(WtsPickingComponent);

      expect(q(fixture.nativeElement, '[data-test="picking-empty"]')).not.toBeNull();
    });
  });

  describe('bay planner', () => {
    it('draws a lane per bay with the bookings and the tire readiness of each', async () => {
      // The planner shows the current day while the fixture bookings are dated: pin the clock to that day.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-02T08:00:00'));
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const fixture = await render(WtsPlannerComponent);
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '.lane')).toHaveLength(2);
      expect(all(root, '[data-test^="booking-WO"]')).toHaveLength(2);
      expect(q(root, '[data-test="booking-WO-1"] [data-ready="ready"]')).not.toBeNull();
      expect(q(root, '[data-test="booking-WO-2"] [data-ready="waiting"]')).not.toBeNull();
      expect(all(root, '[data-test="unscheduled"] a')).toHaveLength(1);
      expect(api['getPlanner']).toHaveBeenCalledTimes(1);
    });

    it('switches to the week grid and moves the window', async () => {
      const fixture = await render(WtsPlannerComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="view-week"]'));
      await settle(fixture);
      expect(q(root, '[data-test="week-grid"]')).not.toBeNull();
      const week = api['getPlanner'].mock.calls.at(-1)?.[0] as { from: string; to: string };
      expect(
        (new Date(week.to).getTime() - new Date(week.from).getTime()) / 86_400_000,
      ).toBeCloseTo(7, 0);

      click(q(root, '[data-test="next"]'));
      await settle(fixture);
      expect(api['getPlanner']).toHaveBeenCalledTimes(3);
    });

    it('creates a booking from a click on a free spot', async () => {
      const fixture = await render(WtsPlannerComponent);
      const bay = planner().bays[0];
      call(fixture, 'openCreate', bay, new Date(2026, 2, 2, 14, 0));
      call(fixture, 'patch', { vehicleId: 'v-1' });
      await settle(fixture);

      await call<Promise<void>>(fixture, 'save');

      expect(api['createWorkOrder'].mock.calls[0][0]).toMatchObject({
        vehicle_id: 'v-1',
        bay_id: 'tire',
        service_kind: 'tire_change',
      });
      expect(
        (api['createWorkOrder'].mock.calls[0][0] as { scheduled_end: string }).scheduled_end,
      ).toBeDefined();
    });

    it('surfaces the overlap of a bay inside the booking form', async () => {
      const fixture = await render(WtsPlannerComponent);
      call(fixture, 'openCreate', planner().bays[0], new Date(2026, 2, 2, 9, 0));
      call(fixture, 'patch', { vehicleId: 'v-1' });
      api['createWorkOrder'].mockReturnValueOnce(problem('bay_overlap', 'Bay TIRE is taken'));
      await call<Promise<void>>(fixture, 'save');
      await settle(fixture);

      expect(overlay('[data-test="conflict"]')).not.toBeNull();
      expect(overlay('[data-test="feedback"]')?.textContent).toContain('Bay TIRE is taken');
    });

    it('moves a booking by a drag onto another lane and keeps its duration', async () => {
      const fixture = await render(WtsPlannerComponent);
      const planned = planner();
      const booking = planned.bays[0].bookings[0];
      const state = fixture.componentInstance as unknown as { drag: { set(value: unknown): void } };
      state.drag.set({
        booking,
        startX: 100,
        startY: 80,
        laneRect: { left: 0, width: 1000 },
        gridTop: 50,
      });

      // 100 px of 1000 px is 10 percent of the day: one hour. The pointer ends on the second lane (y 50 + 56 + 10).
      await call<Promise<void>>(fixture, 'dragEnd', { clientX: 200, clientY: 116 });

      const [id, payload] = api['updateWorkOrder'].mock.calls[0] as [
        string,
        { bay_id: string; scheduled_start: string; scheduled_end: string },
      ];
      expect(id).toBe('1');
      expect(payload.bay_id).toBe('mech');
      expect(
        (new Date(payload.scheduled_end).getTime() - new Date(payload.scheduled_start).getTime()) /
          3_600_000,
      ).toBe(1);
      expect(
        new Date(payload.scheduled_start).getTime() - new Date(booking.scheduled_start!).getTime(),
      ).toBe(3_600_000);
    });

    it('treats a tiny movement as a click that opens the booking', async () => {
      const fixture = await render(WtsPlannerComponent);
      const booking = planner().bays[0].bookings[0];
      (fixture.componentInstance as unknown as { drag: { set(value: unknown): void } }).drag.set({
        booking,
        startX: 100,
        startY: 80,
        laneRect: { left: 0, width: 1000 },
        gridTop: 50,
      });

      await call<Promise<void>>(fixture, 'dragEnd', { clientX: 101, clientY: 80 });
      await settle(fixture);

      expect(api['updateWorkOrder']).not.toHaveBeenCalled();
      expect(
        (fixture.componentInstance as unknown as { form(): { id: string } | null }).form()?.id,
      ).toBe('1');
    });

    it('adds a bay and refuses a code that is taken', async () => {
      const fixture = await render(WtsPlannerComponent);
      call(fixture, 'openBay', null);
      call(fixture, 'patchBay', {
        code: 'ALIGN',
        name: 'Alignment',
        type: 'alignment',
        capacity: 2,
        color: '#112233',
      });

      api['createBay'].mockReturnValueOnce(problem('bay_code_taken', 'Code ALIGN taken', 422));
      await call<Promise<void>>(fixture, 'saveBay');
      await settle(fixture);
      expect(overlay('[data-test="feedback"]')?.textContent).toContain('Code ALIGN taken');

      await call<Promise<void>>(fixture, 'saveBay');
      expect(api['createBay'].mock.calls[1][0]).toEqual({
        code: 'ALIGN',
        name: 'Alignment',
        bay_type: 'alignment',
        capacity: 2,
        color: '#112233',
        is_active: true,
      });
    });
  });

  describe('work orders', () => {
    it('lists the orders and filters them by status', async () => {
      const fixture = await render(WtsWorkOrdersComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(all(root, '[data-test="orders"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);

      (fixture.componentInstance as unknown as { status: { set(value: string): void } }).status.set(
        'completed',
      );
      await call<Promise<void>>(fixture, 'reload');
      expect(api['listWorkOrders'].mock.calls.at(-1)?.[0]).toMatchObject({
        status: 'completed',
        page: 1,
      });
    });

    it('opens an order with its intake, lines, readiness and the transitions of the machine', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '1' });
      const fixture = await render(WtsWorkOrderComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(text(q(root, '[data-test="order-status"]')!)).toContain(
        'workshopTireShop.enum.WORK_ORDER_STATUS.booked',
      );
      expect(all(root, '[data-test^="to-"]').map((button) => button.dataset['test'])).toEqual([
        'to-checked_in',
        'to-draft',
        'to-cancelled',
      ]);
      expect(all(root, '[data-test^="labor-"]')).toHaveLength(1);
      expect(
        all(root, '[data-test^="part-"]').filter((item) => item.classList.contains('line-card')),
      ).toHaveLength(1);
      expect(text(q(root, '[data-test="readiness-tag"]')!)).toContain(
        'workshopTireShop.enum.DEPOSIT_STATUS',
      );
      expect(q(root, '[data-test="damage-map"]')).not.toBeNull();
      expect(q(root, '[data-test="invoice"]')).toBeNull();
      expect(api['listDeposits']).toHaveBeenCalledWith({ vehicle_id: 'v-1', active: true });
    });

    it('never offers the invoiced status as a plain transition', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '2' });
      api['getWorkOrder'].mockReturnValue(
        of(wrap(workOrder('2', { status: 'completed', allowed_transitions: ['invoiced'] }))),
      );
      const fixture = await render(WtsWorkOrderComponent);

      expect(all(fixture.nativeElement, '[data-test^="to-"]')).toHaveLength(0);
      expect(q(fixture.nativeElement, '[data-test="invoice"]')).not.toBeNull();
    });

    it('moves the order along the status machine and shows the warning of the API', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '1' });
      api['transitionWorkOrder'].mockReturnValueOnce(
        of(
          wrap({
            order: workOrder('1', { status: 'checked_in', allowed_transitions: ['in_progress'] }),
            warnings: [{ code: 'tire_readiness.not_prepared', message: 'Tires not prepared' }],
          }),
        ),
      );
      const fixture = await render(WtsWorkOrderComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="to-checked_in"]'));
      await settle(fixture);

      expect(api['transitionWorkOrder']).toHaveBeenCalledWith('1', 'checked_in');
      expect(text(q(root, '[data-test="order-status"]')!)).toContain('checked_in');
      expect(text(q(root, '[data-test="order-warning"]')!)).toContain('Tires not prepared');
    });

    it('tracks the time of the technician with a start and a stop', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '1' });
      const fixture = await render(WtsWorkOrderComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="timer-start"]'));
      await settle(fixture);
      expect(q(root, '[data-test="timer-stop"]')).not.toBeNull();
      expect(q(root, '[data-test="timer-start"]')).toBeNull();

      click(q(root, '[data-test="timer-stop"]'));
      await settle(fixture);
      expect(q(root, '[data-test="timer-start"]')).not.toBeNull();

      const form = (
        fixture.componentInstance as unknown as {
          form(): { logs: { technician_user_id: string; ended_at: string | null }[] };
        }
      ).form()!;
      expect(form.logs).toHaveLength(1);
      expect(form.logs[0].technician_user_id).toBe('u-1');
      expect(form.logs[0].ended_at).not.toBeNull();
    });

    it('needs the weight and the category of a tire line before it saves', async () => {
      route.snapshot.paramMap = convertToParamMap({});
      route.snapshot.queryParamMap = convertToParamMap({ vehicle: 'v-1' });
      const fixture = await render(WtsWorkOrderComponent);

      call(fixture, 'addPart');
      call(fixture, 'patchPart', 0, {
        description: 'Winter tire',
        is_tire: true,
        tire_category: 'passenger',
        quantity: 4,
        unit_price: 100,
      });
      expect((fixture.componentInstance as unknown as { valid(): boolean }).valid()).toBe(false);

      call(fixture, 'patchPart', 0, { tire_weight_kg: 9, is_new_tire: true });
      expect((fixture.componentInstance as unknown as { valid(): boolean }).valid()).toBe(true);

      await call<Promise<void>>(fixture, 'save');
      const payload = api['createWorkOrder'].mock.calls[0][0] as {
        part_lines: { tire_weight_kg: number; tire_category: string; vat_rate: number }[];
        vehicle_id: string;
      };
      expect(payload.vehicle_id).toBe('v-1');
      expect(payload.part_lines[0]).toMatchObject({
        tire_weight_kg: 9,
        tire_category: 'passenger',
        vat_rate: 8.1,
      });
    });

    it('sends the intake, the damage markers and the courtesy car with the order', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '1' });
      const fixture = await render(WtsWorkOrderComponent);

      call(fixture, 'patch', {
        mileage: 55000,
        fuel: 75,
        courtesyId: 'v-2',
        damage: [
          {
            zone: 'rear',
            x: 40,
            y: 90,
            type: 'dent',
            photo_urls: ['https://p.example.test/1.jpg'],
          },
        ],
      });
      await call<Promise<void>>(fixture, 'save');

      expect(api['updateWorkOrder'].mock.calls[0][0]).toBe('1');
      expect(api['updateWorkOrder'].mock.calls[0][1]).toMatchObject({
        intake_mileage_km: 55000,
        fuel_level_percentage: 75,
        courtesy_car_vehicle_id: 'v-2',
        walkaround_damage: [
          {
            zone: 'rear',
            x: 40,
            y: 90,
            type: 'dent',
            photo_urls: ['https://p.example.test/1.jpg'],
          },
        ],
      });
    });

    it('shows a courtesy car refusal', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '1' });
      api['updateWorkOrder'].mockReturnValueOnce(
        problem('courtesy_car_unavailable', 'The car ZH2 is taken'),
      );
      const fixture = await render(WtsWorkOrderComponent);

      await call<Promise<void>>(fixture, 'save');
      await settle(fixture);

      expect(text(q(fixture.nativeElement, '[data-test="feedback"]')!)).toContain(
        'The car ZH2 is taken',
      );
    });

    it('previews the invoice with the statutory lines and converts it', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '2' });
      api['getWorkOrder'].mockReturnValue(
        of(wrap(workOrder('2', { status: 'completed', allowed_transitions: ['invoiced'] }))),
      );
      const fixture = await render(WtsWorkOrderComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="invoice-preview"]'));
      await settle(fixture);

      expect(api['previewInvoice']).toHaveBeenCalledWith('2', undefined);
      expect(q(root, '[data-regulatory="VRG"]')).not.toBeNull();
      expect(text(q(root, '[data-test="regulatory-note"]')!)).toContain(
        'workshopTireShop.invoice.vrgNote',
      );
      expect(text(q(root, '[data-test="invoice-totals"]')!)).toContain('575.09');

      click(q(root, '[data-test="invoice-create"]'));
      await settle(fixture);

      expect(api['createInvoice']).toHaveBeenCalledWith('2', undefined);
      expect(q(root, '[data-test="invoiced"]')).not.toBeNull();
    });

    it('shows the PFU note for an Italian invoice and the already invoiced notice', async () => {
      route.snapshot.paramMap = convertToParamMap({ id: '2' });
      api['getWorkOrder'].mockReturnValue(
        of(wrap(workOrder('2', { status: 'completed', allowed_transitions: ['invoiced'] }))),
      );
      const italian = invoiceResult({
        jurisdiction: 'IT',
        currency: 'EUR',
        already_invoiced: true,
      });
      italian.lines[2] = { ...italian.lines[2], code: 'PFU' };
      api['previewInvoice'].mockReturnValueOnce(of(wrap(italian)));
      const fixture = await render(WtsWorkOrderComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="invoice-preview"]'));
      await settle(fixture);

      expect(q(root, '[data-regulatory="PFU"]')).not.toBeNull();
      expect(text(q(root, '[data-test="regulatory-note"]')!)).toContain(
        'workshopTireShop.invoice.pfuNote',
      );
      expect(q(root, '[data-test="already-invoiced"]')).not.toBeNull();
    });
  });

  describe('campaigns', () => {
    it('loads the settings and saves them with the windows parsed', async () => {
      const fixture = await render(WtsCampaignsComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(q(root, '[data-test="settings"]')).not.toBeNull();
      call(fixture, 'patch', { inspectionWindows: ['15', '90', 'x'], summerFrom: '04-01' });
      await call<Promise<void>>(fixture, 'save');

      expect(api['saveCampaignSettings'].mock.calls[0][0]).toMatchObject({
        enabled: true,
        inspection_windows: [90, 15],
        season_switch: { summer_from: '04-01', winter_from: '10-01' },
        channels: ['email', 'sms'],
        template_codes: { inspection: 'wts_inspection', season: 'wts_season' },
      });
    });

    it('does not save a season switch that is not a month and day', async () => {
      const fixture = await render(WtsCampaignsComponent);
      call(fixture, 'patch', { winterFrom: '13-40' });
      await call<Promise<void>>(fixture, 'save');

      expect(api['saveCampaignSettings']).not.toHaveBeenCalled();
    });

    it('runs a dry run first and lists the customers who would be reminded', async () => {
      const fixture = await render(WtsCampaignsComponent);
      const root = fixture.nativeElement as HTMLElement;

      click(q(root, '[data-test="run"]'));
      await settle(fixture);

      expect(api['runCampaign']).toHaveBeenCalledWith({ dry_run: true });
      expect(q(root, '[data-test="run-summary"]')).not.toBeNull();
      expect(all(root, '[data-test="candidates"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(1);
    });

    it('opens the reminders of a run', async () => {
      const fixture = await render(WtsCampaignsComponent);
      const store = (
        fixture.componentInstance as unknown as {
          store: {
            openDispatches(id: string): Promise<void>;
            dispatches(): unknown[];
            openRun(): string | null;
          };
        }
      ).store;

      await store.openDispatches('r-1');

      expect(api['listCampaignDispatches']).toHaveBeenCalledWith('r-1');
      expect(store.openRun()).toBe('r-1');
      expect(store.dispatches()).toHaveLength(1);
    });
  });

  describe('booking widget', () => {
    it('prefills the plate of the link, finds the free times and books one with the token', async () => {
      route.snapshot.queryParamMap = convertToParamMap({ plate: 'ZH10000', token: 'tok-1' });
      const fixture = await render(WtsBookingComponent);
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect((q(root, '[data-test="b-plate"]') as HTMLInputElement).value).toBe('ZH10000');
      expect((q(root, '[data-test="b-plate"]') as HTMLInputElement).readOnly).toBe(true);

      click(q(root, '[data-test="b-search"]'));
      await settle(fixture);

      expect(api['getSlots'].mock.calls[0][0]).toMatchObject({
        bay_type: 'tire_change',
        plate: 'ZH10000',
        duration_minutes: 45,
      });
      expect(all(root, '[data-test="slots"] button')).toHaveLength(2);
      expect(q(root, '[data-test="slots-tire-ready"]')).not.toBeNull();

      click(all(root, '[data-test="slots"] button')[0]);
      await settle(fixture);
      click(q(root, '[data-test="b-confirm"]'));
      await settle(fixture);

      expect(api['book'].mock.calls[0][0]).toMatchObject({
        plate: 'ZH10000',
        link_token: 'tok-1',
        bay_type: 'tire_change',
        bay_id: 'bay-1',
        start: '2026-03-02T09:00:00+00:00',
      });
      expect(q(root, '[data-test="booked"]')).not.toBeNull();
      expect(q(root, '[data-test="result-tire-ready"]')).not.toBeNull();
    });

    it('says when a day has no free time', async () => {
      api['getSlots'].mockReturnValue(
        of(
          wrap({
            date: '2026-03-02',
            bay_type: 'mechanic',
            duration_minutes: 120,
            slots: [],
            tire_readiness: null,
          }),
        ),
      );
      route.snapshot.queryParamMap = convertToParamMap({ plate: 'ZH1' });
      const fixture = await render(WtsBookingComponent);

      click(q(fixture.nativeElement, '[data-test="b-search"]'));
      await settle(fixture);

      expect(q(fixture.nativeElement, '[data-test="no-slots"]')).not.toBeNull();
    });

    it('refuses a forged link and keeps the refusal on screen while the slots are read again', async () => {
      route.snapshot.queryParamMap = convertToParamMap({ plate: 'ZH10000', token: 'forged' });
      api['book'].mockReturnValueOnce(problem('booking_link_invalid', 'The link has expired', 403));
      const fixture = await render(WtsBookingComponent);
      const root = fixture.nativeElement as HTMLElement;
      click(q(root, '[data-test="b-search"]'));
      await settle(fixture);
      click(all(root, '[data-test="slots"] button')[0]);
      await settle(fixture);

      click(q(root, '[data-test="b-confirm"]'));
      await settle(fixture);

      expect(q(root, '[data-test="link-invalid"]')).not.toBeNull();
      expect(text(q(root, '[data-test="feedback"]')!)).toContain('The link has expired');
      expect(api['getSlots']).toHaveBeenCalledTimes(2);
      expect(q(root, '[data-test="booked"]')).toBeNull();
    });
  });

  describe('tariffs', () => {
    it('shows the storage tariffs, the PFU brackets and the vRG fees with the indicative flag and the note', async () => {
      const fixture = await render(WtsTariffsComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(q(root, '[data-test="indicative-note"]')).not.toBeNull();
      expect(all(root, '[data-test="storage-tariffs"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])')).toHaveLength(2);
      expect(text(q(root, '[data-test="pfu"]')!)).toContain('Reference note of the source');
      expect(text(q(root, '[data-test="pfu"]')!)).toContain('workshopTireShop.general.indicative');
      expect(text(q(root, '[data-test="vrg"]')!)).toContain('vRG reference');
    });

    it('does not let a reference tariff be edited and saves the tariffs of the tenant', async () => {
      const fixture = await render(WtsTariffsComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(q(root, '[data-test="edit-ST-1"]')).not.toBeNull();
      expect(q(root, '[data-test="edit-ST-2"]')).toBeNull();

      click(q(root, '[data-test="new-tariff"]'));
      call(fixture, 'patch', { code: 'ST-NEW', fee: 99, season: 'summer', currency: 'EUR' });
      await call<Promise<void>>(fixture, 'save');

      expect(api['createStorageTariff']).toHaveBeenCalledWith({
        code: 'ST-NEW',
        season: 'summer',
        fee_amount: 99,
        currency: 'EUR',
        per_months: 6,
        vat_rate_key: 'standard',
        is_active: true,
      });
    });
  });
});
