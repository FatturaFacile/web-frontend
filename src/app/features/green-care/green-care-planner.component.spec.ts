import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CrmApiService, GreenCareApiService, InventoryApiService, PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GreenCarePlannerComponent } from './green-care-planner.component';
import { isoDay, mondayOf } from './green-care.util';

const envelope = <T>(data: T) => of({ success: true, message: 'OK', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

// The board shows the week of today: the route is placed on its Monday, whatever day the test runs.
const monday = isoDay(mondayOf(new Date()));

const stop = {
  id: 'st1',
  route_schedule_id: 'r1',
  site_id: 's1',
  site_name: 'Park',
  site_address: 'Via Verde 1',
  contract_id: 'k1',
  stop_order: 1,
  planned_activities: ['mowing'],
  estimated_duration_minutes: 60,
  actual_checkin_at: '2026-03-02T08:00:00Z',
  actual_checkout_at: null,
  checkin_gps: { lat: 45.1, lng: 9.2, accuracy: 5 },
  checkout_gps: null,
  crew_hours_logged: { members: [{ member_id: 'm1', hours: 3 }] },
  machinery_hours_logged: [{ machine: 'lawnmowers', hours: 2 }],
  materials_and_plants_used: [{ product_id: 'p1', quantity: 4, warehouse_id: null }],
  before_photos: ['a.jpg'],
  after_photos: [],
  counts_toward_contract_passage: false,
  is_extra_passage: false,
  billing_status: 'included_in_contract',
  passage_number: 3,
  passage_included: 12,
};

const route = {
  id: 'r1',
  schedule_date: monday,
  crew_team_id: 'c1',
  crew_name: 'Team A',
  weather_alert_status: 'rain_warning',
  status: 'planned',
  route_optimization_metadata: { total_km: 12, estimated_duration_minutes: 90 },
  assigned_vehicle_plate: 'AB123CD',
  assigned_trailer_plate: null,
  equipment_list: { lawnmowers: 2, blowers: 0 },
  weather_forecast_summary: { precipitation_mm: 4, temp_min: null, temp_max: 18, wind_kmh: null },
  stops: [stop, { ...stop, id: 'st2', stop_order: 2, contract_id: null, passage_number: null }],
};

describe('GreenCarePlannerComponent', () => {
  const createApi = () => ({
    getReference: vi.fn(() =>
      envelope({ waste_codes: { IT: [{ code: '20 02 01' }], CH: [{ code: 'CH-1' }] } }),
    ),
    listCrews: vi.fn(() =>
      envelope([
        { id: 'c1', name: 'Team A', is_active: true, members: [{ id: 'm1', name: 'Ann' }] },
        { id: 'c2', name: 'Team B', is_active: false, members: [] },
      ]),
    ),
    listRoutes: vi.fn(() => envelope([route])),
    optimizeRoutes: vi.fn(() =>
      envelope({
        summary: { routes_created: 1, stops_created: 2 },
        unassigned: [{ contract_id: 'k2', site_name: 'Garden', reason: 'no_capacity' }],
      }),
    ),
    rescheduleForWeather: vi.fn(() =>
      envelope({ rescheduled_stops: 1, affected_routes: ['r1'], routes: [route] }),
    ),
    refreshWeather: vi.fn(() => envelope(route)),
    updateRoute: vi.fn(() => envelope(route)),
    deleteRoute: vi.fn(() => of(undefined)),
    logIntervention: vi.fn(() => envelope(stop)),
    uploadPhotos: vi.fn(() => envelope(stop)),
  });

  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<GreenCarePlannerComponent>;
  let component: GreenCarePlannerComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: GreenCareApiService, useValue: api },
        { provide: CrmApiService, useValue: { getContacts: () => envelope([]) } },
        {
          provide: InventoryApiService,
          useValue: { getProducts: () => envelope([]), getWarehouses: () => envelope([]) },
        },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
    fixture = TestBed.createComponent(GreenCarePlannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the week with its routes and the equipment of the chosen one', async () => {
    expect(component['days']().length).toBe(7);
    expect(component['routesOf'](monday).length).toBe(1);
    expect(component['wasteCodes']().length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Team A');

    component['selectedId'].set('r1');
    await settle(fixture);

    expect(component['selected']()?.id).toBe('r1');
    expect(component['equipmentOf'](route as never)).toEqual([{ type: 'lawnmowers', count: 2 }]);
    expect(component['equipmentOf']({ equipment_list: ['blowers'] } as never)).toEqual([
      { type: 'blowers', count: 1 },
    ]);
    expect(component['equipmentOf']({ equipment_list: null } as never)).toEqual([]);
  });

  it('moves between weeks and back to today', async () => {
    const start = component['weekStart']().getTime();

    await component['shiftWeek'](1);
    expect(component['weekStart']().getTime()).toBeGreaterThan(start);
    await component['goToday']();

    expect(isoDay(component['weekStart']())).toBe(monday);
    expect(api.listRoutes).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: monday, crew_team_id: null }),
    );
  });

  it('optimizes the week for the active crews and shows why a site was left out', async () => {
    component['openOptimize']();
    await settle(fixture);
    expect(component['optimizeCrews']).toEqual(['c1']);

    await component['runOptimize']();
    await settle(fixture);

    expect(api.optimizeRoutes).toHaveBeenCalledWith({
      week_start: monday,
      crew_team_ids: ['c1'],
      refresh_weather: true,
    });
    expect(message.success).toHaveBeenCalledTimes(1);

    api.optimizeRoutes.mockReturnValueOnce(refused());
    component['optimizeCrews'] = [];
    await component['runOptimize']();
    expect(component['optimizeError']()).not.toBeNull();
  });

  it('reschedules, refreshes the weather, reorders and removes a route', async () => {
    await component['reschedule']();
    await settle(fixture);
    await component['refreshWeather'](route as never);
    await component['move'](route as never, route.stops[0] as never, -1);
    expect(api.updateRoute).not.toHaveBeenCalled();
    await component['move'](route as never, route.stops[0] as never, 1);
    expect(api.updateRoute).toHaveBeenCalledWith('r1', { stop_order: ['st2', 'st1'] });

    api.rescheduleForWeather.mockReturnValueOnce(refused());
    api.refreshWeather.mockReturnValueOnce(refused());
    api.updateRoute.mockReturnValueOnce(refused());
    api.deleteRoute.mockReturnValueOnce(refused());
    await component['reschedule']();
    await component['refreshWeather'](route as never);
    await component['move'](route as never, route.stops[0] as never, 1);
    await component['removeRoute'](route as never);
    expect(message.error).toHaveBeenCalledTimes(4);

    await component['removeRoute'](route as never);
    expect(message.success).toHaveBeenCalledTimes(1);
    expect(component['selectedId']()).toBeNull();
  });

  it('prepares the diary of a stop from what was already logged', async () => {
    component['openIntervention'](route as never, stop as never);
    await settle(fixture);

    expect(component['form'].crew_hours).toEqual([{ member_id: 'm1', name: 'Ann', hours: 3 }]);
    expect(component['form'].counts_toward_contract_passage).toBe(true);
    expect(component['interventionValid']()).toBe(true);

    component['addMachine']();
    component['removeMachine'](1);
    component['addMaterial']();
    expect(component['interventionValid']()).toBe(false);
    component['removeMaterial'](1);
    component['form'].green_waste_weight_kg = 20;
    expect(component['interventionValid']()).toBe(false);
    component['form'].waste_code = '20 02 01';

    expect(component['payload']()).toEqual(
      expect.objectContaining({
        crew_hours: [{ member_id: 'm1', hours: 3 }],
        machinery_hours: [{ machine: 'lawnmowers', hours: 2 }],
        materials: [{ product_id: 'p1', quantity: 4, warehouse_id: null }],
        green_waste_weight_kg: 20,
        waste_code: '20 02 01',
      }),
    );

    await component['saveIntervention']();
    expect(api.logIntervention).toHaveBeenCalledWith('st1', expect.anything());
    expect(component['interventionStop']()).toBeNull();
  });

  it('keeps the diary open when the API refuses it', async () => {
    await component['saveIntervention']();
    expect(api.logIntervention).not.toHaveBeenCalled();

    component['openIntervention'](route as never, { ...stop, contract_id: null } as never);
    expect(component['form'].counts_toward_contract_passage).toBe(false);
    api.logIntervention.mockReturnValueOnce(refused());
    await component['saveIntervention']();

    expect(component['interventionStop']()).not.toBeNull();
    expect(component['interventionError']()).not.toBeNull();
  });

  it('uploads the photos of a stop', async () => {
    const input = { files: [new File(['x'], 'a.jpg')], value: 'a.jpg' };

    await component['photos'](stop as never, 'before', { target: input } as never);
    expect(api.uploadPhotos).toHaveBeenCalledWith('st1', 'before', input.files);
    expect(input.value).toBe('');

    api.uploadPhotos.mockReturnValueOnce(refused());
    await component['photos'](stop as never, 'after', { target: input } as never);
    expect(message.error).toHaveBeenCalledTimes(1);

    await component['photos'](stop as never, 'after', { target: { files: null } } as never);
    expect(api.uploadPhotos).toHaveBeenCalledTimes(2);
  });

  it('captures the position, or warns when it is not available', () => {
    component['openIntervention'](route as never, stop as never);
    const getCurrentPosition = vi
      .fn()
      .mockImplementationOnce((done: (position: unknown) => void) =>
        done({ coords: { latitude: 1, longitude: 2, accuracy: 3 } }),
      )
      .mockImplementationOnce((done: (position: unknown) => void) =>
        done({ coords: { latitude: 4, longitude: 5, accuracy: 6 } }),
      )
      .mockImplementationOnce((_done: unknown, failed: () => void) => failed());
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

    component['capture']('in');
    component['capture']('out');
    component['capture']('in');

    expect(component['form'].checkin_gps).toEqual({ lat: 1, lng: 2, accuracy: 3 });
    expect(component['form'].checkout_gps).toEqual({ lat: 4, lng: 5, accuracy: 6 });
    expect(message.warning).toHaveBeenCalledTimes(1);
  });
});
