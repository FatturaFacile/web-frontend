import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  WsBurstRequest,
  WsCommitRequest,
  WsConflictPolicy,
  WsConflictResolution,
  WsCountSummary,
  WsDecodedScan,
  WsDevice,
  WsDeviceFilters,
  WsDevicePayload,
  WsEnvelope,
  WsEventFilters,
  WsGuidedWorkflow,
  WsHeartbeat,
  WsOverview,
  WsPage,
  WsProfile,
  WsProfileFilters,
  WsProfilePayload,
  WsProvisioning,
  WsPullRequest,
  WsPushRequest,
  WsPushResult,
  WsReconcileResult,
  WsReference,
  WsResolveResult,
  WsScanEvent,
  WsSnapshot,
  WsSubmitResult,
  WsSyncLog,
  WsSyncSettings,
  WsVerifyRequest,
  WsVerifyResult,
} from '../models';

type Envelope<T> = Observable<WsEnvelope<T>>;
type Page<T> = Observable<WsPage<T>>;

/** The posts of a terminal: a lost connection is handled by the offline queue, so the global toast stays quiet. */
const QUEUED_POST = {
  context: handleErrorsLocally(0, 502, 503, 504),
};

/** Endpoints of the mobile and handheld scanning (issue 342): decoding, guided flows, counting, offline sync, devices and profiles. */
@Service()
export class WmsScanningApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/wms`;

  // --- Decoding and reference data ---

  decode(
    scan: string,
    extra: { device_uid?: string; warehouse_id?: string } = {},
  ): Envelope<WsDecodedScan> {
    return this.http.post<WsEnvelope<WsDecodedScan>>(`${this.base}/scanning/decode`, {
      scan,
      ...extra,
    });
  }

  resolve(
    scan: string,
    extra: { device_uid?: string; warehouse_id?: string | null } = {},
  ): Envelope<WsResolveResult> {
    return this.http.post<WsEnvelope<WsResolveResult>>(`${this.base}/scanning/resolve`, {
      scan,
      ...withoutNulls(extra),
    });
  }

  getReference(): Envelope<WsReference> {
    return this.http.get<WsEnvelope<WsReference>>(`${this.base}/scanning/reference`);
  }

  // --- Activity ---

  listEvents(filters: WsEventFilters = {}): Page<WsScanEvent> {
    return this.http.get<WsPage<WsScanEvent>>(`${this.base}/scanning/events`, {
      params: toHttpParams(filters),
    });
  }

  getOverview(params: { warehouse_id?: string } = {}): Envelope<WsOverview> {
    return this.http.get<WsEnvelope<WsOverview>>(`${this.base}/scanning/overview`, {
      params: toHttpParams(params),
    });
  }

  // --- Guided flows ---

  /** Checks one scan of a flow without posting anything. */
  verify(workflow: WsGuidedWorkflow, request: WsVerifyRequest): Envelope<WsVerifyResult> {
    return this.http.post<WsEnvelope<WsVerifyResult>>(
      `${this.base}/scanning/workflows/${workflow}/verify`,
      request,
    );
  }

  /** Posts a step; a resend with the same `client_event_uuid` returns the first answer. */
  commit(workflow: WsGuidedWorkflow, request: WsCommitRequest): Envelope<WsSubmitResult> {
    return this.http.post<WsEnvelope<WsSubmitResult>>(
      `${this.base}/scanning/workflows/${workflow}/commit`,
      request,
      QUEUED_POST,
    );
  }

  // --- Inventory counts ---

  burstCount(sessionId: string, request: WsBurstRequest): Envelope<WsSubmitResult> {
    return this.http.post<WsEnvelope<WsSubmitResult>>(
      `${this.base}/inventory-counts/${sessionId}/scan-burst`,
      request,
      QUEUED_POST,
    );
  }

  getCountSummary(sessionId: string, reveal = false): Envelope<WsCountSummary> {
    return this.http.get<WsEnvelope<WsCountSummary>>(
      `${this.base}/inventory-counts/${sessionId}/summary`,
      { params: toHttpParams(reveal ? { reveal: 1 } : {}) },
    );
  }

  reconcileCount(sessionId: string): Envelope<WsReconcileResult> {
    return this.http.post<WsEnvelope<WsReconcileResult>>(
      `${this.base}/inventory-counts/${sessionId}/reconcile`,
      {},
    );
  }

  // --- Offline sync ---

  pullSnapshot(request: WsPullRequest = {}): Envelope<WsSnapshot> {
    return this.http.post<WsEnvelope<WsSnapshot>>(`${this.base}/sync/pull`, withoutNulls(request), {
      context: handleErrorsLocally(0),
    });
  }

  pushEvents(request: WsPushRequest): Envelope<WsPushResult> {
    return this.http.post<WsEnvelope<WsPushResult>>(`${this.base}/sync/push`, request, QUEUED_POST);
  }

  listSyncLogs(filters: WsEventFilters = {}): Page<WsSyncLog> {
    return this.http.get<WsPage<WsSyncLog>>(`${this.base}/sync/logs`, {
      params: toHttpParams(filters),
    });
  }

  listConflicts(filters: WsEventFilters = {}): Page<WsSyncLog> {
    return this.http.get<WsPage<WsSyncLog>>(`${this.base}/sync/conflicts`, {
      params: toHttpParams(filters),
    });
  }

  resolveConflict(id: string, resolution: WsConflictResolution): Envelope<WsSyncLog> {
    return this.http.post<WsEnvelope<WsSyncLog>>(`${this.base}/sync/conflicts/${id}/resolve`, {
      action: resolution.action,
      note: resolution.note || null,
    });
  }

  /** The company-wide conflict policy of the offline sync. */
  getSyncSettings(): Envelope<WsSyncSettings> {
    return this.http.get<WsEnvelope<WsSyncSettings>>(`${this.base}/sync/settings`);
  }

  updateSyncSettings(conflictPolicy: WsConflictPolicy): Envelope<WsSyncSettings> {
    return this.http.put<WsEnvelope<WsSyncSettings>>(`${this.base}/sync/settings`, {
      conflict_policy: conflictPolicy,
    });
  }

  // --- Devices ---

  listDevices(filters: WsDeviceFilters = {}): Page<WsDevice> {
    return this.http.get<WsPage<WsDevice>>(`${this.base}/devices`, {
      params: toHttpParams(filters),
    });
  }

  getDevice(id: string): Envelope<WsDevice> {
    return this.http.get<WsEnvelope<WsDevice>>(`${this.base}/devices/${id}`);
  }

  /** Registers a terminal by its unique device id, or refreshes the record of one already known. */
  registerDevice(payload: WsDevicePayload): Envelope<WsDevice> {
    return this.http.post<WsEnvelope<WsDevice>>(`${this.base}/devices/register`, payload);
  }

  updateDevice(id: string, payload: WsDevicePayload): Envelope<WsDevice> {
    return this.http.put<WsEnvelope<WsDevice>>(`${this.base}/devices/${id}`, payload);
  }

  deleteDevice(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/devices/${id}`);
  }

  heartbeat(id: string, telemetry: WsHeartbeat): Envelope<WsDevice> {
    return this.http.post<WsEnvelope<WsDevice>>(`${this.base}/devices/${id}/heartbeat`, telemetry, {
      context: handleErrorsLocally(0, 404),
    });
  }

  getProvisioning(id: string): Envelope<WsProvisioning> {
    return this.http.get<WsEnvelope<WsProvisioning>>(`${this.base}/devices/${id}/provisioning`);
  }

  /** The provisioning payload as the JSON file the server sends with `download=1`. */
  downloadProvisioning(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/devices/${id}/provisioning`, {
      params: toHttpParams({ download: 1 }),
      responseType: 'blob',
    });
  }

  // --- Scanner profiles ---

  listProfiles(filters: WsProfileFilters = {}): Page<WsProfile> {
    return this.http.get<WsPage<WsProfile>>(`${this.base}/scanner-profiles`, {
      params: toHttpParams(filters),
    });
  }

  getProfile(id: string): Envelope<WsProfile> {
    return this.http.get<WsEnvelope<WsProfile>>(`${this.base}/scanner-profiles/${id}`);
  }

  createProfile(payload: WsProfilePayload): Envelope<WsProfile> {
    return this.http.post<WsEnvelope<WsProfile>>(`${this.base}/scanner-profiles`, payload);
  }

  updateProfile(id: string, payload: WsProfilePayload): Envelope<WsProfile> {
    return this.http.put<WsEnvelope<WsProfile>>(`${this.base}/scanner-profiles/${id}`, payload);
  }

  deleteProfile(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/scanner-profiles/${id}`);
  }
}

/** The request without the null values (the API reads an absent key as "not given"). */
function withoutNulls<T extends object>(source: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== null && value !== undefined),
  ) as Partial<T>;
}
