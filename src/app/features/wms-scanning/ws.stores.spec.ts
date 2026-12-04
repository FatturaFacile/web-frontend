import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InventoryApiService,
  WmsScanningApiService,
  WsDevice,
  WsFeedback,
  WsProfile,
  WsResolveResult,
} from '@core';
import { MemoryStorage } from '../../../testing/memory-storage';
import { WsConsoleStore, WsTerminalStore } from './ws.stores';
import { WS_STORAGE } from './ws.storage';
import { TERMINAL_SETTINGS_KEY } from './ws.util';

const meta = { current_page: 1, last_page: 1, per_page: 25, total: 1 };

const device = (overrides: Partial<WsDevice> = {}): WsDevice =>
  ({
    id: 'd-1',
    device_uid: 'zebra-01',
    name: 'Dock 1',
    vendor_driver: 'zebra_datawedge',
    status: 'active',
    ...overrides,
  }) as WsDevice;

const profile = (overrides: Partial<WsProfile> = {}): WsProfile =>
  ({
    id: 'p-1',
    code: 'ZEBRA',
    name: 'Zebra',
    vendor_driver: 'zebra_datawedge',
    ...overrides,
  }) as WsProfile;

const feedback = (overrides: Partial<WsFeedback> = {}): WsFeedback => ({
  feedback_signal: 'error',
  haptic_pattern: [400],
  audio_cue: 'buzz_low',
  error_code: 'wrong_bin',
  code: 'wrong_bin',
  message: 'Wrong bin A-03',
  next_expected_scan: 'bin',
  details: {},
  ...overrides,
});

