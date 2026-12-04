import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FxCashPoolPayload,
  FxDayCount,
  FxPoolingType,
  FxSafeHarbourVerdict,
  FxTreeParticipant,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { FxTreasuryStore } from './fx-treasury.store';
import {
  CHF_WITHHOLDING_RATE,
  FX_ENUMS,
  FX_MODULE,
  isNegative,
  nullable,
  quarterOf,
  safeHarbourColor,
  today,
} from './fx-treasury.util';

interface PoolForm {
  pool_name: string;
  group_holding_company_id: string;
  currency: string;
  header_master_account_id: string;
  pooling_type: FxPoolingType;
  target_balance_amount: string;
  day_count_convention: FxDayCount;
  safe_harbour_enforcement: 'warn' | 'block';
  lending_reference: string;
  lending_percent: string;
  lending_spread: number;
  borrowing_reference: string;
  borrowing_percent: string;
  borrowing_spread: number;
}

const emptyPool = (): PoolForm => ({
  pool_name: '',
  group_holding_company_id: '',
  currency: 'CHF',
  header_master_account_id: '',
  pooling_type: 'physical_zero_balancing',
  target_balance_amount: '',
  day_count_convention: 'act_360',
  safe_harbour_enforcement: 'warn',
  lending_reference: 'SARON',
  lending_percent: '0',
  lending_spread: 100,
  borrowing_reference: 'SARON',
  borrowing_percent: '0',
  borrowing_spread: 150,
});

function toPoolPayload(form: PoolForm): FxCashPoolPayload {
  return {
    pool_name: form.pool_name.trim(),
    group_holding_company_id: form.group_holding_company_id.trim(),
    currency: form.currency.trim().toUpperCase(),
    header_master_account_id: form.header_master_account_id.trim(),
    pooling_type: form.pooling_type,
    target_balance_amount:
      form.pooling_type === 'target_balancing' ? nullable(form.target_balance_amount) : null,
    day_count_convention: form.day_count_convention,
    safe_harbour_enforcement: form.safe_harbour_enforcement,
    intercompany_lending_rate_rule: {
      reference_rate: form.lending_reference.trim(),
      reference_rate_percent: form.lending_percent.trim(),
      spread_bps: Number(form.lending_spread),
    },
    intercompany_borrowing_rate_rule: {
      reference_rate: form.borrowing_reference.trim(),
      reference_rate_percent: form.borrowing_percent.trim(),
      spread_bps: Number(form.borrowing_spread),
    },
  };
}

