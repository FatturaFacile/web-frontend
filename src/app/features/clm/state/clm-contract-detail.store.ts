import { computed, inject } from '@angular/core';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import {
  ClmContractAgreement,
  ClmContractClause,
  ClmContractObligation,
  ClmContractVersion,
  ClmFinancialSummary,
  ClmLinkedModuleCode,
  ClmLinkedRecord,
  ClmSignatureWorkflow,
} from '@domain/clm/clm-contract.models';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export interface ClmContractDetailState {
  contract: ClmContractAgreement | null;
  daysUntilCancellationDeadline: number | null;
  radarBucket: string | null;
  financialSummary: ClmFinancialSummary | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ClmContractDetailState = {
  contract: null,
  daysUntilCancellationDeadline: null,
  radarBucket: null,
  financialSummary: null,
  loading: false,
  saving: false,
  error: null,
};

export const ClmContractDetailStore = signalStore(
  withState(initialState),
  withComputed(({ contract }) => ({
    clauses: computed<ClmContractClause[]>(() => contract()?.clauses ?? []),
    onerousClauses: computed<ClmContractClause[]>(() =>
      (contract()?.clauses ?? []).filter((c) => c.is_onerous_art_1341),
    ),
    obligations: computed<ClmContractObligation[]>(() => contract()?.obligations ?? []),
    versions: computed<ClmContractVersion[]>(() => contract()?.versions ?? []),
    linkedRecords: computed<ClmLinkedRecord[]>(() => contract()?.linked_records ?? []),
    latestWorkflow: computed<ClmSignatureWorkflow | null>(
      () => contract()?.signature_workflows?.[0] ?? null,
    ),
  })),
  withMethods((store, api = inject(ClmContractsApiService)) => {
    const loadDetail = async (id: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(api.getContractDetail(id));
        patchState(store, {
          contract: res.data.contract,
          daysUntilCancellationDeadline: res.data.days_until_cancellation_deadline,
          radarBucket: res.data.radar_bucket,
          financialSummary: res.data.financial_summary,
          loading: false,
        });
      } catch {
        patchState(store, { loading: false, error: 'CLM.ERR.LOAD_FAILED' });
      }
    };

    const runAction = async (id: string, task: () => Promise<unknown>): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await task();
        patchState(store, { saving: false });
        await loadDetail(id);
        return true;
      } catch {
        patchState(store, { saving: false, error: 'CLM.ERR.ACTION_FAILED' });
        return false;
      }
    };

    return {
      loadDetail,
      sendForSignature: (
        id: string,
        payload: { signer_name: string; signer_email: string; jurisdiction?: string | null },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.sendForSignature(id, payload))),
      signPrimary: (id: string, signerName?: string | null): Promise<boolean> =>
        runAction(id, () => firstValueFrom(api.signPrimary(id, { signer_name: signerName ?? null }))),
      signDoubleArt1341: (
        id: string,
        payload: {
          acknowledged_clause_ids: string[];
          acknowledgment_confirmed: boolean;
          acknowledgment_text?: string | null;
          signer_name?: string | null;
        },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.signDoubleArt1341(id, payload))),
      recordTerminationNotice: (
        id: string,
        payload: {
          notice_sent_date: string;
          notice_method: string;
          protocol_reference?: string | null;
          attachment_id?: string | null;
        },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.recordTerminationNotice(id, payload))),
      renewAndIndex: (
        id: string,
        payload: { new_end_date?: string | null; indexation_percentage?: string | null },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.renewAndIndex(id, payload))),
      createObligation: (
        id: string,
        payload: {
          title: string;
          description?: string | null;
          obligation_type: string;
          due_date: string;
          recurrence_rule?: string | null;
        },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.createObligation(id, payload))),
      updateObligation: (
        contractId: string,
        obligationId: string,
        payload: {
          title: string;
          obligation_type: string;
          due_date: string;
          recurrence_rule?: string | null;
        },
      ): Promise<boolean> =>
        runAction(contractId, () => firstValueFrom(api.updateObligation(obligationId, payload))),
      completeObligation: (
        contractId: string,
        obligationId: string,
        payload: { evidence_document_id?: string | null; completion_notes?: string | null },
      ): Promise<boolean> =>
        runAction(contractId, () => firstValueFrom(api.completeObligation(obligationId, payload))),
      waiveObligation: (contractId: string, obligationId: string, notes?: string | null): Promise<boolean> =>
        runAction(contractId, () => firstValueFrom(api.waiveObligation(obligationId, { completion_notes: notes ?? null }))),
      createVersionSnapshot: (
        id: string,
        payload: { change_summary: string; document_file_id?: string | null },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.createVersionSnapshot(id, payload))),
      attachLinkedRecord: (
        id: string,
        payload: { module_code: ClmLinkedModuleCode; linked_entity_id: string; sync_indexation?: boolean },
      ): Promise<boolean> => runAction(id, () => firstValueFrom(api.attachLinkedRecord(id, payload))),
      detachLinkedRecord: (id: string, linkId: string): Promise<boolean> =>
        runAction(id, () => firstValueFrom(api.detachLinkedRecord(id, linkId))),
    };
  }),
);
