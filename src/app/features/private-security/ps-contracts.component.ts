import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  PS_BILLING_CYCLES,
  PS_CONTRACT_STATUSES,
  PS_SERVICE_CATEGORIES,
  PsBillingCycle,
  PsContract,
  PsContractPayload,
  PsContractStatus,
  PsServiceCategory,
  PsSite,
  PsSitePayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsContactSelectComponent } from './ps-contact-select.component';
import { PsContractsStore } from './private-security.stores';
import { feedbackOf, PS_MODULE_BILLING, PS_MODULE_GUARDS, PsFeedback, toNumber } from './private-security.util';

/** Draft of the contract form; `id` is null for a new contract. */
export interface PsContractDraft {
  id: string | null;
  contract_code: string;
  customer_id: string | null;
  site_id: string;
  service_category: PsServiceCategory;
  start_date: string;
  end_date: string;
  billing_cycle: PsBillingCycle;
  recurring_fee_amount: number;
  currency: 'EUR' | 'CHF';
  vat_rate: number;
  included_free_callouts_per_period: number;
  extra_callout_unit_price: number;
  false_alarm_surcharge_amount: number;
  sla_target_minutes: number;
  status: PsContractStatus;
}

export function blankContract(): PsContractDraft {
  return {
    id: null,
    contract_code: '',
    customer_id: null,
    site_id: '',
    service_category: 'tele_alarm_monitoring',
    start_date: '',
    end_date: '',
    billing_cycle: 'monthly',
    recurring_fee_amount: 0,
    currency: 'EUR',
    vat_rate: 22,
    included_free_callouts_per_period: 2,
    extra_callout_unit_price: 0,
    false_alarm_surcharge_amount: 0,
    sla_target_minutes: 15,
    status: 'draft',
  };
}

export function contractDraftOf(contract: PsContract): PsContractDraft {
  return {
    id: contract.id,
    contract_code: contract.contract_code,
    customer_id: contract.customer_id,
    site_id: contract.site_id ?? '',
    service_category: contract.service_category,
    start_date: contract.start_date,
    end_date: contract.end_date ?? '',
    billing_cycle: contract.billing_cycle,
    recurring_fee_amount: toNumber(contract.recurring_fee_amount),
    currency: contract.currency,
    vat_rate: toNumber(contract.vat_rate),
    included_free_callouts_per_period: contract.included_free_callouts_per_period,
    extra_callout_unit_price: toNumber(contract.extra_callout_unit_price),
    false_alarm_surcharge_amount: toNumber(contract.false_alarm_surcharge_amount),
    sla_target_minutes: contract.sla_target_minutes,
    status: contract.status,
  };
}

export function contractPayload(draft: PsContractDraft): PsContractPayload {
  return {
    contract_code: draft.contract_code.trim(),
    customer_id: draft.customer_id ?? undefined,
    site_id: draft.site_id || null,
    service_category: draft.service_category,
    start_date: draft.start_date,
    end_date: draft.end_date || null,
    billing_cycle: draft.billing_cycle,
    recurring_fee_amount: draft.recurring_fee_amount,
    currency: draft.currency,
    vat_rate: draft.vat_rate,
    included_free_callouts_per_period: draft.included_free_callouts_per_period,
    extra_callout_unit_price: draft.extra_callout_unit_price,
    false_alarm_surcharge_amount: draft.false_alarm_surcharge_amount,
    sla_target_minutes: draft.sla_target_minutes,
    status: draft.status,
  };
}

/** A contract needs a code, a customer and a start date; the end, when set, cannot precede the start. */
export function isContractComplete(draft: PsContractDraft): boolean {
  return (
    draft.contract_code.trim() !== '' &&
    draft.customer_id !== null &&
    draft.start_date !== '' &&
    (draft.end_date === '' || draft.end_date >= draft.start_date)
  );
}

/** Draft of the protected site form; `id` is null for a new site. */
export interface PsSiteDraft {
  id: string | null;
  customer_id: string | null;
  site_code: string;
  name: string;
  address: string;
  city: string;
  postal_code: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  access_instructions: string;
  is_active: boolean;
}

export function blankSite(): PsSiteDraft {
  return {
    id: null,
    customer_id: null,
    site_code: '',
    name: '',
    address: '',
    city: '',
    postal_code: '',
    country: 'IT',
    latitude: null,
    longitude: null,
    access_instructions: '',
    is_active: true,
  };
}

