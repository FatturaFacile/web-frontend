import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  ClmContractAgreement,
  ClmContractClause,
  ClmContractObligation,
  ClmContractVersion,
  ClmFinancialSummary,
  ClmLinkedRecord,
  ClmSignatureWorkflow,
} from '@domain/clm/clm-contract.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClmContractDetailStore } from '../state/clm-contract-detail.store';
import { ClmContractDetailComponent } from './clm-contract-detail.component';

interface MockClmContractDetailStore {
  contract: WritableSignal<ClmContractAgreement | null>;
  clauses: WritableSignal<ClmContractClause[]>;
  onerousClauses: WritableSignal<ClmContractClause[]>;
  obligations: WritableSignal<ClmContractObligation[]>;
  versions: WritableSignal<ClmContractVersion[]>;
  linkedRecords: WritableSignal<ClmLinkedRecord[]>;
  latestWorkflow: WritableSignal<ClmSignatureWorkflow | null>;
  financialSummary: WritableSignal<ClmFinancialSummary | null>;
  daysUntilCancellationDeadline: WritableSignal<number | null>;
  radarBucket: WritableSignal<string | null>;
  loading: WritableSignal<boolean>;
  saving: WritableSignal<boolean>;
  error: WritableSignal<string | null>;
  loadDetail: ReturnType<typeof vi.fn>;
  sendForSignature: ReturnType<typeof vi.fn>;
  signPrimary: ReturnType<typeof vi.fn>;
  signDoubleArt1341: ReturnType<typeof vi.fn>;
  recordTerminationNotice: ReturnType<typeof vi.fn>;
  renewAndIndex: ReturnType<typeof vi.fn>;
  createObligation: ReturnType<typeof vi.fn>;
  updateObligation: ReturnType<typeof vi.fn>;
  completeObligation: ReturnType<typeof vi.fn>;
  waiveObligation: ReturnType<typeof vi.fn>;
  createVersionSnapshot: ReturnType<typeof vi.fn>;
  attachLinkedRecord: ReturnType<typeof vi.fn>;
  detachLinkedRecord: ReturnType<typeof vi.fn>;
}

function buildClause(overrides: Partial<ClmContractClause> = {}): ClmContractClause {
  return {
    id: 'cl-1',
    contract_id: 'ctr-1',
    clause_template_id: null,
    clause_code: 'PAY-30',
    category: 'PaymentTerms',
    title: 'Payment Terms',
    body: 'Net 30 days.',
    is_onerous_art_1341: false,
    is_custom_override: false,
    clause_version: 1,
    sort_order: 1,
    art_1341_acknowledged_at: null,
    art_1341_acknowledged_by: null,
    ...overrides,
  };
}

function buildWorkflow(overrides: Partial<ClmSignatureWorkflow> = {}): ClmSignatureWorkflow {
  return {
    id: 'wf-1',
    contract_id: 'ctr-1',
    contract_version_id: 'ver-1',
    envelope_id: 'env-1',
    governing_law: 'IT_CC',
    jurisdiction: 'eIDAS',
    requires_double_signature_art_1341: true,
    onerous_clause_ids: ['cl-2'],
    onerous_clause_summary: [{ id: 'cl-2', code: 'AUTO-RENEW', title: 'Auto Renewal' }],
    status: 'Sent',
    signer_name: 'Mario Rossi',
    signer_email: 'mario.rossi@example.com',
    primary_signature_signed_at: null,
    primary_signature_hash: null,
    double_signature_signed_at: null,
    double_signature_hash: null,
    double_signature_acknowledgment_text: null,
    sent_at: '2026-01-10T10:00:00Z',
    completed_at: null,
    ...overrides,
  };
}

function buildContract(overrides: Partial<ClmContractAgreement> = {}): ClmContractAgreement {
  return {
    id: 'ctr-1',
    tenant_id: 't-1',
    legal_entity_id: 'le-1',
    contract_number: 'CTR-2026-0001',
    title: 'Master Services Agreement',
    description: 'Annual MSA',
    counterparty_type: 'Customer',
    counterparty_id: 'cp-1',
    counterparty_name: 'Acme SA',
    category: 'SalesMsa',
    effective_date: '2026-01-01',
    initial_end_date: '2026-12-31',
    renewal_type: 'AutoRenewEvergreen',
    renewal_term_months: 12,
    termination_notice_days: 60,
    last_valid_cancellation_date: '2026-10-31',
    indexation_rule: 'CH_LIK',
    indexation_percentage: '1.50',
    total_contract_value: '10000.00',
    consumed_contract_value: '2500.00',
    currency: 'CHF',
    governing_law: 'IT_CC',
    requires_double_signature_art_1341: true,
    status: 'Draft',
    owner_user_id: 'u-1',
    days_until_cancellation_deadline: null,
    ...overrides,
  } as ClmContractAgreement;
}

