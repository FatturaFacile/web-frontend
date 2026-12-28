import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  PdBindingCategory,
  PdDocumentLookup,
  PdDocumentType,
  PdEnvelope,
  PdLetterheadProfile,
  PdLetterheadProfileWrite,
  PdPreviewRequest,
  PdPreviewResult,
  PdTemplateDetail,
  PdTemplateFilters,
  PdTemplateSummary,
  PdTemplateWrite,
  PdValidationResult,
  PdVersionDetail,
  PdVersionSummary,
} from '../models';

type Envelope<T> = Observable<PdEnvelope<T>>;

/** Endpoints of the print engine and document designer (issue 388). */
@Service()
export class PrintDesignerApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/print-templates`;

  listTemplates(filters: PdTemplateFilters = {}): Envelope<PdTemplateSummary[]> {
    return this.http.get<PdEnvelope<PdTemplateSummary[]>>(this.base, {
      params: toHttpParams(filters),
    });
  }

  getTemplate(id: string): Envelope<PdTemplateDetail> {
    return this.http.get<PdEnvelope<PdTemplateDetail>>(`${this.base}/${id}`);
  }

  createTemplate(payload: PdTemplateWrite): Envelope<PdTemplateDetail> {
    return this.http.post<PdEnvelope<PdTemplateDetail>>(this.base, payload);
  }

  updateTemplate(id: string, payload: PdTemplateWrite): Envelope<PdTemplateDetail> {
    return this.http.put<PdEnvelope<PdTemplateDetail>>(`${this.base}/${id}`, payload);
  }

  deleteTemplate(id: string): Envelope<null> {
    return this.http.delete<PdEnvelope<null>>(`${this.base}/${id}`);
  }

  setDefault(id: string): Envelope<PdTemplateDetail> {
    return this.http.post<PdEnvelope<PdTemplateDetail>>(`${this.base}/${id}/set-default`, {});
  }

  /** Copies a template, also a system template, into the company. */
  duplicateTemplate(id: string): Envelope<PdTemplateDetail> {
    return this.http.post<PdEnvelope<PdTemplateDetail>>(`${this.base}/${id}/duplicate`, {});
  }

  validate(payload: PdTemplateWrite): Envelope<PdValidationResult> {
    return this.http.post<PdEnvelope<PdValidationResult>>(`${this.base}/validate`, payload);
  }

  getBindingFields(documentType?: PdDocumentType): Envelope<PdBindingCategory[]> {
    return this.http.get<PdEnvelope<PdBindingCategory[]>>(`${this.base}/binding-fields`, {
      params: toHttpParams({ document_type: documentType }),
    });
  }

  listVersions(id: string): Envelope<PdVersionSummary[]> {
    return this.http.get<PdEnvelope<PdVersionSummary[]>>(`${this.base}/${id}/versions`);
  }

  getVersion(id: string, versionNumber: number): Envelope<PdVersionDetail> {
    return this.http.get<PdEnvelope<PdVersionDetail>>(
      `${this.base}/${id}/versions/${versionNumber}`,
    );
  }

  rollback(id: string, versionNumber: number, changeSummary?: string): Envelope<PdTemplateDetail> {
    return this.http.post<PdEnvelope<PdTemplateDetail>>(
      `${this.base}/${id}/versions/${versionNumber}/rollback`,
      changeSummary ? { change_summary: changeSummary } : {},
    );
  }

  preview(id: string, request: PdPreviewRequest): Envelope<PdPreviewResult> {
    return this.http.post<PdEnvelope<PdPreviewResult>>(`${this.base}/${id}/preview`, request);
  }

  lookupDocuments(documentType: PdDocumentType, search?: string): Envelope<PdDocumentLookup[]> {
    return this.http.get<PdEnvelope<PdDocumentLookup[]>>(`${this.base}/documents/lookup`, {
      params: toHttpParams({ document_type: documentType, search }),
    });
  }

  listLetterheads(): Envelope<PdLetterheadProfile[]> {
    return this.http.get<PdEnvelope<PdLetterheadProfile[]>>(`${this.base}/letterhead-profiles`);
  }

  createLetterhead(payload: PdLetterheadProfileWrite): Envelope<PdLetterheadProfile> {
    return this.http.post<PdEnvelope<PdLetterheadProfile>>(
      `${this.base}/letterhead-profiles`,
      payload,
    );
  }

  updateLetterhead(id: string, payload: PdLetterheadProfileWrite): Envelope<PdLetterheadProfile> {
    return this.http.put<PdEnvelope<PdLetterheadProfile>>(
      `${this.base}/letterhead-profiles/${id}`,
      payload,
    );
  }

  deleteLetterhead(id: string): Envelope<null> {
    return this.http.delete<PdEnvelope<null>>(`${this.base}/letterhead-profiles/${id}`);
  }
}
