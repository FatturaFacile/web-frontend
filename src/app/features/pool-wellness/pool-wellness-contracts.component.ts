import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import {
  PW_CONTRACT_STATUSES,
  PW_CONTRACT_TIERS,
  PwContract,
  PwContractFilters,
  PwContractPayload,
  PwContractStatus,
  PwContractTier,
  PwDosingRule,
  PwDosingRulePayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolContractDrawerComponent } from './pool-contract-drawer.component';
import { PoolDosingRuleDrawerComponent } from './pool-dosing-rule-drawer.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessContractsStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import { contractStatusColor, feedbackOf, PwFeedback } from './pool-wellness.util';

/** Query filters of the contract list from the screen state. */
export function contractFilters(
  status: PwContractStatus | null,
  installationId: string | null,
  tier: PwContractTier | null,
  seasonYear: number | null,
): PwContractFilters {
  return {
    status: status ?? '',
    installation_id: installationId ?? '',
    contract_tier: tier ?? '',
    season_year: seasonYear ?? '',
  };
}

/** Share of the planned visits that are completed, as a whole percentage. */
export function visitProgress(
  contract: Pick<PwContract, 'visits_planned' | 'visits_completed'>,
): number {
  return contract.visits_planned === 0
    ? 0
    : Math.min(100, Math.round((contract.visits_completed / contract.visits_planned) * 100));
}

