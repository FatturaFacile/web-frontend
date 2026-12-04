import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  RTI_BILLING_STATUSES,
  RTI_BILLING_TYPES,
  RTI_COUNTERPARTY_TYPES,
  RtiBilling,
  RtiCounterpartyType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiContactSelectComponent, RtiTypeSelectComponent } from './rti-selects.component';
import { RtiBillingStore } from './rti.stores';
import {
  activeFilters,
  amountsLabel,
  billingStatusColor,
  firstOfPreviousMonth,
  isoDate,
  lastOfPreviousMonth,
  movementItems,
  parseCodes,
  RtiProblem,
} from './rti.util';

/** Demurrage and buyout billing: preview of the monthly run line by line, draft billings, approval, cancellation, draft sales invoice and the lost-asset buyout. */
@Component({
  selector: 'app-rti-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RtiContactSelectComponent,
    RtiTypeSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiBillingStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_BILLING' | translate"
      [subtitle]="'RTI.UI.billing_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="buyout-open" (click)="openBuyout()">
        {{ 'RTI.UI.buyout' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="message.type"
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <h3 class="section-title">{{ 'RTI.UI.run_title' | translate }}</h3>
    <div class="toolbar" data-test="run-form">
      <label class="field">
        <span>{{ 'RTI.UI.period_start' | translate }}</span>
        <nz-date-picker
          data-test="period-start"
          [ngModel]="periodStart()"
          (ngModelChange)="periodStart.set($event)"
        ></nz-date-picker>
      </label>
      <label class="field">
        <span>{{ 'RTI.UI.period_end' | translate }}</span>
        <nz-date-picker
          data-test="period-end"
          [ngModel]="periodEnd()"
          (ngModelChange)="periodEnd.set($event)"
        ></nz-date-picker>
      </label>
      <div class="field">
        <span>{{ 'RTI.UI.col_counterparty' | translate }}</span>
        <app-rti-contact-select
          testId="run-contact"
          [value]="runContact()"
          (valueChange)="runContact.set($event)"
        />
      </div>
      <button
        nz-button
        type="button"
        data-test="preview"
        [nzLoading]="busy()"
        [disabled]="!periodValid()"
        (click)="preview()"
      >
        {{ 'RTI.UI.preview' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="generate"
        [nzLoading]="busy()"
        [disabled]="!periodValid()"
        (click)="generate()"
      >
        {{ 'RTI.UI.generate_drafts' | translate }}
      </button>
    </div>

    @if (store.preview(); as preview) {
      <div data-test="preview-result">
        @if (preview.groups.length === 0) {
          <nz-alert
            nzType="info"
            nzShowIcon
            data-test="preview-empty"
            [nzMessage]="'RTI.UI.preview_empty' | translate"
          ></nz-alert>
        }
        @for (group of preview.groups; track group.counterparty_id + group.currency) {
          <h4 class="section-title">
            {{ group.counterparty_name }} · {{ group.total | number: '1.2-2' }} {{ group.currency }}
          </h4>
          <nz-table nzSize="small" [nzData]="group.lines" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_description' | translate }}</th>
                <th>{{ 'RTI.UI.col_kind' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_days_held' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_free_deducted' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_billable_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_daily_rate' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_total' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of group.lines; track $index) {
                <tr>
                  <td>{{ line.description }}</td>
                  <td>{{ 'RTI.V.LINE_KIND.' + line.kind | translate }}</td>
                  <td class="num">{{ line.days_held }}</td>
                  <td class="num">{{ line.free_days_deducted }}</td>
                  <td class="num">{{ line.billable_days }}</td>
                  <td class="num">{{ line.quantity | number: '1.0-3' }}</td>
                  <td class="num">{{ line.daily_rate | number: '1.2-4' }}</td>
                  <td class="num">{{ line.line_total | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
        @if (preview.groups.length > 0) {
          <p class="totals" data-test="preview-total">
            <strong
              >{{ 'RTI.UI.total' | translate }}: {{ totals(preview.total_by_currency) }}</strong
            >
          </p>
        }
      </div>
    }

    <h3 class="section-title">{{ 'RTI.UI.billings_title' | translate }}</h3>
    <div class="toolbar" data-test="filters">
      <label class="field">
        <span>{{ 'RTI.UI.col_status' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="billing-status"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); apply()"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'RTI.V.BILLING_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'RTI.UI.col_billing_type' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="billing-type"
          [ngModel]="billingType()"
          (ngModelChange)="billingType.set($event ?? null); apply()"
        >
          @for (value of billingTypes; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'RTI.V.BILLING_TYPE.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
    </div>
    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="billings-table"
        nzFrontPagination="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'RTI.UI.col_number' | translate }}</th>
            <th>{{ 'RTI.UI.col_billing_type' | translate }}</th>
            <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
            <th>{{ 'RTI.UI.col_period' | translate }}</th>
            <th>{{ 'RTI.UI.col_status' | translate }}</th>
            <th class="num">{{ 'RTI.UI.col_total' | translate }}</th>
            <th>{{ 'RTI.UI.col_invoice' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (billing of store.items(); track billing.id) {
            <tr [attr.data-test]="'billing-row-' + billing.billing_number">
              <td>{{ billing.billing_number }}</td>
              <td>{{ 'RTI.V.BILLING_TYPE.' + billing.billing_type | translate }}</td>
              <td>{{ billing.counterparty_name }}</td>
              <td>{{ billing.period_start }} → {{ billing.period_end }}</td>
              <td>
                <nz-tag [nzColor]="color(billing)">{{
                  'RTI.V.BILLING_STATUS.' + billing.status | translate
                }}</nz-tag>
              </td>
              <td class="num">
                {{ billing.total_amount | number: '1.2-2' }} {{ billing.currency }}
              </td>
              <td>{{ billing.generated_invoice_number ?? '—' }}</td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'view-' + billing.billing_number"
                  (click)="view(billing)"
                >
                  {{ 'RTI.UI.lines' | translate }}
                </button>
                @if (billing.status === 'draft') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    [attr.data-test]="'approve-' + billing.billing_number"
                    (click)="approve(billing)"
                  >
                    {{ 'RTI.UI.approve' | translate }}
                  </button>
                }
                @if (billing.status === 'approved') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    [attr.data-test]="'invoice-' + billing.billing_number"
                    (click)="invoice(billing)"
                  >
                    {{ 'RTI.UI.to_invoice' | translate }}
                  </button>
                }
                @if (billing.status === 'draft' || billing.status === 'approved') {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'RTI.UI.confirm_cancel' | translate"
                    [attr.data-test]="'cancel-' + billing.billing_number"
                    (nzOnConfirm)="cancel(billing)"
                  >
                    {{ 'RTI.UI.cancel' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="detail() !== null"
      nzWidth="760"
      [nzTitle]="detail()?.billing_number ?? ''"
      (nzOnClose)="detail.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (detail(); as billing) {
          <nz-table
            nzSize="small"
            data-test="billing-lines"
            [nzData]="billing.lines ?? []"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_description' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_days_held' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_free_deducted' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_billable_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_daily_rate' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_total' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of billing.lines ?? []; track line.id) {
                <tr>
                  <td>{{ line.description }}</td>
                  <td class="num">{{ line.days_held }}</td>
                  <td class="num">{{ line.free_days_deducted }}</td>
                  <td class="num">{{ line.billable_days }}</td>
                  <td class="num">{{ line.quantity | number: '1.0-3' }}</td>
                  <td class="num">{{ line.daily_rate | number: '1.2-4' }}</td>
                  <td class="num">{{ line.line_total | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p class="totals">
            <strong
              >{{ 'RTI.UI.total' | translate }}: {{ billing.total_amount | number: '1.2-2' }}
              {{ billing.currency }}</strong
            >
            <span>{{ 'RTI.UI.tax_rate' | translate }}: {{ billing.tax_rate }} %</span>
          </p>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="buyoutOpen()"
      [nzTitle]="'RTI.UI.buyout' | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="!buyoutValid()"
      [nzOkLoading]="busy()"
      (nzOnOk)="saveBuyout()"
      (nzOnCancel)="buyoutOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'RTI.UI.buyout_hint' | translate }}</p>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid" data-test="buyout-form">
          <label class="field">
            <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
            <nz-select [ngModel]="buyoutKind()" (ngModelChange)="buyoutKind.set($event)">
              @for (value of counterpartyTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.COUNTERPARTY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.col_counterparty' | translate }}</span>
            <app-rti-contact-select
              testId="buyout-contact"
              [value]="buyoutContact()"
              (valueChange)="buyoutContact.set($event)"
            />
          </div>
          <label class="field wide">
            <span>{{ 'RTI.UI.codes_lost' | translate }}</span>
            <textarea
              nz-input
              rows="3"
              data-test="buyout-codes"
              [ngModel]="buyoutCodes()"
              (ngModelChange)="buyoutCodes.set($event)"
            ></textarea>
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.col_type' | translate }} ({{ 'RTI.UI.pool_items' | translate }})</span>
            <app-rti-type-select
              testId="buyout-type"
              trackingMode="pool_quantitative"
              [value]="buyoutType()"
              (valueChange)="buyoutType.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.col_quantity' | translate }}</span>
            <nz-input-number
              [nzMin]="0"
              [ngModel]="buyoutQty()"
              (ngModelChange)="buyoutQty.set($event)"
            ></nz-input-number>
          </label>
          <label class="field wide">
            <span>{{ 'RTI.UI.notes' | translate }}</span>
            <input nz-input [ngModel]="buyoutNotes()" (ngModelChange)="buyoutNotes.set($event)" />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class RtiBillingComponent implements OnInit {
  protected readonly store = inject(RtiBillingStore);

  protected readonly statuses = RTI_BILLING_STATUSES;
  protected readonly billingTypes = RTI_BILLING_TYPES;
  protected readonly counterpartyTypes = RTI_COUNTERPARTY_TYPES;

  protected readonly periodStart = signal<Date | null>(firstOfPreviousMonth(new Date()));
  protected readonly periodEnd = signal<Date | null>(lastOfPreviousMonth(new Date()));
  protected readonly runContact = signal<string | null>(null);
  protected readonly status = signal<string | null>(null);
  protected readonly billingType = signal<string | null>(null);

  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly modalProblem = signal<RtiProblem | null>(null);
  protected readonly busy = signal(false);
  protected readonly detail = signal<RtiBilling | null>(null);

  protected readonly buyoutOpen = signal(false);
  protected readonly buyoutKind = signal<RtiCounterpartyType>('customer');
  protected readonly buyoutContact = signal<string | null>(null);
  protected readonly buyoutCodes = signal('');
  protected readonly buyoutType = signal<string | null>(null);
  protected readonly buyoutQty = signal<number | null>(null);
  protected readonly buyoutNotes = signal('');

  ngOnInit(): void {
    void this.store.load();
  }

  protected color(billing: RtiBilling): ReturnType<typeof billingStatusColor> {
    return billingStatusColor(billing.status);
  }

  protected totals(amounts: Record<string, number>): string {
    return amountsLabel(amounts);
  }

  protected periodValid(): boolean {
    const start = this.periodStart();
    const end = this.periodEnd();
    return start !== null && end !== null && start <= end;
  }

  private run(): { period_start: string; period_end: string; counterparty_id: string | null } {
    return {
      period_start: isoDate(this.periodStart() as Date),
      period_end: isoDate(this.periodEnd() as Date),
      counterparty_id: this.runContact(),
    };
  }

  protected async preview(): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.runPreview(this.run());
    this.busy.set(false);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.load_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async generate(): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.generate(this.run());
    this.busy.set(false);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'RTI.UI.drafts_generated', text: null }
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected apply(): void {
    void this.store.load(
      activeFilters({
        status: this.status() ?? undefined,
        billing_type: this.billingType() ?? undefined,
      }),
    );
  }

  protected page(index: number): void {
    void this.store.load({ ...this.store.filters(), page: index });
  }

  protected async view(billing: RtiBilling): Promise<void> {
    const outcome = await this.store.detail(billing.id);
    if (outcome.value) {
      this.detail.set(outcome.value);
    } else {
      this.feedback.set({
        type: 'error',
        key: 'RTI.UI.load_error',
        text: outcome.problem?.detail ?? null,
      });
    }
  }

  private async act(work: Promise<{ ok: boolean; problem: RtiProblem | null }>): Promise<void> {
    const outcome = await work;
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'RTI.UI.saved', text: null }
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected approve(billing: RtiBilling): Promise<void> {
    return this.act(this.store.approve(billing.id));
  }

  protected cancel(billing: RtiBilling): Promise<void> {
    return this.act(this.store.cancel(billing.id));
  }

  protected invoice(billing: RtiBilling): Promise<void> {
    return this.act(this.store.invoice(billing.id));
  }

  protected openBuyout(): void {
    this.modalProblem.set(null);
    this.buyoutCodes.set('');
    this.buyoutQty.set(null);
    this.buyoutType.set(null);
    this.buyoutNotes.set('');
    this.buyoutOpen.set(true);
  }

  protected buyoutValid(): boolean {
    const items = movementItems(parseCodes(this.buyoutCodes()), [
      { container_type_id: this.buyoutType(), quantity: this.buyoutQty() },
    ]);
    const hasPool = items.some((item) => !item.unit);
    return items.length > 0 && (!hasPool || !!this.buyoutContact());
  }

  protected async saveBuyout(): Promise<void> {
    if (!this.buyoutValid()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.store.buyout({
      ...(this.buyoutContact()
        ? { counterparty_type: this.buyoutKind(), counterparty_id: this.buyoutContact() }
        : {}),
      notes: this.buyoutNotes() === '' ? null : this.buyoutNotes(),
      items: movementItems(parseCodes(this.buyoutCodes()), [
        { container_type_id: this.buyoutType(), quantity: this.buyoutQty() },
      ]),
    });
    this.busy.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.buyoutOpen.set(false);
      this.feedback.set({ type: 'success', key: 'RTI.UI.buyout_prepared', text: null });
    }
  }
}
