import { Component, computed, inject, input, linkedSignal, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { ConsNode, ConsNodePayload, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { GroupConsolidationStore } from './group-consolidation.store';
import { effectiveOwnership, nciShare, num } from './group-consolidation.util';

export function emptyNodePayload(parentId: string | null, currency: string): ConsNodePayload {
  return {
    parent_node_id: parentId,
    code: '',
    name: '',
    company_tenant_id: null,
    country: 'CH',
    functional_currency: currency,
    direct_ownership_pct: parentId === null ? '100' : '',
    consolidation_method: 'full_100',
    acquisition_date: null,
    acquisition_cost: '0',
    net_equity_at_acquisition: '0',
    fair_value_stepup: '0',
    goodwill_policy: 'amortize',
    goodwill_amortization_years: 5,
    tax_rate_pct: '0',
  };
}

export function payloadOfNode(node: ConsNode): ConsNodePayload {
  return {
    parent_node_id: node.parent_node_id,
    code: node.code,
    name: node.name,
    company_tenant_id: node.company_tenant_id,
    country: node.country,
    functional_currency: node.functional_currency,
    direct_ownership_pct: node.direct_ownership_pct,
    consolidation_method: node.consolidation_method,
    acquisition_date: node.acquisition_date,
    acquisition_cost: node.acquisition_cost,
    net_equity_at_acquisition: node.net_equity_at_acquisition,
    fair_value_stepup: node.fair_value_stepup,
    goodwill_policy: node.goodwill_policy,
    goodwill_amortization_years: node.goodwill_amortization_years,
    tax_rate_pct: node.tax_rate_pct,
  };
}

/** Drawer of a node of the ownership tree: entity, ownership, consolidation method and first consolidation data (acquisition, goodwill policy, tax rate). */
@Component({
  selector: 'app-cons-node-drawer',
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="(node() === null ? 'CONS.UI.NODE_NEW' : 'CONS.UI.NODE_EDIT') | translate"
      [nzWidth]="520"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <div class="cons-form" data-testid="cons-node-form">
          <label for="cons-n-code">{{ 'CONS.UI.COL_CODE' | translate }}</label>
          <input
            nz-input
            id="cons-n-code"
            [ngModel]="form().code"
            (ngModelChange)="patch({ code: $event })"
          />
          <label for="cons-n-name">{{ 'CONS.UI.COL_NAME' | translate }}</label>
          <input
            nz-input
            id="cons-n-name"
            [ngModel]="form().name"
            (ngModelChange)="patch({ name: $event })"
          />
          <label for="cons-n-parent">{{ 'CONS.UI.PARENT' | translate }}</label>
          <nz-select
            nzId="cons-n-parent"
            nzAllowClear
            [ngModel]="form().parent_node_id"
            (ngModelChange)="patch({ parent_node_id: $event ?? null })"
          >
            @for (candidate of parents(); track candidate.id) {
              <nz-option [nzValue]="candidate.id" [nzLabel]="candidate.name" />
            }
          </nz-select>
          <label for="cons-n-company">{{ 'CONS.UI.COMPANY' | translate }}</label>
          <nz-select
            nzId="cons-n-company"
            nzAllowClear
            [nzPlaceHolder]="'CONS.UI.EXTERNAL_ENTITY' | translate"
            [ngModel]="form().company_tenant_id"
            (ngModelChange)="selectCompany($event ?? null)"
          >
            @for (company of store.internalCompanies(); track company.tenant_id) {
              <nz-option [nzValue]="company.tenant_id" [nzLabel]="company.name" />
            }
          </nz-select>
          <label for="cons-n-country">{{ 'CONS.UI.COL_COUNTRY' | translate }}</label>
          <nz-select
            nzId="cons-n-country"
            [ngModel]="form().country"
            (ngModelChange)="patch({ country: $event })"
          >
            @for (country of countries(); track country) {
              <nz-option [nzValue]="country" [nzLabel]="country" />
            }
          </nz-select>
          <label for="cons-n-currency">{{ 'CONS.UI.COL_CURRENCY' | translate }}</label>
          <nz-select
            nzId="cons-n-currency"
            [ngModel]="form().functional_currency"
            (ngModelChange)="patch({ functional_currency: $event })"
          >
            @for (currency of currencies(); track currency) {
              <nz-option [nzValue]="currency" [nzLabel]="currency" />
            }
          </nz-select>
          <label for="cons-n-direct">{{ 'CONS.UI.DIRECT_PCT' | translate }}</label>
          <input
            nz-input
            id="cons-n-direct"
            inputmode="decimal"
            [ngModel]="form().direct_ownership_pct"
            (ngModelChange)="patch({ direct_ownership_pct: $event })"
          />
          <span>{{ 'CONS.UI.EFFECTIVE_PCT' | translate }}</span>
          <span data-testid="cons-n-effective"
            >{{ effective() }} % · {{ 'CONS.UI.NCI_PCT' | translate }} {{ nci() }} %</span
          >
          <label for="cons-n-method">{{ 'CONS.UI.COL_METHOD' | translate }}</label>
          <nz-select
            nzId="cons-n-method"
            [ngModel]="form().consolidation_method"
            (ngModelChange)="patch({ consolidation_method: $event })"
          >
            @for (option of methods(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
            }
          </nz-select>
          <label for="cons-n-date">{{ 'CONS.UI.ACQUISITION_DATE' | translate }}</label>
          <input
            nz-input
            id="cons-n-date"
            type="date"
            [ngModel]="form().acquisition_date"
            (ngModelChange)="patch({ acquisition_date: $event === '' ? null : $event })"
          />
          <label for="cons-n-cost">{{ 'CONS.UI.ACQUISITION_COST' | translate }}</label>
          <input
            nz-input
            id="cons-n-cost"
            inputmode="decimal"
            [ngModel]="form().acquisition_cost"
            (ngModelChange)="patch({ acquisition_cost: $event })"
          />
          <label for="cons-n-equity">{{ 'CONS.UI.NET_EQUITY_ACQ' | translate }}</label>
          <input
            nz-input
            id="cons-n-equity"
            inputmode="decimal"
            [ngModel]="form().net_equity_at_acquisition"
            (ngModelChange)="patch({ net_equity_at_acquisition: $event })"
          />
          <label for="cons-n-stepup">{{ 'CONS.UI.FAIR_VALUE_STEPUP' | translate }}</label>
          <input
            nz-input
            id="cons-n-stepup"
            inputmode="decimal"
            [ngModel]="form().fair_value_stepup"
            (ngModelChange)="patch({ fair_value_stepup: $event })"
          />
          <label for="cons-n-policy">{{ 'CONS.UI.GOODWILL_POLICY' | translate }}</label>
          <nz-select
            nzId="cons-n-policy"
            [ngModel]="form().goodwill_policy"
            (ngModelChange)="patch({ goodwill_policy: $event })"
          >
            @for (option of policies(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
            }
          </nz-select>
          @if (form().goodwill_policy === 'amortize') {
            <label for="cons-n-years">{{ 'CONS.UI.GOODWILL_YEARS' | translate }}</label>
            <nz-input-number
              nzId="cons-n-years"
              [nzMin]="5"
              [nzMax]="10"
              [ngModel]="form().goodwill_amortization_years"
              (ngModelChange)="patch({ goodwill_amortization_years: $event })"
            />
          }
          <label for="cons-n-tax">{{ 'CONS.UI.TAX_RATE' | translate }}</label>
          <input
            nz-input
            id="cons-n-tax"
            inputmode="decimal"
            [ngModel]="form().tax_rate_pct"
            (ngModelChange)="patch({ tax_rate_pct: $event })"
          />
        </div>
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="!valid()"
            [nzLoading]="store.saving()"
            (click)="save()"
            data-testid="cons-node-save"
          >
            {{ 'CONS.UI.SAVE' | translate }}
          </button>
          <button nz-button (click)="open.set(false)">{{ 'CONS.UI.CANCEL' | translate }}</button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.cons-form{display:grid;grid-template-columns:190px 1fr;gap:10px 12px;align-items:center}.actions{display:flex;gap:8px;margin-top:16px}',
  ],
})
export class ConsNodeDrawerComponent {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  /** The node being edited, null to create. */
  readonly node = input<ConsNode | null>(null);
  /** The parent of a new node. */
  readonly parentId = input<string | null>(null);
  readonly open = model<boolean>(false);

  protected readonly form = linkedSignal<ConsNodePayload>(() => {
    const node = this.node();

    return node === null
      ? emptyNodePayload(this.parentId(), this.store.perimeter()?.presentation_currency ?? 'CHF')
      : payloadOfNode(node);
  });
  protected readonly methods = computed(() => this.store.dictionary()?.methods ?? []);
  protected readonly policies = computed(() => this.store.dictionary()?.goodwill_policies ?? []);
  protected readonly countries = computed(() => this.store.dictionary()?.countries ?? []);
  protected readonly currencies = computed(() => this.store.dictionary()?.node_currencies ?? []);
  /** A node cannot be its own parent; its descendants are excluded by the API. */
  protected readonly parents = computed(() =>
    this.store.nodes().filter((candidate) => candidate.id !== this.node()?.id),
  );
  protected readonly effective = computed(() => {
    const form = this.form();
    const parent = this.store.nodes().find((candidate) => candidate.id === form.parent_node_id);

    return effectiveOwnership([parent?.effective_ownership_pct ?? 100, form.direct_ownership_pct]);
  });
  protected readonly nci = computed(() => nciShare(this.effective()));
  protected readonly valid = computed(() => {
    const form = this.form();
    const direct = num(form.direct_ownership_pct);

    return (
      form.code.trim() !== '' &&
      form.name.trim() !== '' &&
      direct > 0 &&
      direct <= 100 &&
      (form.goodwill_policy === 'impairment_only' ||
        (form.goodwill_amortization_years !== null &&
          form.goodwill_amortization_years >= 5 &&
          form.goodwill_amortization_years <= 10))
    );
  });

  protected patch(change: Partial<ConsNodePayload>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected selectCompany(tenantId: string | null): void {
    const company = this.store.internalCompanies().find((item) => item.tenant_id === tenantId);

    this.patch(
      company === undefined
        ? { company_tenant_id: null }
        : {
            company_tenant_id: tenantId,
            country: company.country,
            functional_currency: company.currency,
            name: this.form().name === '' ? company.name : this.form().name,
          },
    );
  }

  protected async save(): Promise<void> {
    if (!this.valid()) {
      return;
    }

    if (await this.store.saveNode(this.node()?.id ?? null, this.form())) {
      this.open.set(false);
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }
}
