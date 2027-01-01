import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import { toHttpParams } from '@core/http/http-params.utils';
import { Page } from '@domain/supplier-portal/common.models';
import {
  ApproveDocumentInput,
  CatalogueEntry,
  ComplianceDocument,
  ComplianceDocumentsQuery,
  ComplianceOverride,
  ComplianceReviewDocument,
  ComplianceSuppliersQuery,
  ComplianceSupplierSummary,
  Dossier,
  GrantOverrideInput,
  InvitePortalUserInput,
  PortalUser,
  RejectDocumentInput,
} from '@domain/supplier-portal/qualification.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  CatalogueEntryDto,
  ComplianceDocumentDto,
  ComplianceOverrideDto,
  ComplianceReviewDocumentDto,
  ComplianceSupplierSummaryDto,
  DossierDto,
  PortalUserDto,
} from './qualification.dto';
import {
  mapCatalogueEntry,
  mapDocument,
  mapDossier,
  mapOverride,
  mapPortalUser,
  mapReviewDocument,
  mapSupplierSummary,
  toApproveBody,
  toGrantOverrideBody,
  toInviteBody,
  toRejectBody,
} from './qualification.mapper';
import { mapPage, WireItem, WireList } from './wire.utils';

/** Business rule answers (409 conflicts) are shown by the caller with their translated code, not by the global toast. */
const OWN_CONFLICTS = { context: handleErrorsLocally(403, 404, 409) };

/** Typed HTTP gateway of the compliance dossier, the document review, the emergency overrides and the portal users. */
@Injectable({ providedIn: 'root' })
export class QualificationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal`;

  suppliers(query: ComplianceSuppliersQuery = {}): Observable<Page<ComplianceSupplierSummary>> {
    const blocked = query.blocked === null || query.blocked === undefined ? undefined : query.blocked ? 1 : 0;
    return this.http
      .get<WireList<ComplianceSupplierSummaryDto>>(`${this.base}/compliance/suppliers`, {
        params: toHttpParams({ blocked, page: query.page, per_page: query.perPage }),
      })
      .pipe(map((body) => mapPage(body, mapSupplierSummary)));
  }

  /** The documents of every supplier, by verification status and criticality. */
  documents(query: ComplianceDocumentsQuery = {}): Observable<Page<ComplianceReviewDocument>> {
    return this.http
      .get<WireList<ComplianceReviewDocumentDto>>(`${this.base}/compliance/documents`, {
        params: toHttpParams({
          verification_status: query.verificationStatus ?? undefined,
          criticality: query.criticality ?? undefined,
          expiring_within_days: query.expiringWithinDays ?? undefined,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapReviewDocument)));
  }

  /** The standard documents of Italian and Swiss suppliers. */
  catalogue(): Observable<CatalogueEntry[]> {
    return this.http
      .get<WireList<CatalogueEntryDto>>(`${this.base}/compliance/catalogue`)
      .pipe(map((body) => (body.data ?? []).map(mapCatalogueEntry)));
  }

  /** Adds the standard documents of Italy and Switzerland that are not required yet. */
  seedStandardDocuments(): Observable<void> {
    return this.http.post(`${this.base}/document-requirements/seed-defaults`, {}, OWN_CONFLICTS).pipe(map(() => undefined));
  }

  dossier(supplierId: string): Observable<Dossier> {
    return this.http
      .get<WireItem<DossierDto>>(`${this.base}/suppliers/${supplierId}/compliance`)
      .pipe(map((body) => mapDossier(body.data)));
  }

  history(supplierId: string, requirementId: string): Observable<ComplianceDocument[]> {
    return this.http
      .get<WireList<ComplianceDocumentDto>>(
        `${this.base}/suppliers/${supplierId}/compliance/requirements/${requirementId}/history`,
      )
      .pipe(map((body) => (body.data ?? []).map(mapDocument)));
  }

  /** The file as the secure preview endpoint serves it (inline, `nosniff`), fetched through the HTTP client so the interceptors add the credentials. */
  previewDocument(documentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/documents/${documentId}/preview`, { responseType: 'blob' });
  }

  downloadDocument(documentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/documents/${documentId}/download`, { responseType: 'blob' });
  }

  approveDocument(documentId: string, input: ApproveDocumentInput): Observable<ComplianceDocument> {
    return this.http
      .post<WireItem<ComplianceDocumentDto>>(`${this.base}/documents/${documentId}/accept`, toApproveBody(input), OWN_CONFLICTS)
      .pipe(map((body) => mapDocument(body.data)));
  }

  rejectDocument(documentId: string, input: RejectDocumentInput): Observable<ComplianceDocument> {
    return this.http
      .post<WireItem<ComplianceDocumentDto>>(`${this.base}/documents/${documentId}/reject`, toRejectBody(input), OWN_CONFLICTS)
      .pipe(map((body) => mapDocument(body.data)));
  }

  overrides(supplierId: string, activeOnly = false): Observable<ComplianceOverride[]> {
    return this.http
      .get<WireList<ComplianceOverrideDto>>(`${this.base}/compliance/overrides`, {
        params: toHttpParams({ supplier_id: supplierId, active: activeOnly ? 1 : undefined, per_page: 100 }),
      })
      .pipe(map((body) => (body.data ?? []).map(mapOverride)));
  }

  grantOverride(input: GrantOverrideInput): Observable<ComplianceOverride> {
    return this.http
      .post<WireItem<ComplianceOverrideDto>>(`${this.base}/compliance/overrides`, toGrantOverrideBody(input), OWN_CONFLICTS)
      .pipe(map((body) => mapOverride(body.data)));
  }

  revokeOverride(overrideId: string, reason: string | null): Observable<ComplianceOverride> {
    return this.http
      .post<WireItem<ComplianceOverrideDto>>(
        `${this.base}/compliance/overrides/${overrideId}/revoke`,
        { reason: reason?.trim() || null },
        OWN_CONFLICTS,
      )
      .pipe(map((body) => mapOverride(body.data)));
  }

  portalUsers(supplierId: string): Observable<PortalUser[]> {
    return this.http
      .get<WireList<PortalUserDto>>(`${this.base}/suppliers/${supplierId}/portal-users`)
      .pipe(map((body) => (body.data ?? []).map(mapPortalUser)));
  }

  invitePortalUser(supplierId: string, input: InvitePortalUserInput): Observable<PortalUser> {
    return this.http
      .post<WireItem<PortalUserDto>>(`${this.base}/suppliers/${supplierId}/portal-users`, toInviteBody(input), OWN_CONFLICTS)
      .pipe(map((body) => mapPortalUser(body.data)));
  }

  suspendPortalUser(userId: string): Observable<PortalUser> {
    return this.http
      .post<WireItem<PortalUserDto>>(`${this.base}/portal-users/${userId}/suspend`, {}, OWN_CONFLICTS)
      .pipe(map((body) => mapPortalUser(body.data)));
  }

  reactivatePortalUser(userId: string): Observable<PortalUser> {
    return this.http
      .post<WireItem<PortalUserDto>>(`${this.base}/portal-users/${userId}/reactivate`, {}, OWN_CONFLICTS)
      .pipe(map((body) => mapPortalUser(body.data)));
  }

  resendInvitation(userId: string): Observable<boolean> {
    return this.http
      .post<{ data?: { sent?: boolean }; sent?: boolean }>(`${this.base}/portal-users/${userId}/resend-invitation`, {}, OWN_CONFLICTS)
      .pipe(map((body) => body.data?.sent ?? body.sent ?? true));
  }
}
