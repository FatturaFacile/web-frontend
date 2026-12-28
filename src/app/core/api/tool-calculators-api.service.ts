import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import {
  MarginInput,
  MarginResult,
  TeleworkInput,
  TeleworkResult,
  VatCalculation,
  VatCalculatorInput,
  VatRates,
  WorkingHoursInput,
  WorkingHoursResult,
} from '../models/tool-calculators.model';

/** The stateless calculators of the utilities. Validation errors are shown by the calling tool. */
@Service()
export class ToolCalculatorsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools`;

  vatRates(onDate?: string): Observable<ApiResponse<VatRates>> {
    return this.http.get<ApiResponse<VatRates>>(`${this.base}/vat-calculator/rates`, {
      params: onDate ? new HttpParams().set('on_date', onDate) : undefined,
    });
  }

  calculateVat(input: VatCalculatorInput): Observable<ApiResponse<VatCalculation>> {
    return this.calculate<VatCalculation>('vat-calculator', input);
  }

  calculateMargin(input: MarginInput): Observable<ApiResponse<MarginResult>> {
    return this.calculate<MarginResult>('margin-calculator', input);
  }

  calculateWorkingHours(input: WorkingHoursInput): Observable<ApiResponse<WorkingHoursResult>> {
    return this.calculate<WorkingHoursResult>('working-hours', input);
  }

  calculateTelework(input: TeleworkInput): Observable<ApiResponse<TeleworkResult>> {
    return this.calculate<TeleworkResult>('telework', input);
  }

  workingHoursPdf(input: WorkingHoursInput): Observable<Blob> {
    return this.pdf('working-hours', input);
  }

  teleworkPdf(input: TeleworkInput): Observable<Blob> {
    return this.pdf('telework', input);
  }

  private calculate<T>(tool: string, input: object): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(`${this.base}/${tool}/calculate`, input, {
      context: handleErrorsLocally(422),
    });
  }

  private pdf(tool: string, input: object): Observable<Blob> {
    return this.http.post(`${this.base}/${tool}/pdf`, input, {
      responseType: 'blob',
      context: handleErrorsLocally(422),
    });
  }
}