describe('scanning stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let storage: MemoryStorage;

  beforeEach(() => {
    vi.stubGlobal('crypto', { randomUUID: () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' });
    storage = new MemoryStorage();
    api = {};
    for (const method of [
      'registerDevice',
      'heartbeat',
      'listEvents',
      'getOverview',
      'listDevices',
      'listProfiles',
      'listConflicts',
      'listSyncLogs',
      'updateDevice',
      'deleteDevice',
      'createProfile',
      'updateProfile',
      'deleteProfile',
      'resolveConflict',
      'getSyncSettings',
      'updateSyncSettings',
      'resolve',
      'getProvisioning',
      'downloadProvisioning',
      'getReference',
    ]) {
      api[method] = vi.fn();
    }
    TestBed.configureTestingModule({
      providers: [
        { provide: WS_STORAGE, useValue: storage },
        { provide: WmsScanningApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: {
            getWarehouses: () => of({ data: [{ id: 'w-1', code: 'WH', name: 'Main' }] }),
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('terminal', () => {
    it('starts with a generated device id and remembers the choices of the operator', () => {
      const store = TestBed.inject(WsTerminalStore);
      expect(store.deviceUid()).toBe('web-aaaaaaaabbbb');
      expect(store.workflow()).toBe('lookup');

      store.setWorkflow('picking');
      store.setWarehouse('w-1');

      const saved = JSON.parse(storage.getItem(TERMINAL_SETTINGS_KEY) ?? '{}');
      expect(saved).toMatchObject({
        deviceUid: 'web-aaaaaaaabbbb',
        workflow: 'picking',
        warehouseId: 'w-1',
      });
    });

    it('loads the warehouses once and names the working one', async () => {
      const store = TestBed.inject(WsTerminalStore);

      await store.loadWarehouses();
      await store.loadWarehouses();
      store.setWarehouse('w-1');

      expect(store.warehouses()).toEqual([{ id: 'w-1', label: 'WH · Main' }]);
      expect(store.warehouseLabel()).toBe('WH · Main');
    });

    it('shows a feedback directive on the banner and clears it', () => {
      const store = TestBed.inject(WsTerminalStore);

      store.showFeedback(feedback());
      expect(store.banner()).toMatchObject({
        signal: 'error',
        text: 'Wrong bin A-03',
        next: 'bin',
      });

      store.showMessage('warning', 'WMSSCAN.UI.term.offlineUnverified');
      expect(store.banner()).toMatchObject({
        signal: 'warning',
        key: 'WMSSCAN.UI.term.offlineUnverified',
      });

      store.clearBanner();
      expect(store.banner()).toBeNull();
    });

    it('registers the terminal in the device registry and keeps its id', async () => {
      api['registerDevice'].mockReturnValue(of({ data: device({ id: 'd-9' }) }));
      const store = TestBed.inject(WsTerminalStore);

      expect(await store.registerDevice('  Dock 1 ', 'keyboard_wedge')).toBe(true);

      expect(api['registerDevice']).toHaveBeenCalledWith({
        device_uid: 'web-aaaaaaaabbbb',
        name: 'Dock 1',
        vendor_driver: 'keyboard_wedge',
        warehouse_id: null,
      });
      expect(store.registeredDeviceId()).toBe('d-9');
      expect(store.isRegistered()).toBe(true);
      expect(JSON.parse(storage.getItem(TERMINAL_SETTINGS_KEY) ?? '{}').registeredDeviceId).toBe(
        'd-9',
      );
    });

    it('shows the refusal of the registry on the banner', async () => {
      api['registerDevice'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Not allowed' } })),
      );
      const store = TestBed.inject(WsTerminalStore);

      expect(await store.registerDevice('', 'keyboard_wedge')).toBe(false);
      expect(store.banner()).toMatchObject({ signal: 'error', text: 'Not allowed' });
      expect(store.registering()).toBe(false);
    });

    it('sends heartbeats only once registered and never fails on a lost one', async () => {
      api['heartbeat'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      const store = TestBed.inject(WsTerminalStore);

      await store.sendHeartbeat({ battery_level: 80 });
      expect(api['heartbeat']).not.toHaveBeenCalled();

      api['registerDevice'].mockReturnValue(of({ data: device({ id: 'd-9' }) }));
      await store.registerDevice('', 'keyboard_wedge');
      await expect(store.sendHeartbeat({ battery_level: 80 })).resolves.toBeUndefined();
      expect(api['heartbeat']).toHaveBeenCalledWith('d-9', { battery_level: 80 });
    });

    it('takes a new device id and forgets the registration', async () => {
      api['registerDevice'].mockReturnValue(of({ data: device({ id: 'd-9' }) }));
      const store = TestBed.inject(WsTerminalStore);
      await store.registerDevice('', 'keyboard_wedge');

      store.regenerateDeviceUid();

      expect(store.registeredDeviceId()).toBeNull();
    });
  });

  describe('console', () => {
    it('loads the activity with its filters and shows a failure with the message of the API', async () => {
      api['listEvents'].mockReturnValueOnce(
        of({ data: [{ id: 'e-1' }], meta: { ...meta, total: 7 } }),
      );
      const store = TestBed.inject(WsConsoleStore);

      await store.loadEvents({ workflow: 'picking', per_page: 25 });
      expect(api['listEvents']).toHaveBeenCalledWith({ workflow: 'picking', per_page: 25 });
      expect(store.events()).toHaveLength(1);
      expect(store.eventsMeta().total).toBe(7);

      api['listEvents'].mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );
      await store.loadEvents();
      expect(store.feedback()).toMatchObject({ type: 'error', key: 'WMSSCAN.UI.error.load' });
    });

    it('registers a new device and updates a known one, then reloads the list', async () => {
      api['registerDevice'].mockReturnValue(of({ data: device() }));
      api['updateDevice'].mockReturnValue(of({ data: device({ name: 'Dock 2' }) }));
      api['listDevices'].mockReturnValue(of({ data: [device()], meta }));
      const store = TestBed.inject(WsConsoleStore);

      await store.saveDevice(null, { device_uid: 'zebra-01', vendor_driver: 'zebra_datawedge' });
      await store.saveDevice('d-1', { vendor_driver: 'zebra_datawedge', name: 'Dock 2' });

      expect(api['registerDevice']).toHaveBeenCalledTimes(1);
      expect(api['updateDevice']).toHaveBeenCalledWith('d-1', {
        vendor_driver: 'zebra_datawedge',
        name: 'Dock 2',
      });
      expect(api['listDevices']).toHaveBeenCalledTimes(2);
      expect(store.devices()).toHaveLength(1);
      expect(store.feedback()).toMatchObject({ type: 'success', key: 'WMSSCAN.UI.dev.saved' });
    });

    it('keeps the form open and shows the reason when a device is refused', async () => {
      api['registerDevice'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 422, error: { message: 'The device uid is taken.' } }),
        ),
      );
      const store = TestBed.inject(WsConsoleStore);

      const saved = await store.saveDevice(null, {
        device_uid: 'zebra-01',
        vendor_driver: 'zebra_datawedge',
      });

      expect(saved).toBeNull();
      expect(store.feedback()).toMatchObject({ type: 'error', text: 'The device uid is taken.' });
      expect(store.busy()).toBe(false);
    });

    it('retires a device by setting its status and deletes one without answer body', async () => {
      api['updateDevice'].mockReturnValue(of({ data: device({ status: 'retired' }) }));
      api['deleteDevice'].mockReturnValue(of(null));
      api['listDevices'].mockReturnValue(of({ data: [], meta }));
      const store = TestBed.inject(WsConsoleStore);

      expect(await store.retireDevice(device())).toBe(true);
      expect(api['updateDevice']).toHaveBeenCalledWith('d-1', {
        vendor_driver: 'zebra_datawedge',
        name: 'Dock 1',
        status: 'retired',
      });

      expect(await store.deleteDevice('d-1')).toBe(true);
      expect(api['deleteDevice']).toHaveBeenCalledWith('d-1');
    });

    it('creates, updates and deletes profiles and reloads the list', async () => {
      api['createProfile'].mockReturnValue(of({ data: profile() }));
      api['updateProfile'].mockReturnValue(of({ data: profile() }));
      api['deleteProfile'].mockReturnValue(of(null));
      api['listProfiles'].mockReturnValue(of({ data: [profile()], meta }));
      const store = TestBed.inject(WsConsoleStore);
      const payload = { code: 'ZEBRA', name: 'Zebra', vendor_driver: 'zebra_datawedge' } as const;

      await store.saveProfile(null, payload);
      await store.saveProfile('p-1', payload);
      expect(await store.deleteProfile('p-1')).toBe(true);

      expect(api['createProfile']).toHaveBeenCalledWith(payload);
      expect(api['updateProfile']).toHaveBeenCalledWith('p-1', payload);
      expect(store.profiles()).toHaveLength(1);
      expect(store.activeProfiles()).toHaveLength(0);
    });

    it('resolves a conflict and reloads the conflicts and the sync log', async () => {
      api['resolveConflict'].mockReturnValue(of({ data: {} }));
      api['listConflicts'].mockReturnValue(of({ data: [], meta: { ...meta, total: 0 } }));
      api['listSyncLogs'].mockReturnValue(of({ data: [], meta: { ...meta, total: 0 } }));
      const store = TestBed.inject(WsConsoleStore);

      expect(await store.resolveConflict('c-1', { action: 'retry', note: 'stock fixed' })).toBe(
        true,
      );

      expect(api['resolveConflict']).toHaveBeenCalledWith('c-1', {
        action: 'retry',
        note: 'stock fixed',
      });
      expect(api['listConflicts']).toHaveBeenCalled();
      expect(api['listSyncLogs']).toHaveBeenCalled();
      expect(store.openConflicts()).toBe(0);
      expect(store.feedback()).toMatchObject({
        type: 'success',
        key: 'WMSSCAN.UI.conf.done_retry',
      });
    });

    it('loads the conflict policy of the offline sync and saves a new one', async () => {
      const manual = { conflict_policy: 'manual', policies: ['manual'], updated_at: null };
      const lastWrite = { ...manual, conflict_policy: 'last_write_wins' };
      api['getSyncSettings'].mockReturnValue(of({ data: manual }));
      api['updateSyncSettings'].mockReturnValue(of({ data: lastWrite }));
      const store = TestBed.inject(WsConsoleStore);

      await store.loadSyncSettings();
      expect(store.syncSettings()?.conflict_policy).toBe('manual');

      expect(await store.saveSyncPolicy('last_write_wins')).toBe(true);

      expect(api['updateSyncSettings']).toHaveBeenCalledWith('last_write_wins');
      expect(store.syncSettings()?.conflict_policy).toBe('last_write_wins');
      expect(store.feedback()).toMatchObject({
        type: 'success',
        key: 'WMSSCAN.UI.conf.policySaved',
      });
    });

    it('keeps the policy it had and shows the reason when the API refuses the new one', async () => {
      const manual = { conflict_policy: 'manual', policies: ['manual'], updated_at: null };
      api['getSyncSettings'].mockReturnValue(of({ data: manual }));
      api['updateSyncSettings'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 422, error: { message: 'The policy is not valid.' } }),
        ),
      );
      const store = TestBed.inject(WsConsoleStore);
      await store.loadSyncSettings();

      expect(await store.saveSyncPolicy('server_wins')).toBe(false);

      expect(store.syncSettings()?.conflict_policy).toBe('manual');
      expect(store.feedback()).toMatchObject({ type: 'error' });
    });

    it('decodes and resolves a code for the playground and clears it again', async () => {
      const result = {
        decoded: { raw: '(01)1' },
        resolution: { resolved: false },
        feedback: feedback(),
      } as unknown as WsResolveResult;
      api['resolve'].mockReturnValue(of({ data: result }));
      const store = TestBed.inject(WsConsoleStore);

      await store.decodeAndResolve('(01)1', 'w-1');

      expect(api['resolve']).toHaveBeenCalledWith('(01)1', { warehouse_id: 'w-1' });
      expect(store.playground()).toBe(result);

      store.clearPlayground();
      expect(store.playground()).toBeNull();
    });

    it('loads the reference data once', async () => {
      api['getReference'].mockReturnValue(of({ data: { drivers: [], symbologies: ['ean13'] } }));
      const store = TestBed.inject(WsConsoleStore);

      await store.loadReference();
      await store.loadReference();

      expect(api['getReference']).toHaveBeenCalledTimes(1);
      expect(store.reference()?.symbologies).toEqual(['ean13']);
    });

    it('reads the provisioning of a device and saves the file the server sends', async () => {
      api['getProvisioning'].mockReturnValue(
        of({ data: { filename: 'ffwms_zebra.json', payload: {} } }),
      );
      api['downloadProvisioning'].mockReturnValue(of(new Blob(['{}'])));
      const createObjectURL = vi.fn().mockReturnValue('blob:test');
      const revokeObjectURL = vi.fn();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      const store = TestBed.inject(WsConsoleStore);

      expect((await store.getProvisioning('d-1'))?.filename).toBe('ffwms_zebra.json');
      await store.downloadProvisioning('d-1', 'ffwms_zebra.json');

      expect(api['downloadProvisioning']).toHaveBeenCalledWith('d-1');
      expect(createObjectURL).toHaveBeenCalled();
      expect(click).toHaveBeenCalled();
      click.mockRestore();
    });
  });
});