/** Group cash pooling: pool structure and hierarchy tree, daily sweep, Hamburg scalar statement and quarterly interest liquidation. */
@Component({
  selector: 'app-fx-cash-pools',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <div class="fx-toolbar">
      <nz-select
        style="min-width: 280px"
        [nzPlaceHolder]="'FXH.POOL.SELECT' | translate"
        [ngModel]="store.selectedPoolId()"
        (ngModelChange)="select($event)"
        data-testid="fx-pool-select"
      >
        @for (pool of store.pools(); track pool.id) {
          <nz-option [nzValue]="pool.id" [nzLabel]="pool.pool_code + ' · ' + pool.pool_name" />
        }
      </nz-select>
      <span class="fx-spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" data-testid="fx-pool-new" (click)="poolOpen.set(true)">
          {{ 'FXH.POOL.NEW' | translate }}
        </button>
      }
    </div>

    @if (store.tree(); as tree) {
      <nz-card class="fx-section" [nzTitle]="tree.pool.pool_name" data-testid="fx-pool-tree">
        <div class="fx-toolbar">
          <nz-tag>{{ 'FXH.ENUM.POOL_STATUS.' + tree.pool.status | translate }}</nz-tag>
          <nz-tag nzColor="blue" data-testid="fx-pool-mode">
            {{ 'FXH.ENUM.POOLING_TYPE.' + tree.pool.pooling_type | translate }}
          </nz-tag>
          <span>{{ 'FXH.POOL.LENDING_RATE' | translate }}: {{ tree.pool.lending_rate }}%</span>
          <span>{{ 'FXH.POOL.BORROWING_RATE' | translate }}: {{ tree.pool.borrowing_rate }}%</span>
          <span class="fx-spacer"></span>
          @if (canWrite) {
            @if (tree.pool.status === 'draft' || tree.pool.status === 'suspended') {
              <button
                nz-button
                nzType="primary"
                data-testid="fx-pool-activate"
                (click)="poolAction('activate')"
              >
                {{ 'FXH.POOL.ACTIVATE' | translate }}
              </button>
            }
            @if (tree.pool.status === 'active') {
              <button nz-button (click)="poolAction('suspend')">
                {{ 'FXH.POOL.SUSPEND' | translate }}
              </button>
            }
            @if (tree.pool.status !== 'closed') {
              <button
                nz-button
                nzDanger
                nz-popconfirm
                [nzPopconfirmTitle]="'FXH.POOL.CLOSE_CONFIRM' | translate"
                (nzOnConfirm)="poolAction('close')"
              >
                {{ 'FXH.POOL.CLOSE' | translate }}
              </button>
            }
            <button nz-button (click)="participantOpen.set(true)" data-testid="fx-participant-new">
              {{ 'FXH.POOL.ADD_PARTICIPANT' | translate }}
            </button>
          }
        </div>

        @if (tree.totals.safe_harbour_breaches > 0) {
          <nz-alert
            class="fx-section"
            nzType="error"
            nzShowIcon
            [nzMessage]="
              'FXH.POOL.BREACH_BANNER'
                | translate: { count: tree.totals.safe_harbour_breaches, rate: whtRate }
            "
            data-testid="fx-breach-banner"
          />
        }

        <div class="fx-tree">
          <nz-card class="fx-node" nzSize="small" [nzTitle]="'FXH.POOL.MASTER' | translate">
            <strong>{{ tree.root.company_name }}</strong>
            @if (tree.root.jurisdiction) {
              <nz-tag>{{ tree.root.jurisdiction }}</nz-tag>
            }
            <div>{{ tree.root.iban }}</div>
            <div class="fx-num">
              {{ tree.root.balance | number: '1.2-2' }} {{ tree.pool.currency }}
            </div>
          </nz-card>
          <div class="fx-tree-children">
            @for (node of tree.root.children; track node.participant_id) {
              <nz-card
                class="fx-node"
                nzSize="small"
                [attr.data-testid]="'fx-node-' + node.participant_id"
              >
                <strong>{{ node.company_name }}</strong>
                <nz-tag>{{ node.jurisdiction }}</nz-tag>
                @if (!node.is_active) {
                  <nz-tag>{{ 'FXH.POOL.INACTIVE' | translate }}</nz-tag>
                }
                <div>{{ node.iban }}</div>
                <div class="fx-num" [class.fx-negative]="negative(node.balance)">
                  {{ 'FXH.POOL.BALANCE' | translate }}: {{ node.balance | number: '1.2-2' }}
                </div>
                <div class="fx-num">
                  {{ 'FXH.POOL.IC_BALANCE' | translate }}:
                  {{ node.intercompany_balance | number: '1.2-2' }}
                </div>
                <nz-tag [nzColor]="badgeColor(node)" data-testid="fx-badge">
                  {{ 'FXH.ENUM.SAFE_HARBOUR_STATUS.' + node.safe_harbour.status | translate }}
                </nz-tag>
                @for (
                  verdict of verdicts(node);
                  track verdict.message_code + verdict.applied_rate
                ) {
                  @if (verdict.status === 'breach') {
                    <nz-alert
                      nzType="error"
                      nzSize="small"
                      [nzMessage]="'FXH.ENUM.COMPLIANCE_CODE.' + verdict.message_code | translate"
                      [nzDescription]="
                        'FXH.POOL.BREACH_DETAIL'
                          | translate
                            : {
                                applied: verdict.applied_rate,
                                reference: verdict.reference_rate ?? '',
                                delta: verdict.delta ?? '',
                                tax: verdict.withholding_tax_amount,
                                rate: verdict.withholding_tax_rate,
                              }
                      "
                    />
                  }
                }
                @if (canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    (click)="removeParticipant(node.participant_id)"
                  >
                    {{ 'FXH.COMMON.REMOVE' | translate }}
                  </button>
                }
              </nz-card>
            }
          </div>
        </div>
      </nz-card>

      <nz-card class="fx-section" [nzTitle]="'FXH.POOL.SWEEP' | translate" data-testid="fx-sweep">
        <div class="fx-toolbar">
          <input
            nz-input
            type="date"
            style="width: 170px"
            [(ngModel)]="sweepDate"
            data-testid="fx-sweep-date"
          />
          <button
            nz-button
            [nzLoading]="store.isBusy()('sweep')"
            data-testid="fx-sweep-simulate"
            (click)="sweep(true)"
          >
            {{ 'FXH.POOL.SIMULATE' | translate }}
          </button>
          @if (canWrite) {
            <button
              nz-button
              nzType="primary"
              [nzLoading]="store.isBusy()('sweep')"
              data-testid="fx-sweep-execute"
              (click)="sweep(false)"
            >
              {{ 'FXH.POOL.EXECUTE' | translate }}
            </button>
          }
        </div>
        @if (store.sweepResult(); as result) {
          <nz-tag [nzColor]="result.simulated ? 'blue' : 'green'">
            {{ (result.simulated ? 'FXH.POOL.SIMULATED' : 'FXH.POOL.EXECUTED') | translate }}
          </nz-tag>
          <nz-table
            nzSize="small"
            [nzData]="result.transfers"
            [nzShowPagination]="false"
            data-testid="fx-sweep-result"
          >
            <thead>
              <tr>
                <th>{{ 'FXH.POOL.ACCOUNT' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.BALANCE_BEFORE' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.TRANSFER' | translate }}</th>
                <th>{{ 'FXH.POOL.DIRECTION' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.IC_BALANCE' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.RATE' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.DAILY_INTEREST' | translate }}</th>
                <th>{{ 'FXH.POOL.SAFE_HARBOUR' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of result.transfers; track row.participant_id) {
                <tr>
                  <td>{{ row.account_iban }}</td>
                  <td class="fx-num">{{ row.balance_before | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.transfer_amount | number: '1.2-2' }}</td>
                  <td>{{ 'FXH.ENUM.SWEEP_DIRECTION.' + row.direction | translate }}</td>
                  <td class="fx-num">{{ row.intercompany_balance_after | number: '1.2-2' }}</td>
                  <td class="fx-num">{{ row.applied_rate ?? '—' }}</td>
                  <td class="fx-num">{{ row.daily_interest | number: '1.2-2' }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(row.safe_harbour_status)">
                      {{ 'FXH.ENUM.SAFE_HARBOUR_STATUS.' + row.safe_harbour_status | translate }}
                    </nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p>
            {{ 'FXH.POOL.NET_TO_MASTER' | translate }}:
            {{ result.totals.net_to_master | number: '1.2-2' }} ·
            {{ 'FXH.POOL.MASTER_AFTER' | translate }}:
            {{ result.totals.master_balance_after | number: '1.2-2' }}
          </p>
        }
        <h4>{{ 'FXH.POOL.SWEEP_JOURNAL' | translate }}</h4>
        <nz-table nzSize="small" [nzData]="store.sweeps()" data-testid="fx-sweep-journal">
          <thead>
            <tr>
              <th>{{ 'FXH.POOL.DATE' | translate }}</th>
              <th>{{ 'FXH.POOL.DIRECTION' | translate }}</th>
              <th class="fx-num">{{ 'FXH.POOL.TRANSFER' | translate }}</th>
              <th class="fx-num">{{ 'FXH.POOL.BALANCE_AFTER' | translate }}</th>
              <th>{{ 'FXH.POOL.SAFE_HARBOUR' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of store.sweeps(); track row.id) {
              <tr>
                <td>{{ row.sweep_date }}</td>
                <td>{{ 'FXH.ENUM.SWEEP_DIRECTION.' + row.direction | translate }}</td>
                <td class="fx-num">{{ row.transfer_amount | number: '1.2-2' }}</td>
                <td class="fx-num">{{ row.balance_after | number: '1.2-2' }}</td>
                <td>{{ 'FXH.ENUM.SAFE_HARBOUR_STATUS.' + row.safe_harbour_status | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-card class="fx-section" [nzTitle]="'FXH.POOL.SCALAR' | translate" data-testid="fx-scalar">
        <div class="fx-toolbar">
          <input nz-input type="date" style="width: 170px" [(ngModel)]="statementFrom" />
          <input nz-input type="date" style="width: 170px" [(ngModel)]="statementTo" />
          <button
            nz-button
            [nzLoading]="store.isBusy()('statements')"
            data-testid="fx-scalar-load"
            (click)="loadStatements()"
          >
            {{ 'FXH.POOL.LOAD_STATEMENT' | translate }}
          </button>
        </div>
        @for (statement of store.statements(); track statement.participant_id) {
          <nz-card
            nzSize="small"
            class="fx-section"
            [nzTitle]="participantName(statement.participant_id)"
          >
            <nz-table nzSize="small" [nzData]="statement.intervals" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'FXH.POOL.FROM' | translate }}</th>
                  <th>{{ 'FXH.POOL.TO' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.POOL.DAYS' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.POOL.BALANCE' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.POOL.NUMBERS' | translate }}</th>
                  <th>{{ 'FXH.POOL.SIDE' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (interval of statement.intervals; track interval.from) {
                  <tr>
                    <td>{{ interval.from }}</td>
                    <td>{{ interval.to }}</td>
                    <td class="fx-num">{{ interval.days }}</td>
                    <td class="fx-num">{{ interval.balance | number: '1.2-2' }}</td>
                    <td class="fx-num">{{ interval.numbers }}</td>
                    <td>{{ 'FXH.ENUM.SCALAR_SIDE.' + interval.side | translate }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <p data-testid="fx-scalar-totals">
              {{ 'FXH.POOL.CREDITOR_NUMBERS' | translate }}: {{ statement.creditor_numbers }} ·
              {{ 'FXH.POOL.DEBTOR_NUMBERS' | translate }}: {{ statement.debtor_numbers }} ·
              {{ 'FXH.POOL.CREDIT_INTEREST' | translate }}:
              {{ statement.credit_interest | number: '1.2-2' }} ·
              {{ 'FXH.POOL.DEBIT_INTEREST' | translate }}:
              {{ statement.debit_interest | number: '1.2-2' }} ·
              {{ 'FXH.POOL.NET_INTEREST' | translate }}:
              {{ statement.net_interest | number: '1.2-2' }}
            </p>
          </nz-card>
        }
      </nz-card>

      <nz-card
        class="fx-section"
        [nzTitle]="'FXH.POOL.LIQUIDATION' | translate"
        data-testid="fx-liquidation"
      >
        <div class="fx-toolbar">
          <input nz-input type="number" style="width: 110px" [(ngModel)]="liquidationYear" />
          <nz-select style="width: 110px" [(ngModel)]="liquidationQuarter">
            @for (quarter of quarters; track quarter) {
              <nz-option [nzValue]="quarter" [nzLabel]="'Q' + quarter" />
            }
          </nz-select>
          <button
            nz-button
            [nzLoading]="store.isBusy()('liquidation')"
            data-testid="fx-liq-simulate"
            (click)="liquidate(true)"
          >
            {{ 'FXH.POOL.SIMULATE' | translate }}
          </button>
          @if (canWrite) {
            <button
              nz-button
              nzType="primary"
              nz-popconfirm
              [nzPopconfirmTitle]="'FXH.POOL.POST_CONFIRM' | translate"
              (nzOnConfirm)="liquidate(false)"
              data-testid="fx-liq-post"
            >
              {{ 'FXH.POOL.POST' | translate }}
            </button>
          }
        </div>
        @if (store.liquidation(); as liquidation) {
          <nz-tag [nzColor]="liquidation.simulated ? 'blue' : 'green'">
            {{ (liquidation.simulated ? 'FXH.POOL.SIMULATED' : 'FXH.POOL.POSTED') | translate }}
          </nz-tag>
          <nz-table
            nzSize="small"
            [nzData]="liquidation.lines"
            [nzShowPagination]="false"
            data-testid="fx-liq-result"
          >
            <thead>
              <tr>
                <th>{{ 'FXH.POOL.NOTE' | translate }}</th>
                <th>{{ 'FXH.POOL.PARTICIPANT' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.CREDITOR_NUMBERS' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.DEBTOR_NUMBERS' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.NET_INTEREST' | translate }}</th>
                <th class="fx-num">{{ 'FXH.POOL.WITHHOLDING' | translate }}</th>
                <th>{{ 'FXH.POOL.SAFE_HARBOUR' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of liquidation.lines; track line.note_number) {
                <tr>
                  <td>
                    {{ line.note_number }}
                    <nz-tag>{{ 'FXH.ENUM.NOTE_TYPE.' + line.note_type | translate }}</nz-tag>
                  </td>
                  <td>{{ participantName(line.participant_id) }}</td>
                  <td class="fx-num">{{ line.creditor_numbers }}</td>
                  <td class="fx-num">{{ line.debtor_numbers }}</td>
                  <td class="fx-num">{{ line.net_interest | number: '1.2-2' }}</td>
                  <td class="fx-num">
                    {{ line.withholding_tax.amount | number: '1.2-2' }}
                    <small>{{
                      'FXH.ENUM.COMPLIANCE_CODE.' + line.withholding_tax.basis_code | translate
                    }}</small>
                  </td>
                  <td>
                    <nz-tag [nzColor]="statusColor(line.safe_harbour_status)">
                      {{ 'FXH.ENUM.SAFE_HARBOUR_STATUS.' + line.safe_harbour_status | translate }}
                    </nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p>
            {{ 'FXH.POOL.CREDIT_INTEREST' | translate }}:
            {{ liquidation.totals.credit_interest | number: '1.2-2' }} ·
            {{ 'FXH.POOL.DEBIT_INTEREST' | translate }}:
            {{ liquidation.totals.debit_interest | number: '1.2-2' }}
          </p>
        }
      </nz-card>
    } @else {
      <nz-card>{{ 'FXH.POOL.EMPTY' | translate }}</nz-card>
    }

    <nz-modal
      [nzVisible]="poolOpen()"
      [nzTitle]="'FXH.POOL.NEW' | translate"
      [nzWidth]="720"
      [nzOkLoading]="store.isBusy()('savePool')"
      [nzOkText]="'FXH.COMMON.SAVE' | translate"
      [nzCancelText]="'FXH.COMMON.CANCEL' | translate"
      (nzOnOk)="createPool()"
      (nzOnCancel)="poolOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="fx-form-grid" data-testid="fx-pool-form">
          <div>
            <label for="fx-f-cash-pools-1">{{ 'FXH.POOL.NAME' | translate }}</label>
            <input
              id="fx-f-cash-pools-1"
              nz-input
              [(ngModel)]="poolForm.pool_name"
              data-testid="fx-pool-name"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-2">{{ 'FXH.POOL.CURRENCY' | translate }}</label>
            <input id="fx-f-cash-pools-2" nz-input maxlength="3" [(ngModel)]="poolForm.currency" />
          </div>
          <div>
            <label for="fx-f-cash-pools-3">{{ 'FXH.POOL.HOLDING_COMPANY' | translate }}</label>
            <input
              id="fx-f-cash-pools-3"
              nz-input
              [(ngModel)]="poolForm.group_holding_company_id"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-4">{{ 'FXH.POOL.MASTER_ACCOUNT' | translate }}</label>
            <input
              id="fx-f-cash-pools-4"
              nz-input
              [(ngModel)]="poolForm.header_master_account_id"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-5">{{ 'FXH.POOL.POOLING_TYPE' | translate }}</label>
            <nz-select id="fx-f-cash-pools-5" [(ngModel)]="poolForm.pooling_type">
              @for (value of enums.POOLING_TYPE; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.POOLING_TYPE.' + value | translate"
                />
              }
            </nz-select>
          </div>
          @if (poolForm.pooling_type === 'target_balancing') {
            <div>
              <label for="fx-f-cash-pools-6">{{ 'FXH.POOL.TARGET_BALANCE' | translate }}</label>
              <input
                id="fx-f-cash-pools-6"
                nz-input
                inputmode="decimal"
                [(ngModel)]="poolForm.target_balance_amount"
              />
            </div>
          }
          <div>
            <label for="fx-f-cash-pools-7">{{ 'FXH.POOL.DAY_COUNT' | translate }}</label>
            <nz-select id="fx-f-cash-pools-7" [(ngModel)]="poolForm.day_count_convention">
              @for (value of enums.DAY_COUNT; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.DAY_COUNT.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-cash-pools-8">{{ 'FXH.POOL.ENFORCEMENT' | translate }}</label>
            <nz-select id="fx-f-cash-pools-8" [(ngModel)]="poolForm.safe_harbour_enforcement">
              @for (value of enums.SAFE_HARBOUR_ENFORCEMENT; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'FXH.ENUM.SAFE_HARBOUR_ENFORCEMENT.' + value | translate"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-cash-pools-9"
              >{{ 'FXH.POOL.LENDING_RATE' | translate }} ({{
                'FXH.POOL.REFERENCE' | translate
              }}
              %)</label
            >
            <input
              id="fx-f-cash-pools-9"
              nz-input
              inputmode="decimal"
              [(ngModel)]="poolForm.lending_percent"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-10"
              >{{ 'FXH.POOL.LENDING_RATE' | translate }} ({{
                'FXH.POOL.SPREAD_BPS' | translate
              }})</label
            >
            <input
              id="fx-f-cash-pools-10"
              nz-input
              type="number"
              [(ngModel)]="poolForm.lending_spread"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-11"
              >{{ 'FXH.POOL.BORROWING_RATE' | translate }} ({{
                'FXH.POOL.REFERENCE' | translate
              }}
              %)</label
            >
            <input
              id="fx-f-cash-pools-11"
              nz-input
              inputmode="decimal"
              [(ngModel)]="poolForm.borrowing_percent"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-12"
              >{{ 'FXH.POOL.BORROWING_RATE' | translate }} ({{
                'FXH.POOL.SPREAD_BPS' | translate
              }})</label
            >
            <input
              id="fx-f-cash-pools-12"
              nz-input
              type="number"
              [(ngModel)]="poolForm.borrowing_spread"
            />
          </div>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="participantOpen()"
      [nzTitle]="'FXH.POOL.ADD_PARTICIPANT' | translate"
      [nzOkLoading]="store.isBusy()('participant')"
      [nzOkText]="'FXH.COMMON.SAVE' | translate"
      [nzCancelText]="'FXH.COMMON.CANCEL' | translate"
      (nzOnOk)="addParticipant()"
      (nzOnCancel)="participantOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="fx-form-grid" data-testid="fx-participant-form">
          <div>
            <label for="fx-f-cash-pools-13">{{ 'FXH.POOL.COMPANY' | translate }}</label>
            <input id="fx-f-cash-pools-13" nz-input [(ngModel)]="participant.company" />
          </div>
          <div>
            <label for="fx-f-cash-pools-14">{{ 'FXH.POOL.ACCOUNT' | translate }}</label>
            <input id="fx-f-cash-pools-14" nz-input [(ngModel)]="participant.account" />
          </div>
          <div>
            <label for="fx-f-cash-pools-15">{{ 'FXH.POOL.IC_ACCOUNT' | translate }}</label>
            <input id="fx-f-cash-pools-15" nz-input [(ngModel)]="participant.icAccount" />
          </div>
          <div>
            <label for="fx-f-cash-pools-16">{{ 'FXH.POOL.JURISDICTION' | translate }}</label>
            <nz-select id="fx-f-cash-pools-16" [(ngModel)]="participant.jurisdiction" nzAllowClear>
              @for (value of enums.JURISDICTION; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value" />
              }
            </nz-select>
          </div>
          <div>
            <label for="fx-f-cash-pools-17">{{ 'FXH.POOL.FLOOR' | translate }}</label>
            <input
              id="fx-f-cash-pools-17"
              nz-input
              inputmode="decimal"
              [(ngModel)]="participant.floor"
            />
          </div>
          <div>
            <label for="fx-f-cash-pools-18">{{ 'FXH.POOL.CEILING' | translate }}</label>
            <input
              id="fx-f-cash-pools-18"
              nz-input
              inputmode="decimal"
              [(ngModel)]="participant.ceiling"
            />
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class FxCashPoolsComponent implements OnInit {
  protected readonly store = inject(FxTreasuryStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(FX_MODULE);
  protected readonly enums = FX_ENUMS;
  protected readonly quarters = [1, 2, 3, 4];
  protected readonly whtRate = CHF_WITHHOLDING_RATE;
  protected readonly statusColor = safeHarbourColor;

  protected readonly poolOpen = signal(false);
  protected readonly participantOpen = signal(false);
  protected readonly names = computed(() => {
    const map = new Map<string, string>();
    for (const node of this.store.tree()?.root.children ?? []) {
      map.set(node.participant_id, node.company_name ?? node.iban ?? node.participant_id);
    }

    return map;
  });

  protected poolForm: PoolForm = emptyPool();
  protected participant = {
    company: '',
    account: '',
    icAccount: '',
    jurisdiction: null as string | null,
    floor: '',
    ceiling: '',
  };
  protected sweepDate = today();
  protected statementFrom = `${new Date().getFullYear()}-01-01`;
  protected statementTo = today();
  protected liquidationYear = quarterOf(today()).year;
  protected liquidationQuarter = quarterOf(today()).quarter;

  ngOnInit(): void {
    void this.store.loadPools();
  }

  protected negative(value: string): boolean {
    return isNegative(value);
  }

  protected participantName(id: string): string {
    return this.names().get(id) ?? id;
  }

  protected badgeColor(node: FxTreeParticipant): string {
    return safeHarbourColor(node.safe_harbour.status);
  }

  protected verdicts(node: FxTreeParticipant): FxSafeHarbourVerdict[] {
    return [node.safe_harbour.lending, node.safe_harbour.borrowing].filter(
      (verdict): verdict is FxSafeHarbourVerdict => verdict !== null,
    );
  }

  protected select(id: string | null): void {
    void this.store.selectPool(id);
  }

  private get poolId(): string | null {
    return this.store.selectedPoolId();
  }

  protected async createPool(): Promise<void> {
    const outcome = await this.store.createPool(toPoolPayload(this.poolForm));
    this.report(outcome.ok, outcome.error, 'FXH.MSG.POOL_SAVED');
    if (outcome.ok && outcome.data) {
      this.poolOpen.set(false);
      this.poolForm = emptyPool();
      await this.store.selectPool(outcome.data.id);
    }
  }

  protected async poolAction(action: 'activate' | 'suspend' | 'close'): Promise<void> {
    const id = this.poolId;
    if (id === null) {
      return;
    }
    const outcome = await this.store.poolAction(id, action);
    this.report(outcome.ok, outcome.error, `FXH.MSG.POOL_${action.toUpperCase()}`);
  }

  protected async addParticipant(): Promise<void> {
    const id = this.poolId;
    if (id === null) {
      return;
    }
    const outcome = await this.store.addParticipant(id, {
      subsidiary_company_id: this.participant.company.trim(),
      subsidiary_bank_account_id: this.participant.account.trim(),
      intercompany_current_account_id: nullable(this.participant.icAccount),
      jurisdiction: this.participant.jurisdiction,
      target_floor: nullable(this.participant.floor),
      target_ceiling: nullable(this.participant.ceiling),
    });
    this.report(outcome.ok, outcome.error, 'FXH.MSG.PARTICIPANT_SAVED');
    if (outcome.ok) {
      this.participantOpen.set(false);
    }
  }

  protected async removeParticipant(participantId: string): Promise<void> {
    const id = this.poolId;
    if (id === null) {
      return;
    }
    const outcome = await this.store.removeParticipant(id, participantId);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.PARTICIPANT_REMOVED');
  }

  protected async sweep(simulate: boolean): Promise<void> {
    const id = this.poolId;
    if (id === null) {
      return;
    }
    const outcome = await this.store.runSweep(id, this.sweepDate, simulate);
    this.report(
      outcome.ok,
      outcome.error,
      simulate ? 'FXH.MSG.SWEEP_SIMULATED' : 'FXH.MSG.SWEEP_EXECUTED',
    );
  }

  protected async loadStatements(): Promise<void> {
    const id = this.poolId;
    if (id !== null) {
      await this.store.loadStatements(id, this.statementFrom, this.statementTo);
    }
  }

  protected async liquidate(simulate: boolean): Promise<void> {
    const id = this.poolId;
    if (id === null) {
      return;
    }
    const outcome = await this.store.runLiquidation(
      id,
      Number(this.liquidationYear),
      Number(this.liquidationQuarter),
      simulate,
    );
    this.report(
      outcome.ok,
      outcome.error,
      simulate ? 'FXH.MSG.LIQUIDATION_SIMULATED' : 'FXH.MSG.LIQUIDATION_POSTED',
    );
  }

  private report(ok: boolean, error: string | null, successKey: string): void {
    if (ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(error ?? 'FXH.ERR.generic'));
    }
  }
}
