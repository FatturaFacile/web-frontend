import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  WmsScanningApiService,
  WsBurstScan,
  WsCountMode,
  WsDecodedScan,
  WsFeedback,
  WsGuidedWorkflow,
  WsOutcome,
  WsQueuedEvent,
  WsResolution,
  WsResolveResult,
  WsScanContext,
  WsSignal,
  WsSubmitResult,
} from '@core';
import { OfflineQueueService } from './offline-queue.service';
import { ScanFeedbackService } from './scan-feedback.service';
import { WsTerminalStore } from './ws.stores';
import { apiMessage, CLIENT_CUES, isNetworkFailure, submitFromError } from './ws.util';

/** The answer of the check of one scan, or the stand-in the terminal makes up when the check cannot run (offline). */
export interface WsStepResult<T = Record<string, unknown>> {
  accepted: boolean;
  /** The API could not be asked: the scan is taken as it was read and the server checks it when the queue is sent. */
  offline: boolean;
  feedback: WsFeedback;
  data: T;
  decoded: WsDecodedScan | null;
  resolution: WsResolution | null;
}

export interface WsStepInput {
  scan: string;
  step?: string;
  quantity?: number;
  context?: WsScanContext;
}

/** What became of a post: done now, kept in the queue for later, or refused by the warehouse rules. */
export interface WsCommitOutcome {
  status: 'posted' | 'queued' | 'refused';
  outcome: WsOutcome | null;
  submit: WsSubmitResult | null;
}

export interface WsBurstInput {
  scans: WsBurstScan[];
  binCode: string | null;
  mode: WsCountMode;
  blind?: boolean;
}

function clientFeedback(signal: WsSignal, code: string): WsFeedback {
  return {
    feedback_signal: signal,
    ...CLIENT_CUES[signal],
    error_code: signal === 'success' ? null : code,
    code,
    message: '',
    next_expected_scan: null,
    details: {},
  };
}

/** The keys a flow reads, flat and without the empty ones: what the API calls the payload of an event. */
export function flowPayload(
  input: WsStepInput,
  warehouseId: string | null,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ...input.context,
    scan: input.scan,
    step: input.step,
    quantity: input.quantity,
    warehouse_id: warehouseId ?? undefined,
  };
  return Object.fromEntries(
    Object.entries(payload).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  );
}

/**
 * Runs the scans of the terminal against the API: it checks a scan, posts a step, counts a burst. Each answer plays its feedback
 * (tone and vibration), fills the status banner and, when the link is down, puts the post in the offline queue.
 */
@Service()
export class WsScanActions {
  private readonly api = inject(WmsScanningApiService);
  private readonly terminal = inject(WsTerminalStore);
  private readonly queue = inject(OfflineQueueService);
  private readonly sound = inject(ScanFeedbackService);

  /** Shows the feedback directive of the API on the banner and plays it. */
  announce(feedback: WsFeedback): void {
    this.terminal.showFeedback(feedback);
    this.sound.play(feedback);
  }

  /** A message of the terminal itself (offline, queued) with the cue of its signal. */
  announceKey(
    signal: WsSignal,
    key: string,
    params: Record<string, string | number> = {},
    text: string | null = null,
  ): void {
    this.terminal.showMessage(signal, key, params, text);
    this.sound.play(CLIENT_CUES[signal]);
  }

  /** Decodes a scan and finds the records it names (the inspector). */
  async resolveScan(scan: string): Promise<WsResolveResult | null> {
    this.terminal.setBusy(true);
    try {
      const response = await firstValueFrom(
        this.api.resolve(scan, {
          device_uid: this.terminal.deviceUid(),
          warehouse_id: this.terminal.warehouseId(),
        }),
      );
      this.announce(response.data.feedback);
      return response.data;
    } catch (error) {
      if (isNetworkFailure(error)) {
        this.queue.online.set(false);
        this.announceKey('warning', 'WMSSCAN.UI.term.offlineNoLookup');
      } else {
        this.announceKey('error', 'WMSSCAN.UI.error.verify', {}, apiMessage(error));
      }
      return null;
    } finally {
      this.terminal.setBusy(false);
    }
  }

  /** Checks one scan of a flow without posting anything. Offline, the scan is accepted as read and a warning says so. */
  async verify<T = Record<string, unknown>>(
    workflow: WsGuidedWorkflow,
    input: WsStepInput,
  ): Promise<WsStepResult<T> | null> {
    if (!this.queue.online()) {
      return this.unverified<T>();
    }
    this.terminal.setBusy(true);
    try {
      const response = await firstValueFrom(
        this.api.verify(workflow, {
          scan: input.scan,
          step: input.step,
          quantity: input.quantity,
          context: input.context,
          device_uid: this.terminal.deviceUid(),
          warehouse_id: this.terminal.warehouseId() ?? undefined,
        }),
      );
      const result = response.data;
      this.announce(result.feedback);
      return {
        accepted: result.accepted,
        offline: false,
        feedback: result.feedback,
        data: result.data as T,
        decoded: result.decoded,
        resolution: result.resolution,
      };
    } catch (error) {
      if (isNetworkFailure(error)) {
        this.queue.online.set(false);
        return this.unverified<T>();
      }
      this.announceKey('error', 'WMSSCAN.UI.error.verify', {}, apiMessage(error));
      return null;
    } finally {
      this.terminal.setBusy(false);
    }
  }

