import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FxContract,
  FxContractPayload,
  FxHedgePurpose,
  FxInstrumentType,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { FxTreasuryStore } from './fx-treasury.store';
import {
  FX_ENUMS,
  FX_MODULE,
  isLiveContract,
  isNegative,
  nullable,
  today,
} from './fx-treasury.util';

interface ContractForm {
  contract_code: string;
  bank_counterparty_name: string;
  instrument_type: FxInstrumentType;
  hedge_purpose: FxHedgePurpose;
  buy_currency: string;
  sell_currency: string;
  notional_amount: string;
  forward_strike_rate: string;
  spot_rate_at_inception: string;
  swap_points: string;
  option_cap_rate: string;
  option_floor_rate: string;
  trade_date: string;
  value_date: string;
  maturity_date: string;
  hedged_item_description: string;
  hedge_documentation: string;
}

function emptyForm(): ContractForm {
  return {
    contract_code: '',
    bank_counterparty_name: '',
    instrument_type: 'fx_forward_outright',
    hedge_purpose: 'cash_flow_hedge',
    buy_currency: 'EUR',
    sell_currency: 'CHF',
    notional_amount: '',
    forward_strike_rate: '',
    spot_rate_at_inception: '',
    swap_points: '',
    option_cap_rate: '',
    option_floor_rate: '',
    trade_date: today(),
    value_date: today(),
    maturity_date: today(),
    hedged_item_description: '',
    hedge_documentation: '',
  };
}

function toPayload(form: ContractForm): FxContractPayload {
  return {
    contract_code: nullable(form.contract_code),
    bank_counterparty_name: nullable(form.bank_counterparty_name),
    instrument_type: form.instrument_type,
    hedge_purpose: form.hedge_purpose,
    buy_currency: form.buy_currency.trim().toUpperCase(),
    sell_currency: form.sell_currency.trim().toUpperCase(),
    notional_amount: form.notional_amount.trim(),
    forward_strike_rate: nullable(form.forward_strike_rate),
    spot_rate_at_inception: nullable(form.spot_rate_at_inception),
    swap_points: nullable(form.swap_points),
    option_cap_rate:
      form.instrument_type === 'fx_option_collar' ? nullable(form.option_cap_rate) : null,
    option_floor_rate:
      form.instrument_type === 'fx_option_collar' ? nullable(form.option_floor_rate) : null,
    trade_date: form.trade_date,
    value_date: form.value_date,
    maturity_date: form.maturity_date,
    hedged_item_description: nullable(form.hedged_item_description),
    hedge_documentation: nullable(form.hedge_documentation),
  };
}

