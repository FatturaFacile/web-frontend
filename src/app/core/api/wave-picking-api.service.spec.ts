import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ApiCase, describeApiCases } from '../../../testing/api-cases';
import { WavePickingApiService } from './wave-picking-api.service';

type Case = ApiCase<WavePickingApiService>;

const get = (name: string, call: Case['call'], path: string, params?: Case['params']): Case => ({
  name,
  call,
  method: 'GET',
  path: `/wms${path}`,
  params,
});
const post = (name: string, call: Case['call'], path: string, body?: unknown): Case => ({
  name,
  call,
  method: 'POST',
  path: `/wms${path}`,
  body,
});
const put = (name: string, call: Case['call'], path: string): Case => ({
  name,
  call,
  method: 'PUT',
  path: `/wms${path}`,
});
const remove = (name: string, call: Case['call'], path: string): Case => ({
  name,
  call,
  method: 'DELETE',
  path: `/wms${path}`,
});

describeApiCases('WavePickingApiService', WavePickingApiService, [
  get('getLookups', (s) => s.getLookups(), '/picking/lookups'),
  get('listRules', (s) => s.listRules(), '/picking/wave-rules', { per_page: '100' }),
  post('saveRule (new)', (s) => s.saveRule({} as never), '/picking/wave-rules'),
  put('saveRule (existing)', (s) => s.saveRule({} as never, 'r1'), '/picking/wave-rules/r1'),
  remove('deleteRule', (s) => s.deleteRule('r1'), '/picking/wave-rules/r1'),
  post('previewRule', (s) => s.previewRule('r1'), '/picking/wave-rules/r1/preview', {}),
  get('listWaves', (s) => s.listWaves({ page: 2 }), '/picking/waves', { page: '2' }),
  get('getWave', (s) => s.getWave('w1'), '/picking/waves/w1'),
  post('previewWave', (s) => s.previewWave({}), '/picking/waves/preview', {}),
  post('generateWave', (s) => s.generateWave({}), '/picking/waves', {}),
  put('updateWave', (s) => s.updateWave('w1', { notes: 'n' }), '/picking/waves/w1'),
  remove('deleteWave', (s) => s.deleteWave('w1'), '/picking/waves/w1'),
  post('releaseWave', (s) => s.releaseWave('w1'), '/picking/waves/w1/release', {}),
  post('assignWave', (s) => s.assignWave('w1', { user_id: 'u1' }), '/picking/waves/w1/assign', {
    user_id: 'u1',
  }),
  post('recalculateRoute', (s) => s.recalculateRoute('w1'), '/picking/waves/w1/recalculate-route'),
  post('cancelWave', (s) => s.cancelWave('w1'), '/picking/waves/w1/cancel'),
  get('getPickList', (s) => s.getPickList('w1'), '/picking/waves/w1/pick-list'),
  get('listTasks', (s) => s.listTasks({ wave_id: 'w1', mine: true }), '/picking/tasks', {
    wave_id: 'w1',
    mine: '1',
  }),
  get('getTask', (s) => s.getTask('t1'), '/picking/tasks/t1'),
  post('startTask', (s) => s.startTask('t1'), '/picking/tasks/t1/start', {}),
  post('confirmBatch', (s) => s.confirmBatch('t1', ['l1']), '/picking/tasks/t1/confirm-batch', {
    line_ids: ['l1'],
  }),
  post('scanLine', (s) => s.scanLine('l1', 'item', 'B'), '/picking/task-lines/l1/scan', {
    step: 'item',
    barcode: 'B',
  }),
  post('confirmLine', (s) => s.confirmLine('l1'), '/picking/task-lines/l1/confirm', {}),
  post(
    'confirmLine (quantity)',
    (s) => s.confirmLine('l1', '2'),
    '/picking/task-lines/l1/confirm',
    { quantity: '2' },
  ),
  post('previewShort', (s) => s.previewShort('l1', '1'), '/picking/task-lines/l1/short/preview', {
    quantity: '1',
  }),
  post(
    'shortLine',
    (s) => s.shortLine('l1', '1', 'out_of_stock' as never),
    '/picking/task-lines/l1/short',
    { quantity: '1', reason: 'out_of_stock' },
  ),
  post('skipLine', (s) => s.skipLine('l1'), '/picking/task-lines/l1/skip', {}),
  get('listCarts', (s) => s.listCarts(), '/picking/carts', { per_page: '100' }),
  post('saveCart (new)', (s) => s.saveCart({} as never), '/picking/carts'),
  put('saveCart (existing)', (s) => s.saveCart({} as never, 'c1'), '/picking/carts/c1'),
  remove('deleteCart', (s) => s.deleteCart('c1'), '/picking/carts/c1'),
  get('listStations', (s) => s.listStations(), '/packing/stations', { per_page: '100' }),
  post('saveStation (new)', (s) => s.saveStation({} as never), '/packing/stations'),
  put('saveStation (existing)', (s) => s.saveStation({} as never, 's1'), '/packing/stations/s1'),
  remove('deleteStation', (s) => s.deleteStation('s1'), '/packing/stations/s1'),
  get('readScale', (s) => s.readScale('s1'), '/packing/stations/s1/scale'),
  post(
    'pushScaleReading',
    (s) => s.pushScaleReading('s1', 2),
    '/packing/stations/s1/scale-reading',
    { weight_kg: 2 },
  ),
  post('scanPacking', (s) => s.scanPacking('s1', 'B'), '/packing/scan', {
    station_id: 's1',
    barcode: 'B',
  }),
  get('getSession', (s) => s.getSession('se1'), '/packing/sessions/se1'),
  post('ventilate', (s) => s.ventilate('w1', 'B'), '/packing/ventilation', {
    wave_id: 'w1',
    barcode: 'B',
  }),
  post('addParcel', (s) => s.addParcel('se1', null), '/packing/sessions/se1/parcels', {}),
  post('addParcel (packaging)', (s) => s.addParcel('se1', 'BOX'), '/packing/sessions/se1/parcels', {
    packaging_type_code: 'BOX',
  }),
  put('updateParcel', (s) => s.updateParcel('p1', {} as never), '/packing/parcels/p1'),
  post(
    'recordWeight',
    (s) => s.recordWeight('p1', 'scale' as never),
    '/packing/parcels/p1/weight',
    {
      source: 'scale',
    },
  ),
  post(
    'recordWeight (manual)',
    (s) => s.recordWeight('p1', 'manual' as never, 3),
    '/packing/parcels/p1/weight',
    { source: 'manual', weight_kg: 3 },
  ),
  remove('deleteParcel', (s) => s.deleteParcel('p1'), '/packing/parcels/p1'),
  post('closeParcel', (s) => s.closeParcel('p1', 'PDF'), '/packing/parcels/p1/close', {
    label_format: 'PDF',
  }),
  post('closeOrder', (s) => s.closeOrder('se1', 'ZPL'), '/packing/sessions/se1/close', {
    label_format: 'ZPL',
  }),
  post('cancelSession', (s) => s.cancelSession('se1'), '/packing/sessions/se1/cancel', {}),
  get('getPackingList', (s) => s.getPackingList('se1'), '/packing/sessions/se1/packing-list'),
]);

describe('WavePickingApiService downloads', () => {
  const downloads: [string, (s: WavePickingApiService) => Observable<Blob>, string, string][] = [
    ['pick list', (s) => s.downloadPickList('w1'), '/picking/waves/w1/pick-list', 'pdf'],
    [
      'packing list',
      (s) => s.downloadPackingList('se1'),
      '/packing/sessions/se1/packing-list',
      'pdf',
    ],
    ['label', (s) => s.downloadLabel('p1', 'zpl'), '/packing/parcels/p1/label', 'zpl'],
  ];

  it.each(downloads)('downloads the %s as a file', (_name, call, path, format) => {
    TestBed.configureTestingModule({
      providers: [WavePickingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const blob = new Blob(['x']);
    let result: Blob | undefined;

    call(TestBed.inject(WavePickingApiService)).subscribe((value) => (result = value));
    const request = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/wms${path}`);
    request.flush(blob);

    expect(request.request.params.get('format')).toBe(format);
    expect(request.request.responseType).toBe('blob');
    expect(result).toBe(blob);
    http.verify();
  });
});
