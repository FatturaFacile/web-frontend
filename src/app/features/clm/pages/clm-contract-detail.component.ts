import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@core';
import { ClmContractObligation, ClmLinkedModuleCode, ClmObligationType } from '@domain/clm/clm-contract.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { ClmContractDetailStore } from '../state/clm-contract-detail.store';

@Component({
  selector: 'app-clm-contract-detail',
  templateUrl: './clm-contract-detail.component.html',
  styleUrl: './clm-contract-detail.component.scss',
  providers: [ClmContractDetailStore],
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzTabsModule,
    NzCardModule,
    NzDescriptionsModule,
    NzTagModule,
    NzButtonModule,
    NzModalModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    NzCheckboxModule,
    NzAlertModule,
    NzTableModule,
    NzTimelineModule,
    NzProgressModule,
    NzIconModule,
    NzEmptyModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
})
export class ClmContractDetailComponent implements OnInit {
  protected readonly store = inject(ClmContractDetailStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly contractId = signal<string>('');

  // Send E-Signature modal
  readonly sendSignModalVisible = signal(false);
  readonly signerName = signal('');
  readonly signerEmail = signal('');
  readonly signatureJurisdiction = signal<'eIDAS' | 'ZertES'>('eIDAS');

  // Art. 1341 Double Signature modal
  readonly doubleSignModalVisible = signal(false);
  readonly art1341Confirmed = signal(false);

  // Termination notice modal
  readonly noticeModalVisible = signal(false);
  readonly noticeSentDate = signal(new Date().toISOString().slice(0, 10));
  readonly noticeMethod = signal('PEC');
  readonly noticeProtocolRef = signal('');
  readonly isNoticeLate = computed(() => {
    const deadline = this.store.contract()?.last_valid_cancellation_date;
    return !!deadline && this.noticeSentDate() > deadline;
  });

  // Renewal & Indexation modal
  readonly renewModalVisible = signal(false);
  readonly renewNewEndDate = signal('');
  readonly renewIndexPct = signal('');

  // Obligation modals
  readonly obligationModalVisible = signal(false);
  /** The obligation the dialog changes, or `null` while it adds one. */
  readonly editingObligationId = signal<string | null>(null);
  readonly oblTitle = signal('');
  readonly oblType = signal<ClmObligationType>('Deliverable');
  readonly oblDueDate = signal(new Date().toISOString().slice(0, 10));
  readonly oblRrule = signal('');

  readonly completeModalVisible = signal(false);
  readonly completingObligationId = signal<string | null>(null);
  readonly completeEvidenceId = signal('');
  readonly completeNotes = signal('');

  // Version snapshot modal
  readonly versionModalVisible = signal(false);
  readonly versionSummary = signal('');

  // Linked record modal
  readonly linkModalVisible = signal(false);
  readonly linkModuleCode = signal<ClmLinkedModuleCode>('MOD_039_SUBSCRIPTION');
  readonly linkEntityId = signal('');
  readonly linkSyncIndexation = signal(true);

  readonly obligationTypes: readonly ClmObligationType[] = [
    'Deliverable',
    'InsuranceCertificateRenewal',
    'PriceReview',
    'AuditRight',
    'MinimumVolumeCommitment',
  ];

  readonly linkedModules: readonly ClmLinkedModuleCode[] = [
    'MOD_039_SUBSCRIPTION',
    'MOD_049_BLANKET_PO',
    'MOD_015_VENDOR_BILL',
    'MOD_022_ACCRUAL',
  ];

  readonly noticeMethods: readonly string[] = ['PEC', 'RegisteredMail', 'Email', 'Portal', 'Courier'];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.contractId.set(id);
    if (id) {
      void this.store.loadDetail(id);
    }
  }

  async submitSendForSignature(): Promise<void> {
    const ok = await this.store.sendForSignature(this.contractId(), {
      signer_name: this.signerName().trim(),
      signer_email: this.signerEmail().trim(),
      jurisdiction: this.signatureJurisdiction(),
    });
    this.notifyOutcome(ok, 'CLM.MSG.SENT_FOR_SIGNATURE');
    if (ok) {
      this.sendSignModalVisible.set(false);
    }
  }

  async submitPrimarySignature(): Promise<void> {
    const ok = await this.store.signPrimary(this.contractId(), this.store.latestWorkflow()?.signer_name ?? null);
    this.notifyOutcome(ok, 'CLM.MSG.PRIMARY_SIGNED');
  }

