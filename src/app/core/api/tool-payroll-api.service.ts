import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import {
  EmployerCostInput,
  EmployerCostResult,
  NetSalaryInput,
  NetSalaryResult,
  NetSalaryTariff,
} from '../models/tool-payroll.model';

/** The payroll utilities. Nothing is stored; validation errors are shown by the calling tool. */
@Service()
export class ToolPayrollApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools`;

  netSalaryTariffs(year: number): Observable<ApiResponse<NetSalaryTariff[]>> {
    return this.http.get<ApiResponse<NetSalaryTariff[]>>(`${this.base}/net-salary/tariffs`, {
      params: new HttpParams().set('year', year),
    });
  }

  calculateNetSalary(input: NetSalaryInput): Observable<ApiResponse<NetSalaryResult>> {
    return this.http.post<ApiResponse<NetSalaryResult>>(
      `${this.base}/net-salary/calculate`,
      input,
      { context: handleErrorsLocally(422) },
    );
  }

  calculateEmployerCost(input: EmployerCostInput): Observable<ApiResponse<EmployerCostResult>> {
    return this.http.post<ApiResponse<EmployerCostResult>>(
      `${this.base}/employer-cost/calculate`,
      input,
      { context: handleErrorsLocally(422) },
    );
  }

  netSalaryPdf(input: NetSalaryInput): Observable<Blob> {
    return this.http.post(`${this.base}/net-salary/pdf`, input, {
      responseType: 'blob',
      context: handleErrorsLocally(422),
    });
  }

  employerCostPdf(input: EmployerCostInput): Observable<Blob> {
    return this.http.post(`${this.base}/employer-cost/pdf`, input, {
      responseType: 'blob',
      context: handleErrorsLocally(422),
    });
  }
}