  /** Posts a step of a flow; when the link is down (or the queue still holds older events) it waits in the offline queue. */
  async commit(workflow: WsGuidedWorkflow, input: WsStepInput): Promise<WsCommitOutcome> {
    const payload = flowPayload(input, this.terminal.warehouseId());
    const event = this.queue.createEvent({
      deviceUid: this.terminal.deviceUid(),
      workflow,
      operation: 'commit',
      payload,
    });
    return this.send(event, () =>
      this.api.commit(workflow, {
        scan: input.scan,
        step: input.step,
        quantity: input.quantity,
        context: input.context,
        warehouse_id: this.terminal.warehouseId() ?? undefined,
        device_uid: event.device_uid,
        client_event_uuid: event.client_event_uuid,
        sequence_number: event.sequence_number,
        scanned_at: event.scanned_at,
      }),
    );
  }

  /** Counts a burst of scans on an open session (barcodes, GS1 codes or RFID tags). */
  async burst(sessionId: string, input: WsBurstInput): Promise<WsCommitOutcome> {
    const payload: Record<string, unknown> = {
      session_id: sessionId,
      bin_code: input.binCode ?? undefined,
      mode: input.mode,
      blind: input.blind,
      scans: input.scans,
    };
    const event = this.queue.createEvent({
      deviceUid: this.terminal.deviceUid(),
      workflow: 'inventory_count',
      operation: 'burst',
      payload: Object.fromEntries(
        Object.entries(payload).filter(([, value]) => value !== undefined),
      ),
    });
    return this.send(event, () =>
      this.api.burstCount(sessionId, {
        device_uid: event.device_uid,
        client_event_uuid: event.client_event_uuid,
        sequence_number: event.sequence_number,
        scanned_at: event.scanned_at,
        bin_code: input.binCode,
        mode: input.mode,
        blind: input.blind,
        scans: input.scans,
      }),
    );
  }

  private async send(
    event: WsQueuedEvent,
    post: () => ReturnType<WmsScanningApiService['commit']>,
  ): Promise<WsCommitOutcome> {
    if (this.queue.pending() > 0 && this.queue.online()) {
      // Older events go first: the server applies them in the order of the queue.
      await this.queue.flush();
    }
    if (!this.queue.online() || this.queue.pending() > 0) {
      return this.enqueue(event);
    }

    this.terminal.setBusy(true);
    try {
      const response = await firstValueFrom(post());
      return this.settle(response.data);
    } catch (error) {
      const refused = submitFromError(error);
      if (refused !== null) {
        return this.settle(refused);
      }
      if (isNetworkFailure(error)) {
        this.queue.online.set(false);
        return this.enqueue(event);
      }
      this.announceKey('error', 'WMSSCAN.UI.error.commit', {}, apiMessage(error));
      return { status: 'refused', outcome: null, submit: null };
    } finally {
      this.terminal.setBusy(false);
    }
  }

  /** The answer of the API to a post: the feedback of the step, and whether the rules accepted it. */
  private settle(submit: WsSubmitResult): WsCommitOutcome {
    const outcome = submit.result;
    if (outcome !== null) {
      this.announce(outcome.feedback);
    } else if (submit.conflict !== null) {
      this.announceKey('error', 'WMSSCAN.UI.error.commit', {}, submit.conflict.message);
    } else {
      this.announceKey('success', 'WMSSCAN.UI.term.alreadyPosted');
    }
    const refused = submit.status === 'conflict' || outcome?.accepted === false;
    return { status: refused ? 'refused' : 'posted', outcome, submit };
  }

  private enqueue(event: WsQueuedEvent): WsCommitOutcome {
    if (!this.queue.enqueue(event)) {
      this.announceKey('error', 'WMSSCAN.UI.term.queueFailed');
      return { status: 'refused', outcome: null, submit: null };
    }
    this.announceKey('warning', 'WMSSCAN.UI.term.queued', { count: this.queue.pending() });
    return { status: 'queued', outcome: null, submit: null };
  }

  private unverified<T>(): WsStepResult<T> {
    this.announceKey('warning', 'WMSSCAN.UI.term.offlineUnverified');
    return {
      accepted: true,
      offline: true,
      feedback: clientFeedback('warning', 'offline_unverified'),
      data: {} as T,
      decoded: null,
      resolution: null,
    };
  }
}
