import { ScrollingModule } from '@angular/cdk/scrolling';
import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BSI_POSTING_MODES, BsiPostingMode, BsiPreviewLine, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportRuleFormComponent } from './bank-import-rule-form.component';
import {
  BankImportEnumPipe,
  BankImportGlSelectComponent,
  BankImportProblemComponent,
  BankImportRuleNamePipe,
} from './bank-import-shared.components';
import { BankImportLookup, BankImportWizardStore } from './bank-import.stores';
import {
  amountTone,
  balanceBannerOf,
  batchStatusColor,
  draftOfLine,
  isLineImportable,
  lineErrorText,
  lineInTab,
  overrideIssue,
  PREVIEW_TABS,
  PreviewTab,
  RuleDraft,
  tabCount,
  testSamplesOf,
  toNumber,
  warningText,
} from './bank-import.util';

/** Where the reconciliation of the imported lines goes on (Mod 012). */
export const RECONCILIATION_ROUTE = '/treasury/operations/smart-reconciliation';

/** Where the history of the imports (batch details) is. */
export const HISTORY_ROUTE = '/treasury/bank-import/profiles';

/**
 * Step 4: preview and confirmation. The balance banner tells whether opening balance plus movements equals the closing
 * balance; the grid shows what the commit would do with each line, lets the user change the posting of a line (and
 * remember the choice as a rule) and then sends the lines to the reconciliation queue.
 */
