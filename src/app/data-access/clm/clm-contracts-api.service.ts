import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiResponse, PaginatedResponse, toHttpParams } from '@core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ClmCancellationRadarPayload,
  ClmClauseTemplate,
  ClmContractAgreement,
  ClmContractDetailPayload,
  ClmContractFilters,
  ClmContractObligation,
  ClmContractVersion,
  ClmDraftContractRequest,
  ClmLinkedModuleCode,
  ClmLinkedRecord,
  ClmSaveClauseTemplateRequest,
  ClmSignatureWorkflow,
} from '@domain/clm/clm-contract.models';

@Injectable({ providedIn: 'root' })
export class ClmContractsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/clm`;

  listContracts(filters?: ClmContractFilters): Observable<PaginatedResponse<ClmContractAgreement>> {
    return this.http.get<PaginatedResponse<ClmContractAgreement>>(`${this.base}/contracts`, {
      params: filters ? toHttpParams(filters as Record<string, unknown>) : undefined,
    });
  }

  getCancellationRadar(legalEntityId?: string): Observable<ApiResponse<ClmCancellationRadarPayload>> {
    return this.http.get<ApiResponse<ClmCancellationRadarPayload>>(`${this.base}/contracts/cancellation-radar`, {
      params: legalEntityId ? toHttpParams({ legal_entity_id: legalEntityId }) : undefined,
    });
  }

  getContractDetail(id: string): Observable<ApiResponse<ClmContractDetailPayload>> {
    return this.http.get<ApiResponse<ClmContractDetailPayload>>(`${this.base}/contracts/${id}`);
  }

  draftContract(payload: ClmDraftContractRequest): Observable<ApiResponse<ClmContractAgreement>> {
    return this.http.post<ApiResponse<ClmContractAgreement>>(`${this.base}/contracts`, payload);
  }

  updateContract(id: string, payload: Record<string, unknown>): Observable<ApiResponse<ClmContractAgreement>> {
    return this.http.put<ApiResponse<ClmContractAgreement>>(`${this.base}/contracts/${id}`, payload);
  }

  createVersionSnapshot(
    contractId: string,
    payload: { change_summary: string; document_file_id?: string | null },
  ): Observable<ApiResponse<ClmContractVersion>> {
    return this.http.post<ApiResponse<ClmContractVersion>>(`${this.base}/contracts/${contractId}/versions`, payload);
  }

  sendForSignature(
    contractId: string,
    payload: { signer_name: string; signer_email: string; jurisdiction?: string | null },
  ): Observable<ApiResponse<ClmSignatureWorkflow>> {
    return this.http.post<ApiResponse<ClmSignatureWorkflow>>(
      `${this.base}/contracts/${contractId}/send-signature`,
      payload,
    );
  }

  signPrimary(
    contractId: string,
    payload: { signer_name?: string | null },
  ): Observable<ApiResponse<ClmSignatureWorkflow>> {
    return this.http.post<ApiResponse<ClmSignatureWorkflow>>(
      `${this.base}/contracts/${contractId}/signatures/primary`,
      payload,
    );
  }

  signDoubleArt1341(
    contractId: string,
    payload: {
      acknowledged_clause_ids: string[];
      acknowledgment_confirmed: boolean;
      acknowledgment_text?: string | null;
      signer_name?: string | null;
    },
  ): Observable<ApiResponse<ClmSignatureWorkflow>> {
    return this.http.post<ApiResponse<ClmSignatureWorkflow>>(
      `${this.base}/contracts/${contractId}/signatures/double-art-1341`,
      payload,
    );
  }

  recordTerminationNotice(
    contractId: string,
    payload: {
      notice_sent_date: string;
      notice_method: string;
      protocol_reference?: string | null;
      attachment_id?: string | null;
      strict_deadline_check?: boolean;
    },
  ): Observable<ApiResponse<ClmContractAgreement>> {
    return this.http.post<ApiResponse<ClmContractAgreement>>(
      `${this.base}/contracts/${contractId}/termination-notice`,
      payload,
    );
  }

  renewAndIndex(
    contractId: string,
    payload: { new_end_date?: string | null; indexation_percentage?: string | null },
  ): Observable<ApiResponse<ClmContractAgreement>> {
    return this.http.post<ApiResponse<ClmContractAgreement>>(
      `${this.base}/contracts/${contractId}/renew-index`,
      payload,
    );
  }

  createObligation(
    contractId: string,
    payload: {
      title: string;
      description?: string | null;
      obligation_type: string;
      due_date: string;
      recurrence_rule?: string | null;
      owner_user_id?: string | null;
    },
  ): Observable<ApiResponse<ClmContractObligation>> {
    return this.http.post<ApiResponse<ClmContractObligation>>(
      `${this.base}/contracts/${contractId}/obligations`,
      payload,
    );
  }

  /** Changes the fields that are sent and filled; an empty field keeps its value. */
  updateObligation(
    obligationId: string,
    payload: {
      title?: string;
      description?: string | null;
      obligation_type?: string;
      due_date?: string;
      recurrence_rule?: string | null;
      owner_user_id?: string | null;
      status?: string;
    },
  ): Observable<ApiResponse<ClmContractObligation>> {
    return this.http.put<ApiResponse<ClmContractObligation>>(
      `${this.base}/obligations/${obligationId}`,
      payload,
    );
  }

  completeObligation(
    obligationId: string,
    payload: { evidence_document_id?: string | null; completion_notes?: string | null },
  ): Observable<ApiResponse<ClmContractObligation>> {
    return this.http.post<ApiResponse<ClmContractObligation>>(
      `${this.base}/obligations/${obligationId}/complete`,
      payload,
    );
  }

  waiveObligation(
    obligationId: string,
    payload: { completion_notes?: string | null },
  ): Observable<ApiResponse<ClmContractObligation>> {
    return this.http.post<ApiResponse<ClmContractObligation>>(
      `${this.base}/obligations/${obligationId}/waive`,
      payload,
    );
  }

  attachLinkedRecord(
    contractId: string,
    payload: { module_code: ClmLinkedModuleCode; linked_entity_id: string; sync_indexation?: boolean },
  ): Observable<ApiResponse<ClmLinkedRecord>> {
    return this.http.post<ApiResponse<ClmLinkedRecord>>(`${this.base}/contracts/${contractId}/links`, payload);
  }

  detachLinkedRecord(contractId: string, linkId: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/contracts/${contractId}/links/${linkId}`);
  }

  listClauseTemplates(params?: {
    category?: string;
    governing_law?: string;
    is_onerous_art_1341?: boolean;
    search?: string;
    active_only?: boolean;
  }): Observable<ApiResponse<ClmClauseTemplate[]>> {
    return this.http.get<ApiResponse<ClmClauseTemplate[]>>(`${this.base}/clause-templates`, {
      params: params ? toHttpParams(params as Record<string, unknown>) : undefined,
    });
  }

  createClauseTemplate(payload: ClmSaveClauseTemplateRequest): Observable<ApiResponse<ClmClauseTemplate>> {
    return this.http.post<ApiResponse<ClmClauseTemplate>>(`${this.base}/clause-templates`, payload);
  }

  updateClauseTemplate(id: string, payload: Partial<ClmSaveClauseTemplateRequest>): Observable<ApiResponse<ClmClauseTemplate>> {
    return this.http.put<ApiResponse<ClmClauseTemplate>>(`${this.base}/clause-templates/${id}`, payload);
  }

  deleteClauseTemplate(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/clause-templates/${id}`);
  }
}