describe('ClmContractDetailComponent', () => {
  let fixture: ComponentFixture<ClmContractDetailComponent>;
  let component: ClmContractDetailComponent;
  let mockStore: MockClmContractDetailStore;
  let mockMessage: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let mockI18n: {
    translate: ReturnType<typeof vi.fn>;
    instant: ReturnType<typeof vi.fn>;
  };
  let routeId: string | null;

  function createMockStore(): MockClmContractDetailStore {
    return {
      contract: signal<ClmContractAgreement | null>(null),
      clauses: signal<ClmContractClause[]>([]),
      onerousClauses: signal<ClmContractClause[]>([]),
      obligations: signal<ClmContractObligation[]>([]),
      versions: signal<ClmContractVersion[]>([]),
      linkedRecords: signal<ClmLinkedRecord[]>([]),
      latestWorkflow: signal<ClmSignatureWorkflow | null>(null),
      financialSummary: signal<ClmFinancialSummary | null>(null),
      daysUntilCancellationDeadline: signal<number | null>(null),
      radarBucket: signal<string | null>(null),
      loading: signal(false),
      saving: signal(false),
      error: signal<string | null>(null),
      loadDetail: vi.fn().mockResolvedValue(undefined),
      sendForSignature: vi.fn().mockResolvedValue(true),
      signPrimary: vi.fn().mockResolvedValue(true),
      signDoubleArt1341: vi.fn().mockResolvedValue(true),
      recordTerminationNotice: vi.fn().mockResolvedValue(true),
      renewAndIndex: vi.fn().mockResolvedValue(true),
      createObligation: vi.fn().mockResolvedValue(true),
      updateObligation: vi.fn().mockResolvedValue(true),
      completeObligation: vi.fn().mockResolvedValue(true),
      waiveObligation: vi.fn().mockResolvedValue(true),
      createVersionSnapshot: vi.fn().mockResolvedValue(true),
      attachLinkedRecord: vi.fn().mockResolvedValue(true),
      detachLinkedRecord: vi.fn().mockResolvedValue(true),
    };
  }

  function createFixture(): void {
    TestBed.overrideComponent(ClmContractDetailComponent, {
      set: {
        providers: [{ provide: ClmContractDetailStore, useValue: mockStore }],
      },
    });
    fixture = TestBed.createComponent(ClmContractDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    routeId = 'ctr-1';
    mockStore = createMockStore();
    mockMessage = {
      success: vi.fn(),
      error: vi.fn(),
    };
    mockI18n = {
      translate: vi.fn((key: string) => key),
      instant: vi.fn((key: string) => key),
    };

    await TestBed.configureTestingModule({
      imports: [ClmContractDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get paramMap() {
                return convertToParamMap(routeId ? { id: routeId } : {});
              },
            },
          },
        },
        { provide: NzMessageService, useValue: mockMessage },
        { provide: I18nService, useValue: mockI18n },
      ],
    }).compileComponents();
  });

  it('loads contract detail on init when route id param is present', () => {
    createFixture();

    expect(component.contractId()).toBe('ctr-1');
    expect(mockStore.loadDetail).toHaveBeenCalledTimes(1);
    expect(mockStore.loadDetail).toHaveBeenCalledWith('ctr-1');
  });

  it('skips loading contract detail on init when route id param is missing', () => {
    routeId = null;
    createFixture();

    expect(component.contractId()).toBe('');
    expect(mockStore.loadDetail).not.toHaveBeenCalled();
  });

  it('exposes static option lists for obligations, linked modules, and notice methods', () => {
    createFixture();

    expect(component.obligationTypes).toEqual([
      'Deliverable',
      'InsuranceCertificateRenewal',
      'PriceReview',
      'AuditRight',
      'MinimumVolumeCommitment',
    ]);
    expect(component.linkedModules).toEqual([
      'MOD_039_SUBSCRIPTION',
      'MOD_049_BLANKET_PO',
      'MOD_015_VENDOR_BILL',
      'MOD_022_ACCRUAL',
    ]);
    expect(component.noticeMethods).toEqual(['PEC', 'RegisteredMail', 'Email', 'Portal', 'Courier']);
  });

  describe('isNoticeLate', () => {
    it('returns false when contract or cancellation deadline is missing', () => {
      createFixture();
      component.noticeSentDate.set('2026-11-15');
      expect(component.isNoticeLate()).toBe(false);

      mockStore.contract.set(buildContract({ last_valid_cancellation_date: null }));
      expect(component.isNoticeLate()).toBe(false);
    });

    it('returns false when noticeSentDate is on or before deadline and true when after deadline', () => {
      createFixture();
      mockStore.contract.set(buildContract({ last_valid_cancellation_date: '2026-10-31' }));

      component.noticeSentDate.set('2026-10-31');
      expect(component.isNoticeLate()).toBe(false);

      component.noticeSentDate.set('2026-11-01');
      expect(component.isNoticeLate()).toBe(true);
    });
  });

  describe('submitSendForSignature', () => {
    it('submits trimmed signer fields, notifies success, and closes modal when store succeeds', async () => {
      createFixture();
      component.sendSignModalVisible.set(true);
      component.signerName.set('  Mario Rossi  ');
      component.signerEmail.set('  mario@example.com  ');
      component.signatureJurisdiction.set('ZertES');

      await component.submitSendForSignature();

      expect(mockStore.sendForSignature).toHaveBeenCalledWith('ctr-1', {
        signer_name: 'Mario Rossi',
        signer_email: 'mario@example.com',
        jurisdiction: 'ZertES',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.SENT_FOR_SIGNATURE');
      expect(component.sendSignModalVisible()).toBe(false);
    });

    it('notifies error and keeps modal open when store fails', async () => {
      createFixture();
      mockStore.sendForSignature.mockResolvedValueOnce(false);
      component.sendSignModalVisible.set(true);

      await component.submitSendForSignature();

      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.sendSignModalVisible()).toBe(true);
    });
  });

  describe('submitPrimarySignature', () => {
    it('passes latest workflow signer_name when available and notifies success', async () => {
      createFixture();
      mockStore.latestWorkflow.set(buildWorkflow({ signer_name: 'Elena Bianchi' }));

      await component.submitPrimarySignature();

      expect(mockStore.signPrimary).toHaveBeenCalledWith('ctr-1', 'Elena Bianchi');
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.PRIMARY_SIGNED');
    });

    it('passes null signer_name when workflow is absent and notifies error on failure', async () => {
      createFixture();
      mockStore.latestWorkflow.set(null);
      mockStore.signPrimary.mockResolvedValueOnce(false);

      await component.submitPrimarySignature();

      expect(mockStore.signPrimary).toHaveBeenCalledWith('ctr-1', null);
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
    });
  });

  describe('submitDoubleSignatureArt1341', () => {
    it('submits onerous clause ids, closes modal, and resets confirmation on success', async () => {
      createFixture();
      mockStore.onerousClauses.set([
        buildClause({ id: 'cl-2', is_onerous_art_1341: true }),
        buildClause({ id: 'cl-3', is_onerous_art_1341: true }),
      ]);
      mockStore.latestWorkflow.set(buildWorkflow({ signer_name: 'Giulia Verdi' }));
      component.doubleSignModalVisible.set(true);
      component.art1341Confirmed.set(true);

      await component.submitDoubleSignatureArt1341();

      expect(mockStore.signDoubleArt1341).toHaveBeenCalledWith('ctr-1', {
        acknowledged_clause_ids: ['cl-2', 'cl-3'],
        acknowledgment_confirmed: true,
        signer_name: 'Giulia Verdi',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.DOUBLE_SIGNED');
      expect(component.doubleSignModalVisible()).toBe(false);
      expect(component.art1341Confirmed()).toBe(false);
    });

    it('falls back to null signer_name and preserves modal state on failure', async () => {
      createFixture();
      mockStore.latestWorkflow.set(null);
      mockStore.signDoubleArt1341.mockResolvedValueOnce(false);
      component.doubleSignModalVisible.set(true);
      component.art1341Confirmed.set(true);

      await component.submitDoubleSignatureArt1341();

      expect(mockStore.signDoubleArt1341).toHaveBeenCalledWith('ctr-1', {
        acknowledged_clause_ids: [],
        acknowledgment_confirmed: true,
        signer_name: null,
      });
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.doubleSignModalVisible()).toBe(true);
      expect(component.art1341Confirmed()).toBe(true);
    });
  });

  describe('submitTerminationNotice', () => {
    it('submits trimmed protocol reference and closes modal on success', async () => {
      createFixture();
      component.noticeModalVisible.set(true);
      component.noticeSentDate.set('2026-10-15');
      component.noticeMethod.set('RegisteredMail');
      component.noticeProtocolRef.set('  PEC-2026-99  ');

      await component.submitTerminationNotice();

      expect(mockStore.recordTerminationNotice).toHaveBeenCalledWith('ctr-1', {
        notice_sent_date: '2026-10-15',
        notice_method: 'RegisteredMail',
        protocol_reference: 'PEC-2026-99',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.NOTICE_RECORDED');
      expect(component.noticeModalVisible()).toBe(false);
    });

    it('sends null protocol_reference when blank and keeps modal open on failure', async () => {
      createFixture();
      mockStore.recordTerminationNotice.mockResolvedValueOnce(false);
      component.noticeModalVisible.set(true);
      component.noticeSentDate.set('2026-10-15');
      component.noticeMethod.set('PEC');
      component.noticeProtocolRef.set('   ');

      await component.submitTerminationNotice();

      expect(mockStore.recordTerminationNotice).toHaveBeenCalledWith('ctr-1', {
        notice_sent_date: '2026-10-15',
        notice_method: 'PEC',
        protocol_reference: null,
      });
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.noticeModalVisible()).toBe(true);
    });
  });

  describe('submitRenewAndIndex', () => {
    it('submits trimmed renewal fields and closes modal on success', async () => {
      createFixture();
      component.renewModalVisible.set(true);
      component.renewNewEndDate.set('  2027-12-31  ');
      component.renewIndexPct.set('  2.5  ');

      await component.submitRenewAndIndex();

      expect(mockStore.renewAndIndex).toHaveBeenCalledWith('ctr-1', {
        new_end_date: '2027-12-31',
        indexation_percentage: '2.5',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.RENEWED');
      expect(component.renewModalVisible()).toBe(false);
    });

    it('sends null for blank renewal fields and keeps modal open on failure', async () => {
      createFixture();
      mockStore.renewAndIndex.mockResolvedValueOnce(false);
      component.renewModalVisible.set(true);
      component.renewNewEndDate.set('  ');
      component.renewIndexPct.set('');

      await component.submitRenewAndIndex();

      expect(mockStore.renewAndIndex).toHaveBeenCalledWith('ctr-1', {
        new_end_date: null,
        indexation_percentage: null,
      });
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.renewModalVisible()).toBe(true);
    });
  });

  describe('submitCreateObligation', () => {
    it('creates obligation, closes modal, and resets title and rrule on success', async () => {
      createFixture();
      component.obligationModalVisible.set(true);
      component.oblTitle.set('  Annual Audit  ');
      component.oblType.set('AuditRight');
      component.oblDueDate.set('2026-06-30');
      component.oblRrule.set('  FREQ=YEARLY  ');

      await component.submitCreateObligation();

      expect(mockStore.createObligation).toHaveBeenCalledWith('ctr-1', {
        title: 'Annual Audit',
        obligation_type: 'AuditRight',
        due_date: '2026-06-30',
        recurrence_rule: 'FREQ=YEARLY',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.OBLIGATION_SAVED');
      expect(component.obligationModalVisible()).toBe(false);
      expect(component.oblTitle()).toBe('');
      expect(component.oblRrule()).toBe('');
    });

    it('sends null recurrence_rule when empty and keeps modal open on failure', async () => {
      createFixture();
      mockStore.createObligation.mockResolvedValueOnce(false);
      component.obligationModalVisible.set(true);
      component.oblTitle.set('Deliverable A');
      component.oblDueDate.set('2026-06-30');
      component.oblRrule.set('  ');

      await component.submitCreateObligation();

      expect(mockStore.createObligation).toHaveBeenCalledWith('ctr-1', {
        title: 'Deliverable A',
        obligation_type: 'Deliverable',
        due_date: '2026-06-30',
        recurrence_rule: null,
      });
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.obligationModalVisible()).toBe(true);
      expect(component.oblTitle()).toBe('Deliverable A');
    });
  });

  describe('openEditObligation and submitObligation', () => {
    it('fills the dialog with the obligation and saves its changes', async () => {
      createFixture();
      component.openEditObligation({
        id: 'ob-1',
        contract_id: 'ctr-1',
        title: 'Report',
        description: null,
        obligation_type: 'Deliverable',
        owner_user_id: null,
        due_date: '2026-06-30',
        recurrence_rule: null,
        status: 'Pending',
        completed_at: null,
        completed_by_user_id: null,
        evidence_document_id: null,
        completion_notes: null,
        parent_obligation_id: null,
      });
      component.oblDueDate.set('2026-07-31');

      await component.submitObligation();

      expect(mockStore.updateObligation).toHaveBeenCalledWith('ctr-1', 'ob-1', {
        title: 'Report',
        obligation_type: 'Deliverable',
        due_date: '2026-07-31',
        recurrence_rule: null,
      });
      expect(mockStore.createObligation).not.toHaveBeenCalled();
      expect(component.obligationModalVisible()).toBe(false);
    });

    it('creates an obligation when the dialog was opened for a new one', async () => {
      createFixture();
      component.openNewObligation();
      component.oblTitle.set('New');

      await component.submitObligation();

      expect(mockStore.createObligation).toHaveBeenCalled();
      expect(mockStore.updateObligation).not.toHaveBeenCalled();
    });
  });

  describe('openCompleteObligation and submitCompleteObligation', () => {
    it('resets evidence and notes and opens complete modal on openCompleteObligation', () => {
      createFixture();
      component.completeEvidenceId.set('old-ev');
      component.completeNotes.set('old-notes');

      component.openCompleteObligation('obl-42');

      expect(component.completingObligationId()).toBe('obl-42');
      expect(component.completeEvidenceId()).toBe('');
      expect(component.completeNotes()).toBe('');
      expect(component.completeModalVisible()).toBe(true);
    });

    it('returns early without calling store when completingObligationId is null', async () => {
      createFixture();
      component.completingObligationId.set(null);

      await component.submitCompleteObligation();

      expect(mockStore.completeObligation).not.toHaveBeenCalled();
      expect(mockMessage.success).not.toHaveBeenCalled();
      expect(mockMessage.error).not.toHaveBeenCalled();
    });

    it('completes obligation with trimmed fields and closes modal on success', async () => {
      createFixture();
      component.openCompleteObligation('obl-7');
      component.completeEvidenceId.set('  doc-99  ');
      component.completeNotes.set('  Verified by legal  ');

      await component.submitCompleteObligation();

      expect(mockStore.completeObligation).toHaveBeenCalledWith('ctr-1', 'obl-7', {
        evidence_document_id: 'doc-99',
        completion_notes: 'Verified by legal',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.OBLIGATION_COMPLETED');
      expect(component.completeModalVisible()).toBe(false);
    });

    it('sends null optional fields when blank and keeps modal open on failure', async () => {
      createFixture();
      mockStore.completeObligation.mockResolvedValueOnce(false);
      component.openCompleteObligation('obl-7');
      component.completeEvidenceId.set('  ');
      component.completeNotes.set('');

      await component.submitCompleteObligation();

      expect(mockStore.completeObligation).toHaveBeenCalledWith('ctr-1', 'obl-7', {
        evidence_document_id: null,
        completion_notes: null,
      });
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.completeModalVisible()).toBe(true);
    });
  });

  describe('submitVersionSnapshot', () => {
    it('submits trimmed summary, closes modal, and resets summary on success', async () => {
      createFixture();
      component.versionModalVisible.set(true);
      component.versionSummary.set('  Added SLA addendum  ');

      await component.submitVersionSnapshot();

      expect(mockStore.createVersionSnapshot).toHaveBeenCalledWith('ctr-1', {
        change_summary: 'Added SLA addendum',
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.UPDATED');
      expect(component.versionModalVisible()).toBe(false);
      expect(component.versionSummary()).toBe('');
    });

    it('keeps modal open and preserves summary on failure', async () => {
      createFixture();
      mockStore.createVersionSnapshot.mockResolvedValueOnce(false);
      component.versionModalVisible.set(true);
      component.versionSummary.set('Draft change');

      await component.submitVersionSnapshot();

      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.versionModalVisible()).toBe(true);
      expect(component.versionSummary()).toBe('Draft change');
    });
  });

  describe('submitAttachLink and detachLink', () => {
    it('attaches linked record, closes modal, and resets entity id on success', async () => {
      createFixture();
      component.linkModalVisible.set(true);
      component.linkModuleCode.set('MOD_049_BLANKET_PO');
      component.linkEntityId.set('  po-123  ');
      component.linkSyncIndexation.set(false);

      await component.submitAttachLink();

      expect(mockStore.attachLinkedRecord).toHaveBeenCalledWith('ctr-1', {
        module_code: 'MOD_049_BLANKET_PO',
        linked_entity_id: 'po-123',
        sync_indexation: false,
      });
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.LINK_ATTACHED');
      expect(component.linkModalVisible()).toBe(false);
      expect(component.linkEntityId()).toBe('');
    });

    it('keeps link modal open and preserves entity id on failure', async () => {
      createFixture();
      mockStore.attachLinkedRecord.mockResolvedValueOnce(false);
      component.linkModalVisible.set(true);
      component.linkEntityId.set('po-999');

      await component.submitAttachLink();

      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
      expect(component.linkModalVisible()).toBe(true);
      expect(component.linkEntityId()).toBe('po-999');
    });

    it('detaches link and notifies success or error', async () => {
      createFixture();

      await component.detachLink('lnk-1');
      expect(mockStore.detachLinkedRecord).toHaveBeenCalledWith('ctr-1', 'lnk-1');
      expect(mockMessage.success).toHaveBeenCalledWith('CLM.MSG.LINK_DETACHED');

      mockStore.detachLinkedRecord.mockResolvedValueOnce(false);
      await component.detachLink('lnk-2');
      expect(mockMessage.error).toHaveBeenCalledWith('CLM.ERR.ACTION_FAILED');
    });
  });

  describe('template rendering with populated contract state', () => {
    it('renders contract details, clauses, workflow, obligations, versions, and linked records', () => {
      createFixture();
      mockStore.contract.set(buildContract({ status: 'Active', counterparty_name: null }));
      mockStore.clauses.set([
        buildClause({ id: 'cl-1', is_onerous_art_1341: false }),
        buildClause({ id: 'cl-2', clause_code: 'AUTO', is_onerous_art_1341: true }),
      ]);
      mockStore.onerousClauses.set([buildClause({ id: 'cl-2', clause_code: 'AUTO', is_onerous_art_1341: true })]);
      mockStore.latestWorkflow.set(buildWorkflow({ primary_signature_signed_at: '2026-01-12T10:00:00Z' }));
      mockStore.obligations.set([
        {
          id: 'obl-1',
          contract_id: 'ctr-1',
          title: 'Insurance Renewal',
          description: null,
          obligation_type: 'InsuranceCertificateRenewal',
          owner_user_id: null,
          due_date: '2026-09-01',
          recurrence_rule: null,
          status: 'Pending',
          completed_at: null,
          completed_by_user_id: null,
          evidence_document_id: null,
          completion_notes: null,
          parent_obligation_id: null,
        },
      ]);
      mockStore.versions.set([
        {
          id: 'ver-1',
          contract_id: 'ctr-1',
          version_number: 1,
          change_summary: 'Initial version',
          diff_payload: null,
          snapshot_payload: null,
          document_file_id: null,
          content_hash: 'sha256-abc',
          created_by: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]);
      mockStore.financialSummary.set({
        total_contract_value: '10000.00',
        consumed_contract_value: '2500.00',
        remaining_value: '7500.00',
        burn_down_percentage: 25,
        currency: 'CHF',
        by_module: {},
      });
      mockStore.linkedRecords.set([
        {
          id: 'lnk-1',
          contract_id: 'ctr-1',
          module_code: 'MOD_039_SUBSCRIPTION',
          linked_entity_type: 'Subscription',
          linked_entity_id: 'sub-1',
          external_reference: 'SUB-2026-01',
          committed_amount: '5000.00',
          consumed_amount: '1000.00',
          currency: 'CHF',
          sync_indexation: true,
          last_synced_at: null,
        },
      ]);

      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('CTR-2026-0001');
      expect(el.textContent).toContain('Master Services Agreement');
      expect(el.textContent).toContain('CLM.ART1341.BADGE');
      expect(el.textContent).toContain('CLM.SIGN.DOUBLE_BTN');
      expect(el.textContent).toContain('PAY-30 — Payment Terms');
      expect(el.textContent).toContain('AUTO — Payment Terms');
      expect(el.textContent).toContain('CLM.TAB.OBLIGATIONS');
      expect(el.textContent).toContain('CLM.TAB.VERSIONS');
      expect(el.textContent).toContain('CLM.TAB.LINKED_RECORDS');
    });
  });
});
