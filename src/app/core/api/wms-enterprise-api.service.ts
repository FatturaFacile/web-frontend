import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  WeBinPatch,
  WeBulkRequest,
  WeCarrierService,
  WeCarrierServicePayload,
  WeContentPayload,
  WeEnvelope,
  WeLabelData,
  WeLabelFormat,
  WeLoadUnit,
  WeLoadUnitFilters,
  WeLoadUnitPayload,
  WeManifest,
  WeManifestCloseRequest,
  WeMap,
  WeMapMetric,
  WeOverview,
  WePage,
  WePutawayResult,
  WeShipment,
  WeMovement,
  WeMovementFilters,
  WeQuant,
  WeQuantFilters,
  WeShipmentPayload,
  WeSplitPayload,
  WeTreeNode,
} from '../models';

type Envelope<T> = Observable<WeEnvelope<T>>;
type Page<T> = Observable<WePage<T>>;

/** Endpoints of the enterprise WMS (issue 154): command center, map, load units, carrier services, shipments, manifests. */
@Service()
export class WmsEnterpriseApiService {
  private readonly http = inject(HttpClient);
  private readonly root = environment.apiBaseUrl;
  private readonly base = `${environment.apiBaseUrl}/wms`;

  // --- Command center and map ---

  getOverview(params: { warehouse_id?: string; days?: number } = {}): Envelope<WeOverview> {
    return this.http.get<WeEnvelope<WeOverview>>(`${this.base}/enterprise/overview`, {
      params: toHttpParams(params),
    });
  }

  getMap(warehouseId: string, metric: WeMapMetric): Envelope<WeMap> {
    return this.http.get<WeEnvelope<WeMap>>(`${this.base}/warehouses/${warehouseId}/map`, {
      params: toHttpParams({ metric }),
    });
  }

  /** Lays out a zone (aisles x racks x shelves x bins) with the bulk generator of the inventory topology. */
  generateBins(warehouseId: string, request: WeBulkRequest): Observable<unknown> {
    return this.http.post(
      `${this.root}/inventory/warehouses/${warehouseId}/locations/bulk`,
      request,
    );
  }

  updateBin(binId: string, patch: WeBinPatch): Observable<unknown> {
    return this.http.patch(`${this.root}/inventory/bins/${binId}`, patch);
  }

  // --- Load units ---

  listLoadUnits(filters: WeLoadUnitFilters = {}): Page<WeLoadUnit> {
    return this.http.get<WePage<WeLoadUnit>>(`${this.base}/load-units`, {
      params: toHttpParams(filters),
    });
  }