  async submitDoubleSignatureArt1341(): Promise<void> {
    const onerousIds = this.store.onerousClauses().map((c) => c.id);
    const ok = await this.store.signDoubleArt1341(this.contractId(), {
      acknowledged_clause_ids: onerousIds,
      acknowledgment_confirmed: this.art1341Confirmed(),
      signer_name: this.store.latestWorkflow()?.signer_name ?? null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.DOUBLE_SIGNED');
    if (ok) {
      this.doubleSignModalVisible.set(false);
      this.art1341Confirmed.set(false);
    }
  }

  async submitTerminationNotice(): Promise<void> {
    const ok = await this.store.recordTerminationNotice(this.contractId(), {
      notice_sent_date: this.noticeSentDate(),
      notice_method: this.noticeMethod(),
      protocol_reference: this.noticeProtocolRef().trim() || null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.NOTICE_RECORDED');
    if (ok) {
      this.noticeModalVisible.set(false);
    }
  }

  async submitRenewAndIndex(): Promise<void> {
    const ok = await this.store.renewAndIndex(this.contractId(), {
      new_end_date: this.renewNewEndDate().trim() || null,
      indexation_percentage: this.renewIndexPct().trim() || null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.RENEWED');
    if (ok) {
      this.renewModalVisible.set(false);
    }
  }

  async submitCreateObligation(): Promise<void> {
    const ok = await this.store.createObligation(this.contractId(), {
      title: this.oblTitle().trim(),
      obligation_type: this.oblType(),
      due_date: this.oblDueDate(),
      recurrence_rule: this.oblRrule().trim() || null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.OBLIGATION_SAVED');
    if (ok) {
      this.obligationModalVisible.set(false);
      this.oblTitle.set('');
      this.oblRrule.set('');
    }
  }

  openNewObligation(): void {
    this.editingObligationId.set(null);
    this.oblTitle.set('');
    this.oblRrule.set('');
    this.obligationModalVisible.set(true);
  }

  openEditObligation(obligation: ClmContractObligation): void {
    this.editingObligationId.set(obligation.id);
    this.oblTitle.set(obligation.title);
    this.oblType.set(obligation.obligation_type);
    this.oblDueDate.set(obligation.due_date);
    this.oblRrule.set(obligation.recurrence_rule ?? '');
    this.obligationModalVisible.set(true);
  }

  /** Saves the dialog: a new obligation, or the changes of the one being edited. */
  async submitObligation(): Promise<void> {
    const id = this.editingObligationId();
    if (!id) {
      await this.submitCreateObligation();
      return;
    }
    const ok = await this.store.updateObligation(this.contractId(), id, {
      title: this.oblTitle().trim(),
      obligation_type: this.oblType(),
      due_date: this.oblDueDate(),
      recurrence_rule: this.oblRrule().trim() || null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.OBLIGATION_SAVED');
    if (ok) {
      this.obligationModalVisible.set(false);
      this.editingObligationId.set(null);
    }
  }

  openCompleteObligation(obligationId: string): void {
    this.completingObligationId.set(obligationId);
    this.completeEvidenceId.set('');
    this.completeNotes.set('');
    this.completeModalVisible.set(true);
  }

  async submitCompleteObligation(): Promise<void> {
    const id = this.completingObligationId();
    if (!id) {
      return;
    }
    const ok = await this.store.completeObligation(this.contractId(), id, {
      evidence_document_id: this.completeEvidenceId().trim() || null,
      completion_notes: this.completeNotes().trim() || null,
    });
    this.notifyOutcome(ok, 'CLM.MSG.OBLIGATION_COMPLETED');
    if (ok) {
      this.completeModalVisible.set(false);
    }
  }

  async submitVersionSnapshot(): Promise<void> {
    const ok = await this.store.createVersionSnapshot(this.contractId(), {
      change_summary: this.versionSummary().trim(),
    });
    this.notifyOutcome(ok, 'CLM.MSG.UPDATED');
    if (ok) {
      this.versionModalVisible.set(false);
      this.versionSummary.set('');
    }
  }

  async submitAttachLink(): Promise<void> {
    const ok = await this.store.attachLinkedRecord(this.contractId(), {
      module_code: this.linkModuleCode(),
      linked_entity_id: this.linkEntityId().trim(),
      sync_indexation: this.linkSyncIndexation(),
    });
    this.notifyOutcome(ok, 'CLM.MSG.LINK_ATTACHED');
    if (ok) {
      this.linkModalVisible.set(false);
      this.linkEntityId.set('');
    }
  }

  async detachLink(linkId: string): Promise<void> {
    const ok = await this.store.detachLinkedRecord(this.contractId(), linkId);
    this.notifyOutcome(ok, 'CLM.MSG.LINK_DETACHED');
  }

  private notifyOutcome(ok: boolean, successKey: string): void {
    if (ok) {
      this.message.success(this.translate.instant(successKey));
    } else {
      this.message.error(this.translate.instant('CLM.ERR.ACTION_FAILED'));
    }
  }
}
