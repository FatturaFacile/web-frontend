import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InventoryApiService, WmsScanningApiService, WsFeedback, WsSubmitResult } from '@core';
import { MemoryStorage } from '../../../testing/memory-storage';
import { OfflineQueueService } from './offline-queue.service';
import { ScanFeedbackService } from './scan-feedback.service';
import { flowPayload, WsScanActions } from './ws.actions';
import { WS_STORAGE } from './ws.storage';
import { WsTerminalStore } from './ws.stores';

const feedback = (overrides: Partial<WsFeedback> = {}): WsFeedback => ({
  feedback_signal: 'success',
  haptic_pattern: [80],
  audio_cue: 'chime_high',
  error_code: null,
  code: 'item_verified',
  message: 'Item verified',
  next_expected_scan: 'item',
  details: {},
  ...overrides,
});

const submit = (overrides: Partial<WsSubmitResult> = {}): WsSubmitResult => ({
  client_event_uuid: 'uuid-1',
  sequence_number: 1,
  status: 'processed',
  already_processed: false,
  result: {
    accepted: true,
    feedback: feedback({ code: 'pick_done', message: 'Pick done' }),
    data: { quantity: '2' },
  },
  conflict: null,
  ...overrides,
});

describe('flowPayload', () => {
  it('flattens the context with the scan, step, quantity and warehouse and drops the empty keys', () => {
    expect(
      flowPayload(
        {
          scan: 'A-01',
          step: 'bin',
          quantity: 2,
          context: {
            pick_line_id: 'l-1',
            lot_number: '',
            short_reason: undefined,
            allow_override: false,
          },
        },
        'w-1',
      ),
    ).toEqual({
      scan: 'A-01',
      step: 'bin',
      quantity: 2,
      pick_line_id: 'l-1',
      allow_override: false,
      warehouse_id: 'w-1',
    });

    expect(flowPayload({ scan: 'x' }, null)).toEqual({ scan: 'x' });
  });
});

