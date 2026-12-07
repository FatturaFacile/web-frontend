import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  F24_MODEL_TYPES,
  F24_SECTIONS,
  F24ModelType,
  TaxF24Section,
  TaxCredit,
  TaxF24Line,
  TRANSMISSION_CHANNELS,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RavvedimentoPanelComponent } from './ravvedimento-panel.component';
import { TaxCreditsDrawerComponent } from './tax-credits-drawer.component';
import { STATUS_COLORS } from './f24-list.component';
import { F24EditorStore, TaxpayerProfileStore } from './tax-payments.stores';
import { fromCents, offsetsBlocked, rulesOf, toCents } from './tax-payments.util';

interface Feedback {
  type: 'success' | 'error' | 'warning';
  key: string;
  text: string | null;
}

const MODEL_SECTIONS: Readonly<Record<F24ModelType, readonly TaxF24Section[]>> = {
  ordinario: F24_SECTIONS,
  semplificato: ['erario', 'regioni', 'imu_local'],
  accise: ['erario'],
};

/**
 * The visual Modello F24: taxpayer header and the sections Erario, INPS, Regioni, IMU e altri tributi locali and INAIL with editable rows, an autocomplete on
 * the codici tributo that enforces the fields each code needs, live subtotals and net balance, the Entratel switch when credits are offset, the Art. 37
 * DL 223/2006 alert, PDF and telematic downloads, the credit drawer, the ravvedimento panel and the quietanza reconciliation.
 */