export function sitePayload(draft: PsSiteDraft): PsSitePayload {
  return {
    customer_id: draft.customer_id,
    site_code: draft.site_code.trim(),
    name: draft.name.trim(),
    address: draft.address.trim() || null,
    city: draft.city.trim() || null,
    postal_code: draft.postal_code.trim() || null,
    country: draft.country,
    latitude: draft.latitude,
    longitude: draft.longitude,
    access_instructions: draft.access_instructions.trim() || null,
    is_active: draft.is_active,
  };
}

/**
 * Vigilance service contracts (recurring fee, free callouts per period, extra callout price, false alarm surcharge, SLA target) and the protected client
 * sites they cover. The monthly invoices of the contracts are issued from the billing wizard.
 */
@Component({
  selector: 'app-ps-contracts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    PsContactSelectComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PsContractsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_CONTRACTS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.contracts.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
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

    <nz-tabs>
      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.contracts.contracts' | translate">
        <div class="toolbar">
          <a nz-button routerLink="/private-security/billing">{{ 'NAV.PRIVATE_SECURITY_BILLING' | translate }}</a>
          <span class="spacer"></span>
          @if (canBill()) {
            <button nz-button nzType="primary" data-test="new-contract" (click)="newContract()">
              {{ 'PRIVATE_SECURITY.UI.contracts.newContract' | translate }}
            </button>
          }
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #table
            nzSize="small"
            [nzData]="store.contracts()"
            [nzShowPagination]="store.contracts().length > 20"
            [nzPageSize]="20"
            [nzNoResult]="'PRIVATE_SECURITY.UI.empty.contracts' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PRIVATE_SECURITY.UI.contracts.code' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.customer' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.contracts.category' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.contracts.fee' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.contracts.freeCallouts' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.contracts.extraPrice' | translate }}</th>
                <th>SLA</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (contract of table.data; track contract.id) {
                <tr data-test="contract-row">
                  <td>{{ contract.contract_code }}</td>
                  <td>{{ contract.customer_name ?? contract.customer_id }}</td>
                  <td>{{ contract.site?.name ?? '—' }}</td>
                  <td>{{ 'PRIVATE_SECURITY.V.service_category.' + contract.service_category | translate }}</td>
                  <td>
                    {{ contract.recurring_fee_amount }} {{ contract.currency }}
                    <small class="hint">/ {{ 'PRIVATE_SECURITY.V.billing_cycle.' + contract.billing_cycle | translate }}</small>
                  </td>
                  <td>{{ contract.included_free_callouts_per_period }}</td>
                  <td>{{ contract.extra_callout_unit_price }} {{ contract.currency }}</td>
                  <td>{{ contract.sla_target_minutes }} min</td>
                  <td>
                    <nz-tag [nzColor]="contract.status === 'active' ? 'green' : 'default'">{{
                      'PRIVATE_SECURITY.V.contract_status.' + contract.status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    @if (canBill()) {
                      <button nz-button nzSize="small" data-test="edit-contract" (click)="editContract(contract)">
                        {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="'PRIVATE_SECURITY.UI.confirm.delete' | translate"
                        (nzOnConfirm)="removeContract(contract)"
                      >
                        {{ 'PRIVATE_SECURITY.UI.action.delete' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.contracts.sites' | translate">
        <div class="toolbar">
          <span class="spacer"></span>
          @if (canManageSites()) {
            <button nz-button nzType="primary" data-test="new-site" (click)="newSite()">
              {{ 'PRIVATE_SECURITY.UI.contracts.newSite' | translate }}
            </button>
          }
        </div>
        <nz-table
          #sites
          nzSize="small"
          [nzData]="store.sites()"
          [nzShowPagination]="false"
          [nzNoResult]="'PRIVATE_SECURITY.UI.empty.sites' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.contracts.siteCode' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.field.name' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.field.address' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (site of sites.data; track site.id) {
              <tr data-test="site-row">
                <td>{{ site.site_code }}</td>
                <td>{{ site.name }}</td>
                <td>{{ site.address ?? '' }} {{ site.city ?? '' }}</td>
                <td>
                  @if (canManageSites()) {
                    <button nz-button nzSize="small" data-test="edit-site" (click)="editSite(site)">
                      {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="contractOpen()"
      [nzTitle]="'PRIVATE_SECURITY.UI.contracts.contractForm' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.save' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkDisabled]="!contractComplete() || saving()"
      [nzOkLoading]="saving()"
      nzWidth="760px"
      (nzOnOk)="saveContract()"
      (nzOnCancel)="contractOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ps-contract-code">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.code' | translate }} *</span>
            <input nz-input id="ps-contract-code" [ngModel]="contract().contract_code" (ngModelChange)="patchContract({ contract_code: $event })" />
          </label>
          <div class="field">
            <span>{{ 'PRIVATE_SECURITY.UI.column.customer' | translate }} *</span>
            <app-ps-contact-select
              inputId="ps-contract-customer"
              [value]="contract().customer_id"
              (valueChange)="patchContract({ customer_id: $event })"
            ></app-ps-contact-select>
          </div>
          <label class="field" for="ps-contract-site">
            <span>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</span>
            <nz-select nzId="ps-contract-site" nzAllowClear [ngModel]="contract().site_id || null" (ngModelChange)="patchContract({ site_id: $event ?? '' })">
              @for (site of store.sites(); track site.id) {
                <nz-option [nzValue]="site.id" [nzLabel]="site.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-contract-category">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.category' | translate }}</span>
            <nz-select nzId="ps-contract-category" [ngModel]="contract().service_category" (ngModelChange)="patchContract({ service_category: $event })">
              @for (item of categories; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'PRIVATE_SECURITY.V.service_category.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-contract-start">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.startDate' | translate }} *</span>
            <input nz-input id="ps-contract-start" type="date" [ngModel]="contract().start_date" (ngModelChange)="patchContract({ start_date: $event })" />
          </label>
          <label class="field" for="ps-contract-end">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.endDate' | translate }}</span>
            <input nz-input id="ps-contract-end" type="date" [ngModel]="contract().end_date" (ngModelChange)="patchContract({ end_date: $event })" />
          </label>
          <label class="field" for="ps-contract-cycle">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.billingCycle' | translate }}</span>
            <nz-select nzId="ps-contract-cycle" [ngModel]="contract().billing_cycle" (ngModelChange)="patchContract({ billing_cycle: $event })">
              @for (item of cycles; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'PRIVATE_SECURITY.V.billing_cycle.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-contract-currency">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.currency' | translate }}</span>
            <nz-select nzId="ps-contract-currency" [ngModel]="contract().currency" (ngModelChange)="patchContract({ currency: $event })">
              <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
              <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="ps-contract-fee">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.fee' | translate }}</span>
            <nz-input-number nzId="ps-contract-fee" [nzMin]="0" [nzStep]="10" [ngModel]="contract().recurring_fee_amount" (ngModelChange)="patchContract({ recurring_fee_amount: $event ?? 0 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-vat">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.vatRate' | translate }}</span>
            <nz-input-number nzId="ps-contract-vat" [nzMin]="0" [nzMax]="100" [ngModel]="contract().vat_rate" (ngModelChange)="patchContract({ vat_rate: $event ?? 0 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-free">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.freeCallouts' | translate }}</span>
            <nz-input-number nzId="ps-contract-free" [nzMin]="0" [ngModel]="contract().included_free_callouts_per_period" (ngModelChange)="patchContract({ included_free_callouts_per_period: $event ?? 0 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-extra">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.extraPrice' | translate }}</span>
            <nz-input-number nzId="ps-contract-extra" [nzMin]="0" [ngModel]="contract().extra_callout_unit_price" (ngModelChange)="patchContract({ extra_callout_unit_price: $event ?? 0 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-surcharge">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.falseAlarmSurcharge' | translate }}</span>
            <nz-input-number nzId="ps-contract-surcharge" [nzMin]="0" [ngModel]="contract().false_alarm_surcharge_amount" (ngModelChange)="patchContract({ false_alarm_surcharge_amount: $event ?? 0 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-sla">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.slaTarget' | translate }}</span>
            <nz-input-number nzId="ps-contract-sla" [nzMin]="1" [ngModel]="contract().sla_target_minutes" (ngModelChange)="patchContract({ sla_target_minutes: $event ?? 15 })"></nz-input-number>
          </label>
          <label class="field" for="ps-contract-status">
            <span>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</span>
            <nz-select nzId="ps-contract-status" [ngModel]="contract().status" (ngModelChange)="patchContract({ status: $event })">
              @for (item of statuses; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'PRIVATE_SECURITY.V.contract_status.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="siteOpen()"
      [nzTitle]="'PRIVATE_SECURITY.UI.contracts.siteForm' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.save' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkDisabled]="site().site_code.trim() === '' || site().name.trim() === '' || saving()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveSite()"
      (nzOnCancel)="siteOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ps-site-code">
            <span>{{ 'PRIVATE_SECURITY.UI.contracts.siteCode' | translate }} *</span>
            <input nz-input id="ps-site-code" [ngModel]="site().site_code" (ngModelChange)="patchSite({ site_code: $event })" />
          </label>
          <label class="field" for="ps-site-name">
            <span>{{ 'PRIVATE_SECURITY.UI.field.name' | translate }} *</span>
            <input nz-input id="ps-site-name" [ngModel]="site().name" (ngModelChange)="patchSite({ name: $event })" />
          </label>
          <div class="field">
            <span>{{ 'PRIVATE_SECURITY.UI.column.customer' | translate }}</span>
            <app-ps-contact-select inputId="ps-site-customer" [value]="site().customer_id" (valueChange)="patchSite({ customer_id: $event })"></app-ps-contact-select>
          </div>
          <label class="field" for="ps-site-address">
            <span>{{ 'PRIVATE_SECURITY.UI.field.address' | translate }}</span>
            <input nz-input id="ps-site-address" [ngModel]="site().address" (ngModelChange)="patchSite({ address: $event })" />
          </label>
          <label class="field" for="ps-site-city">
            <span>{{ 'PRIVATE_SECURITY.UI.field.city' | translate }}</span>
            <input nz-input id="ps-site-city" [ngModel]="site().city" (ngModelChange)="patchSite({ city: $event })" />
          </label>
          <label class="field" for="ps-site-active">
            <span>{{ 'PRIVATE_SECURITY.UI.field.active' | translate }}</span>
            <nz-switch nzId="ps-site-active" [ngModel]="site().is_active" (ngModelChange)="patchSite({ is_active: $event })"></nz-switch>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class PsContractsComponent implements OnInit {
  protected readonly store = inject(PsContractsStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly categories = PS_SERVICE_CATEGORIES;
  protected readonly cycles = PS_BILLING_CYCLES;
  protected readonly statuses = PS_CONTRACT_STATUSES;
  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly dialogError = signal<PsFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly contractOpen = signal(false);
  protected readonly siteOpen = signal(false);
  protected readonly contract = signal<PsContractDraft>(blankContract());
  protected readonly site = signal<PsSiteDraft>(blankSite());

  protected readonly contractComplete = computed(() => isContractComplete(this.contract()));

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected canBill(): boolean {
    return this.permissions.canWrite(PS_MODULE_BILLING);
  }

  protected canManageSites(): boolean {
    return this.permissions.canWrite(PS_MODULE_GUARDS);
  }

  protected newContract(): void {
    this.dialogError.set(null);
    this.contract.set(blankContract());
    this.contractOpen.set(true);
  }

  protected editContract(contract: PsContract): void {
    this.dialogError.set(null);
    this.contract.set(contractDraftOf(contract));
    this.contractOpen.set(true);
  }

  protected patchContract(patch: Partial<PsContractDraft>): void {
    this.contract.update((current) => ({ ...current, ...patch }));
  }

  protected async saveContract(): Promise<void> {
    const draft = this.contract();
    this.saving.set(true);
    const outcome = await this.store.saveContract(contractPayload(draft), draft.id);
    this.saving.set(false);
    if (outcome.ok) {
      this.contractOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.contracts.saved'));
    } else {
      this.dialogError.set(feedbackOf(outcome, ''));
    }
  }

  protected async removeContract(contract: PsContract): Promise<void> {
    const outcome = await this.store.deleteContract(contract.id);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.contracts.removed'));
  }

  protected newSite(): void {
    this.dialogError.set(null);
    this.site.set(blankSite());
    this.siteOpen.set(true);
  }

  protected editSite(site: PsSite): void {
    this.dialogError.set(null);
    this.site.set({
      id: site.id,
      customer_id: site.customer_id,
      site_code: site.site_code,
      name: site.name,
      address: site.address ?? '',
      city: site.city ?? '',
      postal_code: site.postal_code ?? '',
      country: site.country,
      latitude: site.latitude,
      longitude: site.longitude,
      access_instructions: site.access_instructions ?? '',
      is_active: site.is_active,
    });
    this.siteOpen.set(true);
  }

  protected patchSite(patch: Partial<PsSiteDraft>): void {
    this.site.update((current) => ({ ...current, ...patch }));
  }

  protected async saveSite(): Promise<void> {
    const draft = this.site();
    this.saving.set(true);
    const outcome = await this.store.saveSite(sitePayload(draft), draft.id);
    this.saving.set(false);
    if (outcome.ok) {
      this.siteOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.contracts.siteSaved'));
    } else {
      this.dialogError.set(feedbackOf(outcome, ''));
    }
  }
}