describe('WsScanActions', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let sound: { play: ReturnType<typeof vi.fn> };
  let storage: MemoryStorage;
  let counter: number;
  let actions: WsScanActions;
  let queue: OfflineQueueService;
  let terminal: InstanceType<typeof WsTerminalStore>;

  beforeEach(() => {
    counter = 0;
    vi.stubGlobal('crypto', {
      randomUUID: () => `aaaaaaaa-bbbb-cccc-dddd-${String(++counter).padStart(12, '0')}`,
    });
    storage = new MemoryStorage();
    api = {
      verify: vi.fn(),
      commit: vi.fn(),
      burstCount: vi.fn(),
      resolve: vi.fn(),
      pushEvents: vi.fn(),
    };
    sound = { play: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: WS_STORAGE, useValue: storage },
        { provide: WmsScanningApiService, useValue: api },
        { provide: ScanFeedbackService, useValue: sound },
        { provide: InventoryApiService, useValue: { getWarehouses: () => of({ data: [] }) } },
      ],
    });
    actions = TestBed.inject(WsScanActions);
    queue = TestBed.inject(OfflineQueueService);
    terminal = TestBed.inject(WsTerminalStore);
    terminal.setWarehouse('w-1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('verify', () => {
    it('asks the API, plays the feedback and shows it on the banner', async () => {
      const directive = feedback({
        code: 'bin_verified',
        message: 'Bin A-01 verified',
        next_expected_scan: 'item',
      });
      api['verify'].mockReturnValue(
        of({
          data: {
            accepted: true,
            feedback: directive,
            data: { bin_verified: true },
            decoded: { raw: 'A-01' },
            resolution: { resolved: true },
          },
        }),
      );

      const result = await actions.verify('picking', {
        scan: 'A-01',
        step: 'bin',
        context: { pick_line_id: 'l-1' },
      });

      expect(api['verify']).toHaveBeenCalledWith('picking', {
        scan: 'A-01',
        step: 'bin',
        quantity: undefined,
        context: { pick_line_id: 'l-1' },
        device_uid: terminal.deviceUid(),
        warehouse_id: 'w-1',
      });
      expect(result).toMatchObject({
        accepted: true,
        offline: false,
        data: { bin_verified: true },
      });
      expect(sound.play).toHaveBeenCalledWith(directive);
      expect(terminal.banner()).toMatchObject({
        signal: 'success',
        text: 'Bin A-01 verified',
        next: 'item',
      });
      expect(terminal.busy()).toBe(false);
    });

    it('plays the error of a refused scan and says it was not accepted', async () => {
      const directive = feedback({
        feedback_signal: 'error',
        code: 'wrong_bin',
        error_code: 'wrong_bin',
        audio_cue: 'buzz_low',
        message: 'Wrong bin',
      });
      api['verify'].mockReturnValue(
        of({
          data: { accepted: false, feedback: directive, data: {}, decoded: {}, resolution: {} },
        }),
      );

      const result = await actions.verify('picking', { scan: 'B-09', step: 'bin' });

      expect(result?.accepted).toBe(false);
      expect(terminal.banner()?.signal).toBe('error');
      expect(sound.play).toHaveBeenCalledWith(directive);
    });

    it('accepts the scan as read when the terminal is offline, with a warning, without asking the API', async () => {
      queue.online.set(false);

      const result = await actions.verify('receiving', { scan: 'PO-1', step: 'document' });

      expect(api['verify']).not.toHaveBeenCalled();
      expect(result).toMatchObject({ accepted: true, offline: true });
      expect(result?.feedback.feedback_signal).toBe('warning');
      expect(terminal.banner()).toMatchObject({
        signal: 'warning',
        key: 'WMSSCAN.UI.term.offlineUnverified',
      });
      expect(sound.play).toHaveBeenCalledWith(
        expect.objectContaining({ audio_cue: 'beep_double' }),
      );
    });

    it('falls back to the offline answer when the connection drops during the check', async () => {
      api['verify'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

      const result = await actions.verify('putaway', { scan: 'LPN-1', step: 'source' });

      expect(result?.offline).toBe(true);
      expect(queue.online()).toBe(false);
    });

    it('shows the message of the API when it refuses the request', async () => {
      api['verify'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'The scan field is required.' },
            }),
        ),
      );

      expect(await actions.verify('picking', { scan: '', step: 'bin' })).toBeNull();
      expect(terminal.banner()).toMatchObject({
        signal: 'error',
        text: 'The scan field is required.',
      });
    });
  });

  describe('commit', () => {
    it('posts the step with the event of the queue and plays the feedback', async () => {
      api['commit'].mockReturnValue(of({ data: submit() }));

      const outcome = await actions.commit('picking', {
        scan: '4006381333931',
        step: 'item',
        quantity: 2,
        context: { pick_line_id: 'l-1', bin_code: 'A-01' },
      });

      const [workflow, body] = api['commit'].mock.calls[0];
      expect(workflow).toBe('picking');
      expect(body).toMatchObject({
        scan: '4006381333931',
        quantity: 2,
        device_uid: terminal.deviceUid(),
        warehouse_id: 'w-1',
        context: { pick_line_id: 'l-1', bin_code: 'A-01' },
        sequence_number: 1,
      });
      expect(body.client_event_uuid).toMatch(/^aaaaaaaa-/);
      expect(body.scanned_at).toMatch(/Z$/);
      expect(outcome.status).toBe('posted');
      expect(terminal.banner()?.text).toBe('Pick done');
      expect(queue.pending()).toBe(0);
    });

    it('treats a refusal of the warehouse rules (422) as refused and shows its feedback', async () => {
      const refused = submit({
        status: 'conflict',
        result: {
          accepted: false,
          feedback: feedback({
            feedback_signal: 'error',
            code: 'over_pick',
            message: 'Over pick',
            error_code: 'over_pick',
          }),
          data: {},
        },
        conflict: { code: 'over_pick', message: 'Over pick' },
      });
      api['commit'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { success: false, message: 'Over pick', data: refused },
            }),
        ),
      );

      const outcome = await actions.commit('picking', { scan: 'x', step: 'item', quantity: 9 });

      expect(outcome.status).toBe('refused');
      expect(terminal.banner()).toMatchObject({ signal: 'error', text: 'Over pick' });
      expect(queue.pending()).toBe(0);
    });

    it('queues the post when the terminal is offline and says how many wait', async () => {
      queue.online.set(false);

      const outcome = await actions.commit('receiving', {
        scan: '4006381333931',
        step: 'item',
        quantity: 5,
        context: { bin_code: 'R-1' },
      });

      expect(api['commit']).not.toHaveBeenCalled();
      expect(outcome.status).toBe('queued');
      expect(queue.pending()).toBe(1);
      expect(queue.queue()[0]).toMatchObject({
        workflow: 'receiving',
        operation: 'commit',
        device_uid: terminal.deviceUid(),
        payload: {
          scan: '4006381333931',
          step: 'item',
          quantity: 5,
          bin_code: 'R-1',
          warehouse_id: 'w-1',
        },
      });
      expect(terminal.banner()).toMatchObject({
        signal: 'warning',
        key: 'WMSSCAN.UI.term.queued',
        params: { count: 1 },
      });
    });

    it('queues the very same event when the link fails during the post', async () => {
      api['commit'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

      const outcome = await actions.commit('picking', { scan: 'x', step: 'item', quantity: 1 });

      expect(outcome.status).toBe('queued');
      expect(queue.queue()[0].client_event_uuid).toBe(
        api['commit'].mock.calls[0][1].client_event_uuid,
      );
      expect(queue.online()).toBe(false);
    });

    it('sends the older queued events first so the server applies them in order', async () => {
      queue.enqueue(
        queue.createEvent({
          deviceUid: terminal.deviceUid(),
          workflow: 'picking',
          operation: 'commit',
          payload: { scan: 'old' },
        }),
      );
      const callOrder: string[] = [];
      api['pushEvents'].mockImplementation(
        (request: { events: { client_event_uuid: string }[] }) => {
          callOrder.push('push');
          return of({
            data: {
              processed: 1,
              duplicates: 0,
              conflicts: 0,
              results: request.events.map((event) =>
                submit({ client_event_uuid: event.client_event_uuid }),
              ),
            },
          });
        },
      );
      api['commit'].mockImplementation(() => {
        callOrder.push('commit');
        return of({ data: submit() });
      });

      const outcome = await actions.commit('picking', { scan: 'new', step: 'item', quantity: 1 });

      expect(callOrder).toEqual(['push', 'commit']);
      expect(outcome.status).toBe('posted');
    });

    it('queues the new post behind events the server could not take yet', async () => {
      queue.enqueue(
        queue.createEvent({
          deviceUid: terminal.deviceUid(),
          workflow: 'picking',
          operation: 'commit',
          payload: { scan: 'old' },
        }),
      );
      api['pushEvents'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));

      const outcome = await actions.commit('picking', { scan: 'new', step: 'item', quantity: 1 });

      expect(api['commit']).not.toHaveBeenCalled();
      expect(outcome.status).toBe('queued');
      expect(queue.pending()).toBe(2);
    });

    it('says so when the queue storage is full', async () => {
      queue.online.set(false);
      storage.failWrites = true;

      const outcome = await actions.commit('picking', { scan: 'x', step: 'item', quantity: 1 });

      expect(outcome.status).toBe('refused');
      expect(terminal.banner()).toMatchObject({
        signal: 'error',
        key: 'WMSSCAN.UI.term.queueFailed',
      });
    });
  });

  describe('burst', () => {
    it('counts the scans on the session with the current bin', async () => {
      api['burstCount'].mockReturnValue(
        of({
          data: submit({
            result: {
              accepted: true,
              feedback: feedback({ code: 'counted' }),
              data: { counted_units: '3' },
            },
          }),
        }),
      );

      const outcome = await actions.burst('s-1', {
        scans: [{ scan: 'a' }, { scan: 'b' }],
        binCode: 'A-01',
        mode: 'add',
        blind: true,
      });

      expect(api['burstCount']).toHaveBeenCalledWith(
        's-1',
        expect.objectContaining({
          bin_code: 'A-01',
          mode: 'add',
          blind: true,
          scans: [{ scan: 'a' }, { scan: 'b' }],
          device_uid: terminal.deviceUid(),
        }),
      );
      expect(outcome.status).toBe('posted');
      expect(outcome.outcome?.data).toEqual({ counted_units: '3' });
    });

    it('queues a burst as one event of the inventory flow when offline', async () => {
      queue.online.set(false);

      const outcome = await actions.burst('s-1', {
        scans: [{ scan: 'a' }],
        binCode: null,
        mode: 'set',
      });

      expect(outcome.status).toBe('queued');
      expect(queue.queue()[0]).toMatchObject({
        workflow: 'inventory_count',
        operation: 'burst',
        payload: { session_id: 's-1', mode: 'set', scans: [{ scan: 'a' }] },
      });
      expect(queue.queue()[0].payload).not.toHaveProperty('bin_code');
    });
  });

  describe('resolveScan', () => {
    it('plays the feedback of the lookup and returns the resolution', async () => {
      const result = {
        decoded: { raw: 'x' },
        resolution: { resolved: true },
        feedback: feedback({ code: 'resolved' }),
      };
      api['resolve'].mockReturnValue(of({ data: result }));

      expect(await actions.resolveScan('x')).toBe(result);
      expect(api['resolve']).toHaveBeenCalledWith('x', {
        device_uid: terminal.deviceUid(),
        warehouse_id: 'w-1',
      });
      expect(sound.play).toHaveBeenCalledWith(result.feedback);
    });

    it('warns that the lookup needs the connection', async () => {
      api['resolve'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

      expect(await actions.resolveScan('x')).toBeNull();
      expect(terminal.banner()).toMatchObject({
        signal: 'warning',
        key: 'WMSSCAN.UI.term.offlineNoLookup',
      });
    });
  });
});