/** Seasonal maintenance contracts and the dosing rules that turn the readings into prescriptions. */
@Component({
  selector: 'app-pool-wellness-contracts',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    PoolContractDrawerComponent,
    PoolDosingRuleDrawerComponent,
    PoolTagComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessContractsStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_CONTRACTS' | translate"
      [subtitle]="'POOL.UI.contracts.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="contracts-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'POOL.UI.contracts.tabContracts' | translate">
        <div class="toolbar">
          <label class="field" for="pw-contract-status-filter">
            <span>{{ 'POOL.UI.column.status' | translate }}</span>
            <nz-select
              nzId="pw-contract-status-filter"
              nzAllowClear
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="status()"
              (ngModelChange)="status.set($event ?? null); reload()"
            >
              @for (option of statuses; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'POOL.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-tier-filter">
            <span>{{ 'POOL.UI.field.contractTier' | translate }}</span>
            <nz-select
              nzId="pw-contract-tier-filter"
              nzAllowClear
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="tier()"
              (ngModelChange)="tier.set($event ?? null); reload()"
            >
              @for (option of tiers; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'POOL.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-installation-filter">
            <span>{{ 'POOL.UI.field.installation' | translate }}</span>
            <nz-select
              nzId="pw-contract-installation-filter"
              nzAllowClear
              nzShowSearch
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="installationId()"
              (ngModelChange)="installationId.set($event ?? null); reload()"
            >
              @for (installation of lookup.installations(); track installation.id) {
                <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-season-filter">
            <span>{{ 'POOL.UI.field.seasonYear' | translate }}</span>
            <nz-input-number
              nzId="pw-contract-season-filter"
              [nzMin]="2000"
              [nzMax]="2100"
              [ngModel]="seasonYear()"
              (ngModelChange)="seasonYear.set($event); reload()"
            ></nz-input-number>
          </label>
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-contract" (click)="openContract(null)">
            {{ 'POOL.UI.contract.new' | translate }}
          </button>
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #contracts
            nzSize="small"
            [nzData]="store.contracts()"
            [nzShowPagination]="store.contracts().length > 20"
            [nzPageSize]="20"
            [nzNoResult]="'POOL.UI.empty.contracts' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'POOL.UI.field.contractNumber' | translate }}</th>
                <th>{{ 'POOL.UI.field.installation' | translate }}</th>
                <th>{{ 'POOL.UI.field.contractTier' | translate }}</th>
                <th>{{ 'POOL.UI.field.contractType' | translate }}</th>
                <th>{{ 'POOL.UI.column.period' | translate }}</th>
                <th>{{ 'POOL.UI.field.priceNet' | translate }}</th>
                <th>{{ 'POOL.UI.column.visits' | translate }}</th>
                <th>{{ 'POOL.UI.column.status' | translate }}</th>
                <th>
                  <span class="visually-hidden">{{ 'POOL.UI.column.actions' | translate }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (contract of contracts.data; track contract.id) {
                <tr data-test="contract-row">
                  <td>{{ contract.number }}</td>
                  <td>
                    <a [routerLink]="['/pool-wellness/installations', contract.installation_id]">{{
                      contract.installation_name ?? '—'
                    }}</a>
                  </td>
                  <td>{{ 'POOL.V.' + contract.contract_tier | translate }}</td>
                  <td>{{ 'POOL.V.' + contract.contract_type | translate }}</td>
                  <td>
                    {{ contract.starts_on | date: 'mediumDate' }} –
                    {{ contract.ends_on | date: 'mediumDate' }}
                  </td>
                  <td>{{ contract.price_net | number: '1.2-2' }} {{ contract.currency }}</td>
                  <td>
                    <nz-progress
                      nzSize="small"
                      [nzPercent]="progress(contract)"
                      [nzFormat]="visitsFormat"
                    ></nz-progress>
                    <small>{{ contract.visits_completed }} / {{ contract.visits_planned }}</small>
                  </td>
                  <td>
                    <app-pool-tag
                      [value]="contract.status"
                      [color]="statusColor(contract.status)"
                    ></app-pool-tag>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      [attr.aria-label]="
                        ('POOL.UI.action.edit' | translate) + ' ' + contract.number
                      "
                      (click)="openContract(contract)"
                    >
                      {{ 'POOL.UI.action.edit' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'POOL.UI.contracts.tabRules' | translate">
        <div class="toolbar">
          <span class="hint">{{ 'POOL.UI.rule.intro' | translate }}</span>
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-rule" (click)="openRule(null)">
            {{ 'POOL.UI.rule.new' | translate }}
          </button>
        </div>
        <nz-table
          #rules
          nzSize="small"
          [nzData]="store.rules()"
          [nzShowPagination]="store.rules().length > 20"
          [nzPageSize]="20"
          [nzNoResult]="'POOL.UI.empty.rules' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'POOL.UI.rule.code' | translate }}</th>
              <th>{{ 'POOL.UI.rule.chemical' | translate }}</th>
              <th>{{ 'POOL.UI.rule.target' | translate }}</th>
              <th>{{ 'POOL.UI.rule.mode' | translate }}</th>
              <th>{{ 'POOL.UI.rule.amountPerM3' | translate }}</th>
              <th>{{ 'POOL.UI.rule.perDelta' | translate }}</th>
              <th>{{ 'POOL.UI.rule.unit' | translate }}</th>
              <th>{{ 'POOL.UI.column.state' | translate }}</th>
              <th>
                <span class="visually-hidden">{{ 'POOL.UI.column.actions' | translate }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (rule of rules.data; track rule.id) {
              <tr data-test="rule-row">
                <td>{{ rule.code }}</td>
                <td>
                  {{ rule.product_name ?? ('POOL.CHEM.' + rule.chemical_code | translate) }}
                  @if (rule.concentration_percent !== null) {
                    <small class="hint">{{ rule.concentration_percent }} %</small>
                  }
                </td>
                <td>{{ 'POOL.V.' + rule.target | translate }}</td>
                <td>{{ 'POOL.V.' + rule.calculation_mode | translate }}</td>
                <td>{{ rule.amount_per_m3 }}</td>
                <td>{{ rule.per_delta }}</td>
                <td>{{ 'POOL.UI.unit.' + rule.unit | translate }}</td>
                <td>
                  <app-pool-tag
                    [labelKey]="
                      rule.is_active ? 'POOL.UI.filter.active' : 'POOL.UI.filter.inactive'
                    "
                    [color]="rule.is_active ? 'green' : 'default'"
                    [icon]="rule.is_active ? 'fa-solid fa-circle-check' : 'fa-solid fa-ban'"
                  ></app-pool-tag>
                  @if (rule.is_global) {
                    <app-pool-tag
                      labelKey="POOL.UI.rule.global"
                      color="blue"
                      icon="fa-solid fa-globe"
                    ></app-pool-tag>
                  }
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="edit-rule"
                    [attr.aria-label]="
                      ((rule.is_global ? 'POOL.UI.rule.override' : 'POOL.UI.action.edit')
                        | translate) +
                      ' ' +
                      rule.code
                    "
                    (click)="openRule(rule)"
                  >
                    {{
                      (rule.is_global ? 'POOL.UI.rule.override' : 'POOL.UI.action.edit') | translate
                    }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <app-pool-contract-drawer
      [open]="contractOpen()"
      [contract]="editingContract()"
      [saving]="saving()"
      [feedback]="dialogError()"
      (save)="saveContract($event)"
      (closed)="contractOpen.set(false)"
    ></app-pool-contract-drawer>
    <app-pool-dosing-rule-drawer
      [open]="ruleOpen()"
      [rule]="editingRule()"
      [saving]="saving()"
      [feedback]="dialogError()"
      (save)="saveRule($event)"
      (closed)="ruleOpen.set(false)"
    ></app-pool-dosing-rule-drawer>
  `,
})
export class PoolWellnessContractsComponent implements OnInit {
  protected readonly store = inject(PoolWellnessContractsStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);

  protected readonly statuses = PW_CONTRACT_STATUSES;
  protected readonly tiers = PW_CONTRACT_TIERS;
  protected readonly status = signal<PwContractStatus | null>(null);
  protected readonly tier = signal<PwContractTier | null>(null);
  protected readonly installationId = signal<string | null>(null);
  protected readonly seasonYear = signal<number | null>(null);

  protected readonly contractOpen = signal(false);
  protected readonly ruleOpen = signal(false);
  protected readonly editingContract = signal<PwContract | null>(null);
  protected readonly editingRule = signal<PwDosingRule | null>(null);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<PwFeedback | null>(null);
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly statusColor = contractStatusColor;
  protected readonly progress = visitProgress;
  /** The progress bar shows the number of visits next to it, so it does not repeat the percentage as text. */
  protected readonly visitsFormat = (): string => '';

  async ngOnInit(): Promise<void> {
    await Promise.all([this.reload(), this.lookup.load(), this.store.loadRules()]);
  }

  protected reload(): Promise<void> {
    return this.store.load(
      contractFilters(this.status(), this.installationId(), this.tier(), this.seasonYear()),
    );
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.store.loadRules();
    }
  }

  protected openContract(contract: PwContract | null): void {
    this.dialogError.set(null);
    this.editingContract.set(contract);
    this.contractOpen.set(true);
  }

  protected openRule(rule: PwDosingRule | null): void {
    this.dialogError.set(null);
    this.editingRule.set(rule);
    this.ruleOpen.set(true);
  }

  protected async saveContract(payload: PwContractPayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.save(payload, this.editingContract()?.id ?? null);
    this.saving.set(false);
    if (outcome.ok) {
      this.contractOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.contractSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.contractSaved'));
  }

  /** A global rule is never edited: saving its drawer creates the tenant rule that overrides it. */
  protected async saveRule(payload: PwDosingRulePayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const rule = this.editingRule();
    const outcome = await this.store.saveRule(
      payload,
      rule === null || rule.is_global ? null : rule.id,
    );
    this.saving.set(false);
    if (outcome.ok) {
      this.ruleOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.ruleSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.ruleSaved'));
  }
}
