import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, EMPTY, firstValueFrom, Subject, switchMap, tap } from 'rxjs';
import {
  MSP_LEDGER_KINDS,
  MSP_PRIORITIES,
  MspApiService,
  MspContract,
  MspContractPayload,
  MspDeduction,
  MspDeductionPreview,
  MspLedgerKind,
  MspPriority,
} from '@core';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { MspDeductionChainComponent } from './components/msp-deduction-chain.component';
import { MspHoursBarComponent } from './components/msp-hours-bar.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspContractDrawerComponent } from './msp-contract-drawer.component';
import { MspContractDetailStore } from './msp.stores';
import {
  attempt,
  contractStatusColor,
  contractStatusIcon,
  feedbackOf,
  localDateTime,
  MSP_PREVIEW_DEBOUNCE_MS,
  MspFeedback,
  MspOutcome,
  nextDay,
  signedHours,
  todayIso,
  toNumber,
} from './msp.util';

/** True for a ledger row that can still be reversed with a reason. */
export function canReverse(entry: Pick<MspDeduction, 'kind' | 'is_reversed'>): boolean {
  return !entry.is_reversed && entry.kind !== 'reversal' && entry.kind !== 'expiry';
}

/** Detail of a Monte Ore contract: consumption, ledger, adjustments, deduction simulator and renewal quote. */
@Component({
  selector: 'app-msp-contract-detail',
  imports: [
    AppMoneyPipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    MspContractDrawerComponent,
    MspDeductionChainComponent,
    MspHoursBarComponent,
    MspNoticeComponent,
    MspTagComponent,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [MspContractDetailStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="store.contract()?.name ?? ('PAGE_TITLE.MSP_CONTRACT' | translate)"
      [subtitle]="store.contract()?.contract_number ?? ''"
    ></app-page-header>

    <a routerLink="/msp/contracts" class="hint">
      <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
      {{ 'NAV.MSP_CONTRACTS' | translate }}
    </a>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>
    @if (renewedId(); as renewed) {
      <p data-test="renewed-link">
        <a [routerLink]="['/msp/contracts', renewed]">{{ 'MSP.UI.renew.open' | translate }}</a>
      </p>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.contract(); as contract) {
        <div class="toolbar section-title">
          <app-msp-tag
            enumName="contract_status"
            [value]="contract.status"
            [color]="statusColor(contract.status)"
            [icon]="statusIcon(contract.status)"
          ></app-msp-tag>
          <span>{{ contract.customer_name }}</span>
          <span class="spacer"></span>
          <button nz-button data-test="edit-contract" (click)="drawerOpen.set(true)">
            {{ 'MSP.UI.action.edit' | translate }}
          </button>
          @if (contract.status === 'draft') {
            <button nz-button nzType="primary" data-test="activate-contract" (click)="activate()">
              {{ 'MSP.UI.action.activate' | translate }}
            </button>
          }
          @if (
            contract.status === 'active' ||
            contract.status === 'depleted' ||
            contract.status === 'expired'
          ) {
            <button nz-button data-test="open-renew" (click)="openRenew(contract)">
              {{ 'MSP.UI.renew.action' | translate }}
            </button>
          }
          @if (contract.status === 'active' || contract.status === 'depleted') {
            <button nz-button data-test="open-top-up" (click)="openTopUp()">
              {{ 'MSP.UI.hours.topUp' | translate }}
            </button>
            <button nz-button data-test="open-adjustment" (click)="openAdjustment()">
              {{ 'MSP.UI.hours.adjustment' | translate }}
            </button>
            <button nz-button nzDanger data-test="open-cancel" (click)="cancelOpen.set(true)">
              {{ 'MSP.UI.action.cancelContract' | translate }}
            </button>
          }
        </div>

        <nz-card [nzTitle]="'MSP.UI.hours.consumption' | translate">
          <app-msp-hours-bar [contract]="contract"></app-msp-hours-bar>
          <nz-descriptions
            nzSize="small"
            class="section-title"
            [nzColumn]="{ xs: 1, sm: 2, lg: 3 }"
          >
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.purchased' | translate">{{
              contract.purchased_hours | number: '1.0-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.rollover' | translate">{{
              contract.rollover_hours | number: '1.0-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.consumed' | translate">{{
              contract.consumed_hours | number: '1.0-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.remaining' | translate">{{
              contract.balance_hours | number: '1.0-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.burnRate' | translate">{{
              contract.burn_rate_hours_30d | number: '1.0-2'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.hours.daysToDepletion' | translate">
              @if (contract.days_to_depletion !== null) {
                {{ contract.days_to_depletion }}
              } @else {
                –
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.contract.slaMatrix' | translate">{{
              contract.sla_policy_matrix_name ?? '–'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.column.period' | translate">
              {{ contract.starts_on | date: 'mediumDate' }}
              @if (contract.ends_on) {
                – {{ contract.ends_on | date: 'mediumDate' }}
              }
            </nz-descriptions-item>
          </nz-descriptions>
        </nz-card>

        <div class="two-column section-title">
          <nz-card [nzTitle]="'MSP.UI.simulator.title' | translate">
            <div class="form-grid">
              <label class="field" for="msp-sim-minutes">
                <span>{{ 'MSP.UI.simulator.minutes' | translate }}</span>
                <nz-input-number
                  nzId="msp-sim-minutes"
                  data-test="sim-minutes"
                  [nzMin]="0"
                  [nzStep]="5"
                  [ngModel]="simMinutes()"
                  (ngModelChange)="onSim({ minutes: $event })"
                ></nz-input-number>
              </label>
              <label class="field" for="msp-sim-at">
                <span>{{ 'MSP.UI.simulator.at' | translate }}</span>
                <input
                  nz-input
                  id="msp-sim-at"
                  type="datetime-local"
                  data-test="sim-at"
                  [ngModel]="simAt()"
                  (ngModelChange)="onSim({ at: $event })"
                />
              </label>
              <label class="field" for="msp-sim-priority">
                <span>{{ 'MSP.UI.simulator.priority' | translate }}</span>
                <nz-select
                  nzId="msp-sim-priority"
                  data-test="sim-priority"
                  [ngModel]="simPriority()"
                  (ngModelChange)="onSim({ priority: $event })"
                >
                  @for (priority of priorities; track priority) {
                    <nz-option
                      [nzValue]="priority"
                      [nzLabel]="'MSP.V.priority.' + priority | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            </div>
            @if (simError(); as key) {
              <p class="error" data-test="sim-error">{{ key | translate }}</p>
            }
            <app-msp-deduction-chain [preview]="preview()"></app-msp-deduction-chain>
          </nz-card>

          <nz-card [nzTitle]="'MSP.UI.renewal.title' | translate">
            @if (store.renewal(); as renewal) {
              <div data-test="renewal-preview">
                <p>
                  {{
                    'MSP.UI.renewal.pack'
                      | translate
                        : {
                            hours: renewal.pack_hours,
                            price: (renewal.unit_price | appMoney: renewal.currency),
                          }
                  }}
                </p>
                <nz-descriptions nzSize="small" [nzColumn]="1">
                  <nz-descriptions-item [nzTitle]="'MSP.UI.renewal.net' | translate">{{
                    renewal.net_amount | appMoney: renewal.currency
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'MSP.UI.renewal.tax' | translate">{{
                    renewal.tax_amount | appMoney: renewal.currency
                  }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'MSP.UI.renewal.gross' | translate">{{
                    renewal.gross_amount | appMoney: renewal.currency
                  }}</nz-descriptions-item>
                  <nz-descriptions-item
                    [nzTitle]="'MSP.UI.renewal.rolloverIfRenewed' | translate"
                    >{{ renewal.rollover_hours_if_renewed | number: '1.0-2' }}</nz-descriptions-item
                  >
                </nz-descriptions>
              </div>
            } @else {
              <p class="hint" data-test="renewal-missing">
                {{ 'MSP.UI.renewal.notConfigured' | translate }}
              </p>
            }
            <button
              nz-button
              nzType="primary"
              data-test="generate-renewal"
              [disabled]="store.renewal() === null"
              (click)="generateRenewal()"
            >
              {{ 'MSP.UI.renewal.generate' | translate }}
            </button>

            <h4 class="section-title">{{ 'MSP.UI.renewal.proposals' | translate }}</h4>
            @for (proposal of store.proposals(); track proposal.id) {
              <div class="balance-row" data-test="proposal-row">
                <div class="balance-head">
                  <app-msp-tag
                    enumName="proposal_status"
                    [value]="proposal.status"
                    [color]="proposal.status === 'accepted' ? 'green' : 'default'"
                  ></app-msp-tag>
                  <span>{{ proposal.created_at | date: 'short' }}</span>
                </div>
                <span class="hint">
                  {{
                    'MSP.UI.renewal.proposalLine'
                      | translate
                        : {
                            hours: proposal.pack_hours,
                            amount: (proposal.net_amount | appMoney: proposal.currency),
                            trigger: ('MSP.V.renewal_trigger.' + proposal.trigger | translate),
                          }
                  }}
                </span>
              </div>
            } @empty {
              <p class="hint">{{ 'MSP.UI.renewal.noProposals' | translate }}</p>
            }
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'MSP.UI.ledger.title' | translate }}</h3>
        <div class="toolbar">
          <label class="field" for="msp-ledger-kind">
            <span>{{ 'MSP.UI.ledger.kind' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-ledger-kind"
              data-test="ledger-kind"
              [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
              [ngModel]="ledgerKind()"
              (ngModelChange)="setKind($event ?? null)"
            >
              @for (kind of kinds; track kind) {
                <nz-option
                  [nzValue]="kind"
                  [nzLabel]="'MSP.V.ledger_kind.' + kind | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <nz-spin [nzSpinning]="store.ledgerLoading()">
          <nz-table
            #ledger
            nzSize="small"
            nzFrontPagination="false"
            [nzData]="store.ledger()"
            [nzTotal]="store.ledgerMeta()?.total ?? 0"
            [nzPageSize]="store.ledgerMeta()?.per_page ?? 25"
            [nzPageIndex]="store.ledgerMeta()?.current_page ?? 1"
            (nzPageIndexChange)="loadLedger($event)"
          >
            <thead>
              <tr>
                <th>{{ 'MSP.UI.ledger.kind' | translate }}</th>
                <th>{{ 'MSP.UI.ledger.workedAt' | translate }}</th>
                <th>{{ 'MSP.UI.column.ticket' | translate }}</th>
                <th class="right">{{ 'MSP.UI.ledger.rawMinutes' | translate }}</th>
                <th class="right">{{ 'MSP.UI.ledger.roundedMinutes' | translate }}</th>
                <th class="right">{{ 'MSP.UI.ledger.multiplier' | translate }}</th>
                <th class="right">{{ 'MSP.UI.ledger.hours' | translate }}</th>
                <th class="right">{{ 'MSP.UI.ledger.balanceAfter' | translate }}</th>
                <th>{{ 'MSP.UI.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of ledger.data; track entry.id) {
                <tr data-test="ledger-row" [class.reversed]="entry.is_reversed">
                  <td>
                    <app-msp-tag enumName="ledger_kind" [value]="entry.kind"></app-msp-tag>
                    @if (entry.is_reversed) {
                      <nz-tag nzColor="orange">{{ 'MSP.UI.ledger.isReversed' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ entry.worked_at ?? entry.created_at | date: 'short' }}</td>
                  <td>{{ entry.ticket_number ?? '–' }}</td>
                  <td class="right">{{ entry.raw_minutes ?? '–' }}</td>
                  <td class="right">{{ entry.rounded_minutes ?? '–' }}</td>
                  <td class="right">
                    @if (entry.multiplier !== null) {
                      ×{{ entry.multiplier | number: '1.0-2' }}
                    } @else {
                      –
                    }
                  </td>
                  <td class="right">{{ signed(entry) }}</td>
                  <td class="right">{{ entry.balance_after | number: '1.0-2' }}</td>
                  <td>
                    @if (isReversible(entry)) {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="reverse-entry"
                        [attr.aria-label]="'MSP.UI.ledger.reverse' | translate"
                        (click)="openReverse(entry)"
                      >
                        <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                @if (!store.ledgerLoading()) {
                  <tr>
                    <td colspan="9" class="hint" data-test="ledger-empty">
                      {{ 'MSP.UI.ledger.empty' | translate }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
        </nz-spin>

        <app-msp-contract-drawer
          [open]="drawerOpen()"
          [contract]="contract"
          [saving]="saving()"
          [feedback]="drawerFeedback()"
          (save)="saveContract($event)"
          (closed)="drawerOpen.set(false)"
        ></app-msp-contract-drawer>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="reverseTarget() !== null"
      [nzTitle]="'MSP.UI.ledger.reverseTitle' | translate"
      [nzOkText]="'MSP.UI.ledger.reverse' | translate"
      [nzCancelText]="'MSP.UI.action.cancel' | translate"
      [nzOkDisabled]="reason().trim() === ''"
      [nzOkLoading]="busy()"
      (nzOnOk)="confirmReverse()"
      (nzOnCancel)="reverseTarget.set(null)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as f) {
          <p class="error" data-test="modal-error">{{ f.text ?? (f.key | translate: f.params) }}</p>
        }
        <label class="field" for="msp-reverse-reason">
          <span>{{ 'MSP.UI.field.reason' | translate }} *</span>
          <textarea
            nz-input
            id="msp-reverse-reason"
            rows="3"
            data-test="reverse-reason"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="adjustmentOpen()"
      [nzTitle]="'MSP.UI.hours.adjustment' | translate"
      [nzOkText]="'MSP.UI.action.save' | translate"
      [nzCancelText]="'MSP.UI.action.cancel' | translate"
      [nzOkDisabled]="
        adjustmentHours() === null || adjustmentHours() === 0 || reason().trim() === ''
      "
      [nzOkLoading]="busy()"
      (nzOnOk)="confirmAdjustment()"
      (nzOnCancel)="adjustmentOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as f) {
          <p class="error" data-test="modal-error">{{ f.text ?? (f.key | translate: f.params) }}</p>
        }
        <div class="form-grid single">
          <label class="field" for="msp-adjust-direction">
            <span>{{ 'MSP.UI.hours.direction' | translate }}</span>
            <nz-select
              nzId="msp-adjust-direction"
              data-test="adjust-direction"
              [ngModel]="adjustmentDirection()"
              (ngModelChange)="adjustmentDirection.set($event)"
            >
              <nz-option nzValue="credit" [nzLabel]="'MSP.UI.hours.credit' | translate"></nz-option>
              <nz-option nzValue="debit" [nzLabel]="'MSP.UI.hours.debit' | translate"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="msp-adjust-hours">
            <span>{{ 'MSP.UI.hours.hours' | translate }} *</span>
            <nz-input-number
              nzId="msp-adjust-hours"
              data-test="adjust-hours"
              [nzMin]="0"
              [nzStep]="0.25"
              [nzPrecision]="2"
              [ngModel]="adjustmentHours()"
              (ngModelChange)="adjustmentHours.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-adjust-reason">
            <span>{{ 'MSP.UI.field.reason' | translate }} *</span>
            <textarea
              nz-input
              id="msp-adjust-reason"
              rows="3"
              data-test="adjust-reason"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="topUpOpen()"
      [nzTitle]="'MSP.UI.hours.topUp' | translate"
      [nzOkText]="'MSP.UI.action.save' | translate"
      [nzCancelText]="'MSP.UI.action.cancel' | translate"
      [nzOkDisabled]="topUpHours() === null || topUpHours() === 0"
      [nzOkLoading]="busy()"
      (nzOnOk)="confirmTopUp()"
      (nzOnCancel)="topUpOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as f) {
          <p class="error" data-test="modal-error">{{ f.text ?? (f.key | translate: f.params) }}</p>
        }
        <div class="form-grid single">
          <label class="field" for="msp-topup-hours">
            <span>{{ 'MSP.UI.hours.hours' | translate }} *</span>
            <nz-input-number
              nzId="msp-topup-hours"
              data-test="topup-hours"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="topUpHours()"
              (ngModelChange)="topUpHours.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-topup-reference">
            <span>{{ 'MSP.UI.hours.reference' | translate }}</span>
            <input
              nz-input
              id="msp-topup-reference"
              [ngModel]="topUpReference()"
              (ngModelChange)="topUpReference.set($event)"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="renewOpen()"
      [nzTitle]="'MSP.UI.renew.title' | translate"
      [nzOkText]="'MSP.UI.renew.action' | translate"
      [nzCancelText]="'MSP.UI.action.cancel' | translate"
      [nzOkDisabled]="!renewValid()"
      [nzOkLoading]="busy()"
      (nzOnOk)="confirmRenew()"
      (nzOnCancel)="renewOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as f) {
          <p class="error" data-test="modal-error">{{ f.text ?? (f.key | translate: f.params) }}</p>
        }
        <p class="hint">{{ 'MSP.UI.renew.hint' | translate }}</p>
        <div class="form-grid single">
          <label class="field" for="msp-renew-name">
            <span>{{ 'MSP.UI.contract.name' | translate }}</span>
            <input
              nz-input
              id="msp-renew-name"
              [ngModel]="renewName()"
              (ngModelChange)="renewName.set($event)"
            />
          </label>
          <label class="field" for="msp-renew-start">
            <span>{{ 'MSP.UI.contract.startsOn' | translate }} *</span>
            <input
              nz-input
              id="msp-renew-start"
              type="date"
              data-test="renew-start"
              [ngModel]="renewStart()"
              (ngModelChange)="renewStart.set($event)"
            />
          </label>
          <label class="field" for="msp-renew-end">
            <span>{{ 'MSP.UI.contract.endsOn' | translate }}</span>
            <input
              nz-input
              id="msp-renew-end"
              type="date"
              [ngModel]="renewEnd()"
              (ngModelChange)="renewEnd.set($event)"
            />
          </label>
          <label class="field" for="msp-renew-hours">
            <span>{{ 'MSP.UI.contract.purchasedHours' | translate }} *</span>
            <nz-input-number
              nzId="msp-renew-hours"
              data-test="renew-hours"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="renewHours()"
              (ngModelChange)="renewHours.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-renew-fee">
            <span>{{ 'MSP.UI.contract.monthlyFee' | translate }}</span>
            <nz-input-number
              nzId="msp-renew-fee"
              [nzMin]="0"
              [nzPrecision]="2"
              [ngModel]="renewFee()"
              (ngModelChange)="renewFee.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-renew-rate">
            <span>{{ 'MSP.UI.contract.hourlyRate' | translate }}</span>
            <nz-input-number
              nzId="msp-renew-rate"
              [nzMin]="0"
              [nzPrecision]="2"
              [ngModel]="renewRate()"
              (ngModelChange)="renewRate.set($event)"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="cancelOpen()"
      [nzTitle]="'MSP.UI.action.cancelContract' | translate"
      [nzOkText]="'MSP.UI.action.cancelContract' | translate"
      [nzCancelText]="'MSP.UI.action.close' | translate"
      [nzOkDanger]="true"
      [nzOkLoading]="busy()"
      (nzOnOk)="confirmCancel()"
      (nzOnCancel)="cancelOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as f) {
          <p class="error" data-test="modal-error">{{ f.text ?? (f.key | translate: f.params) }}</p>
        }
        <label class="field" for="msp-cancel-reason">
          <span>{{ 'MSP.UI.field.reason' | translate }}</span>
          <textarea
            nz-input
            id="msp-cancel-reason"
            rows="3"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
  `,
  styles: 'tr.reversed td{opacity:.6;text-decoration:line-through}',
})
export class MspContractDetailComponent implements OnInit {
  protected readonly store = inject(MspContractDetailStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(MspApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly kinds = MSP_LEDGER_KINDS;
  protected readonly priorities = MSP_PRIORITIES;
  protected readonly statusColor = contractStatusColor;
  protected readonly statusIcon = contractStatusIcon;
  protected readonly isReversible = canReverse;
  protected readonly signed = signedHours;

  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly modalError = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);
  protected readonly busy = signal(false);
  protected readonly ledgerKind = signal<MspLedgerKind | null>(null);

  // Reverse, adjustment, top-up and cancel modals.
  protected readonly reason = signal('');
  protected readonly reverseTarget = signal<MspDeduction | null>(null);
  protected readonly adjustmentOpen = signal(false);
  protected readonly adjustmentDirection = signal<'credit' | 'debit'>('credit');
  protected readonly adjustmentHours = signal<number | null>(null);
  protected readonly topUpOpen = signal(false);
  protected readonly topUpHours = signal<number | null>(null);
  protected readonly topUpReference = signal('');
  protected readonly cancelOpen = signal(false);
  protected readonly renewOpen = signal(false);
  protected readonly renewedId = signal<string | null>(null);
  protected readonly renewName = signal('');
  protected readonly renewStart = signal('');
  protected readonly renewEnd = signal('');
  protected readonly renewHours = signal<number | null>(null);
  protected readonly renewFee = signal<number | null>(null);
  protected readonly renewRate = signal<number | null>(null);
  protected readonly renewValid = computed(
    () => this.renewStart() !== '' && (this.renewHours() ?? -1) >= 0,
  );

  // Deduction simulator.
  protected readonly simMinutes = signal<number | null>(60);
  protected readonly simAt = signal(localDateTime(new Date()));
  protected readonly simPriority = signal<MspPriority>('P3');
  protected readonly preview = signal<MspDeductionPreview | null>(null);
  protected readonly simError = signal<string | null>(null);
  private readonly simulate$ = new Subject<void>();

  private readonly contractId = computed(() => this.route.snapshot.paramMap.get('id') ?? '');

  constructor() {
    this.simulate$
      .pipe(
        debounceTime(MSP_PREVIEW_DEBOUNCE_MS),
        switchMap(() => {
          const minutes = this.simMinutes();
          if (minutes === null || minutes <= 0) {
            this.preview.set(null);
            return EMPTY;
          }
          return this.api
            .previewContractDeduction(this.contractId(), {
              minutes,
              at: this.simAt() === '' ? null : new Date(this.simAt()).toISOString(),
              priority: this.simPriority(),
            })
            .pipe(
              tap((response) => {
                this.preview.set(response.data);
                this.simError.set(null);
              }),
              catchError(() => {
                this.preview.set(null);
                this.simError.set('MSP.UI.simulator.failed');
                return EMPTY;
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  ngOnInit(): void {
    void this.store.load(this.contractId()).then(() => this.simulate$.next());
  }

  protected onSim(change: { minutes?: number | null; at?: string; priority?: MspPriority }): void {
    if (change.minutes !== undefined) {
      this.simMinutes.set(change.minutes);
    }
    if (change.at !== undefined) {
      this.simAt.set(change.at);
    }
    if (change.priority !== undefined) {
      this.simPriority.set(change.priority);
    }
    this.simulate$.next();
  }

  protected setKind(kind: MspLedgerKind | null): void {
    this.ledgerKind.set(kind);
    void this.loadLedger(1);
  }

  protected loadLedger(page: number): Promise<void> {
    return this.store.loadLedger(this.contractId(), { kind: this.ledgerKind(), page });
  }

  protected async saveContract(payload: MspContractPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await attempt(() => this.persist(payload));
    this.saving.set(false);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.contract.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.contract.saved'));
    }
  }

  private async persist(payload: MspContractPayload): Promise<void> {
    const saved = (await firstValueFrom(this.api.saveContract(payload, this.contractId()))).data;
    this.store.setContract(saved);
    this.simulate$.next();
  }

  protected async activate(): Promise<void> {
    const outcome = await this.store.activate(this.contractId());
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.contract.activated'));
  }

  protected async generateRenewal(): Promise<void> {
    const outcome = await this.store.generateRenewalQuote(this.contractId());
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.renewal.generated'));
  }

  // --- Modals ---

  protected openReverse(entry: MspDeduction): void {
    this.reason.set('');
    this.modalError.set(null);
    this.reverseTarget.set(entry);
  }

  protected openAdjustment(): void {
    this.reason.set('');
    this.adjustmentHours.set(null);
    this.adjustmentDirection.set('credit');
    this.modalError.set(null);
    this.adjustmentOpen.set(true);
  }

  protected openTopUp(): void {
    this.topUpHours.set(null);
    this.topUpReference.set('');
    this.modalError.set(null);
    this.topUpOpen.set(true);
  }

  protected async confirmReverse(): Promise<void> {
    const target = this.reverseTarget();
    if (target === null) {
      return;
    }
    await this.finish(
      () => this.store.reverse(this.contractId(), target.id, this.reason().trim()),
      () => this.reverseTarget.set(null),
      'MSP.UI.ledger.reversed',
    );
  }

  protected async confirmAdjustment(): Promise<void> {
    await this.finish(
      () =>
        this.store.adjust(this.contractId(), {
          direction: this.adjustmentDirection(),
          hours: toNumber(this.adjustmentHours()),
          reason: this.reason().trim(),
        }),
      () => this.adjustmentOpen.set(false),
      'MSP.UI.hours.adjusted',
    );
  }

  protected async confirmTopUp(): Promise<void> {
    await this.finish(
      () =>
        this.store.topUp(this.contractId(), {
          hours: toNumber(this.topUpHours()),
          reference: this.topUpReference().trim() || null,
        }),
      () => this.topUpOpen.set(false),
      'MSP.UI.hours.toppedUp',
    );
  }

  /** The new contract starts the day after the old one ends and inherits its pack, rates and rules. */
  protected openRenew(contract: MspContract): void {
    this.renewName.set('');
    this.renewStart.set(contract.ends_on === null ? todayIso() : nextDay(contract.ends_on));
    this.renewEnd.set('');
    this.renewHours.set(
      contract.renewal_pack_hours > 0 ? contract.renewal_pack_hours : contract.purchased_hours,
    );
    this.renewFee.set(contract.monthly_fee);
    this.renewRate.set(contract.hourly_rate);
    this.modalError.set(null);
    this.renewOpen.set(true);
  }

  protected async confirmRenew(): Promise<void> {
    this.busy.set(true);
    const { outcome, newId } = await this.store.renew(this.contractId(), {
      starts_on: this.renewStart(),
      ends_on: this.renewEnd() || null,
      purchased_hours: toNumber(this.renewHours()),
      name: this.renewName().trim() || null,
      monthly_fee: this.renewFee(),
      hourly_rate: this.renewRate(),
    });
    this.busy.set(false);
    if (outcome.ok) {
      this.renewOpen.set(false);
      this.renewedId.set(newId);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.renew.done'));
    } else {
      this.modalError.set(feedbackOf(outcome, 'MSP.UI.renew.done'));
    }
  }

  protected async confirmCancel(): Promise<void> {
    await this.finish(
      () => this.store.cancel(this.contractId(), this.reason().trim() || null),
      () => this.cancelOpen.set(false),
      'MSP.UI.contract.cancelled',
    );
  }

  /** Runs a write of a modal: success closes it and reads the simulator again, a refusal stays in the modal. */
  private async finish(
    write: () => Promise<MspOutcome>,
    close: () => void,
    successKey: string,
  ): Promise<void> {
    this.busy.set(true);
    const outcome = await write();
    this.busy.set(false);
    if (outcome.ok) {
      close();
      this.feedback.set(feedbackOf(outcome, successKey));
      this.modalError.set(null);
      this.simulate$.next();
    } else {
      this.modalError.set(feedbackOf(outcome, successKey));
    }
  }
}