@Component({
  selector: 'app-bank-import-step-preview',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSegmentedModule,
    NzSelectModule,
    NzSpinModule,
    ScrollingModule,
    NzTagModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportGlSelectComponent,
    BankImportProblemComponent,
    BankImportRuleFormComponent,
    BankImportRuleNamePipe,
  ],
  template: `
    @if (wizard.committed(); as batch) {
      <section class="result" data-test="commit-result">
        <nz-alert
          nzShowIcon
          nzType="success"
          [nzMessage]="'BANK_IMPORT.TITLE.IMPORT_DONE' | translate"
          [nzDescription]="'BANK_IMPORT.MSG.imported' | translate"
        ></nz-alert>
        <dl class="summary">
          <div>
            <dt>{{ 'BANK_IMPORT.COL.STATUS' | translate }}</dt>
            <dd>
              <nz-tag [nzColor]="statusColor(batch.status)">{{
                batch.status | biEnum: 'BATCH_STATUS'
              }}</nz-tag>
            </dd>
          </div>
          <div>
            <dt>{{ 'BANK_IMPORT.COL.TOTAL_LINES' | translate }}</dt>
            <dd>{{ batch.total_lines }}</dd>
          </div>
          <div>
            <dt>{{ 'BANK_IMPORT.COL.IMPORTED' | translate }}</dt>
            <dd>{{ batch.imported_lines_count }}</dd>
          </div>
          <div>
            <dt>{{ 'BANK_IMPORT.COL.DUPLICATES' | translate }}</dt>
            <dd>{{ batch.duplicate_lines_count }}</dd>
          </div>
          <div>
            <dt>{{ 'BANK_IMPORT.COL.ERRORS' | translate }}</dt>
            <dd>{{ batch.error_lines_count }}</dd>
          </div>
        </dl>
        <div class="links">
          <a
            nz-button
            nzType="primary"
            data-test="link-reconciliation"
            [routerLink]="reconciliationRoute"
          >
            {{ 'BANK_IMPORT.BTN.GO_RECONCILIATION' | translate }}
          </a>
          <a
            nz-button
            data-test="link-batch"
            [routerLink]="historyRoute"
            [queryParams]="{ tab: 'history', batch: batch.id }"
          >
            {{ 'BANK_IMPORT.BTN.VIEW_BATCH' | translate }}
          </a>
          <button nz-button type="button" data-test="new-import" (click)="wizard.reset()">
            {{ 'BANK_IMPORT.BTN.NEW_IMPORT' | translate }}
          </button>
        </div>
      </section>
    } @else {
      <app-bank-import-problem [problem]="wizard.problem()" />

      <nz-spin [nzSpinning]="wizard.previewBusy()">
        @if (wizard.preview(); as preview) {
          @if (banner(); as state) {
            <nz-alert
              class="block"
              nzShowIcon
              data-test="balance-banner"
              [attr.data-state]="state.kind"
              [nzType]="state.alertType"
              [nzMessage]="'BANK_IMPORT.V.BALANCE_STATUS.' + state.kind | translate"
              [nzDescription]="balanceText(state.kind)"
            ></nz-alert>
            @if (state.kind === 'verified') {
              <nz-tag nzColor="success" class="verified-tag" data-test="balance-verified">
                {{ 'BANK_IMPORT.HINT.BALANCE_VERIFIED_BADGE' | translate }}
              </nz-tag>
            }
            @if (state.needsConfirmation) {
              <label
                nz-checkbox
                nzId="bi-prev-allow-discrepancy"
                class="block"
                data-test="allow-discrepancy"
                [ngModel]="wizard.allowBalanceDiscrepancy()"
                (ngModelChange)="wizard.setAllowBalanceDiscrepancy($event)"
              >
                {{
                  'BANK_IMPORT.CONFIRM.ALLOW_DISCREPANCY'
                    | translate: { discrepancy: state.discrepancy ?? '' }
                }}
              </label>
            }
          }

          <dl class="batch" data-test="batch-info">
            <div>
              <dt>{{ 'BANK_IMPORT.COL.FILE' | translate }}</dt>
              <dd>{{ preview.batch.file_name }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.FORMAT' | translate }}</dt>
              <dd>{{ preview.batch.file_format | biEnum: 'FILE_FORMAT' }}</dd>
            </div>
            @if (preview.batch.account_iban) {
              <div>
                <dt>IBAN</dt>
                <dd>{{ preview.batch.account_iban }}</dd>
              </div>
            }
            @if (preview.batch.statement_number) {
              <div>
                <dt>{{ 'BANK_IMPORT.COL.STATEMENT_NUMBER' | translate }}</dt>
                <dd>{{ preview.batch.statement_number }}</dd>
              </div>
            }
            @if (preview.batch.period_from) {
              <div>
                <dt>{{ 'BANK_IMPORT.COL.PERIOD' | translate }}</dt>
                <dd>{{ preview.batch.period_from }} &ndash; {{ preview.batch.period_to }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'BANK_IMPORT.COL.CURRENCY' | translate }}</dt>
              <dd>{{ preview.batch.currency }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.OPENING_BALANCE' | translate }}</dt>
              <dd>{{ preview.balance.opening_balance ?? '-' }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.CLOSING_BALANCE' | translate }}</dt>
              <dd>{{ preview.balance.closing_balance ?? '-' }}</dd>
            </div>
            <div>
              <dt>{{ 'BANK_IMPORT.COL.CALCULATED_BALANCE' | translate }}</dt>
              <dd>{{ preview.balance.calculated_closing_balance ?? '-' }}</dd>
            </div>
          </dl>

          @if (preview.batch.account_matches === false) {
            <nz-alert
              class="block"
              nzShowIcon
              nzType="warning"
              data-test="account-mismatch"
              [nzMessage]="
                'BANK_IMPORT.HINT.ACCOUNT_MISMATCH'
                  | translate: { iban: preview.batch.account_iban ?? '' }
              "
            ></nz-alert>
          }
          @if (!preview.batch.currency_matches) {
            <nz-alert
              class="block"
              nzShowIcon
              nzType="warning"
              data-test="currency-mismatch"
              [nzMessage]="
                'BANK_IMPORT.HINT.CURRENCY_MISMATCH'
                  | translate: { currency: preview.batch.currency ?? '' }
              "
            ></nz-alert>
          }

          @for (warning of preview.warnings; track $index) {
            <nz-alert
              class="block"
              nzShowIcon
              nzType="warning"
              data-test="warning"
              [nzMessage]="warningMessage(warning)"
            ></nz-alert>
          }

          @if (wizard.previewStale()) {
            <nz-alert
              class="block"
              nzShowIcon
              nzType="info"
              data-test="stale"
              [nzMessage]="'BANK_IMPORT.HINT.PREVIEW_STALE' | translate"
              [nzAction]="refreshAction"
            ></nz-alert>
            <ng-template #refreshAction>
              <button nz-button nzSize="small" type="button" (click)="refresh()">
                {{ 'BANK_IMPORT.BTN.REFRESH_PREVIEW' | translate }}
              </button>
            </ng-template>
          }

          <div class="tabs">
            <nz-segmented
              data-test="tabs"
              [nzOptions]="tabOptions()"
              [ngModel]="tab()"
              (ngModelChange)="onTab($event)"
            ></nz-segmented>
            <span class="tools">
              <label for="bi-prev-tolerance">{{
                'BANK_IMPORT.F.BALANCE_TOLERANCE' | translate
              }}</label>
              <input
                nz-input
                nzSize="small"
                id="bi-prev-tolerance"
                class="tolerance"
                inputmode="decimal"
                [ngModel]="wizard.balanceTolerance() ?? ''"
                (ngModelChange)="wizard.setBalanceTolerance($event === '' ? null : $event)"
              />
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="refresh"
                (click)="refresh()"
              >
                {{ 'BANK_IMPORT.BTN.REFRESH_PREVIEW' | translate }}
              </button>
              @if (wizard.overridesCount() > 0) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="clear-overrides"
                  (click)="clearOverrides()"
                >
                  {{
                    'BANK_IMPORT.BTN.CLEAR_OVERRIDES'
                      | translate: { count: wizard.overridesCount() }
                  }}
                </button>
              }
            </span>
          </div>

          <div class="grid-scroll">
            <div
              class="grid"
              role="table"
              data-test="preview-grid"
              [attr.aria-rowcount]="shown().length + 1"
            >
              <div class="grid-row grid-head" role="row">
                <div role="columnheader">{{ 'BANK_IMPORT.COL.LINE' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.BOOKING_DATE' | translate }}</div>
                <div role="columnheader" class="num">
                  {{ 'BANK_IMPORT.COL.AMOUNT' | translate }}
                </div>
                <div role="columnheader" class="num">{{ 'BANK_IMPORT.COL.FEE' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.DESCRIPTION' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.COUNTERPARTY' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.EXTRACTED' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.RULE' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.POSTING_MODE' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.GL' | translate }}</div>
                <div role="columnheader">{{ 'BANK_IMPORT.COL.ERRORS' | translate }}</div>
                <div role="columnheader">
                  <span class="sr-only">{{ 'BANK_IMPORT.COL.ACTIONS' | translate }}</span>
                </div>
              </div>
              @if (shown().length === 0) {
                <p class="no-result" data-test="no-lines">
                  {{ 'BANK_IMPORT.EMPTY.LINES' | translate }}
                </p>
              } @else {
                <cdk-virtual-scroll-viewport
                  class="viewport"
                  [itemSize]="rowHeight"
                  minBufferPx="400"
                  maxBufferPx="800"
                >
                  <div
                    *cdkVirtualFor="let line of shown(); trackBy: trackLine"
                    class="grid-row"
                    role="row"
                    data-test="line-row"
                    [class.duplicate]="line.is_duplicate"
                    [class.errored]="line.errors.length > 0"
                  >
                    <div role="cell">{{ line.line_number }}</div>
                    <div role="cell">{{ line.booking_date }}</div>
                    <div role="cell" class="num" [class]="'num amount ' + tone(line)">
                      {{ line.amount === null ? '' : (num(line.amount) | number: '1.2-2') }}
                      {{ line.currency }}
                    </div>
                    <div role="cell" class="num">
                      {{ line.fee_amount ? (num(line.fee_amount) | number: '1.2-2') : '' }}
                    </div>
                    <div role="cell" class="clamp" [attr.title]="line.description">
                      {{ line.description }}
                      @if (line.is_duplicate) {
                        <nz-tag nzColor="default" data-test="duplicate-tag">{{
                          'BANK_IMPORT.TAG.DUPLICATE' | translate
                        }}</nz-tag>
                      }
                    </div>
                    <div role="cell" class="clamp" [attr.title]="line.counterparty_name">
                      {{ line.counterparty_name }}
                    </div>
                    <div role="cell">
                      @if (line.extracted_invoice_ref) {
                        <nz-tag nzColor="blue"
                          >{{ 'BANK_IMPORT.TAG.INVOICE_REF' | translate }}:
                          {{ line.extracted_invoice_ref }}</nz-tag
                        >
                      }
                      @if (line.extracted_qr_scor_ref) {
                        <nz-tag nzColor="geekblue"
                          >{{ 'BANK_IMPORT.TAG.QR_SCOR_REF' | translate }}:
                          {{ line.extracted_qr_scor_ref }}</nz-tag
                        >
                      }
                      @if (line.extracted_customer_code) {
                        <nz-tag nzColor="cyan"
                          >{{ 'BANK_IMPORT.TAG.CUSTOMER_CODE' | translate }}:
                          {{ line.extracted_customer_code }}</nz-tag
                        >
                      }
                    </div>
                    <div role="cell">
                      @if (line.rule_matches.length > 0) {
                        <nz-tag nzColor="purple" data-test="rule-tag">{{
                          line.rule_matches[0].name | biRuleName
                        }}</nz-tag>
                      }
                    </div>
                    <div role="cell">
                      <nz-tag
                        [nzColor]="
                          line.posting_mode === 'direct_gl'
                            ? 'blue'
                            : line.posting_mode === 'ignored'
                              ? 'default'
                              : 'gold'
                        "
                      >
                        {{ line.posting_mode | biEnum: 'POSTING_MODE' }}
                      </nz-tag>
                      @if (line.overridden) {
                        <nz-tag nzColor="orange">{{
                          'BANK_IMPORT.TAG.OVERRIDDEN' | translate
                        }}</nz-tag>
                      }
                    </div>
                    <div role="cell" class="clamp">
                      {{ lookup.glAccountLabel(line.target_gl_account_id) }}
                    </div>
                    <div role="cell">
                      @for (error of line.errors; track $index) {
                        <nz-tag nzColor="red" data-test="line-error">{{
                          errorMessage(error)
                        }}</nz-tag>
                      }
                    </div>
                    <div role="cell">
                      @if (importable(line)) {
                        <button
                          nz-button
                          nzSize="small"
                          type="button"
                          data-test="edit-line"
                          (click)="openOverride(line)"
                        >
                          {{ 'BANK_IMPORT.BTN.EDIT' | translate }}
                        </button>
                      }
                    </div>
                  </div>
                </cdk-virtual-scroll-viewport>
              }
            </div>
          </div>

          <div class="confirm">
            <button
              nz-button
              nzType="primary"
              nzSize="large"
              type="button"
              data-test="confirm-import"
              [disabled]="!canCommit()"
              [nzLoading]="wizard.commitBusy()"
              (click)="confirm()"
            >
              {{ 'BANK_IMPORT.BTN.CONFIRM_IMPORT' | translate }}
            </button>
            <span class="hint">{{
              'BANK_IMPORT.HINT.IMPORTABLE' | translate: { count: wizard.importable() }
            }}</span>
          </div>
        } @else if (!wizard.previewBusy() && !wizard.problem()) {
          <p class="hint">{{ 'BANK_IMPORT.EMPTY.PREVIEW' | translate }}</p>
        }
      </nz-spin>
    }

    <nz-modal
      [nzVisible]="editing() !== null"
      [nzTitle]="
        'BANK_IMPORT.TITLE.OVERRIDE_LINE' | translate: { line: editing()?.line_number ?? 0 }
      "
      [nzOkText]="'BANK_IMPORT.BTN.APPLY' | translate"
      [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
      [nzOkDisabled]="overrideBlocked()"
      (nzOnOk)="applyOverride()"
      (nzOnCancel)="editing.set(null)"
    >
      <ng-container *nzModalContent>
        @if (editing(); as line) {
          <p class="wrap">{{ line.description }}</p>
          <div class="field">
            <label for="bi-ov-mode">{{ 'BANK_IMPORT.F.POSTING_MODE' | translate }}</label>
            <nz-select
              nzId="bi-ov-mode"
              [ngModel]="draftMode()"
              (ngModelChange)="draftMode.set($event)"
            >
              @for (mode of postingModes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'POSTING_MODE'"></nz-option>
              }
            </nz-select>
          </div>
          @if (draftMode() === 'direct_gl') {
            <div class="field">
              <label for="bi-ov-gl">{{ 'BANK_IMPORT.F.TARGET_GL' | translate }}</label>
              <app-bank-import-gl-select
                inputId="bi-ov-gl"
                [value]="draftGl()"
                (valueChange)="draftGl.set($event)"
              />
            </div>
          }
          <label
            nz-checkbox
            nzId="bi-ov-remember"
            [ngModel]="draftRemember()"
            (ngModelChange)="draftRemember.set($event)"
          >
            {{ 'BANK_IMPORT.F.REMEMBER_RULE' | translate }}
          </label>
          <small class="hint block">{{ 'BANK_IMPORT.HINT.REMEMBER_RULE' | translate }}</small>
          <div class="modal-actions">
            <button
              nz-button
              type="button"
              data-test="create-rule"
              (click)="createRuleFromLine(line)"
            >
              {{ 'BANK_IMPORT.BTN.CREATE_RULE_FROM_LINE' | translate }}
            </button>
            @if (wizard.overrides()[line.line_number]) {
              <button
                nz-button
                nzDanger
                type="button"
                data-test="reset-override"
                (click)="resetOverride(line)"
              >
                {{ 'BANK_IMPORT.BTN.RESET_OVERRIDE' | translate }}
              </button>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="mismatchDialog()"
      [nzTitle]="'BANK_IMPORT.TITLE.CONFIRM_MISMATCH' | translate"
      [nzOkText]="'BANK_IMPORT.BTN.IMPORT_ANYWAY' | translate"
      [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
      [nzOkDanger]="true"
      (nzOnOk)="confirmMismatch()"
      (nzOnCancel)="mismatchDialog.set(false)"
    >
      <ng-container *nzModalContent>
        <p data-test="mismatch-text">
          {{
            'BANK_IMPORT.CONFIRM.ACCOUNT_MISMATCH'
              | translate
                : {
                    iban: wizard.preview()?.batch?.account_iban ?? '',
                    currency: wizard.preview()?.batch?.currency ?? '',
                  }
          }}
        </p>
      </ng-container>
    </nz-modal>

    <app-bank-import-rule-form
      [visible]="ruleDraft() !== null"
      [prefill]="ruleDraft()"
      [profileId]="wizard.profile()?.id ?? null"
      [samples]="samples()"
      (saved)="onRuleSaved()"
      (closed)="ruleDraft.set(null)"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    .block {
      display: block;
      margin-bottom: 12px;
    }
    .verified-tag {
      margin-bottom: 12px;
    }
    .batch,
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 8px 24px;
      margin: 0 0 16px;
    }
    .batch dt,
    .summary dt {
      color: var(--ant-color-text-secondary, #666);
      font-size: 12px;
    }
    .batch dd,
    .summary dd {
      margin: 0;
      font-weight: 600;
    }
    .tabs {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    .tools {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .tolerance {
      width: 90px;
    }
    .amount.negative {
      color: var(--ant-color-error, #cf1322);
    }
    .amount.positive {
      color: var(--ant-color-success, #389e0d);
    }
    .wrap {
      white-space: normal;
      word-break: break-word;
    }
    .confirm {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-top: 16px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .modal-actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    .links {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    .result {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class BankImportStepPreviewComponent implements OnInit {
  protected readonly wizard = inject(BankImportWizardStore);
  protected readonly lookup = inject(BankImportLookup);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly postingModes = BSI_POSTING_MODES;
  protected readonly reconciliationRoute = RECONCILIATION_ROUTE;
  protected readonly historyRoute = HISTORY_ROUTE;
  protected readonly tab = signal<PreviewTab>('all');
  protected readonly rowHeight = 72;

  protected readonly editing = signal<BsiPreviewLine | null>(null);
  protected readonly draftMode = signal<BsiPostingMode>('reconciliation_queue');
  protected readonly draftGl = signal<string | null>(null);
  protected readonly draftRemember = signal(false);
  protected readonly mismatchDialog = signal(false);
  protected readonly ruleDraft = signal<RuleDraft | null>(null);

  protected readonly banner = computed(() => balanceBannerOf(this.wizard.preview()?.balance));
  protected readonly tabOptions = computed(() => {
    const totals = this.wizard.preview()?.totals;
    return PREVIEW_TABS.map((item) => ({
      value: item,
      label: `${this.i18n.translate(`BANK_IMPORT.TAB.${item.toUpperCase()}`)} (${tabCount(totals, item)})`,
    }));
  });
  protected readonly shown = computed(() =>
    this.wizard.lines().filter((line) => lineInTab(line, this.tab())),
  );
  protected readonly samples = computed(() => testSamplesOf(this.wizard.lines()));

  protected readonly overrideBlocked = computed(() => {
    const line = this.editing();
    return line
      ? overrideIssue(
          { posting_mode: this.draftMode(), target_gl_account_id: this.draftGl() },
          line,
        ) !== null
      : true;
  });

  protected readonly canCommit = computed(() => {
    const preview = this.wizard.preview();
    if (!preview || this.wizard.previewBusy() || this.wizard.previewStale()) {
      return false;
    }
    if (this.wizard.importable() === 0) {
      return false;
    }
    return !(preview.balance.status === 'mismatch' && !this.wizard.allowBalanceDiscrepancy());
  });

  protected readonly trackLine = (_index: number, line: BsiPreviewLine): number => line.line_number;
  protected readonly statusColor = batchStatusColor;

  ngOnInit(): void {
    this.lookup.loadAll();
    if (!this.wizard.committed() && (!this.wizard.preview() || this.wizard.previewStale())) {
      void this.wizard.runPreview();
    }
  }

  protected onTab(value: string | number): void {
    const found = PREVIEW_TABS.find((item) => item === value);
    this.tab.set(found ?? 'all');
  }

  protected tone(line: BsiPreviewLine): string {
    return amountTone(line.amount);
  }

  protected num(value: string | number | null): number {
    return toNumber(value);
  }

  protected importable(line: BsiPreviewLine): boolean {
    return isLineImportable(line);
  }

  protected errorMessage(error: { code: string; detail: string | null }): string {
    return lineErrorText(error, (key, params) => this.i18n.translate(key, params));
  }

  protected warningMessage(warning: { code: string; detail: string | null }): string {
    return warningText(warning, (key, params) => this.i18n.translate(key, params));
  }

  protected balanceText(kind: string): string {
    const balance = this.wizard.preview()?.balance;
    if (!balance) {
      return '';
    }
    return this.i18n.translate(`BANK_IMPORT.HINT.BALANCE_${kind.toUpperCase()}`, {
      opening: `${balance.opening_balance ?? ''}`,
      closing: `${balance.closing_balance ?? ''}`,
      calculated: `${balance.calculated_closing_balance ?? ''}`,
      discrepancy: `${balance.discrepancy ?? ''}`,
    });
  }

  protected refresh(): void {
    void this.wizard.runPreview();
  }

  protected clearOverrides(): void {
    this.wizard.clearOverrides();
    void this.wizard.runPreview();
  }

  // --- Override of a line ---

  protected openOverride(line: BsiPreviewLine): void {
    const current = this.wizard.overrides()[line.line_number];
    this.draftMode.set(current?.posting_mode ?? line.posting_mode);
    this.draftGl.set(current?.target_gl_account_id ?? line.target_gl_account_id);
    this.draftRemember.set(current?.remember ?? false);
    this.editing.set(line);
  }

  protected async applyOverride(): Promise<void> {
    const line = this.editing();
    if (!line) {
      return;
    }
    this.wizard.setOverride({
      line_number: line.line_number,
      posting_mode: this.draftMode(),
      target_gl_account_id: this.draftMode() === 'direct_gl' ? this.draftGl() : null,
      remember: this.draftRemember(),
    });
    this.editing.set(null);
    await this.wizard.runPreview();
  }

  protected async resetOverride(line: BsiPreviewLine): Promise<void> {
    this.wizard.clearOverride(line.line_number);
    this.editing.set(null);
    await this.wizard.runPreview();
  }

  protected createRuleFromLine(line: BsiPreviewLine): void {
    this.editing.set(null);
    this.ruleDraft.set(draftOfLine(line));
  }

  protected async onRuleSaved(): Promise<void> {
    this.ruleDraft.set(null);
    this.message.success(this.i18n.translate('BANK_IMPORT.MSG.rule_saved'));
    await this.wizard.runPreview();
  }

  // --- Commit ---

  /** A statement of another account or currency would be imported into the wrong account: the user confirms first. */
  protected async confirm(): Promise<void> {
    const batch = this.wizard.preview()?.batch;
    if (batch && (batch.account_matches === false || !batch.currency_matches)) {
      this.mismatchDialog.set(true);
      return;
    }
    await this.commit();
  }

  protected async confirmMismatch(): Promise<void> {
    this.mismatchDialog.set(false);
    this.wizard.setAllowAccountMismatch(true);
    await this.commit();
  }

  private async commit(): Promise<void> {
    const outcome = await this.wizard.commit();
    if (outcome.ok) {
      this.message.success(this.i18n.translate('BANK_IMPORT.MSG.imported'));
    }
  }
}
