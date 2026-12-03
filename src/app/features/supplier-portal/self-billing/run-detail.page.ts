import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { DownloadFormat, isLockedBySdi, Run, runActions, SDI_OUTCOMES, SdiOutcome } from '@domain/supplier-portal/self-billing.models';
import { DateFormatPipe, DecimalFormatPipe, ModalActionsDirective, MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { eventKey, RUN_COLORS, runStatusKey, SDI_COLORS, sdiStatusKey } from '../shared/sp-labels';
import { SelfBillingStore } from './self-billing.store';

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === '' ? { required: true } : null;
}

/** One billing run: totals with the VAT per rate, lines, files, the SDI outcome, the actions of its status and its history. */
@Component({
  selector: 'app-run-detail-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    ModalActionsDirective,
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'SELF_BILLING.PAGE_TITLE.RUN_DETAIL' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/self-billing/runs">{{ 'SELF_BILLING.ACTION.BACK' | translate }}</a>
    </app-page-header>

    @if (!modal()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.run(); as run) {
        <nz-card class="gap">
          <div class="head">
            <nz-tag [nzColor]="colors[run.status]" data-testid="status-tag">{{ statusKey(run.status) | translate }}</nz-tag>
            <span>{{ 'SELF_BILLING.REGIME.' + run.fiscalRegime | translate }}</span>
          </div>
          <dl class="facts">
            <dt>{{ 'SELF_BILLING.FIELD.SUPPLIER' | translate }}</dt>
            <dd>{{ run.supplierName }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</dt>
            <dd><a [routerLink]="['/supplier-portal/self-billing/agreements', run.agreementId]">{{ run.agreementNumber }}</a></dd>
            <dt>{{ 'SELF_BILLING.FIELD.DOCUMENT_NUMBER' | translate }}</dt>
            <dd data-testid="document-number">{{ run.documentNumber ?? ('SELF_BILLING.MESSAGE.NUMBER_ASSIGNED_AT_GENERATION' | translate) }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.DOCUMENT_DATE' | translate }}</dt>
            <dd>{{ run.documentDate | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.PERIOD_FROM' | translate }}</dt>
            <dd>{{ run.periodFrom | appDate: 'shortDate' }} - {{ run.periodTo | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.TOTAL_NET' | translate }}</dt>
            <dd>{{ run.totalNet | money: run.currency }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.TOTAL_TAX' | translate }}</dt>
            <dd>{{ run.totalTax | money: run.currency }}</dd>
            <dt>{{ 'SELF_BILLING.FIELD.TOTAL_GROSS' | translate }}</dt>
            <dd data-testid="total-gross">{{ run.totalGross | money: run.currency }}</dd>
            @if (run.paymentReference) {
              <dt>{{ 'SELF_BILLING.FIELD.PAYMENT_REFERENCE' | translate }}</dt>
              <dd>{{ run.paymentReference }}</dd>
            }
            <dt>{{ 'SELF_BILLING.FIELD.PAYMENT_DUE_DATE' | translate }}</dt>
            <dd>{{ run.paymentDueDate | appDate: 'shortDate' }}</dd>
            @if (run.cancelReason) {
              <dt>{{ 'SELF_BILLING.FIELD.REASON' | translate }}</dt>
              <dd>{{ run.cancelReason }}</dd>
            }
          </dl>

          <div class="buttons" data-testid="run-actions">
            @for (action of actions(); track action) {
              @switch (action) {
                @case ('generate') {
                  <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="act('generate')" data-testid="action-generate">
                    {{ 'SELF_BILLING.ACTION.GENERATE' | translate }}
                  </button>
                }
                @case ('regenerate') {
                  <button nz-button type="button" [disabled]="store.saving()" (click)="act('regenerate')" data-testid="action-regenerate">
                    {{ 'SELF_BILLING.ACTION.REGENERATE' | translate }}
                  </button>
                }
                @case ('issue') {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="(run.fiscalRegime === 'IT' ? 'SELF_BILLING.MESSAGE.ISSUE_CONFIRM_IT' : 'SELF_BILLING.MESSAGE.ISSUE_CONFIRM_CH') | translate"
                    (nzOnConfirm)="act('issue')"
                    [disabled]="store.saving()"
                    data-testid="action-issue"
                  >
                    {{ 'SELF_BILLING.ACTION.ISSUE' | translate }}
                  </button>
                }
                @case ('sdiOutcome') {
                  <button nz-button type="button" (click)="openOutcome()" data-testid="action-outcome">{{ 'SELF_BILLING.ACTION.RECORD_SDI_OUTCOME' | translate }}</button>
                }
                @case ('cancel') {
                  <button nz-button nzDanger type="button" (click)="openCancel()" data-testid="action-cancel">{{ 'SELF_BILLING.ACTION.CANCEL_RUN' | translate }}</button>
                }
              }
            }
            @if (run.artifacts.hasXml) {
              <button nz-button type="button" (click)="download(run, 'xml')" data-testid="download-xml">{{ 'SELF_BILLING.ACTION.DOWNLOAD_XML' | translate }}</button>
            }
            @if (run.artifacts.hasPdf) {
              <button nz-button type="button" (click)="download(run, 'pdf')" data-testid="download-pdf">{{ 'SELF_BILLING.ACTION.DOWNLOAD_PDF' | translate }}</button>
            }
          </div>

          @if (locked()) {
            <nz-alert class="note" nzType="info" nzShowIcon [nzMessage]="'SELF_BILLING.TOOLTIP.CANCEL_AFTER_SDI' | translate" data-testid="locked-note" />
          }
        </nz-card>

        @if (run.sdi; as sdi) {
          <nz-card class="gap" [nzTitle]="'SELF_BILLING.FIELD.SDI_STATUS' | translate" data-testid="sdi">
            <dl class="facts">
              <dt>{{ 'SELF_BILLING.FIELD.SDI_STATUS' | translate }}</dt>
              <dd>
                @if (sdi.status; as sdiStatus) {
                  <nz-tag [nzColor]="sdiColors[sdiStatus]">{{ sdiKey(sdiStatus) | translate }}</nz-tag>
                }
              </dd>
              <dt>{{ 'SELF_BILLING.FIELD.SDI_FILE_NAME' | translate }}</dt>
              <dd>{{ sdi.fileName }}</dd>
              @if (sdi.sentAt) {
                <dt>{{ 'SELF_BILLING.FIELD.SDI_SENT_AT' | translate }}</dt>
                <dd>{{ sdi.sentAt | appDate: 'dateTime' }}</dd>
              }
              @if (sdi.error) {
                <dt>{{ 'SELF_BILLING.FIELD.SDI_ERROR' | translate }}</dt>
                <dd class="error" data-testid="sdi-error">{{ sdi.error }}</dd>
              }
            </dl>
          </nz-card>
        }

        <nz-card class="gap" [nzTitle]="'SELF_BILLING.FIELD.VAT_RATE' | translate">
          <nz-table #vat nzSize="small" [nzData]="run.vatBreakdown" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SELF_BILLING.FIELD.VAT_RATE' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.VAT_NATURE' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.TAXABLE' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.TAX' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of vat.data; track $index) {
                <tr data-testid="vat-row">
                  <td>{{ line.rate | appDecimal: 2 }} %</td>
                  <td>{{ line.nature }} {{ line.legalReference }}</td>
                  <td>{{ line.taxable | money: run.currency }}</td>
                  <td>{{ line.tax | money: run.currency }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <nz-card class="gap" [nzTitle]="'SELF_BILLING.FIELD.DESCRIPTION' | translate">
          <nz-table #lines nzSize="small" [nzData]="run.lines" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SELF_BILLING.FIELD.REFERENCE' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.DESCRIPTION' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.QUANTITY' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.UNIT_PRICE' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.NET_AMOUNT' | translate }}</th>
                <th>{{ 'SELF_BILLING.FIELD.VAT_RATE' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines.data; track line.lineNumber) {
                <tr data-testid="run-line">
                  <td>{{ line.sourceReference }}</td>
                  <td>{{ line.description }}</td>
                  <td>{{ line.quantity | appDecimal: 4 }} {{ line.uom }}</td>
                  <td>{{ line.unitPrice | money: run.currency }}</td>
                  <td>{{ line.netAmount | money: run.currency }}</td>
                  <td>{{ line.vatRate | appDecimal: 2 }} %</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <nz-card [nzTitle]="'SELF_BILLING.ACTION.HISTORY' | translate">
          <nz-timeline>
            @for (event of store.history(); track event.id) {
              <nz-timeline-item data-testid="history-event">
                {{ eventName(event.event) | translate }}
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
      [nzVisible]="modal() === 'cancel'"
      [nzTitle]="'SELF_BILLING.ACTION.CANCEL_RUN' | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="confirmCancel()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
        <p>{{ 'SELF_BILLING.MESSAGE.CANCEL_CONFIRM' | translate }}</p>
        <label for="run-cancel-reason">{{ 'SELF_BILLING.FIELD.REASON' | translate }}</label>
        <textarea nz-input id="run-cancel-reason" rows="3" maxlength="2000" [formControl]="cancelReason" data-testid="cancel-reason"></textarea>
        @if (cancelReason.touched && cancelReason.invalid) {
          <small class="error" data-testid="reason-required">{{ 'SELF_BILLING.VALIDATION.REASON_REQUIRED' | translate }}</small>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="modal() === 'outcome'"
      [nzTitle]="'SELF_BILLING.ACTION.RECORD_SDI_OUTCOME' | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="confirmOutcome()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
        <form [formGroup]="outcomeForm">
          <label for="sdi-outcome">{{ 'SELF_BILLING.FIELD.OUTCOME' | translate }}</label>
          <nz-select nzId="sdi-outcome" formControlName="outcome">
            @for (outcome of outcomes; track outcome) {
              <nz-option [nzValue]="outcome" [nzLabel]="'SELF_BILLING.SDI_STATUS.' + outcome | translate" />
            }
          </nz-select>
          <label for="sdi-message">{{ 'SELF_BILLING.FIELD.MESSAGE' | translate }}</label>
          <textarea nz-input id="sdi-message" rows="3" maxlength="2000" formControlName="message" data-testid="outcome-message"></textarea>
          @if (outcomeForm.controls.message.touched && outcomeForm.hasError('messageRequired')) {
            <small class="error" data-testid="message-required">{{ 'SELF_BILLING.VALIDATION.REASON_REQUIRED' | translate }}</small>
          }
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .note {
      margin-top: 12px;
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
    label {
      display: block;
      margin: 8px 0 4px;
      font-weight: 600;
    }
    .muted {
      margin-inline-start: 6px;
      color: var(--ant-color-text-secondary, #595959);
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class RunDetailPageComponent {
  protected readonly store = inject(SelfBillingStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly api = inject(SelfBillingApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly colors = RUN_COLORS;
  protected readonly sdiColors = SDI_COLORS;
  protected readonly statusKey = runStatusKey;
  protected readonly sdiKey = sdiStatusKey;
  protected readonly eventName = eventKey;
  protected readonly outcomes = SDI_OUTCOMES;

  readonly runId = computed(() => this.params().get('id') ?? '');
  readonly modal = signal<'cancel' | 'outcome' | null>(null);
  readonly cancelReason = this.fb.control('', [Validators.required, notBlank, Validators.maxLength(2000)]);
  /** A rejection by SDI is recorded with the message of the answer. */
  readonly outcomeForm = this.fb.group(
    {
      outcome: this.fb.control<SdiOutcome>('DELIVERED', Validators.required),
      message: [''],
    },
    {
      validators: (group: AbstractControl): ValidationErrors | null =>
        group.get('outcome')?.value === 'REJECTED' && String(group.get('message')?.value ?? '').trim() === '' ? { messageRequired: true } : null,
    },
  );

  readonly actions = computed(() => {
    const run = this.store.run();
    return run ? runActions(run) : [];
  });
  readonly locked = computed(() => {
    const run = this.store.run();
    return run !== null && isLockedBySdi(run);
  });
  readonly title = computed(() => this.store.run()?.documentNumber ?? this.store.run()?.agreementNumber ?? this.i18n.translate('SELF_BILLING.PAGE_TITLE.RUN_DETAIL'));

  constructor() {
    effect(() => {
      const id = this.runId();
      if (id) {
        untracked(() => this.store.loadRun(id));
      }
    });
  }

  act(action: 'generate' | 'regenerate' | 'issue'): void {
    this.store
      .runAction(this.runId(), action)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        this.done(ok);
        if (!ok && action === 'issue') {
          // A refused transmission leaves the run GENERATED with the SDI error stored: show the new state.
          this.store.refreshRun(this.runId());
        }
      });
  }

  openCancel(): void {
    this.store.clearError();
    this.cancelReason.reset('');
    this.modal.set('cancel');
  }

  /** A run is cancelled with a reason: without one nothing is sent. */
  confirmCancel(): void {
    this.cancelReason.markAsTouched();
    if (this.cancelReason.invalid) {
      return;
    }
    this.store
      .cancelRun(this.runId(), this.cancelReason.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.done(ok));
  }

  openOutcome(): void {
    this.store.clearError();
    this.outcomeForm.reset({ outcome: 'DELIVERED', message: '' });
    this.modal.set('outcome');
  }

  confirmOutcome(): void {
    this.outcomeForm.markAllAsTouched();
    if (this.outcomeForm.invalid) {
      return;
    }
    const value = this.outcomeForm.getRawValue();
    this.store
      .recordSdiOutcome(this.runId(), value.outcome, value.message || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.done(ok));
  }

  download(run: Run, format: DownloadFormat): void {
    this.api
      .downloadRun(run.id, format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `${(run.documentNumber ?? run.id).replaceAll('/', '-')}.${format}`),
        error: () => this.message.error(this.i18n.translate('SELF_BILLING.ERROR.DOWNLOAD_FAILED')),
      });
  }

  private done(ok: boolean): void {
    if (ok) {
      this.modal.set(null);
      this.message.success(this.i18n.translate('SELF_BILLING.MESSAGE.ACTION_DONE'));
      this.store.loadRunHistory(this.runId());
    }
  }
}
