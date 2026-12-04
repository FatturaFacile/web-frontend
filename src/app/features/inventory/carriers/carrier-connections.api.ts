import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  CarrierConnection,
  CarrierConnectionPayload,
  CarrierConnectionTest,
  CarrierDriverDefinition,
  CarrierRateQuote,
  CarrierRateRequest,
} from './carrier-connections.models';

/** Carrier drivers, per-tenant connection settings, connection test and rate quotes. */
@Service()
export class CarrierConnectionsApiService {
  private readonly http = inject(HttpClient);
  private readonly root = `${environment.apiBaseUrl}/inventory`;

  listDrivers(): Observable<{ data: CarrierDriverDefinition[] }> {
    return this.http.get<{ data: CarrierDriverDefinition[] }>(`${this.root}/carrier-drivers`);
  }

  listCarriers(): Observable<{ data: CarrierConnection[] }> {
    return this.http.get<{ data: CarrierConnection[] }>(`${this.root}/carriers`);
  }

  createCarrier(payload: CarrierConnectionPayload): Observable<CarrierConnection> {
    return this.http.post<CarrierConnection>(`${this.root}/carriers`, payload);
  }

  updateCarrier(id: string, payload: CarrierConnectionPayload): Observable<CarrierConnection> {
    return this.http.put<CarrierConnection>(`${this.root}/carriers/${id}`, payload);
  }

  testConnection(id: string): Observable<CarrierConnectionTest> {
    return this.http.post<CarrierConnectionTest>(`${this.root}/carriers/${id}/test-connection`, {});
  }

  quoteRates(id: string, request: CarrierRateRequest): Observable<{ data: CarrierRateQuote[] }> {
    return this.http.post<{ data: CarrierRateQuote[] }>(
      `${this.root}/carriers/${id}/rates`,
      request,
    );
  }
}
