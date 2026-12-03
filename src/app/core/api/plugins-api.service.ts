import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  PlgCatalogFilters,
  PlgCatalogPlugin,
  PlgEnvelope,
  PlgExecution,
  PlgInstallPayload,
  PlgInstalledPlugin,
  PlgLogFilters,
  PlgSettings,
  PlgSlot,
  PlgUpgradePayload,
} from '../models';

type Envelope<T> = Observable<PlgEnvelope<T>>;

/** Endpoints of the plugin framework and marketplace (Mod 106). */
@Service()
export class PluginsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/plugins`;

  // --- Catalog ---

  getCatalog(filters: PlgCatalogFilters = {}): Envelope<PlgCatalogPlugin[]> {
    return this.http.get<PlgEnvelope<PlgCatalogPlugin[]>>(`${this.base}/catalog`, {
      params: toHttpParams(filters),
    });
  }

  getCatalogPlugin(pluginId: string): Envelope<PlgCatalogPlugin> {
    return this.http.get<PlgEnvelope<PlgCatalogPlugin>>(
      `${this.base}/catalog/${encodeURIComponent(pluginId)}`,
    );
  }

  // --- Installed plugins ---

  getInstalled(): Envelope<PlgInstalledPlugin[]> {
    return this.http.get<PlgEnvelope<PlgInstalledPlugin[]>>(`${this.base}/installed`);
  }

  install(payload: PlgInstallPayload): Envelope<PlgInstalledPlugin> {
    return this.http.post<PlgEnvelope<PlgInstalledPlugin>>(`${this.base}/installed`, payload);
  }

  upgrade(id: string, payload: PlgUpgradePayload): Envelope<PlgInstalledPlugin> {
    return this.http.post<PlgEnvelope<PlgInstalledPlugin>>(
      `${this.base}/installed/${id}/upgrade`,
      payload,
    );
  }

  configure(id: string, settings: PlgSettings): Envelope<PlgInstalledPlugin> {
    return this.http.put<PlgEnvelope<PlgInstalledPlugin>>(`${this.base}/installed/${id}/settings`, {
      settings,
    });
  }

  setEnabled(id: string, enabled: boolean): Envelope<PlgInstalledPlugin> {
    return this.http.patch<PlgEnvelope<PlgInstalledPlugin>>(`${this.base}/installed/${id}/status`, {
      enabled,
    });
  }

  resetCircuitBreaker(id: string): Envelope<PlgInstalledPlugin> {
    return this.http.post<PlgEnvelope<PlgInstalledPlugin>>(
      `${this.base}/installed/${id}/circuit-breaker/reset`,
      {},
    );
  }

  // --- Audit and slots ---

  getExecutions(filters: PlgLogFilters = {}): Envelope<PlgExecution[]> {
    return this.http.get<PlgEnvelope<PlgExecution[]>>(`${this.base}/executions`, {
      params: toHttpParams(filters),
    });
  }

  getSlot(slot: string): Envelope<PlgSlot> {
    return this.http.get<PlgEnvelope<PlgSlot>>(`${this.base}/slots/${encodeURIComponent(slot)}`);
  }
}
