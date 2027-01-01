import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { toHttpParams } from '@core/http/http-params.utils';
import {
  AnswerInput,
  Certification,
  CertificationCatalog,
  CertificationInput,
  CertificationsResult,
  DataEnvelope,
  ExportFormat,
  IdentifierCheck,
  IdentifierType,
  Onboarding,
  OverrideInput,
  PoEligibility,
  PoEvaluation,
  PoOverride,
  PoStage,
  RatingCurrent,
  RatingRecalculation,
  RatingSettings,
  RatingSnapshot,
  RegistryFilters,
  RegistryPage,
  RegistryQuery,
  SupplierProfile,
  SupplierProfileInput,
  VerificationStatus,
  ViesResult,
  ZefixResult,
} from '@domain/procurement/supplier-master.models';
import { environment } from '@env';
import { forkJoin, map, Observable } from 'rxjs';

/** Typed HTTP gateway of the supplier master, certifications, ESG onboarding and vendor rating (Mod 043). */
@Injectable({ providedIn: 'root' })
export class SupplierMasterApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/procurement/supplier-master`;

  registry(query: RegistryQuery = {}): Observable<RegistryPage> {
    return this.http
      .get<RegistryPage>(`${this.base}/suppliers`, { params: toHttpParams({ ...query }) })
      .pipe(map((res) => ({ data: res.data ?? [], meta: res.meta })));
  }

  /** The registry as CSV, Excel or PDF with the filters of the list. */
  exportRegistry(format: ExportFormat, filters: RegistryFilters = {}): Observable<Blob> {
    return this.http.get(`${this.base}/export`, {
      params: toHttpParams({ ...filters, format }),
      responseType: 'blob',
    });
  }

  profile(supplierId: string): Observable<SupplierProfile> {
    return this.http
      .get<DataEnvelope<SupplierProfile>>(`${this.base}/suppliers/${supplierId}/profile`)
      .pipe(map((res) => res.data));
  }

  saveProfile(supplierId: string, input: SupplierProfileInput): Observable<SupplierProfile> {
    return this.http
      .put<DataEnvelope<SupplierProfile>>(`${this.base}/suppliers/${supplierId}/profile`, input)
      .pipe(map((res) => res.data));
  }

  validateIdentifier(type: IdentifierType, value: string): Observable<IdentifierCheck> {
    return this.http
      .post<DataEnvelope<IdentifierCheck>>(`${this.base}/validate-identifier`, { type, value })
      .pipe(map((res) => res.data));
  }

  zefix(lookup: { uid?: string; name?: string; supplier_id?: string }): Observable<ZefixResult> {
    return this.http
      .post<DataEnvelope<ZefixResult>>(`${this.base}/lookups/zefix`, lookup)
      .pipe(map((res) => res.data));
  }

  vies(lookup: {
    country_code: string;
    vat_number: string;
    supplier_id?: string;
  }): Observable<ViesResult> {
    return this.http
      .post<DataEnvelope<ViesResult>>(`${this.base}/lookups/vies`, lookup)
      .pipe(map((res) => res.data));
  }

  certificationCatalog(): Observable<CertificationCatalog> {
    return this.http
      .get<DataEnvelope<CertificationCatalog>>(`${this.base}/certification-types`)
      .pipe(map((res) => res.data));
  }

  certifications(supplierId: string): Observable<CertificationsResult> {
    return this.http.get<CertificationsResult>(`${this.base}/suppliers/${supplierId}/certifications`);
  }

  addCertification(supplierId: string, input: CertificationInput): Observable<Certification> {
    return this.http
      .post<DataEnvelope<Certification>>(`${this.base}/suppliers/${supplierId}/certifications`, input)
      .pipe(map((res) => res.data));
  }

  updateCertification(id: string, input: CertificationInput): Observable<Certification> {
    return this.http
      .put<DataEnvelope<Certification>>(`${this.base}/certifications/${id}`, input)
      .pipe(map((res) => res.data));
  }

  verifyCertification(id: string, status: VerificationStatus): Observable<Certification> {
    return this.http
      .post<DataEnvelope<Certification>>(`${this.base}/certifications/${id}/verify`, {
        verification_status: status,
      })
      .pipe(map((res) => res.data));
  }

  deleteCertification(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/certifications/${id}`);
  }

  onboarding(supplierId: string): Observable<Onboarding | null> {
    return this.http
      .get<DataEnvelope<Onboarding | null>>(`${this.base}/suppliers/${supplierId}/onboarding`)
      .pipe(map((res) => res.data));
  }

  startOnboarding(supplierId: string): Observable<Onboarding> {
    return this.http
      .post<DataEnvelope<Onboarding>>(`${this.base}/suppliers/${supplierId}/onboarding`, {})
      .pipe(map((res) => res.data));
  }

  saveAnswers(onboardingId: string, answers: AnswerInput[]): Observable<Onboarding> {
    return this.http
      .put<DataEnvelope<Onboarding>>(`${this.base}/onboardings/${onboardingId}/answers`, { answers })
      .pipe(map((res) => res.data));
  }

  submitOnboarding(onboardingId: string): Observable<Onboarding> {
    return this.http
      .post<DataEnvelope<Onboarding>>(`${this.base}/onboardings/${onboardingId}/submit`, {})
      .pipe(map((res) => res.data));
  }

  decideOnboarding(
    onboardingId: string,
    decision: 'approve' | 'reject',
    notes: string | null,
  ): Observable<Onboarding> {
    return this.http
      .post<DataEnvelope<Onboarding>>(`${this.base}/onboardings/${onboardingId}/decision`, {
        decision,
        notes,
      })
      .pipe(map((res) => res.data));
  }

  rating(supplierId: string): Observable<RatingCurrent> {
    return this.http
      .get<DataEnvelope<RatingCurrent>>(`${this.base}/suppliers/${supplierId}/rating`)
      .pipe(map((res) => res.data));
  }

  ratingHistory(supplierId: string): Observable<RatingSnapshot[]> {
    return this.http
      .get<DataEnvelope<RatingSnapshot[]>>(`${this.base}/suppliers/${supplierId}/rating/history`)
      .pipe(map((res) => res.data ?? []));
  }

  recalculateRating(supplierId: string): Observable<RatingRecalculation> {
    return this.http
      .post<DataEnvelope<RatingRecalculation>>(
        `${this.base}/suppliers/${supplierId}/rating/recalculate`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  recalculateAllRatings(): Observable<number> {
    return this.http
      .post<DataEnvelope<{ rated: number }>>(`${this.base}/ratings/recalculate`, {})
      .pipe(map((res) => res.data.rated));
  }

  /** Every purchase order stage of a supplier: the API answers one stage per call. */
  eligibility(supplierId: string): Observable<PoEligibility> {
    return forkJoin({
      create: this.stageEligibility(supplierId, 'create'),
      approve: this.stageEligibility(supplierId, 'approve'),
      issue: this.stageEligibility(supplierId, 'issue'),
      payment: this.stageEligibility(supplierId, 'payment'),
    });
  }

  /** The evaluation of one stage. */
  stageEligibility(supplierId: string, stage: PoStage): Observable<PoEvaluation> {
    return this.http
      .get<DataEnvelope<PoEvaluation>>(`${this.base}/suppliers/${supplierId}/po-eligibility`, {
        params: toHttpParams({ stage }),
      })
      .pipe(map((res) => res.data));
  }

  overrides(supplierId: string): Observable<PoOverride[]> {
    return this.http
      .get<DataEnvelope<PoOverride[]>>(`${this.base}/suppliers/${supplierId}/overrides`)
      .pipe(map((res) => res.data ?? []));
  }

  grantOverride(supplierId: string, input: OverrideInput): Observable<PoOverride> {
    return this.http
      .post<DataEnvelope<PoOverride>>(`${this.base}/suppliers/${supplierId}/overrides`, input)
      .pipe(map((res) => res.data));
  }

  revokeOverride(id: string): Observable<PoOverride> {
    return this.http
      .post<DataEnvelope<PoOverride>>(`${this.base}/overrides/${id}/revoke`, {})
      .pipe(map((res) => res.data));
  }

  settings(): Observable<RatingSettings> {
    return this.http
      .get<DataEnvelope<RatingSettings>>(`${this.base}/settings`)
      .pipe(map((res) => res.data));
  }

  saveSettings(settings: RatingSettings): Observable<RatingSettings> {
    return this.http
      .put<DataEnvelope<RatingSettings>>(`${this.base}/settings`, settings)
      .pipe(map((res) => res.data));
  }
}