/** FX derivative contracts: list, create / edit, lifecycle, mark-to-market, allocation to invoices and orders, settlement and entries. */
@Component({
  selector: 'app-fx-contracts',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <div class="fx-toolbar">
      <span class="fx-spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" data-testid="fx-contract-new" (click)="openForm(null)">
          {{ 'FXH.CONTRACTS.NEW' | translate }}
        </button>
      }
    </div>

    <nz-table
      nzSize="small"
      [nzData]="store.contracts()"
      [nzLoading]="store.isBusy()('contracts')"
      [nzScroll]="{ x: '1200px' }"
      data-testid="fx-contracts-table"
    >
      <thead>
        <tr>
          <th>{{ 'FXH.CONTRACTS.CODE' | translate }}</th>
          <th>{{ 'FXH.CONTRACTS.INSTRUMENT' | translate }}</th>
          <th>{{ 'FXH.CONTRACTS.PURPOSE' | translate }}</th>
          <th>{{ 'FXH.CONTRACTS.PAIR' | translate }}</th>
          <th class="fx-num">{{ 'FXH.CONTRACTS.NOTIONAL' | translate }}</th>
          <th class="fx-num">{{ 'FXH.CONTRACTS.RATE' | translate }}</th>
          <th>{{ 'FXH.CONTRACTS.MATURITY' | translate }}</th>
          <th>{{ 'FXH.CONTRACTS.STATUS' | translate }}</th>
          <th class="fx-num">{{ 'FXH.CONTRACTS.FAIR_VALUE' | translate }}</th>
          <th class="fx-num">{{ 'FXH.CONTRACTS.ALLOCATED' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (contract of store.contracts(); track contract.id) {
          <tr>
            <td>{{ contract.contract_code }}</td>
            <td>{{ 'FXH.ENUM.INSTRUMENT_TYPE.' + contract.instrument_type | translate }}</td>
            <td>{{ 'FXH.ENUM.HEDGE_PURPOSE.' + contract.hedge_purpose | translate }}</td>
            <td>{{ contract.buy_currency }}/{{ contract.sell_currency }}</td>
            <td class="fx-num">{{ contract.notional_amount | number: '1.2-2' }}</td>
            <td class="fx-num">{{ contract.forward_strike_rate }}</td>
            <td>{{ contract.maturity_date }}</td>
            <td>
              <nz-tag>{{ 'FXH.ENUM.CONTRACT_STATUS.' + contract.status | translate }}</nz-tag>
            </td>
            <td class="fx-num" [class.fx-negative]="negative(contract.mark_to_market_fair_value)">
              {{ contract.mark_to_market_fair_value | number: '1.2-2' }}
            </td>
            <td class="fx-num">{{ contract.allocated_percentage }}%</td>
            <td>
              <button
                nz-button
                nzSize="small"
                [attr.data-testid]="'fx-contract-open-' + contract.contract_code"
                (click)="openDetail(contract)"
              >
                {{ 'FXH.COMMON.OPEN' | translate }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-drawer
      [nzVisible]="formOpen()"
      [nzWidth]="720"
      [nzTitle]="(editingId() ? 'FXH.CONTRACTS.EDIT' : 'FXH.CONTRACTS.NEW') | translate"
      (nzOnClose)="formOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <div class="fx-form-grid" data-testid="fx-contract-form">
          <div>
            <label for="fx-f-contracts-1">{{ 'FXH.CONTRACTS.INSTRUMENT' | translate }}</label>
            <nz-select
              id="fx-f-contracts-1"
              [(ngModel)]="form.instrument_type"
              data-testid="fx-form-instrument"
            >
              @for (value of enums.INSTRUMENT_TYPE; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.INSTRUMENT_TYPE.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-contracts-2">{{ 'FXH.CONTRACTS.PURPOSE' | translate }}</label>
            <nz-select id="fx-f-contracts-2" [(ngModel)]="form.hedge_purpose">
              @for (value of enums.HEDGE_PURPOSE; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.HEDGE_PURPOSE.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-contracts-3">{{ 'FXH.CONTRACTS.BUY_CURRENCY' | translate }}</label>
            <input id="fx-f-contracts-3" nz-input maxlength="3" [(ngModel)]="form.buy_currency" />
          </div>
          <div>
            <label for="fx-f-contracts-4">{{ 'FXH.CONTRACTS.SELL_CURRENCY' | translate }}</label>
            <input id="fx-f-contracts-4" nz-input maxlength="3" [(ngModel)]="form.sell_currency" />
          </div>
          <div>
            <label for="fx-f-contracts-5">{{ 'FXH.CONTRACTS.NOTIONAL' | translate }}</label>
            <input
              id="fx-f-contracts-5"
              nz-input
              inputmode="decimal"
              [(ngModel)]="form.notional_amount"
              data-testid="fx-form-notional"
            />
          </div>
          <div>
            <label for="fx-f-contracts-6">{{ 'FXH.CONTRACTS.RATE' | translate }}</label>
            <input
              id="fx-f-contracts-6"
              nz-input
              inputmode="decimal"
              [(ngModel)]="form.forward_strike_rate"
            />
          </div>
          <div>
            <label for="fx-f-contracts-7">{{
              'FXH.CONTRACTS.SPOT_AT_INCEPTION' | translate
            }}</label>
            <input
              id="fx-f-contracts-7"
              nz-input
              inputmode="decimal"
              [(ngModel)]="form.spot_rate_at_inception"
            />
          </div>
          <div>
            <label for="fx-f-contracts-8">{{ 'FXH.CONTRACTS.SWAP_POINTS' | translate }}</label>
            <input
              id="fx-f-contracts-8"
              nz-input
              inputmode="decimal"
              [(ngModel)]="form.swap_points"
            />
          </div>
          @if (form.instrument_type === 'fx_option_collar') {
            <div>
              <label for="fx-f-contracts-9">{{ 'FXH.CONTRACTS.CAP' | translate }}</label>
              <input
                id="fx-f-contracts-9"
                nz-input
                inputmode="decimal"
                [(ngModel)]="form.option_cap_rate"
              />
            </div>
            <div>
              <label for="fx-f-contracts-10">{{ 'FXH.CONTRACTS.FLOOR' | translate }}</label>
              <input
                id="fx-f-contracts-10"
                nz-input
                inputmode="decimal"
                [(ngModel)]="form.option_floor_rate"
              />
            </div>
          }
          <div>
            <label for="fx-f-contracts-11">{{ 'FXH.CONTRACTS.TRADE_DATE' | translate }}</label>
            <input id="fx-f-contracts-11" nz-input type="date" [(ngModel)]="form.trade_date" />
          </div>
          <div>
            <label for="fx-f-contracts-12">{{ 'FXH.CONTRACTS.VALUE_DATE' | translate }}</label>
            <input id="fx-f-contracts-12" nz-input type="date" [(ngModel)]="form.value_date" />
          </div>
          <div>
            <label for="fx-f-contracts-13">{{ 'FXH.CONTRACTS.MATURITY' | translate }}</label>
            <input id="fx-f-contracts-13" nz-input type="date" [(ngModel)]="form.maturity_date" />
          </div>
          <div>
            <label for="fx-f-contracts-14">{{ 'FXH.CONTRACTS.BANK' | translate }}</label>
            <input id="fx-f-contracts-14" nz-input [(ngModel)]="form.bank_counterparty_name" />
          </div>
          <div class="fx-full">
            <label for="fx-f-contracts-15">{{ 'FXH.CONTRACTS.HEDGED_ITEM' | translate }}</label>
            <input id="fx-f-contracts-15" nz-input [(ngModel)]="form.hedged_item_description" />
          </div>
          <div class="fx-full">
            <label for="fx-f-contracts-16">{{ 'FXH.CONTRACTS.DOCUMENTATION' | translate }}</label>
            <textarea
              id="fx-f-contracts-16"
              nz-input
              rows="3"
              [(ngModel)]="form.hedge_documentation"
            ></textarea>
          </div>
        </div>
        <div class="fx-toolbar">
          <button
            nz-button
            nzType="primary"
            [nzLoading]="store.isBusy()('saveContract')"
            data-testid="fx-contract-save"
            (click)="save()"
          >
            {{ 'FXH.COMMON.SAVE' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="detailOpen()"
      [nzWidth]="960"
      [nzTitle]="store.selectedContract()?.contract_code ?? ''"
      (nzOnClose)="closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selectedContract(); as contract) {
          <div class="fx-toolbar">
            @if (canWrite) {
              @if (contract.status === 'draft') {
                <button nz-button (click)="openForm(contract)">
                  {{ 'FXH.COMMON.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  data-testid="fx-contract-activate"
                  (click)="action(contract, 'activate')"
                >
                  {{ 'FXH.CONTRACTS.ACTIVATE' | translate }}
                </button>
              }
              @if (contract.status === 'draft' || live(contract)) {
                <button
                  nz-button
                  nzDanger
                  nz-popconfirm
                  [nzPopconfirmTitle]="'FXH.CONTRACTS.CANCEL_CONFIRM' | translate"
                  (nzOnConfirm)="action(contract, 'cancel')"
                >
                  {{ 'FXH.CONTRACTS.CANCEL' | translate }}
                </button>
              }
              @if (live(contract)) {
                <button nz-button (click)="action(contract, 'expire')">
                  {{ 'FXH.CONTRACTS.EXPIRE' | translate }}
                </button>
              }
            }
          </div>

          <nz-tabs>
            <nz-tab [nzTitle]="'FXH.CONTRACTS.TAB_SUMMARY' | translate">
              <nz-descriptions
                nzBordered
                nzSize="small"
                [nzColumn]="2"
                data-testid="fx-contract-summary"
              >
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.STANDARD' | translate">
                  {{
                    (contract.jurisdiction === 'CH'
                      ? 'FXH.CONTRACTS.STANDARD_FER27'
                      : 'FXH.CONTRACTS.STANDARD_OIC32'
                    ) | translate
                  }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.STATUS' | translate">
                  {{ 'FXH.ENUM.CONTRACT_STATUS.' + contract.status | translate }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.FAIR_VALUE' | translate">
                  {{ contract.mark_to_market_fair_value | number: '1.2-2' }}
                  {{ contract.reporting_currency }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.CARRYING' | translate">
                  {{ contract.carrying_amount | number: '1.2-2' }} {{ contract.reporting_currency }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.EFFECTIVE' | translate">
                  {{ contract.effective_portion_mtm | number: '1.2-2' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.INEFFECTIVE' | translate">
                  {{ contract.ineffective_portion_mtm | number: '1.2-2' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.RESERVE' | translate" [nzSpan]="2">
                  {{
                    (contract.jurisdiction === 'CH'
                      ? 'FXH.CONTRACTS.RESERVE_FER27'
                      : 'FXH.CONTRACTS.RESERVE_OIC32'
                    ) | translate
                  }}:
                  {{ contract.effective_portion_mtm | number: '1.2-2' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.REMAINING' | translate">
                  {{ contract.remaining_notional | number: '1.2-2' }} {{ contract.buy_currency }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.LAST_MTM' | translate">
                  {{ contract.last_mtm_valuation_date ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'FXH.CONTRACTS.HEDGED_ITEM' | translate"
                  [nzSpan]="2"
                >
                  {{ contract.hedged_item_description ?? '—' }}
                </nz-descriptions-item>
              </nz-descriptions>
            </nz-tab>

            <nz-tab [nzTitle]="'FXH.CONTRACTS.TAB_VALUATION' | translate">
              @if (canWrite && live(contract)) {
                <div class="fx-toolbar">
                  <input
                    nz-input
                    type="date"
                    style="width: 170px"
                    [(ngModel)]="mtmDate"
                    data-testid="fx-mtm-date"
                  />
                  <label nz-checkbox for="fx-mtm-post" nzId="fx-mtm-post" [(ngModel)]="mtmPost">{{
                    'FXH.CONTRACTS.POST_TO_LEDGER' | translate
                  }}</label>
                  <button
                    nz-button
                    nzType="primary"
                    [nzLoading]="store.isBusy()('mtm')"
                    data-testid="fx-mtm-run"
                    (click)="runMtm(contract)"
                  >
                    {{ 'FXH.CONTRACTS.RUN_MTM' | translate }}
                  </button>
                </div>
              }
              <nz-table
                nzSize="small"
                [nzData]="store.valuations()"
                [nzShowPagination]="false"
                data-testid="fx-valuations"
              >
                <thead>
                  <tr>
                    <th>{{ 'FXH.CONTRACTS.VALUATION_DATE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.SPOT' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.FORWARD' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.FAIR_VALUE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.EFFECTIVE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.INEFFECTIVE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.OFFSET_RATIO' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.HIERARCHY' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (valuation of store.valuations(); track valuation.id) {
                    <tr>
                      <td>{{ valuation.valuation_date }}</td>
                      <td class="fx-num">{{ valuation.spot_rate }}</td>
                      <td class="fx-num">{{ valuation.forward_rate }}</td>
                      <td class="fx-num">{{ valuation.fair_value | number: '1.2-2' }}</td>
                      <td class="fx-num">{{ valuation.effective_portion | number: '1.2-2' }}</td>
                      <td class="fx-num">{{ valuation.ineffective_portion | number: '1.2-2' }}</td>
                      <td class="fx-num">
                        {{ valuation.offset_ratio ?? '—' }}
                        @if (valuation.within_corridor !== null) {
                          <nz-tag [nzColor]="valuation.within_corridor ? 'green' : 'orange'">
                            {{
                              (valuation.within_corridor
                                ? 'FXH.CONTRACTS.IN_CORRIDOR'
                                : 'FXH.CONTRACTS.OUT_OF_CORRIDOR'
                              ) | translate
                            }}
                          </nz-tag>
                        }
                      </td>
                      <td>
                        {{ 'FXH.ENUM.HIERARCHY_LEVEL.' + valuation.hierarchy_level | translate }}
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>

            <nz-tab [nzTitle]="'FXH.CONTRACTS.TAB_ALLOCATIONS' | translate">
              @if (canWrite && live(contract)) {
                <nz-card
                  nzSize="small"
                  class="fx-section"
                  [nzTitle]="'FXH.CONTRACTS.ALLOCATE' | translate"
                >
                  <div class="fx-form-grid">
                    <div>
                      <label for="fx-f-contracts-17">{{
                        'FXH.CONTRACTS.ITEM_TYPE' | translate
                      }}</label>
                      <nz-select id="fx-f-contracts-17" [(ngModel)]="allocation.item_type">
                        @for (value of enums.COMMERCIAL_ITEM; track value) {
                          <nz-option
                            [nzValue]="value"
                            [nzLabel]="'FXH.ENUM.COMMERCIAL_ITEM.' + value | translate"
                          />
                        }
                      </nz-select>
                    </div>
                    <div>
                      <label for="fx-f-contracts-18">{{
                        'FXH.CONTRACTS.ITEM_ID' | translate
                      }}</label>
                      <input
                        id="fx-f-contracts-18"
                        nz-input
                        [(ngModel)]="allocation.item_id"
                        data-testid="fx-alloc-item"
                      />
                    </div>
                    <div>
                      <label for="fx-f-contracts-19">{{
                        'FXH.CONTRACTS.ALLOCATED_AMOUNT' | translate
                      }}</label>
                      <input
                        id="fx-f-contracts-19"
                        nz-input
                        inputmode="decimal"
                        [(ngModel)]="allocation.allocated_amount"
                        data-testid="fx-alloc-amount"
                      />
                    </div>
                  </div>
                  <button
                    nz-button
                    nzType="primary"
                    [nzLoading]="store.isBusy()('allocate')"
                    data-testid="fx-alloc-save"
                    (click)="allocate(contract)"
                  >
                    {{ 'FXH.CONTRACTS.ALLOCATE' | translate }}
                  </button>
                </nz-card>
              }
              <nz-table
                nzSize="small"
                [nzData]="store.allocations()"
                [nzShowPagination]="false"
                data-testid="fx-allocations"
              >
                <thead>
                  <tr>
                    <th>{{ 'FXH.CONTRACTS.ITEM_TYPE' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.ITEM_REFERENCE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.ALLOCATED_AMOUNT' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.LOCKED_RATE' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.STATUS' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.HEDGED_VALUE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.UNHEDGED_VALUE' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.REALIZED' | translate }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of store.allocations(); track row.id) {
                    <tr>
                      <td>{{ 'FXH.ENUM.COMMERCIAL_ITEM.' + row.item_type | translate }}</td>
                      <td>{{ row.item_reference ?? row.item_id }}</td>
                      <td class="fx-num">
                        {{ row.allocated_amount | number: '1.2-2' }} {{ row.item_currency }}
                      </td>
                      <td class="fx-num">{{ row.locked_rate }}</td>
                      <td>{{ 'FXH.ENUM.ALLOCATION_STATUS.' + row.status | translate }}</td>
                      <td class="fx-num">{{ row.hedged_value_reporting ?? '—' }}</td>
                      <td class="fx-num">{{ row.unhedged_value_reporting ?? '—' }}</td>
                      <td class="fx-num" [class.fx-negative]="negative(row.realized_result ?? '0')">
                        {{ row.realized_result ?? '—' }}
                      </td>
                      <td>
                        @if (canWrite && row.status === 'open') {
                          <button
                            nz-button
                            nzSize="small"
                            [attr.data-testid]="'fx-alloc-settle-' + row.id"
                            (click)="settle(contract, row.id)"
                          >
                            {{ 'FXH.CONTRACTS.SETTLE' | translate }}
                          </button>
                          <button
                            nz-button
                            nzSize="small"
                            nzDanger
                            (click)="cancelAllocation(contract, row.id)"
                          >
                            {{ 'FXH.COMMON.CANCEL' | translate }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
              @if (canWrite && live(contract)) {
                <div class="fx-toolbar fx-section">
                  <input nz-input type="date" style="width: 170px" [(ngModel)]="settleDate" />
                  <input
                    nz-input
                    style="width: 190px"
                    inputmode="decimal"
                    [placeholder]="'FXH.CONTRACTS.SPOT_OVERRIDE' | translate"
                    [(ngModel)]="settleSpot"
                  />
                  <label
                    nz-checkbox
                    for="fx-settle-post"
                    nzId="fx-settle-post"
                    [(ngModel)]="settlePost"
                    >{{ 'FXH.CONTRACTS.POST_TO_LEDGER' | translate }}</label
                  >
                  <button
                    nz-button
                    [nzLoading]="store.isBusy()('settle')"
                    data-testid="fx-settle-direct"
                    (click)="settle(contract, null)"
                  >
                    {{ 'FXH.CONTRACTS.SETTLE_MATURITY' | translate }}
                  </button>
                </div>
              }
              @if (settleResult(); as result) {
                <nz-card
                  nzSize="small"
                  [nzTitle]="'FXH.CONTRACTS.SETTLEMENT_RESULT' | translate"
                  data-testid="fx-settle-result"
                >
                  <nz-descriptions nzSize="small" [nzColumn]="2">
                    <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.LOCKED_RATE' | translate">{{
                      result['locked_rate']
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.SETTLEMENT_SPOT' | translate">{{
                      result['settlement_spot_rate']
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.HEDGED_VALUE' | translate">{{
                      result['hedged_value_reporting']
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.UNHEDGED_VALUE' | translate">{{
                      result['unhedged_value_reporting']
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'FXH.CONTRACTS.REALIZED' | translate">
                      {{ result['realized_result_reporting'] }}
                    </nz-descriptions-item>
                  </nz-descriptions>
                </nz-card>
              }
            </nz-tab>

            <nz-tab [nzTitle]="'FXH.CONTRACTS.TAB_ENTRIES' | translate">
              <nz-table
                nzSize="small"
                [nzData]="store.entries()"
                [nzShowPagination]="false"
                data-testid="fx-entries"
              >
                <thead>
                  <tr>
                    <th>{{ 'FXH.CONTRACTS.ENTRY_DATE' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.ENTRY_EVENT' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.STANDARD' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.ENTRY_LINES' | translate }}</th>
                    <th class="fx-num">{{ 'FXH.CONTRACTS.ENTRY_TOTAL' | translate }}</th>
                    <th>{{ 'FXH.CONTRACTS.STATUS' | translate }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (entry of store.entries(); track entry.id) {
                    <tr>
                      <td>{{ entry.entry_date }}</td>
                      <td>{{ 'FXH.ENUM.ENTRY_EVENT.' + entry.event_type | translate }}</td>
                      <td>{{ entry.standard }}</td>
                      <td>
                        @for (line of entry.lines; track $index) {
                          <div>
                            {{ 'FXH.ENUM.ACCOUNT_ROLE.' + line.role | translate }}:
                            {{ line.debit | number: '1.2-2' }} / {{ line.credit | number: '1.2-2' }}
                          </div>
                        }
                      </td>
                      <td class="fx-num">{{ entry.total_amount | number: '1.2-2' }}</td>
                      <td>{{ 'FXH.ENUM.ENTRY_STATUS.' + entry.status | translate }}</td>
                      <td>
                        @if (canWrite && entry.status === 'proposed') {
                          <button
                            nz-button
                            nzSize="small"
                            [nzLoading]="store.isBusy()('postEntry')"
                            [attr.data-testid]="'fx-entry-post-' + entry.id"
                            (click)="postEntry(contract, entry.id)"
                          >
                            {{ 'FXH.CONTRACTS.POST_ENTRY' | translate }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>
          </nz-tabs>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class FxContractsComponent implements OnInit {
  protected readonly store = inject(FxTreasuryStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(FX_MODULE);
  protected readonly enums = FX_ENUMS;

  protected readonly formOpen = signal(false);
  protected readonly detailOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly settleResult = signal<Record<string, string> | null>(null);
  protected readonly hasContracts = computed(() => this.store.contracts().length > 0);

  protected form: ContractForm = emptyForm();
  protected allocation = { item_type: 'supplier_invoice', item_id: '', allocated_amount: '' };
  protected mtmDate = today();
  protected mtmPost = false;
  protected settleDate = today();
  protected settleSpot = '';
  protected settlePost = false;

  ngOnInit(): void {
    void this.store.loadContracts();
  }

  protected live(contract: FxContract): boolean {
    return isLiveContract(contract.status);
  }

  protected negative(value: string): boolean {
    return isNegative(value);
  }

  protected openForm(contract: FxContract | null): void {
    this.editingId.set(contract?.id ?? null);
    this.form = contract
      ? {
          contract_code: contract.contract_code,
          bank_counterparty_name: contract.bank_counterparty_name ?? '',
          instrument_type: contract.instrument_type,
          hedge_purpose: contract.hedge_purpose,
          buy_currency: contract.buy_currency,
          sell_currency: contract.sell_currency,
          notional_amount: contract.notional_amount,
          forward_strike_rate: contract.forward_strike_rate,
          spot_rate_at_inception: contract.spot_rate_at_inception ?? '',
          swap_points: contract.swap_points,
          option_cap_rate: contract.option_cap_rate ?? '',
          option_floor_rate: contract.option_floor_rate ?? '',
          trade_date: contract.trade_date,
          value_date: contract.value_date,
          maturity_date: contract.maturity_date,
          hedged_item_description: contract.hedged_item_description ?? '',
          hedge_documentation: contract.hedge_documentation ?? '',
        }
      : emptyForm();
    this.formOpen.set(true);
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveContract(
      toPayload(this.form),
      this.editingId() ?? undefined,
    );
    this.report(outcome.ok, outcome.error, 'FXH.MSG.CONTRACT_SAVED');
    if (outcome.ok) {
      this.formOpen.set(false);
    }
  }

  protected async openDetail(contract: FxContract): Promise<void> {
    this.settleResult.set(null);
    this.detailOpen.set(true);
    await this.store.selectContract(contract.id);
  }

  protected closeDetail(): void {
    this.detailOpen.set(false);
    void this.store.selectContract(null);
  }

  protected async action(
    contract: FxContract,
    action: 'activate' | 'cancel' | 'expire',
  ): Promise<void> {
    const outcome = await this.store.contractAction(contract.id, action);
    this.report(outcome.ok, outcome.error, `FXH.MSG.CONTRACT_${action.toUpperCase()}`);
  }

  protected async runMtm(contract: FxContract): Promise<void> {
    const outcome = await this.store.computeMtm(contract.id, this.mtmDate || null, this.mtmPost);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.MTM_DONE');
  }

  protected async allocate(contract: FxContract): Promise<void> {
    const outcome = await this.store.allocate(contract.id, {
      item_type: this.allocation.item_type,
      item_id: this.allocation.item_id.trim(),
      allocated_amount: this.allocation.allocated_amount.trim(),
    });
    this.report(outcome.ok, outcome.error, 'FXH.MSG.ALLOCATED');
    if (outcome.ok) {
      this.allocation = { ...this.allocation, item_id: '', allocated_amount: '' };
    }
  }

  protected async cancelAllocation(contract: FxContract, allocationId: string): Promise<void> {
    const outcome = await this.store.cancelAllocation(contract.id, allocationId);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.ALLOCATION_CANCELLED');
  }

  protected async settle(contract: FxContract, allocationId: string | null): Promise<void> {
    const outcome = await this.store.settle(contract.id, {
      settlement_date: this.settleDate,
      allocation_id: allocationId,
      spot_rate: nullable(this.settleSpot),
      post_to_ledger: this.settlePost,
    });
    this.report(outcome.ok, outcome.error, 'FXH.MSG.SETTLED');
    if (outcome.ok && outcome.data) {
      this.settleResult.set(outcome.data.result);
    }
  }

  protected async postEntry(contract: FxContract, entryId: string): Promise<void> {
    const outcome = await this.store.postEntry(contract.id, entryId);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.ENTRY_POSTED');
  }

  private report(ok: boolean, error: string | null, successKey: string): void {
    if (ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(error ?? 'FXH.ERR.generic'));
    }
  }
}
