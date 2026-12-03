import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, PsBillingPlan, PsBillingQuery } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsBillingStore, PsLookupStore } from './private-security.stores';
import { feedbackOf, PS_MODULE_BILLING, PsFeedback } from './private-security.util';

/** `YYYY-MM` of a date (the value of an `<input type="month">`). */
export function periodOf(date: Date): string {
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}`;
}

/** Previous month of today: the period the monthly billing is run for. */
export function previousPeriod(today: Date = new Date()): string {
  return periodOf(new Date(today.getFullYear(), today.getMonth() - 1, 1));
}

/** Query of the billing API for a `YYYY-MM` period; null while the period is not a valid month. */
export function billingQuery(
  period: string,
  contractId: string | null,
): PsBillingQuery | null {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (match === null) {
    return null;
  }
  const month = Number(match[2]);
  return month >= 1 && month <= 12
    ? { year: Number(match[1]), month, contract_id: contractId }
    : null;
}

/**
 * Monthly billing wizard of the vigilance contracts: choose the period, preview the recurring fees and the callouts against the free allowance
 * (franchigia) with the extra callouts total, then issue the invoices in the core invoicing in one click. A callout is never billed twice.
 */
@Component({
  selector: 'app-ps-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [PsBillingStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_BILLING' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.billing.subtitle' | translate"
    ></app-page-header>

    <nz-steps [nzCurrent]="step()" nzSize="small" class="feedback">
      <nz-step [nzTitle]="'PRIVATE_SECURITY.UI.billing.stepPeriod' | translate"></nz-step>
      <nz-step [nzTitle]="'PRIVATE_SECURITY.UI.billing.stepPreview' | translate"></nz-step>
      <nz-step [nzTitle]="'PRIVATE_SECURITY.UI.billing.stepInvoices' | translate"></nz-step>
    </nz-steps>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="billing-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('PRIVATE_SECURITY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type === 'success' ? 'success' : 'error'"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ps-billing-period">
        <span>{{ 'PRIVATE_SECURITY.UI.billing.period' | translate }} *</span>
        <input
          nz-input
          id="ps-billing-period"
          type="month"
          data-test="billing-period"
          [ngModel]="period()"
          (ngModelChange)="onPeriod($event)"
        />
      </label>
      <label class="field" for="ps-billing-contract">
        <span>{{ 'PRIVATE_SECURITY.UI.billing.contract' | translate }}</span>
        <nz-select
          nzId="ps-billing-contract"
          nzAllowClear
          [nzPlaceHolder]="'PRIVATE_SECURITY.UI.billing.allContracts' | translate"
          [ngModel]="contractId()"
          (ngModelChange)="onContract($event ?? null)"
        >
          @for (contract of lookups.activeContracts(); track contract.id) {
            <nz-option [nzValue]="contract.id" [nzLabel]="contract.contract_code"></nz-option>
          }
        </nz-select>
      </label>
      <button
        nz-button
        nzType="primary"
        data-test="preview-billing"
        [disabled]="query() === null || store.loading()"
        (click)="preview()"
      >
        {{ 'PRIVATE_SECURITY.UI.billing.preview' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.generated(); as generated) {
        <nz-alert
          class="feedback"
          data-test="generated"
          nzType="success"
          nzShowIcon
          [nzMessage]="'PRIVATE_SECURITY.UI.billing.generated' | translate: { count: generated.totals.invoices }"
        ></nz-alert>
        <nz-table
          #done
          nzSize="small"
          [nzData]="generated.contracts"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.contracts.code' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.customer' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.invoice' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.net' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.gross' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (plan of done.data; track plan.contract_id) {
              <tr data-test="invoiced-row">
                <td>{{ plan.contract_code }}</td>
                <td>{{ plan.customer_name }}</td>
                <td>
                  @if (plan.status === 'invoiced') {
                    {{ plan.invoice_number ?? plan.invoice_id }}
                  } @else {
                    <nz-tag>{{ skipKey(plan) | translate }}</nz-tag>
                  }
                </td>
                <td>{{ plan.totals.net }} {{ plan.currency }}</td>
                <td>{{ plan.totals.gross }} {{ plan.currency }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      } @else if (store.preview(); as preview) {
        <nz-table
          #plans
          nzSize="small"
          [nzData]="preview.contracts"
          [nzShowPagination]="false"
          [nzNoResult]="'PRIVATE_SECURITY.UI.empty.billing' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.contracts.code' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.customer' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.recurringFee' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.callouts' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.extraCallouts' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.net' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.billing.gross' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (plan of plans.data; track plan.contract_id) {
              <tr data-test="plan-row">
                <td>
                  {{ plan.contract_code }}
                  <small class="hint">{{ plan.period_start }} → {{ plan.period_end }}</small>
                </td>
                <td>{{ plan.customer_name }}</td>
                <td>{{ plan.recurring?.due ? plan.recurring?.net + ' ' + plan.currency : '—' }}</td>
                <td data-test="callouts">
                  @if (plan.callouts; as callouts) {
                    {{
                      'PRIVATE_SECURITY.UI.billing.calloutsDetail'
                        | translate: { total: callouts.total, free: callouts.free_allowance }
                    }}
                  } @else {
                    —
                  }
                </td>
                <td data-test="extra-callouts">
                  @if (plan.callouts; as callouts) {
                    {{ callouts.extra }}
                    @if (callouts.false_alarm_surcharges > 0) {
                      <small class="hint">
                        (+{{
                          'PRIVATE_SECURITY.UI.billing.surcharges'
                            | translate: { count: callouts.false_alarm_surcharges }
                        }})
                      </small>
                    }
                  } @else {
                    —
                  }
                </td>
                <td>{{ plan.totals.net }} {{ plan.currency }}</td>
                <td>{{ plan.totals.gross }} {{ plan.currency }}</td>
                <td>
                  @if (plan.status === 'ready') {
                    <nz-tag nzColor="green">{{ 'PRIVATE_SECURITY.UI.billing.ready' | translate }}</nz-tag>
                  } @else {
                    <nz-tag>{{ skipKey(plan) | translate }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="toolbar">
          <strong data-test="preview-total">
            {{
              'PRIVATE_SECURITY.UI.billing.total'
                | translate: { net: preview.totals.net, gross: preview.totals.gross, count: preview.totals.invoices }
            }}
          </strong>
          <span class="spacer"></span>
          @if (canBill()) {
            <button
              nz-button
              nzType="primary"
              data-test="generate-invoices"
              [disabled]="store.readyPlans().length === 0 || store.loading()"
              (click)="generate()"
            >
              {{ 'PRIVATE_SECURITY.UI.billing.generate' | translate }}
            </button>
          }
        </div>
      }
    </nz-spin>
  `,
})
export class PsBillingComponent implements OnInit {
  protected readonly store = inject(PsBillingStore);
  protected readonly lookups = inject(PsLookupStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly period = signal(previousPeriod());
  protected readonly contractId = signal<string | null>(null);
  protected readonly feedback = signal<PsFeedback | null>(null);

  protected readonly query = computed(() => billingQuery(this.period(), this.contractId()));
  protected readonly step = computed(() => (this.store.generated() ? 2 : this.store.preview() ? 1 : 0));

  ngOnInit(): Promise<void> {
    return this.lookups.load();
  }

  protected canBill(): boolean {
    return this.permissions.canWrite(PS_MODULE_BILLING);
  }

  protected skipKey(plan: PsBillingPlan): string {
    return `PRIVATE_SECURITY.UI.billing.skip.${plan.skip_reason ?? plan.status}`;
  }

  protected onPeriod(value: string): void {
    this.period.set(value);
    this.store.reset();
  }

  protected onContract(value: string | null): void {
    this.contractId.set(value);
    this.store.reset();
  }

  protected async preview(): Promise<void> {
    const query = this.query();
    if (query !== null) {
      await this.store.requestPreview(query);
    }
  }

  protected async generate(): Promise<void> {
    const query = this.query();
    if (query === null) {
      return;
    }
    const outcome = await this.store.generate(query);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }
}
