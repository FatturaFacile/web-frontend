import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { ObsEnvelope } from '../models/observability.model';
import {
  OpsAlertRule,
  OpsAlertRuleInput,
  OpsExplorerFilters,
  OpsExplorerResult,
  OpsGoldenSignals,
  OpsIncident,
  OpsMaintenanceInput,
  OpsMaintenanceWindow,
  OpsPublication,
  OpsRunbook,
  OpsRunbookInput,
  OpsSloInput,
  OpsSloReport,
  OpsStatusPage,
} from '../models/observability-ops.model';

type Envelope<T> = Observable<ObsEnvelope<T>>;

/** Endpoints of the observability operations (issue #261): golden signals, explorer, SLO, alerting (platform admin) and the public status page. */
@Service()
export class ObservabilityOpsApiService {
  private readonly http = inject(HttpClient);
  private readonly admin = `${environment.apiBaseUrl}/admin/observability`;

  goldenSignals(windowMinutes = 60, points = 30): Envelope<OpsGoldenSignals> {
    return this.http.get<ObsEnvelope<OpsGoldenSignals>>(`${this.admin}/golden-signals`, {
      params: { window_minutes: windowMinutes, points },
    });
  }

  explore(filters: OpsExplorerFilters): Envelope<OpsExplorerResult> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && `${value}` !== '') {
        params = params.set(key, `${value}`);
      }
    }
    return this.http.get<ObsEnvelope<OpsExplorerResult>>(`${this.admin}/explorer`, { params });
  }

  sloReport(): Envelope<OpsSloReport[]> {
    return this.http.get<ObsEnvelope<OpsSloReport[]>>(`${this.admin}/slo`);
  }

  saveSlo(component: string, input: OpsSloInput): Envelope<OpsSloReport> {
    return this.http.put<ObsEnvelope<OpsSloReport>>(`${this.admin}/slo/${component}`, input);
  }

  alertRules(): Envelope<OpsAlertRule[]> {
    return this.http.get<ObsEnvelope<OpsAlertRule[]>>(`${this.admin}/alert-rules`);
  }

  createAlertRule(input: OpsAlertRuleInput): Envelope<OpsAlertRule> {
    return this.http.post<ObsEnvelope<OpsAlertRule>>(`${this.admin}/alert-rules`, input);
  }

  updateAlertRule(id: string, input: OpsAlertRuleInput): Envelope<OpsAlertRule> {
    return this.http.put<ObsEnvelope<OpsAlertRule>>(`${this.admin}/alert-rules/${id}`, input);
  }

  deleteAlertRule(id: string): Envelope<null> {
    return this.http.delete<ObsEnvelope<null>>(`${this.admin}/alert-rules/${id}`);
  }

  incidents(status?: string, severity?: string): Envelope<OpsIncident[]> {
    return this.http.get<ObsEnvelope<OpsIncident[]>>(`${this.admin}/incidents`, {
      params: { ...(status ? { status } : {}), ...(severity ? { severity } : {}) },
    });
  }

  acknowledgeIncident(id: string): Envelope<null> {
    return this.http.post<ObsEnvelope<null>>(`${this.admin}/incidents/${id}/acknowledge`, {});
  }

  resolveIncident(id: string): Envelope<null> {
    return this.http.post<ObsEnvelope<null>>(`${this.admin}/incidents/${id}/resolve`, {});
  }

  publishIncident(id: string, publication: OpsPublication): Envelope<OpsIncident[]> {
    return this.http.put<ObsEnvelope<OpsIncident[]>>(`${this.admin}/incidents/${id}/publication`, publication);
  }

  runbooks(): Envelope<OpsRunbook[]> {
    return this.http.get<ObsEnvelope<OpsRunbook[]>>(`${this.admin}/runbooks`);
  }

  createRunbook(input: OpsRunbookInput): Envelope<OpsRunbook> {
    return this.http.post<ObsEnvelope<OpsRunbook>>(`${this.admin}/runbooks`, input);
  }

  updateRunbook(id: string, input: OpsRunbookInput): Envelope<OpsRunbook> {
    return this.http.put<ObsEnvelope<OpsRunbook>>(`${this.admin}/runbooks/${id}`, input);
  }

  deleteRunbook(id: string): Envelope<null> {
    return this.http.delete<ObsEnvelope<null>>(`${this.admin}/runbooks/${id}`);
  }

  maintenanceWindows(): Envelope<OpsMaintenanceWindow[]> {
    return this.http.get<ObsEnvelope<OpsMaintenanceWindow[]>>(`${this.admin}/maintenance-windows`);
  }

  createMaintenance(input: OpsMaintenanceInput): Envelope<OpsMaintenanceWindow> {
    return this.http.post<ObsEnvelope<OpsMaintenanceWindow>>(`${this.admin}/maintenance-windows`, input);
  }

  updateMaintenance(id: string, input: OpsMaintenanceInput): Envelope<OpsMaintenanceWindow> {
    return this.http.put<ObsEnvelope<OpsMaintenanceWindow>>(`${this.admin}/maintenance-windows/${id}`, input);
  }

  deleteMaintenance(id: string): Envelope<null> {
    return this.http.delete<ObsEnvelope<null>>(`${this.admin}/maintenance-windows/${id}`);
  }

  /** The public status page: no authentication, no tenant. */
  publicStatus(): Envelope<OpsStatusPage> {
    return this.http.get<ObsEnvelope<OpsStatusPage>>(`${environment.apiBaseUrl}/public/status`);
  }
}
