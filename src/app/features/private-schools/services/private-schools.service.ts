import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { environment } from '@env';
import { Observable, tap } from 'rxjs';

export interface AcademicYearDto {
  id: string;
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  grading_system: 'it_decimal' | 'ch_half_point' | 'ib_diploma' | 'a_level';
}

export interface SchoolClassDto {
  id: string;
  academic_year_id: string;
  code: string;
  name: string;
  school_level: string;
  section?: string;
  track_code?: string;
  capacity: number;
}

export interface EnrollmentContractDto {
  id: string;
  contract_number: string;
  school_level: string;
  status: string;
  net_annual_total_cents: number;
  installment_count: number;
  arrears_locked: boolean;
  fiscal_regime: 'IT' | 'CH';
  student?: { first_name: string; last_name: string; student_code: string };
  school_class?: { code: string; name: string };
}

export interface TuitionInstallmentDto {
  id: string;
  contract_id: string;
  installment_number: number;
  due_date: string;
  amount_cents: number;
  stamp_duty_cents: number;
  paid_amount_cents: number;
  status: 'pending' | 'paid' | 'partial' | 'overdue';
  payment_rail: 'sepa_sdd' | 'ch_lsv' | 'ch_qr_bill' | 'pagopa';
  vat_exemption_code: string;
}

export interface ReportCardDto {
  id: string;
  student_id: string;
  class_id: string;
  term_period: string;
  status: 'draft' | 'published';
  conduct_grade?: number;
  school_credits?: number;
  global_evaluation?: string;
  outcome: 'promoted' | 'remediation' | 'retained';
  principal_signature_hash?: string;
  student?: { first_name: string; last_name: string };
}

export interface MinisterialExportDto {
  id: string;
  export_type: 'it_sidi_mim' | 'it_ade_730' | 'ch_ust_bfs';
  format: string;
  tax_year?: number;
  record_count: number;
  total_amount_cents: number;
  file_name: string;
  content_payload: string;
  generated_at: string;
}

@Injectable({ providedIn: 'root' })
export class PrivateSchoolsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/private-schools`;

  readonly academicYears = signal<AcademicYearDto[]>([]);
  readonly classes = signal<SchoolClassDto[]>([]);
  readonly enrollments = signal<EnrollmentContractDto[]>([]);
  readonly installments = signal<TuitionInstallmentDto[]>([]);
  readonly reportCards = signal<ReportCardDto[]>([]);
  readonly exportsHistory = signal<MinisterialExportDto[]>([]);

  loadAcademicYears(): Observable<{ data: AcademicYearDto[] }> {
    return this.http
      .get<{ data: AcademicYearDto[] }>(`${this.baseUrl}/academic-years`)
      .pipe(tap((res) => this.academicYears.set(res.data)));
  }

  loadClasses(): Observable<{ data: SchoolClassDto[] }> {
    return this.http
      .get<{ data: SchoolClassDto[] }>(`${this.baseUrl}/classes`)
      .pipe(tap((res) => this.classes.set(res.data)));
  }

  loadEnrollments(): Observable<{ data: EnrollmentContractDto[] }> {
    return this.http
      .get<{ data: EnrollmentContractDto[] }>(`${this.baseUrl}/enrollments`)
      .pipe(tap((res) => this.enrollments.set(res.data)));
  }

  overrideArrearsLock(contractId: string, reason: string): Observable<{ data: EnrollmentContractDto }> {
    return this.http.post<{ data: EnrollmentContractDto }>(
      `${this.baseUrl}/enrollments/${contractId}/override-arrears`,
      { reason },
    );
  }

  loadInstallments(status?: string): Observable<{ data: TuitionInstallmentDto[] }> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.http
      .get<{ data: TuitionInstallmentDto[] }>(`${this.baseUrl}/installments${query}`)
      .pipe(tap((res) => this.installments.set(res.data)));
  }

  markInstallmentPaid(installmentId: string, paidAmountCents: number): Observable<{ data: TuitionInstallmentDto }> {
    return this.http.post<{ data: TuitionInstallmentDto }>(
      `${this.baseUrl}/installments/${installmentId}/pay`,
      { paid_amount_cents: paidAmountCents },
    );
  }

  signInLesson(payload: Record<string, unknown>): Observable<{ data: unknown }> {
    return this.http.post<{ data: unknown }>(`${this.baseUrl}/register/lessons`, payload);
  }

  recordAttendance(payload: Record<string, unknown>): Observable<{ data: unknown }> {
    return this.http.post<{ data: unknown }>(`${this.baseUrl}/register/attendance`, payload);
  }

  storeGrade(payload: Record<string, unknown>): Observable<{ data: unknown }> {
    return this.http.post<{ data: unknown }>(`${this.baseUrl}/register/grades`, payload);
  }

  loadReportCards(): Observable<{ data: ReportCardDto[] }> {
    return this.http
      .get<{ data: ReportCardDto[] }>(`${this.baseUrl}/report-cards`)
      .pipe(tap((res) => this.reportCards.set(res.data)));
  }

  ratifyAndPublishReportCard(reportCardId: string): Observable<{ data: ReportCardDto }> {
    return this.http.post<{ data: ReportCardDto }>(
      `${this.baseUrl}/report-cards/${reportCardId}/ratify-publish`,
      {},
    );
  }

  loadExportsHistory(): Observable<{ data: MinisterialExportDto[] }> {
    return this.http
      .get<{ data: MinisterialExportDto[] }>(`${this.baseUrl}/exports`)
      .pipe(tap((res) => this.exportsHistory.set(res.data)));
  }

  exportSidiMim(academicYearId: string, format: 'csv' | 'xml'): Observable<{ data: MinisterialExportDto }> {
    return this.http.post<{ data: MinisterialExportDto }>(`${this.baseUrl}/exports/sidi-mim`, {
      academic_year_id: academicYearId,
      format,
    });
  }

  exportAde730(taxYear: number): Observable<{ data: MinisterialExportDto }> {
    return this.http.post<{ data: MinisterialExportDto }>(`${this.baseUrl}/exports/ade-730`, {
      tax_year: taxYear,
    });
  }

  exportUstBfs(academicYearId: string): Observable<{ data: MinisterialExportDto }> {
    return this.http.post<{ data: MinisterialExportDto }>(`${this.baseUrl}/exports/ust-bfs`, {
      academic_year_id: academicYearId,
    });
  }
}