@Component({
  selector: 'app-f24-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzAutocompleteModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    RavvedimentoPanelComponent,
    RouterLink,
    TaxCreditsDrawerComponent,
    TranslatePipe,
  ],
  providers: [F24EditorStore, TaxpayerProfileStore],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="store.f24()?.reference ?? ('TAXPAY.UI.new_f24' | translate)"
      [subtitle]="'TAXPAY.UI.editor_hint' | translate"
    >
      <a nz-button header-actions routerLink="/tax-payments/f24">{{
        'TAXPAY.UI.back' | translate
      }}</a>
      @if (store.editable()) {
        <ng-container ngProjectAs="[header-actions]">
          <button
            nz-button
            type="button"
            header-actions
            data-test="open-credits"
            (click)="creditsOpen.set(true)"
          >
            {{ 'TAXPAY.UI.btn_credits' | translate }}
          </button>
          @if (store.f24()) {
            <button
              nz-button
              type="button"
              header-actions
              data-test="open-ravvedimento"
              (click)="ravvedimentoOpen.set(true)"
            >
              {{ 'TAXPAY.UI.btn_ravvedimento' | translate }}
            </button>
          }
          <button
            nz-button
            nzType="primary"
            type="button"
            header-actions
            data-test="save"
            [nzLoading]="store.busy()"
            (click)="save()"
          >
            {{ 'TAXPAY.UI.save' | translate }}
          </button>
        </ng-container>
      }
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
      ></nz-alert>
    }
    @if (store.entratelForced()) {
      <nz-alert
        class="feedback"
        data-test="entratel-banner"
        nzType="info"
        nzShowIcon
        [nzMessage]="'TAXPAY.UI.entratel_notice' | translate"
      ></nz-alert>
    }
    @if (rollsBlocked() && store.entratelForced()) {
      <nz-alert
        class="feedback"
        data-test="rolls-banner"
        nzType="error"
        nzShowIcon
        [nzMessage]="'TAXPAY.UI.rolls_blocked_notice' | translate"
      ></nz-alert>
    }
    @if (store.issues().length > 0) {
      <nz-alert
        class="feedback"
        data-test="issues"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'TAXPAY.UI.issues_title' | translate"
        [nzDescription]="issuesList"
      ></nz-alert>
      <ng-template #issuesList>
        <ul class="issue-list">
          @for (issue of store.issues(); track $index) {
            <li>{{ 'TAXPAY.ISSUE.' + issue.code | translate: issue.params }}</li>
          }
        </ul>
      </ng-template>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <div class="f24-sheet" data-test="f24-sheet">
        <div class="form-grid" data-test="header">
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_model' | translate }}</span>
            <nz-select
              data-test="model"
              [nzDisabled]="!store.editable()"
              [ngModel]="store.modelType()"
              (ngModelChange)="store.setHeader({ modelType: $event })"
            >
              @for (value of models; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'TAXPAY.V.model.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_due_date' | translate }}</span>
            <input
              nz-input
              type="date"
              data-test="due-date"
              [disabled]="!store.editable()"
              [ngModel]="store.paymentDueDate()"
              (ngModelChange)="store.setHeader({ paymentDueDate: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_channel' | translate }}</span>
            <nz-select
              data-test="channel"
              [nzDisabled]="!store.editable() || store.entratelForced()"
              [ngModel]="store.channel()"
              (ngModelChange)="store.setHeader({ requestedChannel: $event })"
            >
              @for (value of channels; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'TAXPAY.V.channel.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (store.f24(); as f24) {
            <div class="field">
              <span>{{ 'TAXPAY.UI.col_status' | translate }}</span>
              <nz-tag [nzColor]="colors[f24.status]" data-test="status">{{
                'TAXPAY.V.status.' + f24.status | translate
              }}</nz-tag>
            </div>
            <div class="field">
              <span>{{ 'TAXPAY.DOC.FISCAL_CODE' | translate }}</span>
              <strong>{{ f24.taxpayer_fiscal_code }}</strong>
            </div>
            <div class="field">
              <span>{{ 'TAXPAY.DOC.NAME' | translate }}</span>
              <strong>{{ f24.taxpayer_name }}</strong>
            </div>
          }
        </div>
      </div>

      @for (section of visibleSections(); track section) {
        <div class="f24-sheet f24-section" [attr.data-test]="'section-' + section">
          <header>
            <span>{{ 'TAXPAY.DOC.SECTION.' + section | translate }}</span>
            @if (store.editable()) {
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="add-row"
                (click)="store.addLine(section)"
              >
                {{ 'TAXPAY.UI.add_row' | translate }}
              </button>
            }
          </header>
          <table>
            <thead>
              <tr>
                <th>{{ 'TAXPAY.DOC.COL_ENTITY' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_CODE' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_INSTALLMENT' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_REFERENCE' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_YEAR' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_DEBIT' | translate }}</th>
                <th>{{ 'TAXPAY.DOC.COL_CREDIT' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(section); track row.index) {
                <tr [attr.data-test]="'line-' + row.index">
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      data-test="entity"
                      [disabled]="!store.editable()"
                      [ngModel]="row.line.entity_code"
                      (ngModelChange)="store.updateLine(row.index, { entity_code: $event || null })"
                    />
                  </td>
                  <td class="code">
                    <input
                      nz-input
                      nzSize="small"
                      data-test="code"
                      [nzAutocomplete]="auto"
                      [disabled]="!store.editable()"
                      [ngModel]="row.line.tax_code"
                      (ngModelChange)="store.updateLine(row.index, { tax_code: $event })"
                    />
                    <nz-autocomplete #auto>
                      @for (entry of codeOptions(section); track entry.code) {
                        <nz-auto-option [nzValue]="entry.code" [nzLabel]="entry.code">
                          {{ entry.code }} — {{ entry.translation_key | translate }}
                        </nz-auto-option>
                      }
                    </nz-autocomplete>
                  </td>
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      data-test="installment"
                      [disabled]="!store.editable()"
                      [ngModel]="row.line.installment"
                      (ngModelChange)="store.updateLine(row.index, { installment: $event || null })"
                    />
                  </td>
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      data-test="reference"
                      [disabled]="!store.editable()"
                      [ngModel]="row.line.reference_number"
                      (ngModelChange)="
                        store.updateLine(row.index, { reference_number: $event || null })
                      "
                    />
                  </td>
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      data-test="year"
                      maxlength="4"
                      [disabled]="!store.editable()"
                      [ngModel]="row.line.reference_year"
                      (ngModelChange)="
                        store.updateLine(row.index, { reference_year: $event || null })
                      "
                    />
                  </td>
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      class="num"
                      data-test="debit"
                      type="number"
                      min="0"
                      step="0.01"
                      [disabled]="!store.editable() || !rules(row.line).debit"
                      [ngModel]="row.line.debit_amount"
                      (ngModelChange)="
                        store.updateLine(row.index, { debit_amount: $event ?? '0.00' })
                      "
                    />
                  </td>
                  <td>
                    <input
                      nz-input
                      nzSize="small"
                      class="num"
                      data-test="credit"
                      type="number"
                      min="0"
                      step="0.01"
                      [disabled]="!store.editable() || !rules(row.line).credit"
                      [ngModel]="row.line.credit_amount"
                      (ngModelChange)="
                        store.updateLine(row.index, { credit_amount: $event ?? '0.00' })
                      "
                    />
                  </td>
                  <td>
                    @if (store.editable()) {
                      <button
                        type="button"
                        nz-button
                        nzType="link"
                        nzSize="small"
                        data-test="remove-row"
                        (click)="store.removeLine(row.index)"
                      >
                        {{ 'TAXPAY.UI.delete' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <td colspan="5">{{ 'TAXPAY.DOC.SUBTOTAL' | translate }}</td>
                <td class="num" data-test="subtotal-debit">
                  {{ subtotal(section, 'debit') | number: '1.2-2' }}
                </td>
                <td class="num" data-test="subtotal-credit">
                  {{ subtotal(section, 'credit') | number: '1.2-2' }}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      }

      <div class="f24-totals" data-test="totals">
        <div class="total">
          {{ 'TAXPAY.DOC.TOTAL_DEBIT' | translate }}
          <strong data-test="total-debit">{{
            store.totals().debit / 100 | number: '1.2-2'
          }}</strong>
        </div>
        <div class="total">
          {{ 'TAXPAY.DOC.TOTAL_CREDIT' | translate }}
          <strong data-test="total-credit">{{
            store.totals().credit / 100 | number: '1.2-2'
          }}</strong>
        </div>
        <div class="total" [class.danger]="store.totals().net < 0">
          {{ 'TAXPAY.DOC.NET' | translate }}
          <strong data-test="total-net">{{ store.totals().net / 100 | number: '1.2-2' }}</strong>
        </div>
      </div>
    </nz-spin>

    @if (store.f24(); as f24) {
      <div class="toolbar" style="margin-top: 16px" data-test="workflow">
        @if (store.editable()) {
          <button
            nz-button
            type="button"
            data-test="validate"
            [nzLoading]="store.busy()"
            (click)="validate()"
          >
            {{ 'TAXPAY.UI.btn_validate' | translate }}
          </button>
        }
        @if (f24.status === 'validated') {
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="export"
            [nzLoading]="store.busy()"
            (click)="exportPackage()"
          >
            {{ 'TAXPAY.UI.btn_export' | translate }}
          </button>
        }
        @if (f24.has_pdf) {
          <button nz-button type="button" data-test="download-pdf" (click)="download('pdf')">
            {{ 'TAXPAY.UI.btn_pdf' | translate }}
          </button>
        }
        @if (f24.telematic_file_name) {
          <button
            nz-button
            type="button"
            data-test="download-telematic"
            (click)="download('telematic')"
          >
            {{ 'TAXPAY.UI.btn_telematic' | translate }}
          </button>
        }
        @if (f24.status === 'exported') {
          <button
            nz-button
            type="button"
            data-test="open-quietanza"
            (click)="quietanzaOpen.set(true)"
          >
            {{ 'TAXPAY.UI.btn_quietanza' | translate }}
          </button>
        }
        @if (f24.has_quietanza) {
          <button
            nz-button
            type="button"
            data-test="download-quietanza"
            (click)="download('quietanza')"
          >
            {{ 'TAXPAY.UI.btn_quietanza_pdf' | translate }}
          </button>
        }
        @if (f24.quietanza_protocol_number) {
          <span class="hint" data-test="protocol"
            >{{ 'TAXPAY.UI.quietanza_protocol' | translate }}: {{ f24.quietanza_protocol_number }} —
            {{ f24.quietanza_paid_on }}</span
          >
        }
      </div>
    }

    <app-tax-credits-drawer
      [open]="creditsOpen()"
      [section]="'erario'"
      (closed)="creditsOpen.set(false)"
      (insert)="insertCredit($event)"
    />

    @if (store.f24(); as f24) {
      <app-ravvedimento-panel
        [open]="ravvedimentoOpen()"
        [f24Id]="f24.id"
        (closed)="ravvedimentoOpen.set(false)"
        (applied)="store.replace($event); ravvedimentoOpen.set(false)"
      />
    }

    <nz-modal
      [nzVisible]="quietanzaOpen()"
      [nzTitle]="'TAXPAY.UI.quietanza_title' | translate"
      [nzOkText]="'TAXPAY.UI.quietanza_submit' | translate"
      [nzCancelText]="'TAXPAY.UI.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="reconcile()"
      (nzOnCancel)="quietanzaOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'TAXPAY.UI.quietanza_hint' | translate }}</p>
        <div class="form-grid" data-test="quietanza-form">
          <label class="field">
            <span>{{ 'TAXPAY.UI.quietanza_protocol' | translate }}</span>
            <input nz-input data-test="protocol-input" [(ngModel)]="protocol" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.quietanza_paid_on' | translate }}</span>
            <input nz-input type="date" data-test="paid-on-input" [(ngModel)]="paidOn" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.quietanza_file' | translate }}</span>
            <input
              type="file"
              accept=".pdf,.txt,.xml"
              data-test="receipt-input"
              (change)="pickReceipt($event)"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class F24EditorComponent implements OnInit {
  protected readonly store = inject(F24EditorStore);
  private readonly profile = inject(TaxpayerProfileStore);
  private readonly router = inject(Router);

  /** Route parameter: an F24 id, or `new`. */
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? 'new')),
    { initialValue: 'new' },
  );

  protected readonly models = F24_MODEL_TYPES;
  protected readonly channels = TRANSMISSION_CHANNELS;
  protected readonly colors = STATUS_COLORS;
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly creditsOpen = signal(false);
  protected readonly ravvedimentoOpen = signal(false);
  protected readonly quietanzaOpen = signal(false);
  protected readonly rollsBlocked = computed(() =>
    offsetsBlocked(this.profile.profile()?.overdue_tax_rolls_amount),
  );
  protected readonly visibleSections = computed(() => {
    const allowed = MODEL_SECTIONS[this.store.modelType()];
    const used = new Set(this.store.lines().map((line) => line.section));
    return F24_SECTIONS.filter((section) => allowed.includes(section) || used.has(section));
  });

  protected protocol = '';
  protected paidOn = '';
  protected receipt: File | null = null;

  constructor() {
    effect(() => {
      const id = this.id();
      if (id === 'new') {
        this.store.startNew();
      } else {
        void this.store.load(id);
      }
    });
  }

  ngOnInit(): void {
    void this.store.loadCatalog();
    void this.profile.load();
  }

  protected rows(section: TaxF24Section): { index: number; line: TaxF24Line }[] {
    return this.store
      .lines()
      .map((line, index) => ({ index, line }))
      .filter((row) => row.line.section === section);
  }

  protected rules(line: TaxF24Line) {
    return rulesOf(this.store.catalogByCode().get(line.tax_code));
  }

  protected codeOptions(section: TaxF24Section) {
    return this.store.catalog().filter((entry) => entry.section === section);
  }

  protected subtotal(section: TaxF24Section, side: 'debit' | 'credit'): number {
    return (this.store.totals().bySection[section]?.[side] ?? 0) / 100;
  }

  protected async save(): Promise<void> {
    const wasNew = this.store.f24() === null;
    const outcome = await this.store.save();
    if (!outcome.ok || !outcome.value) {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.save_failed',
        text: outcome.problem?.detail ?? null,
      });
      return;
    }
    this.feedback.set({ type: 'success', key: 'TAXPAY.UI.saved', text: null });
    if (wasNew) {
      void this.router.navigate(['/tax-payments/f24', outcome.value.id], { replaceUrl: true });
    }
  }

  protected async validate(): Promise<void> {
    if (this.store.dirty()) {
      await this.save();
    }
    const outcome = await this.store.validate();
    if (!outcome.ok) {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.validate_failed',
        text: outcome.problem?.detail ?? null,
      });
      return;
    }
    this.feedback.set(
      outcome.value?.valid
        ? { type: 'success', key: 'TAXPAY.UI.validated_ok', text: null }
        : { type: 'warning', key: 'TAXPAY.UI.validated_issues', text: null },
    );
  }

  protected async exportPackage(): Promise<void> {
    const outcome = await this.store.export();
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.exported_ok', text: null }
        : { type: 'error', key: 'TAXPAY.UI.export_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected async download(kind: 'pdf' | 'telematic' | 'quietanza'): Promise<void> {
    const outcome = await this.store.download(kind);
    if (!outcome.ok) {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.download_failed',
        text: outcome.problem?.detail ?? null,
      });
    }
  }

  protected pickReceipt(event: Event): void {
    this.receipt = (event.target as HTMLInputElement).files?.item(0) ?? null;
  }

  protected async reconcile(): Promise<void> {
    const outcome = await this.store.reconcile({
      protocol_number: this.protocol || null,
      paid_on: this.paidOn || null,
      receipt: this.receipt,
    });
    if (!outcome.ok) {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.reconcile_failed',
        text: outcome.problem?.detail ?? null,
      });
      return;
    }
    this.quietanzaOpen.set(false);
    this.feedback.set({ type: 'success', key: 'TAXPAY.UI.reconciled_ok', text: null });
  }

  protected insertCredit(event: {
    credit: TaxCredit;
    amount: string;
    section: TaxF24Section;
  }): void {
    const net = this.store.totals().net;
    const wanted = Math.min(
      toCents(event.amount),
      Math.max(0, net > 0 ? net : toCents(event.credit.residual_amount)),
    );
    this.store.applyCredit(
      event.credit,
      fromCents(wanted > 0 ? wanted : toCents(event.amount)),
      event.section,
    );
    this.creditsOpen.set(false);
    this.feedback.set({ type: 'success', key: 'TAXPAY.UI.credit_inserted', text: null });
  }
}
