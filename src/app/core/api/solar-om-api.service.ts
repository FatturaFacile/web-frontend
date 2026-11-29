import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  SoAdmDeclaration,
  SoCampaign,
  SoCampaignPayload,
  SoCompletionPayload,
  SoCompliance,
  SoComputeResult,
  SoDefectDetail,
  SoEnvelope,
  SoExecutionPayload,
  SoImportPayload,
  SoImportResult,
  SoInspection,
  SoInvoicePayload,
  SoInvoiceResult,
  SoLiveLoss,
  SoLookups,
  SoModuleSerial,
  SoPlant,
  SoPortfolio,
  SoPortfolioFilters,
  SoSeries,
  SoSla,
  SoSoiling,
  SoThermoMap,
  SoTwin,
  SoWorkOrder,
} from '../models';

type Envelope<T> = Observable<SoEnvelope<T>>;

/** Endpoints of the solar PV and BESS operations and maintenance module (Mod 397). */
@Service()
export class SolarOmApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/solar-om`;

  getLookups(): Envelope<SoLookups> {
    return this.http.get<SoEnvelope<SoLookups>>(`${this.base}/lookups`);
  }

  getPortfolio(filters: SoPortfolioFilters = {}, days = 30): Envelope<SoPortfolio> {
    return this.http.get<SoEnvelope<SoPortfolio>>(`${this.base}/portfolio`, {
      params: toHttpParams({
        ...filters,
        soiling_alert: filters.soiling_alert ? 1 : undefined,
        days,
      }),
    });
  }

  listPlants(): Envelope<SoPlant[]> {
    return this.http.get<SoEnvelope<SoPlant[]>>(`${this.base}/plants`);
  }

  getTwin(plantId: string): Envelope<SoTwin> {
    return this.http.get<SoEnvelope<SoTwin>>(`${this.base}/plants/${plantId}/twin`);
  }

  listModules(stringId: string): Envelope<SoModuleSerial[]> {
    return this.http.get<SoEnvelope<SoModuleSerial[]>>(`${this.base}/strings/${stringId}/modules`);
  }

  getSeries(plantId: string, from: string, to: string): Envelope<SoSeries> {
    return this.http.get<SoEnvelope<SoSeries>>(`${this.base}/plants/${plantId}/series`, {
      params: toHttpParams({ from, to }),
    });
  }

  getLiveLoss(plantId: string): Envelope<SoLiveLoss> {
    return this.http.get<SoEnvelope<SoLiveLoss>>(`${this.base}/plants/${plantId}/live-loss`);
  }

  getSla(plantId: string, from: string, to: string): Envelope<SoSla> {
    return this.http.get<SoEnvelope<SoSla>>(`${this.base}/plants/${plantId}/sla`, {
      params: toHttpParams({ from, to }),
    });
  }

  compute(plantId: string, from?: string, to?: string): Envelope<SoComputeResult> {
    return this.http.post<SoEnvelope<SoComputeResult>>(`${this.base}/plants/${plantId}/compute`, {
      from: from ?? null,
      to: to ?? null,
    });
  }

  // --- Thermography ---

  listInspections(plantId: string): Envelope<SoInspection[]> {
    return this.http.get<SoEnvelope<SoInspection[]>>(`${this.base}/plants/${plantId}/inspections`);
  }

  importInspection(plantId: string, payload: SoImportPayload): Envelope<SoImportResult> {
    return this.http.post<SoEnvelope<SoImportResult>>(
      `${this.base}/plants/${plantId}/inspections/import`,
      payload,
    );
  }

  getThermoMap(
    plantId: string,
    params: {
      inspection_id?: string | null;
      inverter_id?: string | null;
      string_id?: string | null;
    } = {},
  ): Envelope<SoThermoMap> {
    return this.http.get<SoEnvelope<SoThermoMap>>(
      `${this.base}/plants/${plantId}/thermography-map`,
      {
        params: toHttpParams(params),
      },
    );
  }

  getDefect(defectId: string): Envelope<SoDefectDetail> {
    return this.http.get<SoEnvelope<SoDefectDetail>>(`${this.base}/defects/${defectId}`);
  }

  createWorkOrder(defectId: string): Envelope<SoWorkOrder> {
    return this.http.post<SoEnvelope<SoWorkOrder>>(
      `${this.base}/defects/${defectId}/work-order`,
      {},
    );
  }

  generateRmaDossier(defectId: string): Envelope<Record<string, unknown>> {
    return this.http.post<SoEnvelope<Record<string, unknown>>>(
      `${this.base}/defects/${defectId}/rma-dossier`,
      {},
    );
  }

  // --- Washing and mowing ---

  getSoiling(plantId: string): Envelope<SoSoiling> {
    return this.http.get<SoEnvelope<SoSoiling>>(`${this.base}/plants/${plantId}/soiling`);
  }

  listCampaigns(
    params: { plant_id?: string | null; status?: string | null } = {},
  ): Envelope<SoCampaign[]> {
    return this.http.get<SoEnvelope<SoCampaign[]>>(`${this.base}/campaigns`, {
      params: toHttpParams(params),
    });
  }

  createCampaign(plantId: string, payload: SoCampaignPayload): Envelope<SoCampaign> {
    return this.http.post<SoEnvelope<SoCampaign>>(
      `${this.base}/plants/${plantId}/campaigns`,
      payload,
    );
  }

  planCampaign(campaignId: string, scheduledDate: string): Envelope<SoCampaign> {
    return this.http.post<SoEnvelope<SoCampaign>>(`${this.base}/campaigns/${campaignId}/plan`, {
      scheduled_date: scheduledDate,
    });
  }

  executeCampaign(campaignId: string, payload: SoExecutionPayload): Envelope<SoCampaign> {
    return this.http.post<SoEnvelope<SoCampaign>>(
      `${this.base}/campaigns/${campaignId}/execute`,
      payload,
    );
  }

  certifyCampaign(campaignId: string): Envelope<SoCampaign> {
    return this.http.post<SoEnvelope<SoCampaign>>(
      `${this.base}/campaigns/${campaignId}/certify`,
      {},
    );
  }

  // --- Regulatory calendar ---

  listCompliance(
    params: { plant_id?: string | null; status?: string | null; include_completed?: boolean } = {},
  ): Envelope<SoCompliance[]> {
    return this.http.get<SoEnvelope<SoCompliance[]>>(`${this.base}/compliance`, {
      params: toHttpParams({
        ...params,
        include_completed: params.include_completed ? 1 : undefined,
      }),
    });
  }

  generateCompliance(plantId: string): Envelope<{ created: number }> {
    return this.http.post<SoEnvelope<{ created: number }>>(
      `${this.base}/plants/${plantId}/compliance/generate`,
      {},
    );
  }

  completeCompliance(scheduleId: string, payload: SoCompletionPayload): Envelope<SoCompliance> {
    return this.http.post<SoEnvelope<SoCompliance>>(
      `${this.base}/compliance/${scheduleId}/complete`,
      payload,
    );
  }

  submitCompliance(scheduleId: string, portalReference: string | null): Envelope<SoCompliance> {
    return this.http.post<SoEnvelope<SoCompliance>>(
      `${this.base}/compliance/${scheduleId}/submit`,
      {
        portal_reference: portalReference,
      },
    );
  }

  getAdmDeclaration(plantId: string, year: number): Envelope<SoAdmDeclaration> {
    return this.http.get<SoEnvelope<SoAdmDeclaration>>(
      `${this.base}/plants/${plantId}/compliance/adm-declaration`,
      { params: toHttpParams({ year }) },
    );
  }

  exportAdmDeclaration(plantId: string, year: number): Observable<Blob> {
    return this.http.get(`${this.base}/plants/${plantId}/compliance/adm-declaration/csv`, {
      params: toHttpParams({ year }),
      responseType: 'blob',
    });
  }

  // --- Billing ---

  createInvoice(plantId: string, payload: SoInvoicePayload): Envelope<SoInvoiceResult> {
    return this.http.post<SoEnvelope<SoInvoiceResult>>(
      `${this.base}/plants/${plantId}/invoices`,
      payload,
    );
  }
}
