import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AttachmentsApiService } from '@core/api/attachments-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  EsgAnswerValue,
  EsgPillar,
  EsgQuestion,
} from '@domain/procurement/supplier-master.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { debounceTime, Subject } from 'rxjs';
import { SupplierDetailStore } from './supplier-detail.store';
import {
  buildAnswerInput,
  groupByPillar,
  LocalAnswer,
  localAnswerOf,
  numericInRange,
  onboardingEditable,
  questionnaireProgress,
} from './supplier-master.helpers';

const AUTOSAVE_MS = 600;
const MAX_EVIDENCE_BYTES = 25 * 1024 * 1024;

/**
 * ESG onboarding of a supplier: the weighted questionnaire (environment, social, governance, compliance) with
 * autosave and live scores, the checklist, the submission and the decision of the compliance officer with its sign-off.
 */
@Component({
  selector: 'app-supplier-onboarding-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzRadioModule,
    NzSelectModule,
    NzTagModule,
    NzUploadModule,
  ],
  template: `
    @if (store.forbidden()) {
      <nz-alert nzType="warning" nzShowIcon class="gap" [nzMessage]="'supplier_master.forbidden' | translate" data-testid="onboarding-forbidden" />
    } @else if (store.error()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.onboarding.error' | translate"
        [nzDescription]="store.error()"
      />
    }

    @if (onboarding(); as ob) {
      <nz-card class="gap" data-testid="onboarding-summary">
        <div class="summary">
          <div class="overall">
            <nz-progress
              nzType="dashboard"
              [nzPercent]="ob.overall_score ?? 0"
              [nzFormat]="scoreFormat"
              [nzWidth]="110"
            />
            <div class="muted">{{ 'supplier_master.onboarding.overall' | translate }}</div>
          </div>
          <div class="pillars">
            <div class="status">
              <nz-tag [nzColor]="statusColor(ob.status)" data-testid="onboarding-status">{{
                'supplier_master.onboardingStatus.' + ob.status | translate
              }}</nz-tag>
              @if (store.busy()['answers']) {
                <span class="muted"
                  ><span nz-icon nzType="loading" aria-hidden="true"></span>
                  {{ 'supplier_master.onboarding.saving' | translate }}</span
                >
              } @else if (pending() > 0) {
                <span class="muted">{{ 'supplier_master.onboarding.unsaved' | translate }}</span>
              }
            </div>
            @for (pillar of pillars; track pillar) {
              <div class="pillar" [attr.data-testid]="'pillar-' + pillar">
                <span class="pillar-name">{{ 'supplier_master.pillar.' + pillar | translate }}</span>
                @if (ob.pillar_scores?.[pillar] !== undefined && ob.pillar_scores?.[pillar] !== null) {
                  <nz-progress [nzPercent]="ob.pillar_scores?.[pillar] ?? 0" nzSize="small" />
                } @else {
                  <span class="muted">—</span>
                }
              </div>
            }
          </div>
          <ul class="checklist" data-testid="onboarding-checklist">
            <li>
              <span nz-icon [nzType]="ob.checklist?.documents_collected ? 'check-circle' : 'close-circle'" nzTheme="fill"
                [class.ok]="ob.checklist?.documents_collected" aria-hidden="true"></span>
              {{ 'supplier_master.checklist.documents_collected' | translate }}
            </li>
            <li>
              <span nz-icon [nzType]="ob.checklist?.questionnaire_completed ? 'check-circle' : 'close-circle'" nzTheme="fill"
                [class.ok]="ob.checklist?.questionnaire_completed" aria-hidden="true"></span>
              {{
                'supplier_master.checklist.questionnaire_completed'
                  | translate: { answered: progress().requiredAnswered, total: progress().requiredTotal }
              }}
            </li>
            <li>
              <span nz-icon [nzType]="ob.checklist?.compliance_review ? 'check-circle' : 'close-circle'" nzTheme="fill"
                [class.ok]="ob.checklist?.compliance_review" aria-hidden="true"></span>
              {{ 'supplier_master.checklist.compliance_review' | translate }}
            </li>
          </ul>
        </div>
      </nz-card>

      @for (group of groups(); track group.pillar) {
        <nz-card
          [nzTitle]="'supplier_master.pillar.' + group.pillar | translate"
          class="gap"
          [attr.data-testid]="'pillar-card-' + group.pillar"
        >
          @for (question of group.questions; track question.id) {
            <div class="question" [attr.data-testid]="'question-' + question.code">
              <div class="label">
                {{ question.label_key | translate }}
                @if (question.is_required) {
                  <span class="req" aria-hidden="true">*</span>
                }
                @if (question.requires_evidence) {
                  <nz-tag>{{ 'supplier_master.esg.evidenceRequired' | translate }}</nz-tag>
                }
              </div>

              @switch (question.question_type) {
                @case ('boolean') {
                  <nz-radio-group
                    [ngModel]="valueOf(question)"
                    (ngModelChange)="setValue(question, $event)"
                    [nzDisabled]="!editable()"
                  >
                    <span nz-radio [nzValue]="true">{{ 'supplier_master.esg.yes' | translate }}</span>
                    <span nz-radio [nzValue]="false">{{ 'supplier_master.esg.no' | translate }}</span>
                  </nz-radio-group>
                }
                @case ('single_choice') {
                  <nz-radio-group
                    [ngModel]="valueOf(question)"
                    (ngModelChange)="setValue(question, $event)"
                    [nzDisabled]="!editable()"
                  >
                    @for (option of question.options ?? []; track option.value) {
                      <span nz-radio [nzValue]="option.value">{{
                        'supplier_master.esg.option.' + option.value | translate
                      }}</span>
                    }
                  </nz-radio-group>
                }
                @case ('multiple_choice') {
                  <nz-select
                    nzMode="multiple"
                    class="wide"
                    [ngModel]="valueOf(question) ?? []"
                    (ngModelChange)="setValue(question, $event)"
                    [nzDisabled]="!editable()"
                    [nzPlaceHolder]="'supplier_master.esg.selectMany' | translate"
                  >
                    @for (option of question.options ?? []; track option.value) {
                      <nz-option
                        [nzValue]="option.value"
                        [nzLabel]="'supplier_master.esg.option.' + option.value | translate"
                      />
                    }
                  </nz-select>
                }
                @case ('numeric') {
                  <nz-input-number
                    [ngModel]="valueOf(question)"
                    (ngModelChange)="setValue(question, $event)"
                    [nzMin]="question.numeric_rules?.min ?? -Infinity"
                    [nzMax]="question.numeric_rules?.max ?? Infinity"
                    [nzDisabled]="!editable()"
                  />
                  @if (question.numeric_rules; as rules) {
                    <span class="muted">
                      {{ 'supplier_master.esg.range' | translate: { min: rules.min, max: rules.max } }}
                      ·
                      {{
                        (rules.higher_is_better
                          ? 'supplier_master.esg.higherBetter'
                          : 'supplier_master.esg.lowerBetter') | translate
                      }}
                    </span>
                  }
                  @if (!inRange(question)) {
                    <div class="bad">{{ 'supplier_master.validation.range' | translate }}</div>
                  }
                }
              }

              @if (question.question_type === 'file' || question.requires_evidence) {
                <div class="evidence">
                  <nz-upload
                    [nzBeforeUpload]="picker(question)"
                    [nzFileList]="[]"
                    [nzDisabled]="!editable() || uploading() === question.id"
                  >
                    <button nz-button nzSize="small" type="button" [nzLoading]="uploading() === question.id">
                      <span nz-icon nzType="upload" aria-hidden="true"></span>
                      {{ 'supplier_master.esg.uploadEvidence' | translate }}
                    </button>
                  </nz-upload>
                  @if (answers()[question.id]?.evidence) {
                    <nz-tag nzColor="success">
                      <span nz-icon nzType="paper-clip" aria-hidden="true"></span>
                      {{ 'supplier_master.esg.evidenceAttached' | translate }}
                    </nz-tag>
                  }
                </div>
              }
            </div>
          }
        </nz-card>
      }

      @if (editable()) {
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'supplier_master.onboarding.submitConfirm' | translate"
            (nzOnConfirm)="submit()"
            [disabled]="!progress().complete || store.busy()['onboarding'] === true"
            [nzLoading]="store.busy()['onboarding'] === true"
            data-testid="submit-onboarding"
          >
            {{ 'supplier_master.onboarding.submit' | translate }}
          </button>
          @if (!progress().complete) {
            <span class="muted">
              {{
                'supplier_master.onboarding.incomplete'
                  | translate: { missing: progress().requiredTotal - progress().requiredAnswered, evidence: progress().evidenceMissing }
              }}
            </span>
          }
        </div>
      }

      @if (ob.status === 'submitted' && !decisionDenied()) {
        <nz-card [nzTitle]="'supplier_master.onboarding.decision' | translate" class="gap" data-testid="decision-card">
          <textarea
            nz-input
            rows="3"
            [(ngModel)]="notes"
            [placeholder]="'supplier_master.onboarding.notesPlaceholder' | translate"
            [attr.aria-label]="'supplier_master.onboarding.notes' | translate"
            data-testid="decision-notes"
          ></textarea>
          @if (rejectNeedsNotes()) {
            <div class="bad">{{ 'supplier_master.onboarding.rejectNeedsNotes' | translate }}</div>
          }
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              (click)="decide('approve')"
              [nzLoading]="store.busy()['onboarding'] === true"
              data-testid="approve-onboarding"
            >
              {{ 'supplier_master.onboarding.approve' | translate }}
            </button>
            <button
              nz-button
              nzDanger
              type="button"
              (click)="decide('reject')"
              [nzLoading]="store.busy()['onboarding'] === true"
              data-testid="reject-onboarding"
            >
              {{ 'supplier_master.onboarding.reject' | translate }}
            </button>
          </div>
        </nz-card>
      }

      @if (ob.signoff; as signoff) {
        <nz-card [nzTitle]="'supplier_master.onboarding.signoff' | translate" data-testid="signoff">
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.decision' | translate">
              {{ 'supplier_master.onboardingStatus.' + signoff.decision | translate }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.decidedBy' | translate">
              {{ signoff.decided_by }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.decidedAt' | translate">
              {{ signoff.decided_at }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.score' | translate">
              {{ signoff.overall_score ?? '—' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.ip' | translate">
              {{ signoff.ip ?? '—' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.userAgent' | translate">
              {{ signoff.user_agent ?? '—' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'supplier_master.signoff.digest' | translate">
              <code class="digest">{{ signoff.digest }}</code>
            </nz-descriptions-item>
            @if (ob.decision_notes) {
              <nz-descriptions-item [nzTitle]="'supplier_master.signoff.notes' | translate">
                {{ ob.decision_notes }}
              </nz-descriptions-item>
            }
          </nz-descriptions>
        </nz-card>
      }
    } @else if (store.onboardingLoaded()) {
      <nz-empty [nzNotFoundContent]="'supplier_master.onboarding.none' | translate" data-testid="onboarding-empty">
        <button
          nz-button
          nzType="primary"
          type="button"
          (click)="store.startOnboarding()"
          [nzLoading]="store.busy()['onboarding'] === true"
          data-testid="start-onboarding"
        >
          {{ 'supplier_master.onboarding.start' | translate }}
        </button>
      </nz-empty>
    }
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .summary {
      display: grid;
      grid-template-columns: 140px 1fr 1fr;
      gap: 24px;
      align-items: start;
    }
    .overall {
      text-align: center;
    }
    .pillar {
      display: grid;
      grid-template-columns: 110px 1fr;
      align-items: center;
    }
    .status {
      margin-bottom: 8px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .checklist {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .checklist li {
      margin-bottom: 4px;
      color: #cf1322;
    }
    .checklist .ok {
      color: #389e0d;
    }
    .question {
      padding: 10px 0;
      border-bottom: 1px solid rgba(0, 0, 0, 0.06);
    }
    .label {
      font-weight: 500;
      margin-bottom: 6px;
    }
    .req {
      color: #cf1322;
    }
    .evidence {
      margin-top: 6px;
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .muted {
      color: rgba(0, 0, 0, 0.45);
      font-size: 12px;
    }
    .bad {
      color: #cf1322;
      font-size: 12px;
      margin-top: 4px;
    }
    .wide {
      width: 100%;
      max-width: 520px;
    }
    .actions {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 12px 0;
    }
    .digest {
      word-break: break-all;
    }
    @media (max-width: 900px) {
      .summary {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class SupplierOnboardingTabComponent implements OnInit {
  protected readonly store = inject(SupplierDetailStore);
  private readonly attachments = inject(AttachmentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pillars: readonly EsgPillar[] = ['E', 'S', 'G', 'C'];
  protected readonly Infinity = Infinity;

  protected readonly onboarding = this.store.onboarding;
  protected readonly groups = computed(() => groupByPillar(this.onboarding()?.questions ?? []));
  protected readonly editable = computed(() => onboardingEditable(this.onboarding()?.status ?? ''));

  /** The answers as edited in the form; the API answer only replaces the scores, never the unsaved input. */
  protected readonly answers = signal<Record<string, LocalAnswer>>({});
  protected readonly pending = signal(0);
  protected readonly uploading = signal<string | null>(null);
  protected readonly decisionDenied = signal(false);
  protected notes = '';

  protected readonly progress = computed(() =>
    questionnaireProgress(this.onboarding()?.questions ?? [], this.answers()),
  );
  protected readonly rejectNeedsNotes = signal(false);

  private readonly dirty = new Set<string>();
  private readonly flush$ = new Subject<void>();
  private loadedFor: string | null = null;

  protected readonly scoreFormat = (percent: number): string => `${Math.round(percent)}`;

  constructor() {
    effect(() => {
      const onboarding = this.onboarding();
      if (onboarding && onboarding.id !== this.loadedFor) {
        untracked(() => {
          this.loadedFor = onboarding.id;
          this.answers.set(
            Object.fromEntries(onboarding.questions.map((q) => [q.id, localAnswerOf(q)])),
          );
          this.dirty.clear();
          this.pending.set(0);
        });
      }
    });

    effect(() => {
      if (this.store.forbidden() && this.onboarding()?.status === 'submitted') {
        untracked(() => this.decisionDenied.set(true));
      }
    });

    this.flush$
      .pipe(debounceTime(AUTOSAVE_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.flush());
  }

  ngOnInit(): void {
    this.store.loadOnboarding();
  }

  protected statusColor(status: string): string {
    switch (status) {
      case 'approved':
        return 'success';
      case 'rejected':
        return 'error';
      case 'submitted':
        return 'processing';
      case 'in_progress':
        return 'warning';
      default:
        return 'default';
    }
  }

  protected valueOf(question: EsgQuestion): EsgAnswerValue | EsgAnswerValue[] | null {
    return this.answers()[question.id]?.value ?? null;
  }

  protected inRange(question: EsgQuestion): boolean {
    const value = this.valueOf(question);
    return numericInRange(question, typeof value === 'number' ? value : null);
  }

  protected setValue(question: EsgQuestion, value: EsgAnswerValue | EsgAnswerValue[] | null): void {
    this.answers.update((current) => ({
      ...current,
      [question.id]: { evidence: current[question.id]?.evidence ?? null, value },
    }));
    if (question.question_type === 'numeric' && !numericInRange(question, typeof value === 'number' ? value : null)) {
      return;
    }
    this.queue(question.id);
  }

  private queue(questionId: string): void {
    this.dirty.add(questionId);
    this.pending.set(this.dirty.size);
    this.flush$.next();
  }

  /** Sends the changed answers; the store keeps the scores of the response. */
  private flush(): void {
    const questions = this.onboarding()?.questions ?? [];
    const inputs = questions
      .filter((question) => this.dirty.has(question.id))
      .map((question) => buildAnswerInput(question, this.answers()[question.id] ?? { value: null, evidence: null }))
      .filter((input) => input.value !== null || input.evidence_attachment_id);
    this.dirty.clear();
    this.pending.set(0);
    if (inputs.length > 0) {
      this.store.saveAnswers(inputs);
    }
  }

  /** The upload handler of a question: the file goes to the attachments API and its id is saved with the answer. */
  protected picker(question: EsgQuestion): (file: NzUploadFile) => boolean {
    return (file: NzUploadFile): boolean => {
      const picked = file as unknown as File;
      const onboarding = this.onboarding();
      if (!onboarding) {
        return false;
      }
      if (picked.size > MAX_EVIDENCE_BYTES) {
        this.message.error(this.i18n.translate('supplier_master.upload.tooLarge'));
        return false;
      }
      this.uploading.set(question.id);
      this.attachments.upload('supplier_onboarding', onboarding.id, picked).subscribe({
        next: (res) => {
          this.uploading.set(null);
          this.answers.update((current) => ({
            ...current,
            [question.id]: { value: current[question.id]?.value ?? null, evidence: res.data.id },
          }));
          this.dirty.add(question.id);
          this.flush();
        },
        error: () => {
          this.uploading.set(null);
          this.message.error(this.i18n.translate('supplier_master.upload.failed'));
        },
      });
      return false;
    };
  }

  protected submit(): void {
    this.flush();
    this.store.submitOnboarding(() => {
      this.message.success(this.i18n.translate('supplier_master.onboarding.submitted'));
      this.store.loadEligibility();
    });
  }

  protected decide(decision: 'approve' | 'reject'): void {
    const notes = this.notes.trim();
    this.rejectNeedsNotes.set(decision === 'reject' && notes === '');
    if (this.rejectNeedsNotes()) {
      return;
    }
    this.store.decideOnboarding(decision, notes === '' ? null : notes, () => {
      this.message.success(
        this.i18n.translate(
          decision === 'approve'
            ? 'supplier_master.onboarding.approved'
            : 'supplier_master.onboarding.rejected',
        ),
      );
      this.store.loadProfile();
      this.store.loadEligibility();
    });
  }
}