  getLoadUnit(id: string): Envelope<WeLoadUnit> {
    return this.http.get<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}`);
  }

  createLoadUnit(payload: WeLoadUnitPayload): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units`, payload);
  }

  deleteLoadUnit(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/load-units/${id}`);
  }

  getLoadUnitTree(id: string): Envelope<WeTreeNode> {
    return this.http.get<WeEnvelope<WeTreeNode>>(`${this.base}/load-units/${id}/tree`);
  }

  packLoadUnit(id: string, payload: WeContentPayload): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/pack`, payload);
  }

  unpackLoadUnit(id: string, payload: WeContentPayload): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/unpack`, payload);
  }

  nestLoadUnit(id: string, targetId: string): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/nest`, {
      target_load_unit_id: targetId,
    });
  }

  unnestLoadUnit(id: string): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/unnest`, {});
  }

  moveLoadUnit(
    id: string,
    destinationBinId: string,
    scannedSourceBarcode?: string,
  ): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/move`, {
      destination_bin_id: destinationBinId,
      scanned_source_barcode: scannedSourceBarcode || null,
    });
  }

  splitLoadUnit(id: string, payload: WeSplitPayload): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/split`, payload);
  }

  mergeLoadUnit(id: string, targetId: string): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/merge`, {
      target_load_unit_id: targetId,
    });
  }

  sealLoadUnit(id: string, sealNumber: string | null): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/seal`, {
      seal_number: sealNumber,
    });
  }

  reopenLoadUnit(id: string): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/reopen`, {});
  }

  damageLoadUnit(id: string, notes: string | null): Envelope<WeLoadUnit> {
    return this.http.post<WeEnvelope<WeLoadUnit>>(`${this.base}/load-units/${id}/damage`, {
      notes,
    });
  }

  /** Label data (payload, printable HTML and ZPL) for the on-screen preview. */
  getLabelPreview(id: string): Envelope<WeLabelData> {
    return this.http.get<WeEnvelope<WeLabelData>>(`${this.base}/load-units/${id}/label`, {
      params: toHttpParams({ format: 'html' }),
    });
  }

  downloadLabel(id: string, format: WeLabelFormat): Observable<Blob> {
    return this.http.get(`${this.base}/load-units/${id}/label`, {
      params: toHttpParams({ format }),
      responseType: 'blob',
    });
  }

  getPutawaySuggestions(id: string, limit = 5): Observable<WePutawayResult> {
    return this.http.get<WePutawayResult>(`${this.base}/load-units/${id}/putaway-suggestions`, {
      params: toHttpParams({ limit }),
    });
  }

  // --- Stock balances and ledger (inventory endpoints) ---

  listQuants(filters: WeQuantFilters = {}): Page<WeQuant> {
    return this.http.get<WePage<WeQuant>>(`${this.root}/inventory/quants`, {
      params: toHttpParams(filters),
    });
  }

  listMovements(filters: WeMovementFilters = {}): Page<WeMovement> {
    return this.http.get<WePage<WeMovement>>(`${this.root}/inventory/movements`, {
      params: toHttpParams(filters),
    });
  }

  // --- Carrier services ---

  listCarrierServices(
    params: { shipping_carrier_id?: string; search?: string } = {},
  ): Page<WeCarrierService> {
    return this.http.get<WePage<WeCarrierService>>(`${this.base}/carrier-services`, {
      params: toHttpParams({ per_page: 100, ...params }),
    });
  }

  createCarrierService(payload: WeCarrierServicePayload): Envelope<WeCarrierService> {
    return this.http.post<WeEnvelope<WeCarrierService>>(`${this.base}/carrier-services`, payload);
  }

  updateCarrierService(id: string, payload: WeCarrierServicePayload): Envelope<WeCarrierService> {
    return this.http.put<WeEnvelope<WeCarrierService>>(
      `${this.base}/carrier-services/${id}`,
      payload,
    );
  }

  deleteCarrierService(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/carrier-services/${id}`);
  }

  /** The carriers of the company (shipping carriers of the inventory module). */
  listCarriers(): Observable<{ data: { id: string; code: string; name: string }[] }> {
    return this.http.get<{ data: { id: string; code: string; name: string }[] }>(
      `${this.root}/inventory/carriers`,
    );
  }

  // --- Shipments and manifests ---

  listShipments(
    params: {
      warehouse_id?: string;
      status?: string;
      search?: string;
      page?: number;
      per_page?: number;
    } = {},
  ): Page<WeShipment> {
    return this.http.get<WePage<WeShipment>>(`${this.base}/shipments`, {
      params: toHttpParams(params),
    });
  }

  createShipment(payload: WeShipmentPayload): Envelope<WeShipment> {
    return this.http.post<WeEnvelope<WeShipment>>(`${this.base}/shipments`, payload);
  }

  getShipment(id: string): Envelope<WeShipment> {
    return this.http.get<WeEnvelope<WeShipment>>(`${this.base}/shipments/${id}`);
  }

  downloadShipmentLabel(id: string, format: WeLabelFormat): Observable<Blob> {
    return this.http.get(`${this.base}/shipments/${id}/label`, {
      params: toHttpParams({ format }),
      responseType: 'blob',
    });
  }

  dispatchShipment(id: string): Envelope<WeShipment> {
    return this.http.post<WeEnvelope<WeShipment>>(`${this.base}/shipments/${id}/dispatch`, {});
  }

  cancelShipment(id: string): Envelope<WeShipment> {
    return this.http.post<WeEnvelope<WeShipment>>(`${this.base}/shipments/${id}/cancel`, {});
  }

  listManifests(
    params: { warehouse_id?: string; shipping_carrier_id?: string; status?: string } = {},
  ): Page<WeManifest> {
    return this.http.get<WePage<WeManifest>>(`${this.base}/manifests`, {
      params: toHttpParams(params),
    });
  }

  closeManifest(request: WeManifestCloseRequest): Envelope<WeManifest> {
    return this.http.post<WeEnvelope<WeManifest>>(`${this.base}/manifests/close`, request);
  }

  downloadManifest(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/manifests/${id}/document`, { responseType: 'blob' });
  }

  dispatchManifest(id: string): Envelope<WeManifest> {
    return this.http.post<WeEnvelope<WeManifest>>(`${this.base}/manifests/${id}/dispatch`, {});
  }
}
