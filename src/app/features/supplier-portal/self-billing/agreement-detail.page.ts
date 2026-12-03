import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { Agreement, agreementActions } from '@domain/supplier-portal/self-billing.models';
import { DateFormatPipe, ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { AGREEMENT_COLORS, agreementStatusKey, eventKey } from '../shared/sp-labels';
import { AgreementFormComponent } from './agreement-form.component';
import { SelfBillingStore } from './self-billing.store';

export type ReasonAction = 'reject' | 'suspend' | 'terminate';

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === '' ? { required: true } : null;
}

/** One agreement: its terms, the supplier acceptance, the workflow actions allowed by its status and its history. */
@Component({
  selector: 'app-agreement-detail-page',
  imports: [
    AgreementFormComponent,
    DateFormatPipe,
    ModalActionsDirective,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTagModule,
    NzTimelineModule,
    NzTooltipModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'SELF_BILLING.PAGE_TITLE.AGREEMENT_DETAIL' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/self-billing/agreements">{{ 'SELF_BILLING.ACTION.BACK' | translate }}</a>
    </app-page-header>

    @if (!reasonAction() && !formVisible()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.agreement(); as agreement) {
        <nz-card class="gap">
          <div class="head">
            <nz-tag [nzColor]="colors[agreement.status]" data-testid="status-tag">{{ statusKey(agreement.status) | translate }}</nz-tag>
            <span>{{ 'SELF_BILLING.REGIME.' + agreement.fiscalRegime | translate }}</span>
          </div>
          <dl class="facts">
            <dt>{{ 'SELF_BILLING.FIELD.SUPPLIER' | translate }}</dt>
            <dd>{{ agreement.supplierName }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.SOURCE_TYPE' | translate }}</dt>
            <dd>{{ 'SELF_BILLING.SOURCE_TYPE.' + agreement.sourceType | translate }}</dd>
            @if (agreement.documentType) {
              <dt>{{ 'SELF_BILLING.FIELD.DOCUMENT_TYPE' | translate }}</dt>
              <dd>{{ 'SELF_BILLING.DOCUMENT_TYPE.' + agreement.documentType | translate }}</dd>
            }
            <dt>{{ 'SELF_BILLING.FIELD.FREQUENCY' | translate }}</dt>
            <dd>{{ 'SELF_BILLING.FREQUENCY.' + agreement.frequency | translate }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.EFFECTIVE_FROM' | translate }}</dt>
            <dd>{{ agreement.effectiveFrom | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.EFFECTIVE_TO' | translate }}</dt>
            <dd>{{ agreement.effectiveTo | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.SERIES_PREFIX' | translate }}</dt>
            <dd>{{ agreement.series.prefix }} ({{ 'SELF_BILLING.FIELD.SERIES_NEXT_NUMBER' | translate }}: {{ agreement.series.nextNumber }})</dd>
            <dt>{{ 'SELF_BILLING.FIELD.CURRENCY' | translate }}</dt>
            <dd>{{ agreement.currency }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.PAYMENT_TERMS_DAYS' | translate }}</dt>
            <dd>{{ agreement.paymentTermsDays }}</dd>
            @if (agreement.defaultVatRate !== null) {
              <dt>{{ 'SELF_BILLING.FIELD.DEFAULT_VAT_RATE' | translate }}</dt>
              <dd>{{ agreement.defaultVatRate }} %</dd>
            }
            <dt>{{ 'SELF_BILLING.FIELD.LAST_RUN' | translate }}</dt>
            <dd>{{ agreement.lastRunAt | appDate: 'dateTime' }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.NEXT_RUN' | translate }}</dt>
            <dd>{{ agreement.nextRunOn | appDate: 'shortDate' }}</dd>
            @if (agreement.statusReason) {
              <dt>{{ 'SELF_BILLING.FIELD.REASON' | translate }}</dt>
              <dd data-testid="status-reason">{{ agreement.statusReason }}</dd>
            }
          </dl>

          <div class="buttons" data-testid="workflow">
            @for (action of actions(); track action) {
              @switch (action) {
                @case ('edit') {
                  <button nz-button type="button" (click)="formVisible.set(true)" data-testid="action-edit">{{ 'SELF_BILLING.ACTION.EDIT' | translate }}</button>
                }
                @case ('delete') {
                  <button
                    nz-button
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'SELF_BILLING.MESSAGE.DELETE_CONFIRM' | translate"
                    (nzOnConfirm)="remove(agreement)"
                    data-testid="action-delete"
                  >
                    {{ 'SELF_BILLING.ACTION.DELETE' | translate }}
                  </button>
                }
                @case ('submit') {
                  <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="run('submit')" data-testid="action-submit">
                    {{ 'SELF_BILLING.ACTION.SUBMIT' | translate }}
                  </button>
                }
                @case ('approve') {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    nz-tooltip
                    [nzTooltipTitle]="'SELF_BILLING.TOOLTIP.MAKER_CHECKER' | translate"
                    [disabled]="store.saving() || !agreement.acceptance.isAccepted"
                    (click)="run('approve')"
                    data-testid="action-approve"
                  >
                    {{ 'SELF_BILLING.ACTION.APPROVE' | translate }}
                  </button>
                }
                @case ('reject') {
                  <button nz-button nzDanger type="button" (click)="askReason('reject')" data-testid="action-reject">{{ 'SELF_BILLING.ACTION.REJECT' | translate }}</button>
                }
                @case ('suspend') {
                  <button nz-button type="button" (click)="askReason('suspend')" data-testid="action-suspend">{{ 'SELF_BILLING.ACTION.SUSPEND' | translate }}</button>
                }
                @case ('resume') {
                  <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="run('resume')" data-testid="action-resume">
                    {{ 'SELF_BILLING.ACTION.RESUME' | translate }}
                  </button>
                }
                @case ('terminate') {
                  <button nz-button nzDanger type="button" (click)="askReason('terminate')" data-testid="action-terminate">
                    {{ 'SELF_BILLING.ACTION.TERMINATE' | translate }}
                  </button>
                }
              }
            }
            @if (agreement.status === 'ACTIVE') {
              <a nz-button nzType="primary" routerLink="/supplier-portal/self-billing/runs/new" [queryParams]="{ agreement: agreement.id }" data-testid="new-run">
                {{ 'SELF_BILLING.PAGE_TITLE.NEW_RUN' | translate }}
              </a>
            }
          </div>
        </nz-card>

        <nz-card class="gap" [nzTitle]="'SELF_BILLING.ACTION.RECORD_ACCEPTANCE' | translate" data-testid="acceptance">
          <p class="muted">{{ 'SELF_BILLING.TOOLTIP.ACCEPTANCE' | translate }}</p>
          @if (agreement.acceptance.isAccepted) {
            <dl class="facts">
              <dt>{{ 'SELF_BILLING.FIELD.ACCEPTANCE_SOURCE' | translate }}</dt>
              <dd>{{ acceptanceSource(agreement) | translate }}</dd>
              @if (agreement.acceptance.signedOn) {
                <dt>{{ 'SELF_BILLING.FIELD.ACCEPTANCE_SIGNED_ON' | translate }}</dt>
                <dd>{{ agreement.acceptance.signedOn | appDate: 'shortDate' }}</dd>
              }
              @if (agreement.acceptance.reference) {
                <dt>{{ 'SELF_BILLING.FIELD.ACCEPTANCE_REFERENCE' | translate }}</dt>
                <dd>{{ agreement.acceptance.reference }}</dd>
              }
              @if (agreement.acceptance.acceptedAt) {
                <dt>{{ 'SELF_BILLING.FIELD.ACCEPTED_AT' | translate }}</dt>
                <dd>{{ agreement.acceptance.acceptedAt | appDate: 'dateTime' }}</dd>
              }
            </dl>
            @if (agreement.acceptance.hasDocument) {
              <button nz-button type="button" (click)="downloadAcceptance(agreement)" data-testid="download-acceptance">
                {{ 'SELF_BILLING.ACTION.DOWNLOAD_ACCEPTANCE' | translate }}
              </button>
            }
          } @else {
            <nz-alert nzType="warning" nzShowIcon [nzMessage]="'SELF_BILLING.ERROR.ACCEPTANCE_REQUIRED' | translate" class="gap" />
          }

          @if (canRecordAcceptance()) {
            <form class="acceptance-form" [formGroup]="acceptanceForm" (ngSubmit)="recordAcceptance()" data-testid="acceptance-form">
              <div>
                <label for="acc-signed">{{ 'SELF_BILLING.FIELD.ACCEPTANCE_SIGNED_ON' | translate }}</label>
                <input nz-input id="acc-signed" type="date" formControlName="signedOn" [max]="today" />
              </div>
              <div>
                <label for="acc-reference">{{ 'SELF_BILLING.FIELD.ACCEPTANCE_REFERENCE' | translate }}</label>
                <input nz-input id="acc-reference" formControlName="reference" maxlength="100" />
              </div>
              <div>
                <label for="acc-document">{{ 'SELF_BILLING.FIELD.ACCEPTANCE_DOCUMENT' | translate }}</label>
                <input id="acc-document" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="pickFile($event)" />
              </div>
              <button nz-button type="submit" [disabled]="acceptanceForm.invalid || store.saving()" data-testid="record-acceptance">
                {{ 'SELF_BILLING.ACTION.RECORD_ACCEPTANCE' | translate }}
              </button>
            </form>
          }
        </nz-card>

        <nz-card [nzTitle]="'SELF_BILLING.ACTION.HISTORY' | translate">
          <nz-timeline>
            @for (event of store.history(); track event.id) {
              <nz-timeline-item data-testid="history-event">
                {{ eventName(event.event) | translate }}
                @if (event.actorType) {
                  <small class="muted">({{ 'SELF_BILLING.ACTOR_TYPE.' + event.actorType | translate }})</small>
                }
                <small class="muted">{{ event.createdAt | appDate: 'dateTime' }}</small>
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-card>
      }
    </nz-spin>

    <nz-modal
      appModalActions
      okAction="confirm"
      [nzVisible]="reasonAction() !== null"
      [nzTitle]="reasonTitleKey() | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="reasonAction.set(null)"
      (nzOnOk)="confirmReason()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
        <label for="sb-reason">{{ 'SELF_BILLING.FIELD.REASON' | translate }}</label>
        <textarea nz-input id="sb-reason" rows="3" maxlength="2000" [formControl]="reason" data-testid="reason-input"></textarea>
        @if (reason.touched && reason.invalid) {
          <small class="error" data-testid="reason-required">{{ 'SELF_BILLING.VALIDATION.REASON_REQUIRED' | translate }}</small>
        }
      </ng-container>
    </nz-modal>

    <app-agreement-form [visible]="formVisible()" [agreement]="store.agreement()" (closed)="formVisible.set(false)" (saved)="formVisible.set(false)" />
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 0 0 12px;
    }
    dd {
      margin: 0;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .acceptance-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-top: 12px;
    }
    label {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .muted {
      color: var(--ant-color-text-secondary, #595959);
      margin-inline-start: 6px;
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class AgreementDetailPageComponent {
  protected readonly store = inject(SelfBillingStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly api = inject(SelfBillingApiService);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly colors = AGREEMENT_COLORS;
  protected readonly statusKey = agreementStatusKey;
  protected readonly eventName = eventKey;
  protected readonly today = new Date().toISOString().slice(0, 10);

  readonly agreementId = computed(() => this.params().get('id') ?? '');
  readonly formVisible = signal(false);
  readonly reasonAction = signal<ReasonAction | null>(null);
  readonly pickedFile = signal<File | null>(null);
  /** Reason of a rejection, a suspension or a termination: required. */
  readonly reason = this.fb.control('', [Validators.required, notBlank, Validators.maxLength(2000)]);
  readonly acceptanceForm = this.fb.group({
    signedOn: ['', Validators.required],
    reference: ['', [Validators.required, notBlank, Validators.maxLength(100)]],
  });

  readonly actions = computed(() => {
    const agreement = this.store.agreement();
    return agreement ? agreementActions(agreement) : [];
  });
  readonly canRecordAcceptance = computed(() => this.actions().includes('acceptance'));
  readonly title = computed(() => this.store.agreement()?.agreementNumber ?? this.i18n.translate('SELF_BILLING.PAGE_TITLE.AGREEMENT_DETAIL'));
  readonly reasonTitleKey = computed(() => {
    switch (this.reasonAction()) {
      case 'suspend':
        return 'SELF_BILLING.ACTION.SUSPEND';
      case 'terminate':
        return 'SELF_BILLING.ACTION.TERMINATE';
      default:
        return 'SELF_BILLING.ACTION.REJECT';
    }
  });

  constructor() {
    effect(() => {
      const id = this.agreementId();
      if (id) {
        untracked(() => this.store.loadAgreement(id));
      }
    });
  }

  protected acceptanceSource(agreement: Agreement): string {
    return `SELF_BILLING.ACCEPTANCE_SOURCE.${agreement.acceptance.source ?? 'MANUAL'}`;
  }

  run(action: 'submit' | 'approve' | 'resume'): void {
    this.store
      .transition(this.agreementId(), action)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.done(ok, () => this.store.loadAgreementHistory(this.agreementId())));
  }

  askReason(action: ReasonAction): void {
    this.store.clearError();
    this.reason.reset('');
    this.reasonAction.set(action);
  }

  /** The reason is required: without one nothing is sent. */
  confirmReason(): void {
    const action = this.reasonAction();
    this.reason.markAsTouched();
    if (!action || this.reason.invalid) {
      return;
    }
    this.store
      .transitionWithReason(this.agreementId(), action, this.reason.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) =>
        this.done(ok, () => {
          this.reasonAction.set(null);
          this.store.loadAgreementHistory(this.agreementId());
        }),
      );
  }

  remove(agreement: Agreement): void {
    this.store
      .deleteAgreement(agreement.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.done(ok, () => void this.router.navigate(['/supplier-portal/self-billing/agreements'])));
  }

  pickFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.pickedFile.set(input.files?.item(0) ?? null);
  }

  recordAcceptance(): void {
    if (this.acceptanceForm.invalid) {
      return;
    }
    const value = this.acceptanceForm.getRawValue();
    this.store
      .recordAcceptance(this.agreementId(), { signedOn: value.signedOn, reference: value.reference, document: this.pickedFile() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.done(ok, () => this.store.loadAgreementHistory(this.agreementId())));
  }

  downloadAcceptance(agreement: Agreement): void {
    this.api
      .acceptanceDocument(agreement.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `${agreement.agreementNumber}`),
        error: () => this.message.error(this.i18n.translate('SELF_BILLING.ERROR.DOWNLOAD_FAILED')),
      });
  }

  private done(ok: boolean, then: () => void): void {
    if (ok) {
      this.message.success(this.i18n.translate('SELF_BILLING.MESSAGE.ACTION_DONE'));
      then();
    }
  }
}
