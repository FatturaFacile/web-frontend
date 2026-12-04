import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  FleetAciTariff,
  FleetAssignVehicleRequest,
  FleetComplianceDeadline,
  FleetCostAnalytics,
  FleetExpense,
  FleetExpenseFilters,
  FleetExpenseRequest,
  FleetFiscalAssignment,
  FleetFiscalPreview,
  FleetFiscalPreviewRequest,
  FleetFiscalVehicle,
  FleetFiscalVehicleRequest,
  FleetFringeCalculation,
  FleetFringeResult,
  FleetFringeTotals,
  FleetImportRequest,
  FleetImportSummary,
  FleetPoolAvailability,
  FleetPoolBooking,
  FleetPoolBookingRequest,
  FleetResponse,
  FleetSwissVatRegistration,
  FleetUpcoming,
} from '../models';

/** Fleet fiscal management (Mod 110): vehicles with their fiscal profile, compliance, expenses, fringe benefit and pool bookings. */
@Service()
export class FleetFiscalApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fleet`;

  // Registry
  getVehicles(filters?: {
    status?: string;
    powertrain_type?: string;
    usage_classification?: string;
    fiscal_jurisdiction?: string;
    search?: string;
    per_page?: number;
  }): Observable<FleetResponse<FleetFiscalVehicle[]>> {
    return this.http.get<FleetResponse<FleetFiscalVehicle[]>>(`${this.base}/vehicles`, {
      params: this.params(filters),
    });
  }

  createVehicle(payload: FleetFiscalVehicleRequest): Observable<FleetResponse<FleetFiscalVehicle>> {
    return this.http.post<FleetResponse<FleetFiscalVehicle>>(`${this.base}/vehicles`, payload);
  }

  updateVehicle(
    id: string,
    payload: Partial<FleetFiscalVehicleRequest>,
  ): Observable<FleetResponse<FleetFiscalVehicle>> {
    return this.http.put<FleetResponse<FleetFiscalVehicle>>(`${this.base}/vehicles/${id}`, payload);
  }

  assignVehicle(
    id: string,
    payload: FleetAssignVehicleRequest,
  ): Observable<FleetResponse<FleetFiscalAssignment>> {
    return this.http.post<FleetResponse<FleetFiscalAssignment>>(
      `${this.base}/vehicles/${id}/assign`,
      payload,
    );
  }

  getAssignmentHistory(vehicleId: string): Observable<FleetResponse<FleetFiscalAssignment[]>> {
    return this.http.get<FleetResponse<FleetFiscalAssignment[]>>(`${this.base}/assignments`, {
      params: this.params({ vehicle_id: vehicleId, per_page: 100 }),
    });
  }

  // Fiscal rules
  previewFiscal(payload: FleetFiscalPreviewRequest): Observable<FleetResponse<FleetFiscalPreview>> {
    return this.http.post<FleetResponse<FleetFiscalPreview>>(
      `${this.base}/fiscal/preview`,
      payload,
    );
  }

  getAciTariffs(filters?: {
    powertrain_type?: string;
    make?: string;
    per_page?: number;
  }): Observable<FleetResponse<FleetAciTariff[]>> {
    return this.http.get<FleetResponse<FleetAciTariff[]>>(`${this.base}/aci-tariffs`, {
      params: this.params(filters),
    });
  }

  // Compliance and analytics
  getUpcoming(vehicleId?: string): Observable<FleetResponse<FleetUpcoming>> {
    return this.http.get<FleetResponse<FleetUpcoming>>(`${this.base}/compliance/upcoming`, {
      params: this.params({ vehicle_id: vehicleId }),
    });
  }

  getComplianceDeadlines(filters?: {
    vehicle_id?: string;
    deadline_type?: string;
    status?: string;
    expiring?: number;
    expired?: boolean;
    per_page?: number;
  }): Observable<FleetResponse<FleetComplianceDeadline[]>> {
    return this.http.get<FleetResponse<FleetComplianceDeadline[]>>(`${this.base}/deadlines`, {
      params: this.params(filters),
    });
  }

  completeDeadline(
    id: string,
    notes?: string | null,
  ): Observable<FleetResponse<FleetComplianceDeadline>> {
    return this.http.post<FleetResponse<FleetComplianceDeadline>>(
      `${this.base}/deadlines/${id}/complete`,
      notes ? { notes } : {},
    );
  }

  renewDeadline(
    id: string,
    payload: {
      expires_on: string;
      cost?: string | null;
      provider?: string | null;
      reference?: string | null;
    },
  ): Observable<FleetResponse<FleetComplianceDeadline>> {
    return this.http.post<FleetResponse<FleetComplianceDeadline>>(
      `${this.base}/deadlines/${id}/renew`,
      payload,
    );
  }

  getCostAnalytics(filters?: {
    from?: string;
    to?: string;
    vehicle_id?: string;
  }): Observable<FleetResponse<FleetCostAnalytics>> {
    return this.http.get<FleetResponse<FleetCostAnalytics>>(`${this.base}/analytics/cost-per-km`, {
      params: this.params(filters),
    });
  }

  // Expenses and imports
  getExpenses(filters?: FleetExpenseFilters): Observable<FleetResponse<FleetExpense[]>> {
    return this.http.get<FleetResponse<FleetExpense[]>>(`${this.base}/expenses`, {
      params: this.params(filters),
    });
  }

  createExpense(payload: FleetExpenseRequest): Observable<FleetResponse<FleetExpense>> {
    return this.http.post<FleetResponse<FleetExpense>>(`${this.base}/expenses`, payload);
  }

  linkExpenseInvoice(
    id: string,
    vendorInvoiceId: string,
    useInvoiceAmounts: boolean,
  ): Observable<FleetResponse<FleetExpense>> {
    return this.http.post<FleetResponse<FleetExpense>>(`${this.base}/expenses/${id}/link-invoice`, {
      vendor_invoice_id: vendorInvoiceId,
      use_invoice_amounts: useInvoiceAmounts,
    });
  }

  deleteExpense(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/expenses/${id}`);
  }

  importExpenses(request: FleetImportRequest): Observable<FleetResponse<FleetImportSummary>> {
    const form = new FormData();
    if (request.file) {
      form.append('file', request.file);
    }
    if (request.csv_content) {
      form.append('csv_content', request.csv_content);
    }
    form.append('provider', request.provider);
    form.append('dry_run', request.dry_run ? '1' : '0');
    if (request.default_vat_rate) {
      form.append('default_vat_rate', request.default_vat_rate);
    }
    for (const [field, header] of Object.entries(request.column_mapping ?? {})) {
      if (header) {
        form.append(`column_mapping[${field}]`, header);
      }
    }

    return this.http.post<FleetResponse<FleetImportSummary>>(`${this.base}/expenses/import`, form);
  }

  // Fringe benefit
  getFringeBenefits(
    period: string,
    jurisdiction?: string,
  ): Observable<{
    data: FleetFringeResult[];
    meta: { period: string; totals: Record<string, FleetFringeTotals> };
  }> {
    return this.http.get<{
      data: FleetFringeResult[];
      meta: { period: string; totals: Record<string, FleetFringeTotals> };
    }>(`${this.base}/fringe-benefits`, {
      params: this.params({ period, jurisdiction }),
    });
  }

  calculateFringeBenefits(
    period: string,
    syncPayroll: boolean,
  ): Observable<FleetResponse<FleetFringeCalculation>> {
    return this.http.post<FleetResponse<FleetFringeCalculation>>(
      `${this.base}/fringe-benefits/calculate`,
      { period, sync_payroll: syncPayroll },
    );
  }

  registerSwissVat(year: number): Observable<FleetResponse<FleetSwissVatRegistration>> {
    return this.http.post<FleetResponse<FleetSwissVatRegistration>>(
      `${this.base}/fringe-benefits/swiss-vat`,
      { year },
    );
  }

  // Pool bookings
  getPoolBookings(filters?: {
    vehicle_id?: string;
    employee_id?: string;
    status?: string;
    from?: string;
    to?: string;
    per_page?: number;
  }): Observable<FleetResponse<FleetPoolBooking[]>> {
    return this.http.get<FleetResponse<FleetPoolBooking[]>>(`${this.base}/pool-bookings`, {
      params: this.params(filters),
    });
  }

  getPoolAvailability(
    from: string,
    to: string,
  ): Observable<FleetResponse<FleetPoolAvailability[]>> {
    return this.http.get<FleetResponse<FleetPoolAvailability[]>>(
      `${this.base}/pool-bookings/availability`,
      { params: this.params({ from, to }) },
    );
  }

  bookPoolVehicle(payload: FleetPoolBookingRequest): Observable<FleetResponse<FleetPoolBooking>> {
    return this.http.post<FleetResponse<FleetPoolBooking>>(`${this.base}/pool-bookings`, payload);
  }

  startPoolBooking(
    id: string,
    payload: { start_odometer_km?: number | null; damage_check_notes?: string | null },
  ): Observable<FleetResponse<FleetPoolBooking>> {
    return this.http.post<FleetResponse<FleetPoolBooking>>(
      `${this.base}/pool-bookings/${id}/start`,
      payload,
    );
  }

  completePoolBooking(
    id: string,
    payload: {
      end_odometer_km: number;
      start_odometer_km?: number | null;
      damage_check_notes?: string | null;
    },
  ): Observable<FleetResponse<FleetPoolBooking>> {
    return this.http.post<FleetResponse<FleetPoolBooking>>(
      `${this.base}/pool-bookings/${id}/complete`,
      payload,
    );
  }

  cancelPoolBooking(id: string): Observable<FleetResponse<FleetPoolBooking>> {
    return this.http.post<FleetResponse<FleetPoolBooking>>(
      `${this.base}/pool-bookings/${id}/cancel`,
      {},
    );
  }

  private params(values?: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
      }
    }
    return params;
  }
}
