import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  MSP_BILLING_CYCLES,
  MSP_CLOUD_VENDORS,
  MSP_LICENSE_UNITS,
  MspBillingCycle,
  MspCloudPayload,
  MspCloudSubscription,
  MspCloudVendor,
  MspLicenseUnit,
} from '@core';
import { TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { blankToNull, MspFeedback, toNumber, todayIso } from './msp.util';

/** What the subscription form holds. */
export interface MspCloudDraft {
  customer_id: string | null;
  vendor: MspCloudVendor;
  sku: string;
  product_name: string;
  distributor_ref: string;
  unit: MspLicenseUnit;
  quantity: number | null;
  unit_price: number | null;
  unit_cost: number | null;
  billing_cycle: MspBillingCycle;
  billing_anchor: string;
  started_on: string;
  currency: string;
  tax_rate: number | null;
  notes: string;
}

export function blankCloud(now: Date = new Date()): MspCloudDraft {
  return {
    customer_id: null,
    vendor: 'microsoft_csp',
    sku: '',
    product_name: '',
    distributor_ref: '',
    unit: 'seat',
    quantity: 1,
    unit_price: null,
    unit_cost: null,
    billing_cycle: 'monthly',
    billing_anchor: todayIso(now),
    started_on: todayIso(now),
    currency: 'EUR',
    tax_rate: 22,
    notes: '',
  };
}

export function draftOfCloud(subscription: MspCloudSubscription | null): MspCloudDraft {
  if (subscription === null) {
    return blankCloud();
  }
  return {
    customer_id: subscription.customer_id,
    vendor: subscription.vendor,
    sku: subscription.sku,
    product_name: subscription.product_name,
    distributor_ref: subscription.distributor_ref ?? '',
    unit: subscription.unit,
    quantity: subscription.quantity,
    unit_price: subscription.unit_price,
    unit_cost: subscription.unit_cost,
    billing_cycle: subscription.billing_cycle,
    billing_anchor: subscription.billing_anchor,
    started_on: subscription.started_on,
    currency: subscription.currency,
    tax_rate: subscription.tax_rate,
    notes: subscription.notes ?? '',
  };
}

/** Translation keys of the fields the draft still lacks. */
export function cloudErrors(draft: MspCloudDraft): string[] {
  const missing: string[] = [];
  if (draft.customer_id === null) {
    missing.push('MSP.UI.cloud.customer');
  }
  if (draft.sku.trim() === '') {
    missing.push('MSP.UI.cloud.sku');
  }
  if (draft.product_name.trim() === '') {
    missing.push('MSP.UI.cloud.product');
  }
  if (draft.quantity === null || draft.quantity < 0) {
    missing.push('MSP.UI.cloud.quantity');
  }
  if (draft.unit_price === null || draft.unit_price < 0) {
    missing.push('MSP.UI.cloud.unitPrice');
  }
  if (draft.unit_cost === null || draft.unit_cost < 0) {
    missing.push('MSP.UI.cloud.unitCost');
  }
  return missing;
}

export function cloudPayloadOf(draft: MspCloudDraft): MspCloudPayload {
  return {
    customer_id: draft.customer_id ?? '',
    vendor: draft.vendor,
    sku: draft.sku.trim(),
    product_name: draft.product_name.trim(),
    distributor_ref: blankToNull(draft.distributor_ref),
    unit: draft.unit,
    quantity: toNumber(draft.quantity),
    unit_price: toNumber(draft.unit_price),
    unit_cost: toNumber(draft.unit_cost),
    billing_cycle: draft.billing_cycle,
    billing_anchor: draft.billing_anchor,
    started_on: draft.started_on,
    currency: draft.currency,
    tax_rate: toNumber(draft.tax_rate),
    msp_contract_id: null,
    notes: blankToNull(draft.notes),
  };
}

/** Margin of a subscription in percent of the price; 0 when there is no price. */
export function marginOf(unitPrice: number | null, unitCost: number | null): number {
  const price = toNumber(unitPrice);
  return price <= 0 ? 0 : Math.round(((price - toNumber(unitCost)) / price) * 1000) / 10;
}

/** Create and edit drawer of a cloud / SaaS subscription of a customer. */
@Component({
  selector: 'app-msp-cloud-drawer',
  imports: [
    FormsModule,
    MspCustomerSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="open()"
      [nzTitle]="(subscription() === null ? 'MSP.UI.cloud.new' : 'MSP.UI.cloud.edit') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="cloud-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        @if (showErrors() && errors().length > 0) {
          <nz-alert
            class="feedback"
            data-test="cloud-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'MSP.UI.contract.requiredFields' | translate"
          ></nz-alert>
          <ul class="error">
            @for (key of errors(); track key) {
              <li>{{ key | translate }}</li>
            }
          </ul>
        }

        <div class="form-grid">
          <label class="field" for="msp-cloud-customer">
            <span>{{ 'MSP.UI.cloud.customer' | translate }} *</span>
            <app-msp-customer-select
              inputId="msp-cloud-customer"
              [disabled]="subscription() !== null"
              [value]="draft().customer_id"
              (valueChange)="patch({ customer_id: $event })"
            ></app-msp-customer-select>
          </label>
          <label class="field" for="msp-cloud-vendor">
            <span>{{ 'MSP.UI.cloud.vendor' | translate }}</span>
            <nz-select
              nzId="msp-cloud-vendor"
              data-test="cloud-vendor"
              [ngModel]="draft().vendor"
              (ngModelChange)="patch({ vendor: $event })"
            >
              @for (vendor of vendors; track vendor) {
                <nz-option
                  [nzValue]="vendor"
                  [nzLabel]="'MSP.V.cloud_vendor.' + vendor | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-sku">
            <span>{{ 'MSP.UI.cloud.sku' | translate }} *</span>
            <input
              nz-input
              id="msp-cloud-sku"
              data-test="cloud-sku"
              maxlength="80"
              [ngModel]="draft().sku"
              (ngModelChange)="patch({ sku: $event })"
            />
          </label>
          <label class="field" for="msp-cloud-product">
            <span>{{ 'MSP.UI.cloud.product' | translate }} *</span>
            <input
              nz-input
              id="msp-cloud-product"
              data-test="cloud-product"
              maxlength="200"
              [ngModel]="draft().product_name"
              (ngModelChange)="patch({ product_name: $event })"
            />
          </label>
          <label class="field" for="msp-cloud-distributor">
            <span>{{ 'MSP.UI.cloud.distributorRef' | translate }}</span>
            <input
              nz-input
              id="msp-cloud-distributor"
              [ngModel]="draft().distributor_ref"
              (ngModelChange)="patch({ distributor_ref: $event })"
            />
          </label>
          <label class="field" for="msp-cloud-unit">
            <span>{{ 'MSP.UI.cloud.unit' | translate }}</span>
            <nz-select
              nzId="msp-cloud-unit"
              [ngModel]="draft().unit"
              (ngModelChange)="patch({ unit: $event })"
            >
              @for (unit of units; track unit) {
                <nz-option
                  [nzValue]="unit"
                  [nzLabel]="'MSP.V.license_unit.' + unit | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-quantity">
            <span>{{ 'MSP.UI.cloud.quantity' | translate }} *</span>
            <nz-input-number
              nzId="msp-cloud-quantity"
              data-test="cloud-quantity"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="draft().quantity"
              (ngModelChange)="patch({ quantity: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-cloud-cycle">
            <span>{{ 'MSP.UI.cloud.billingCycle' | translate }}</span>
            <nz-select
              nzId="msp-cloud-cycle"
              [ngModel]="draft().billing_cycle"
              (ngModelChange)="patch({ billing_cycle: $event })"
            >
              @for (cycle of cycles; track cycle) {
                <nz-option
                  [nzValue]="cycle"
                  [nzLabel]="'MSP.V.billing_cycle.' + cycle | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-price">
            <span>{{ 'MSP.UI.cloud.unitPrice' | translate }} *</span>
            <nz-input-number
              nzId="msp-cloud-price"
              data-test="cloud-price"
              [nzMin]="0"
              [nzStep]="0.5"
              [nzPrecision]="2"
              [ngModel]="draft().unit_price"
              (ngModelChange)="patch({ unit_price: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-cloud-cost">
            <span>{{ 'MSP.UI.cloud.unitCost' | translate }} *</span>
            <nz-input-number
              nzId="msp-cloud-cost"
              data-test="cloud-cost"
              [nzMin]="0"
              [nzStep]="0.5"
              [nzPrecision]="2"
              [ngModel]="draft().unit_cost"
              (ngModelChange)="patch({ unit_cost: $event })"
            ></nz-input-number>
            <small class="hint" data-test="cloud-margin">{{
              'MSP.UI.cloud.margin' | translate: { percent: margin() }
            }}</small>
          </label>
          <label class="field" for="msp-cloud-started">
            <span>{{ 'MSP.UI.cloud.startedOn' | translate }}</span>
            <input
              nz-input
              id="msp-cloud-started"
              type="date"
              [ngModel]="draft().started_on"
              (ngModelChange)="patch({ started_on: $event })"
            />
          </label>
          <label class="field" for="msp-cloud-anchor">
            <span>{{ 'MSP.UI.cloud.billingAnchor' | translate }}</span>
            <input
              nz-input
              id="msp-cloud-anchor"
              type="date"
              [ngModel]="draft().billing_anchor"
              (ngModelChange)="patch({ billing_anchor: $event })"
            />
          </label>
          <label class="field" for="msp-cloud-currency">
            <span>{{ 'MSP.UI.contract.currency' | translate }}</span>
            <nz-select
              nzId="msp-cloud-currency"
              [ngModel]="draft().currency"
              (ngModelChange)="patch({ currency: $event })"
            >
              <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
              <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-tax">
            <span>{{ 'MSP.UI.cloud.taxRate' | translate }}</span>
            <nz-input-number
              nzId="msp-cloud-tax"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [nzPrecision]="2"
              [ngModel]="draft().tax_rate"
              (ngModelChange)="patch({ tax_rate: $event })"
            ></nz-input-number>
          </label>
          <label class="field wide" for="msp-cloud-notes">
            <span>{{ 'MSP.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="msp-cloud-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="cloud-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'MSP.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'MSP.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class MspCloudDrawerComponent {
  readonly open = input(false);
  readonly subscription = input<MspCloudSubscription | null>(null);
  readonly saving = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly save = output<MspCloudPayload>();
  readonly closed = output<void>();

  protected readonly vendors = MSP_CLOUD_VENDORS;
  protected readonly units = MSP_LICENSE_UNITS;
  protected readonly cycles = MSP_BILLING_CYCLES;
  protected readonly draft = signal<MspCloudDraft>(blankCloud());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => cloudErrors(this.draft()));
  protected readonly margin = computed(() =>
    marginOf(this.draft().unit_price, this.draft().unit_cost),
  );

  constructor() {
    effect(() => {
      const subscription = this.subscription();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfCloud(subscription));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<MspCloudDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected submit(): void {
    if (this.errors().length > 0) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(cloudPayloadOf(this.draft()));
  }
}
