import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '../http/error-handling.context';
import { WmsScanningApiService } from './wms-scanning-api.service';

describe('WmsScanningApiService', () => {
  let service: WmsScanningApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/wms`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WmsScanningApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WmsScanningApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('decodes a scan and resolves it without the empty extras', () => {
    service.decode('(01)09506000134352', { device_uid: 'web-1' }).subscribe();
    const decode = httpTesting.expectOne(`${base}/scanning/decode`);
    expect(decode.request.method).toBe('POST');
    expect(decode.request.body).toEqual({ scan: '(01)09506000134352', device_uid: 'web-1' });
    decode.flush({ data: {} });

    service.resolve('A-01', { device_uid: 'web-1', warehouse_id: null }).subscribe();
    const resolve = httpTesting.expectOne(`${base}/scanning/resolve`);
    expect(resolve.request.body).toEqual({ scan: 'A-01', device_uid: 'web-1' });
    resolve.flush({ data: {} });
  });

  it('reads the reference data, the activity and the overview', () => {
    service.getReference().subscribe();
    httpTesting.expectOne(`${base}/scanning/reference`).flush({ data: {} });

    service
      .listEvents({ workflow: 'picking', signal: 'error', search: '', per_page: 25, page: 2 })
      .subscribe();
    const events = httpTesting.expectOne((req) => req.url === `${base}/scanning/events`);
    expect(events.request.params.get('workflow')).toBe('picking');
    expect(events.request.params.get('signal')).toBe('error');
    expect(events.request.params.get('page')).toBe('2');
    expect(events.request.params.has('search')).toBe(false);
    events.flush({ data: [], meta: {} });

    service.getOverview({ warehouse_id: 'w-1' }).subscribe();
    const overview = httpTesting.expectOne((req) => req.url === `${base}/scanning/overview`);
    expect(overview.request.params.get('warehouse_id')).toBe('w-1');
    overview.flush({ data: {} });
  });

  it('verifies and commits a step of a guided flow on its own endpoint', () => {
    service
      .verify('picking', { scan: 'A-01', step: 'bin', context: { pick_line_id: 'l-1' } })
      .subscribe();
    const verify = httpTesting.expectOne(`${base}/scanning/workflows/picking/verify`);
    expect(verify.request.method).toBe('POST');
    expect(verify.request.body).toMatchObject({ scan: 'A-01', context: { pick_line_id: 'l-1' } });
    verify.flush({ data: {} });

    service
      .commit('inventory_count', {
        scan: 'x',
        device_uid: 'web-1',
        client_event_uuid: 'uuid-1',
        sequence_number: 4,
        scanned_at: '2026-01-01T00:00:00Z',
      })
      .subscribe();
    const commit = httpTesting.expectOne(`${base}/scanning/workflows/inventory_count/commit`);
    expect(commit.request.body).toMatchObject({ client_event_uuid: 'uuid-1', sequence_number: 4 });
    expect(commit.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(0);
    commit.flush({ data: {} });
  });

  it('counts, summarises and reconciles an inventory count session', () => {
    service
      .burstCount('s-1', {
        device_uid: 'web-1',
        client_event_uuid: 'uuid-2',
        scans: [{ scan: '3034257BF7194E4000000001' }],
        mode: 'add',
      })
      .subscribe();
    const burst = httpTesting.expectOne(`${base}/inventory-counts/s-1/scan-burst`);
    expect(burst.request.method).toBe('POST');
    expect(burst.request.body.scans).toHaveLength(1);
    expect(burst.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(0);
    burst.flush({ data: {} });

    service.getCountSummary('s-1').subscribe();
    const summary = httpTesting.expectOne(
      (req) => req.url === `${base}/inventory-counts/s-1/summary`,
    );
    expect(summary.request.params.has('reveal')).toBe(false);
    summary.flush({ data: {} });

    service.getCountSummary('s-1', true).subscribe();
    const revealed = httpTesting.expectOne(
      (req) => req.url === `${base}/inventory-counts/s-1/summary`,
    );
    expect(revealed.request.params.get('reveal')).toBe('1');
    revealed.flush({ data: {} });

    service.reconcileCount('s-1').subscribe();
    const reconcile = httpTesting.expectOne(`${base}/inventory-counts/s-1/reconcile`);
    expect(reconcile.request.method).toBe('POST');
    reconcile.flush({ data: {} });
  });

  it('pulls the snapshot without null parameters and pushes the queue', () => {
    service
      .pullSnapshot({ device_uid: 'web-1', warehouse_id: null, since: null, limit: 1 })
      .subscribe();
    const pull = httpTesting.expectOne(`${base}/sync/pull`);
    expect(pull.request.method).toBe('POST');
    expect(pull.request.body).toEqual({ device_uid: 'web-1', limit: 1 });
    pull.flush({ data: {} });

    service
      .pushEvents({
        events: [
          {
            client_event_uuid: 'uuid-3',
            device_uid: 'web-1',
            sequence_number: 7,
            scanned_at: '2026-01-01T00:00:00Z',
            workflow: 'receiving',
            operation: 'commit',
            payload: { scan: 'x' },
          },
        ],
      })
      .subscribe();
    const push = httpTesting.expectOne(`${base}/sync/push`);
    expect(push.request.body.events[0]).toMatchObject({
      sequence_number: 7,
      workflow: 'receiving',
    });
    expect(push.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(0);
    push.flush({ data: {} });
  });

  it('lists the sync log and the open conflicts and resolves one with a note', () => {
    service.listSyncLogs({ sync_status: 'processed', page: 1 }).subscribe();
    const logs = httpTesting.expectOne((req) => req.url === `${base}/sync/logs`);
    expect(logs.request.params.get('sync_status')).toBe('processed');
    logs.flush({ data: [], meta: {} });

    service.listConflicts({ per_page: 25 }).subscribe();
    httpTesting
      .expectOne((req) => req.url === `${base}/sync/conflicts`)
      .flush({ data: [], meta: {} });

    service.resolveConflict('c-1', { action: 'accept', note: 'Fixed by hand' }).subscribe();
    const resolve = httpTesting.expectOne(`${base}/sync/conflicts/c-1/resolve`);
    expect(resolve.request.body).toEqual({ action: 'accept', note: 'Fixed by hand' });
    resolve.flush({ data: {} });

    service.resolveConflict('c-2', { action: 'discard' }).subscribe();
    const bare = httpTesting.expectOne(`${base}/sync/conflicts/c-2/resolve`);
    expect(bare.request.body).toEqual({ action: 'discard', note: null });
    bare.flush({ data: {} });
  });

  it('runs the device registry: list, register, show, update, delete, heartbeat', () => {
    service.listDevices({ vendor_driver: 'uhf_rfid_reader', status: 'active' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/devices`);
    expect(list.request.params.get('vendor_driver')).toBe('uhf_rfid_reader');
    list.flush({ data: [], meta: {} });

    service
      .registerDevice({ device_uid: 'zebra-01', vendor_driver: 'zebra_datawedge' })
      .subscribe();
    const register = httpTesting.expectOne(`${base}/devices/register`);
    expect(register.request.method).toBe('POST');
    register.flush({ data: {} });

    service.getDevice('d-1').subscribe();
    httpTesting.expectOne(`${base}/devices/d-1`).flush({ data: {} });

    service
      .updateDevice('d-1', { vendor_driver: 'zebra_datawedge', status: 'retired' })
      .subscribe();
    const update = httpTesting.expectOne(`${base}/devices/d-1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.deleteDevice('d-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/devices/d-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);

    service
      .heartbeat('d-1', { battery_level: 64, is_charging: true, telemetry: { queued_events: 3 } })
      .subscribe();
    const heartbeat = httpTesting.expectOne(`${base}/devices/d-1/heartbeat`);
    expect(heartbeat.request.method).toBe('POST');
    expect(heartbeat.request.body).toMatchObject({
      battery_level: 64,
      telemetry: { queued_events: 3 },
    });
    heartbeat.flush({ data: {} });
  });

  it('reads the provisioning of a device as JSON and as a file download', () => {
    service.getProvisioning('d-1').subscribe();
    const preview = httpTesting.expectOne((req) => req.url === `${base}/devices/d-1/provisioning`);
    expect(preview.request.params.has('download')).toBe(false);
    preview.flush({ data: {} });

    service.downloadProvisioning('d-1').subscribe();
    const download = httpTesting.expectOne((req) => req.url === `${base}/devices/d-1/provisioning`);
    expect(download.request.params.get('download')).toBe('1');
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['{}']));
  });

  it('runs the scanner profiles: list, show, create, update, delete', () => {
    service.listProfiles({ vendor_driver: 'keyboard_wedge', search: '' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/scanner-profiles`);
    expect(list.request.params.get('vendor_driver')).toBe('keyboard_wedge');
    expect(list.request.params.has('search')).toBe(false);
    list.flush({ data: [], meta: {} });

    service.getProfile('p-1').subscribe();
    httpTesting.expectOne(`${base}/scanner-profiles/p-1`).flush({ data: {} });

    const payload = {
      code: 'WEDGE',
      name: 'Wedge',
      vendor_driver: 'keyboard_wedge',
      wedge: { suffix: 'Enter' },
    } as const;
    service.createProfile(payload).subscribe();
    const create = httpTesting.expectOne(`${base}/scanner-profiles`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toMatchObject({ code: 'WEDGE', wedge: { suffix: 'Enter' } });
    create.flush({ data: {} });

    service.updateProfile('p-1', payload).subscribe();
    const update = httpTesting.expectOne(`${base}/scanner-profiles/p-1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.deleteProfile('p-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/scanner-profiles/p-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('reads and changes the conflict policy of the offline sync', () => {
    service.getSyncSettings().subscribe();
    const read = httpTesting.expectOne(`${base}/sync/settings`);
    expect(read.request.method).toBe('GET');
    read.flush({ data: { conflict_policy: 'manual', policies: [], updated_at: null } });

    service.updateSyncSettings('last_write_wins').subscribe();
    const write = httpTesting.expectOne(`${base}/sync/settings`);
    expect(write.request.method).toBe('PUT');
    expect(write.request.body).toEqual({ conflict_policy: 'last_write_wins' });
    write.flush({ data: { conflict_policy: 'last_write_wins', policies: [], updated_at: null } });
  });

  it('commits a transfer shipment on the transfer flow endpoint with its lines', () => {
    service
      .commit('transfer', {
        scan: '',
        device_uid: 'web-1',
        client_event_uuid: 'uuid-1',
        context: {
          leg: 'ship',
          transfer_order_id: 'o-1',
          lines: [{ stock_item_id: 'i-1', quantity: 2 }],
        },
      })
      .subscribe();
    const commit = httpTesting.expectOne(`${base}/scanning/workflows/transfer/commit`);
    expect(commit.request.method).toBe('POST');
    expect(commit.request.body).toMatchObject({
      context: { leg: 'ship', lines: [{ stock_item_id: 'i-1', quantity: 2 }] },
    });
    commit.flush({ data: {} });
  });
});
