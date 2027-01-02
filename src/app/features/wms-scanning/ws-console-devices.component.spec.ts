import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InventoryApiService, PermissionsService, WmsScanningApiService } from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WsConsoleDevicesComponent } from './ws-console-devices.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });
const page = <T>(data: T[]) =>
  of({
    success: true,
    message: '',
    data,
    meta: { current_page: 1, per_page: 100, total: data.length, last_page: 1 },
  });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const device = {
  id: 'd1',
  device_uid: 'UID-1',
  name: 'Dock scanner',
  vendor_driver: 'zebra_datawedge',
  model: 'TC52',
  os_version: null,
  app_version: null,
  warehouse_id: 'wh1',
  warehouse: { name: 'Main' },
  profile_id: 'p1',
  profile: { code: 'STD' },
  status: 'active',
  battery_level: 90,
  is_charging: true,
  last_heartbeat_at: '2026-01-01T00:00:00Z',
};

const profile = {
  id: 'p1',
  code: 'STD',
  name: 'Standard',
  vendor_driver: 'zebra_datawedge',
  description: null,
  config: { action: 'scan' },
  symbologies: ['ean13'],
  feedback_rules: { success: { beep: null, vibrate_ms: [50, 100], led: null, duration_ms: 200 } },
  wedge: { prefix: null, suffix: null, inter_char_ms: 30, min_length: 4 },
  conflict_policy: null,
  is_default: true,
  is_active: true,
  devices_count: 1,
};

const reference = {
  symbologies: [{ code: 'ean13', label: 'EAN-13' }],
  drivers: [{ driver: 'zebra_datawedge', defaults: { action: 'decode', category: null } }],
  default_symbologies: ['ean13'],
  feedback_defaults: {
    success: { beep: null, vibrate_ms: [40], led: null, duration_ms: 100 },
    warning: { beep: null, vibrate_ms: [], led: null, duration_ms: null },
    error: { beep: null, vibrate_ms: [200, 200], led: null, duration_ms: 400 },
  },
};

describe('WsConsoleDevicesComponent', () => {
  const createApi = () => ({
    getReference: vi.fn(() => envelope(reference)),
    listDevices: vi.fn(() => page([device])),
    listProfiles: vi.fn(() => page([profile])),
    registerDevice: vi.fn(() => envelope(device)),
    updateDevice: vi.fn(() => envelope(device)),
    getProvisioning: vi.fn(() =>
      envelope({
        driver: 'zebra_datawedge',
        format: 'json',
        filename: 'profile.json',
        checksum: 'c0ffee',
        payload: { action: 'scan' },
      }),
    ),
    downloadProvisioning: vi.fn(() => of(new Blob(['{}']))),
    createProfile: vi.fn(() => envelope(profile)),
    updateProfile: vi.fn(() => envelope(profile)),
  });

  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<WsConsoleDevicesComponent>;
  let component: WsConsoleDevicesComponent;

  beforeEach(async () => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WmsScanningApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: () => envelope([{ id: 'wh1', code: 'MAG', name: 'Main' }]) },
        },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
    fixture = TestBed.createComponent(WsConsoleDevicesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('lists the devices with their battery and heartbeat, and the profiles', () => {
    expect(fixture.nativeElement.textContent).toContain('UID-1');
    expect(fixture.nativeElement.textContent).toContain('Standard');
    expect([90, 70, 40, 20, 5].map((level) => component['batteryIcon'](level))).toEqual([
      'fa-solid fa-battery-full',
      'fa-solid fa-battery-three-quarters',
      'fa-solid fa-battery-half',
      'fa-solid fa-battery-quarter',
      'fa-solid fa-battery-empty',
    ]);
    expect(component['ageOf'](device as never)).not.toBeNull();
    expect(component['ageOf']({ ...device, last_heartbeat_at: null } as never)).toBeNull();
    expect(component['driverIcon']('zebra_datawedge')).toBeTruthy();
    expect(component['symbologies']().length).toBe(1);
    expect(component['profilesFor']('zebra_datawedge').length).toBe(1);
    expect(component['placeholder']('zebra_datawedge', { name: 'action' } as never)).toBe('decode');
    expect(component['placeholder']('zebra_datawedge', { name: 'category' } as never)).toBe('');
  });

  it('registers a new device with its identifier', async () => {
    component['newDevice']();
    await settle(fixture);
    component['deviceForm'].update((form) => ({ ...form!, device_uid: ' UID-2 ' }));
    await component['saveDevice']();

    expect(api.registerDevice).toHaveBeenCalledWith(
      expect.objectContaining({ device_uid: 'UID-2', name: null, model: null }),
    );
    expect(component['deviceForm']()).toBeNull();
    await component['saveDevice']();
    expect(api.registerDevice).toHaveBeenCalledTimes(1);
  });

  it('updates a device with its status and keeps a refused form', async () => {
    component['editDevice'](device as never);
    await settle(fixture);
    await component['saveDevice']();
    expect(api.updateDevice).toHaveBeenCalledWith(
      'd1',
      expect.objectContaining({ status: 'active', model: 'TC52', os_version: null }),
    );

    component['editDevice'](device as never);
    api.updateDevice.mockReturnValueOnce(refused());
    await component['saveDevice']();
    expect(component['deviceForm']()).not.toBeNull();
  });

  it('shows, copies and downloads the provisioning payload', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await component['showProvisioning'](device as never);
    await settle(fixture);
    expect(component['provisioningText']()).toContain('"action": "scan"');

    await component['copyProvisioning']();
    await component['copyProvisioning']();
    await component['downloadProvisioning']();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(click).toHaveBeenCalledTimes(1);

    component['closeProvisioning']();
    await component['downloadProvisioning']();
    expect(api.downloadProvisioning).toHaveBeenCalledTimes(1);
    expect(component['provisioningText']()).toBe('');
  });

  it('proposes the defaults of the driver and creates a profile', async () => {
    component['applyDefaults']();
    component['newProfile']();
    component['applyDefaults']();
    await settle(fixture);

    const form = component['profileEditor']()!;
    expect(form.symbologies).toEqual(['ean13']);
    expect(form.feedback.error.vibrate).toBe('200, 200');
    component['profileEditor'].set({ ...form, code: ' NEW ', name: ' New ' });
    await component['saveProfile']();

    expect(api.createProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'NEW',
        name: 'New',
        description: null,
        config: { action: 'decode' },
        wedge: { prefix: null, suffix: null, inter_char_ms: null, min_length: null },
      }),
    );
    expect(component['profileEditor']()).toBeNull();
    await component['saveProfile']();
    expect(api.createProfile).toHaveBeenCalledTimes(1);
  });

  it('edits a profile and keeps a refused form', async () => {
    component['editProfile'](profile as never);
    await settle(fixture);
    expect(component['fieldsOf']('zebra_datawedge').length).toBeGreaterThan(0);
    await component['saveProfile']();
    expect(api.updateProfile).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({
        wedge: { prefix: null, suffix: null, inter_char_ms: 30, min_length: 4 },
      }),
    );

    component['editProfile'](profile as never);
    api.updateProfile.mockReturnValueOnce(refused());
    await component['saveProfile']();
    expect(component['profileEditor']()).not.toBeNull();
  });
});
