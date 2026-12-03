import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BP_LIST_STATUSES,
  BP_LIST_TYPES,
  BpList,
  BpListPayload,
  BpListType,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import {
  BpOutcome,
  blankToNull,
  isCheck,
  listStatusColor,
  progressColor,
  sumAmounts,
  todayParam,
} from './bills-portfolio.util';
import { ListsStore } from './lists.store';

/**
 * Bank presentation lists (Mod 229): discount, SBF, after collection and cheque deposit. The builder walks four steps: bank with its castelletto,
 * effects of the vault, terms with the simulation, and confirmation. The detail drawer records the bank credit and the settlement at maturity.
 */
@Component({
  selector: 'app-bp-lists',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [ListsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BILLS_PORTFOLIO_LISTS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="castelletto" data-test="castelletto">
      @for (bank of store.castelletto(); track bank.bank_account_id) {
        <div class="bank">
          <strong>{{ bank.bank_name }}</strong>
          <nz-progress
            [nzPercent]="bank.utilization_percentage"
            [nzStrokeColor]="stroke(bank.traffic_light)"
            nzSize="small"
          ></nz-progress>
          <small>
            {{ 'portfolio.kpi.ceiling' | translate }}: {{ bank.ceiling_amount | money: 'EUR' }} ·
            {{ 'portfolio.kpi.castelletto' | translate }}:
            {{ bank.available_amount | money: 'EUR' }}
          </small>
        </div>
      }
    </div>

    <div class="toolbar">
      <label class="field" for="bpl-type">
        <span>{{ 'portfolio.field.listType' | translate }}</span>
        <nz-select
          nzId="bpl-type"
          nzAllowClear
          [ngModel]="store.filters().list_type ?? null"
          (ngModelChange)="store.setFilters({ list_type: $event })"
        >
          @for (value of listTypes; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.listType.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bpl-status">
        <span>{{ 'portfolio.field.status' | translate }}</span>
        <nz-select
          nzId="bpl-status"
          nzAllowClear
          [ngModel]="store.filters().status ?? null"
          (ngModelChange)="store.setFilters({ status: $event })"
        >
          @for (value of listStatuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.listStatus.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <div class="buttons">
        <button nz-button type="button" data-test="deposit" (click)="openBuilder(true)">
          {{ 'portfolio.action.depositChecks' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-list"
          (click)="openBuilder(false)"
        >
          {{ 'portfolio.action.newList' | translate }}
        </button>
      </div>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.lists().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'portfolio.lists.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          [nzData]="store.lists()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="store.total()"
          [nzPageIndex]="store.page()"
          [nzPageSize]="store.pageSize()"
          (nzPageIndexChange)="store.setPage($event, store.pageSize())"
          (nzPageSizeChange)="store.setPage(1, $event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'portfolio.field.listNumber' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.listType' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.bank' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.presentationDate' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.effects' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.nominal' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.net' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (list of table.data; track list.id) {
              <tr [attr.data-list]="list.id">
                <td>
                  <a
                    role="button"
                    tabindex="0"
                    (click)="store.openDetail(list.id)"
                    (keydown.enter)="store.openDetail(list.id)"
                    >{{ list.list_number }}</a
                  >
                </td>
                <td>{{ 'portfolio.listType.' + list.list_type | translate }}</td>
                <td>{{ list.bank?.bank_name }}</td>
                <td>{{ list.presentation_date }}</td>
                <td>{{ list.effects_count }}</td>
                <td>{{ list.total_nominal_amount | money: list.currency }}</td>
                <td>{{ list.net_proceeds_amount | money: list.currency }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(list.status)">{{
                    'portfolio.listStatus.' + list.status | translate
                  }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <!-- Detail -->
    <nz-drawer
      [nzVisible]="store.detail() !== null"
      [nzWidth]="720"
      [nzTitle]="store.detail()?.list_number ?? ''"
      (nzOnClose)="store.closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as list) {
          <p>
            <nz-tag [nzColor]="statusColor(list.status)">{{
              'portfolio.listStatus.' + list.status | translate
            }}</nz-tag>
            {{ 'portfolio.listType.' + list.list_type | translate }} · {{ list.bank?.bank_name }} ·
            {{ list.presentation_date }}
          </p>
          <div class="figures" data-test="list-figures">
            <div>
              {{ 'portfolio.field.nominal' | translate }}:
              <strong>{{ list.total_nominal_amount | money: list.currency }}</strong>
            </div>
            @if (list.list_type !== 'DISTINTA_VERSAMENTO_ASSEGNI') {
              <div>
                {{ 'portfolio.field.exposure' | translate }}:
                {{ list.bank_exposure_amount | money: list.currency }}
              </div>
              <div>
                {{ 'portfolio.field.interest' | translate }}:
                {{ list.discount_interest_amount | money: list.currency }}
              </div>
              <div>
                {{ 'portfolio.field.commission' | translate }}:
                {{ list.collection_commission_amount | money: list.currency }}
              </div>
              <div>
                {{ 'portfolio.field.net' | translate }}:
                <strong>{{ list.net_proceeds_amount | money: list.currency }}</strong>
              </div>
            }
            @if (list.value_date) {
              <div>{{ 'portfolio.field.valueDate' | translate }}: {{ list.value_date }}</div>
            }
          </div>
          <nz-table #items [nzData]="list.items ?? []" nzSize="small" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'portfolio.field.protocol' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.drawee' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.nominal' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.net' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items.data; track item.id) {
                <tr>
                  <td>{{ item.protocol_number }}</td>
                  <td>{{ item.drawee_name }}</td>
                  <td>{{ item.due_date }}</td>
                  <td>{{ item.nominal_amount | money: list.currency }}</td>
                  <td>{{ item.net_amount | money: list.currency }}</td>
                  <td>{{ 'portfolio.itemStatus.' + item.status | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>

          <div class="actions">
            <label class="field" for="bpl-action-date">
              <span>{{ 'portfolio.field.date' | translate }}</span>
              <input id="bpl-action-date" nz-input type="date" [(ngModel)]="actionDate" />
            </label>
            @if (list.status === 'BOZZA') {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="present"
                [nzLoading]="store.saving()"
                (click)="run(store.present(list.id), 'portfolio.message.listPresented')"
              >
                {{ 'portfolio.action.presentToBank' | translate }}
              </button>
              <button
                nz-button
                nzDanger
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'portfolio.lists.confirmDelete' | translate"
                (nzOnConfirm)="run(store.remove(list.id), 'portfolio.message.listDeleted')"
              >
                {{ 'portfolio.action.delete' | translate }}
              </button>
            }
            @if (list.status === 'PRESENTATA' && list.list_type !== 'DISTINTA_VERSAMENTO_ASSEGNI') {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="credit"
                [nzLoading]="store.saving()"
                (click)="
                  run(store.credit(list.id, blank(actionDate)), 'portfolio.message.listCredited')
                "
              >
                {{ 'portfolio.action.recordCredit' | translate }}
              </button>
            }
            @if (
              list.status === 'ACCREDITATA' ||
              (list.status === 'PRESENTATA' && list.list_type === 'DISTINTA_VERSAMENTO_ASSEGNI')
            ) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="settle"
                [nzLoading]="store.saving()"
                (click)="
                  run(store.settle(list.id, blank(actionDate)), 'portfolio.message.listSettled')
                "
              >
                {{ 'portfolio.action.settleList' | translate }}
              </button>
            }
            <button nz-button type="button" (click)="download(list, 'pdf')">
              {{ 'portfolio.action.pdf' | translate }}
            </button>
            <button nz-button type="button" (click)="download(list, 'csv')">
              {{ 'portfolio.action.csv' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>

    <!-- Builder -->
    <nz-drawer
      [nzVisible]="builderOpen()"
      [nzWidth]="860"
      [nzTitle]="
        (depositMode() ? 'portfolio.lists.depositTitle' : 'portfolio.lists.builderTitle')
          | translate
      "
      (nzOnClose)="closeBuilder()"
    >
      <ng-container *nzDrawerContent>
        <nz-steps [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'portfolio.lists.stepBank' | translate"></nz-step>
          <nz-step [nzTitle]="'portfolio.lists.stepEffects' | translate"></nz-step>
          @if (!depositMode()) {
            <nz-step [nzTitle]="'portfolio.lists.stepTerms' | translate"></nz-step>
          }
          <nz-step [nzTitle]="'portfolio.lists.stepConfirm' | translate"></nz-step>
        </nz-steps>

        <form [formGroup]="form" class="grid" (submit)="$event.preventDefault()">
          @if (stepKey() === 'bank') {
            @if (!depositMode()) {
              <label class="field" for="bpl-b-type">
                <span>{{ 'portfolio.field.listType' | translate }}</span>
                <nz-select nzId="bpl-b-type" formControlName="list_type">
                  @for (value of builderTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'portfolio.listType.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field" for="bpl-b-bank">
              <span>{{ 'portfolio.field.bank' | translate }}</span>
              <nz-select nzId="bpl-b-bank" formControlName="company_bank_account_id">
                @for (bank of store.banks(); track bank.id) {
                  <nz-option
                    [nzValue]="bank.id"
                    [nzLabel]="bank.bank_name + ' · ' + bank.iban"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="bpl-b-date">
              <span>{{ 'portfolio.field.presentationDate' | translate }}</span>
              <input id="bpl-b-date" nz-input type="date" formControlName="presentation_date" />
            </label>
            @if (bankLine(); as line) {
              <div class="wide" data-test="bank-castelletto">
                <nz-progress
                  [nzPercent]="line.utilization_percentage"
                  [nzStrokeColor]="stroke(line.traffic_light)"
                ></nz-progress>
                <small
                  >{{ 'portfolio.kpi.ceiling' | translate }}:
                  {{ line.ceiling_amount | money: 'EUR' }} ·
                  {{ 'portfolio.kpi.castelletto' | translate }}:
                  {{ line.available_amount | money: 'EUR' }}</small
                >
              </div>
            }
          }

          @if (stepKey() === 'effects') {
            <div class="wide">
              @if (candidates().length === 0) {
                <nz-empty [nzNotFoundContent]="'portfolio.lists.noEffects' | translate"></nz-empty>
              } @else {
                <nz-table
                  #pick
                  [nzData]="candidates()"
                  nzSize="small"
                  [nzFrontPagination]="false"
                  [nzScroll]="{ y: '320px' }"
                >
                  <thead>
                    <tr>
                      <th scope="col"></th>
                      <th scope="col">{{ 'portfolio.field.protocol' | translate }}</th>
                      <th scope="col">{{ 'portfolio.field.drawee' | translate }}</th>
                      <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
                      <th scope="col">{{ 'portfolio.field.amount' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of pick.data; track row.id) {
                      <tr>
                        <td>
                          <input
                            type="checkbox"
                            nz-checkbox
                            [attr.data-effect]="row.id"
                            [checked]="selected().has(row.id)"
                            (change)="toggle(row.id)"
                            [attr.aria-label]="row.protocol_number"
                          />
                        </td>
                        <td>{{ row.protocol_number }} · {{ row.effect_number }}</td>
                        <td>{{ row.drawee_name }}</td>
                        <td>{{ row.due_date }}</td>
                        <td>{{ row.amount | money: row.currency }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              }
              <p data-test="selection-total">
                {{ 'portfolio.lists.selected' | translate }}: {{ selected().size }} ·
                {{ selectedTotal() | money: 'EUR' }}
              </p>
            </div>
          }

          @if (stepKey() === 'terms') {
            <label class="field" for="bpl-t-rate">
              <span>{{ 'portfolio.field.discountRate' | translate }}</span>
              <nz-input-number
                nzId="bpl-t-rate"
                formControlName="discount_rate_percentage"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="0.1"
                [nzPrecision]="3"
              ></nz-input-number>
            </label>
            @if (form.controls.list_type.value === 'DISTINTA_SBF') {
              <label class="field" for="bpl-t-adv">
                <span>{{ 'portfolio.field.advancePercentage' | translate }}</span>
                <nz-input-number
                  nzId="bpl-t-adv"
                  formControlName="advance_percentage"
                  [nzMin]="0"
                  [nzMax]="100"
                  [nzStep]="1"
                  [nzPrecision]="2"
                ></nz-input-number>
              </label>
            }
            <label class="field" for="bpl-t-days">
              <span>{{ 'portfolio.field.valueDays' | translate }}</span>
              <nz-input-number
                nzId="bpl-t-days"
                formControlName="value_days"
                [nzMin]="0"
                [nzMax]="60"
                [nzStep]="1"
              ></nz-input-number>
            </label>
            <label class="field" for="bpl-t-com">
              <span>{{ 'portfolio.field.commissionPercentage' | translate }}</span>
              <nz-input-number
                nzId="bpl-t-com"
                formControlName="commission_percentage"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="0.1"
                [nzPrecision]="3"
              ></nz-input-number>
            </label>
            <label class="field" for="bpl-t-fix">
              <span>{{ 'portfolio.field.commissionFixed' | translate }}</span>
              <nz-input-number
                nzId="bpl-t-fix"
                formControlName="commission_fixed_per_effect"
                [nzMin]="0"
                [nzStep]="0.5"
                [nzPrecision]="2"
              ></nz-input-number>
            </label>
            <div class="wide">
              <button
                nz-button
                type="button"
                data-test="simulate"
                [nzLoading]="store.saving()"
                (click)="simulate()"
              >
                {{ 'portfolio.action.simulate' | translate }}
              </button>
            </div>
          }

          @if (stepKey() === 'confirm') {
            <label class="field wide" for="bpl-c-notes">
              <span>{{ 'portfolio.field.notes' | translate }}</span>
              <textarea id="bpl-c-notes" nz-input rows="2" formControlName="notes"></textarea>
            </label>
          }
        </form>

        @if (store.quote(); as quote) {
          @if (stepKey() === 'terms' || stepKey() === 'confirm') {
            <div class="figures" data-test="quote">
              <div>
                {{ 'portfolio.field.nominal' | translate }}:
                <strong>{{ quote.totals.nominal | money: quote.currency }}</strong>
              </div>
              <div>
                {{ 'portfolio.field.exposure' | translate }}:
                {{ quote.totals.exposure | money: quote.currency }}
              </div>
              <div>
                {{ 'portfolio.field.interest' | translate }}:
                {{ quote.totals.interest | money: quote.currency }}
              </div>
              <div>
                {{ 'portfolio.field.commission' | translate }}:
                {{ quote.totals.commission | money: quote.currency }}
              </div>
              <div>
                {{ 'portfolio.field.net' | translate }}:
                <strong>{{ quote.totals.net | money: quote.currency }}</strong>
              </div>
              <div>
                {{ 'portfolio.field.averageDays' | translate }}:
                {{ quote.totals.average_bank_days }}
              </div>
              @if (!quote.castelletto.fits) {
                <nz-alert
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="'portfolio.error.castelletto_exceeded' | translate"
                ></nz-alert>
              }
            </div>
          }
        }

        <div class="nav">
          <button nz-button type="button" [disabled]="step() === 0" (click)="back()">
            {{ 'portfolio.action.back' | translate }}
          </button>
          @if (!isLast()) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="next"
              [disabled]="!canAdvance()"
              (click)="next()"
            >
              {{ 'portfolio.action.next' | translate }}
            </button>
          } @else {
            @if (!depositMode()) {
              <button
                nz-button
                type="button"
                data-test="save-draft"
                [nzLoading]="store.saving()"
                [disabled]="!canConfirm()"
                (click)="confirm(false)"
              >
                {{ 'portfolio.action.saveDraft' | translate }}
              </button>
            }
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="confirm"
              [nzLoading]="store.saving()"
              [disabled]="!canConfirm()"
              (click)="confirm(true)"
            >
              {{
                (depositMode()
                  ? 'portfolio.action.depositChecks'
                  : 'portfolio.action.presentToBank'
                ) | translate
              }}
            </button>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .castelletto {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .bank {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .buttons {
      display: flex;
      gap: 8px;
      margin-left: auto;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 180px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 16px 0;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .figures {
      display: grid;
      gap: 4px;
      padding: 12px;
      margin: 12px 0;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
    }
    .actions,
    .nav {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: flex-end;
      margin-top: 16px;
    }
    .nav {
      justify-content: flex-end;
    }
  `,
})
export class ListsComponent implements OnInit {
  protected readonly store = inject(ListsStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly listTypes = BP_LIST_TYPES;
  protected readonly listStatuses = BP_LIST_STATUSES;
  protected readonly builderTypes: BpListType[] = [
    'DISTINTA_SCONTO',
    'DISTINTA_SBF',
    'DISTINTA_DOPO_INCASSO',
  ];
  protected readonly statusColor = listStatusColor;
  protected readonly stroke = progressColor;
  protected readonly blank = blankToNull;

  protected actionDate = todayParam();
  protected readonly builderOpen = signal(false);
  protected readonly depositMode = signal(false);
  protected readonly step = signal(0);
  protected readonly selected = signal<ReadonlySet<string>>(new Set<string>());

  protected readonly form = this.fb.group({
    list_type: ['DISTINTA_SCONTO' as BpListType, Validators.required],
    company_bank_account_id: ['', Validators.required],
    presentation_date: [todayParam(), Validators.required],
    discount_rate_percentage: [0],
    advance_percentage: [80],
    value_days: [0],
    commission_percentage: [0],
    commission_fixed_per_effect: [0],
    notes: [''],
  });

  /** Keys of the steps in the order shown: a cheque deposit has no terms. */
  protected readonly stepKey = computed(() => {
    const keys = this.depositMode()
      ? ['bank', 'effects', 'confirm']
      : ['bank', 'effects', 'terms', 'confirm'];
    return keys[this.step()] ?? 'bank';
  });
  protected readonly isLast = computed(() => this.stepKey() === 'confirm');

  protected readonly listType = signal<BpListType>('DISTINTA_SCONTO');
  protected readonly bankId = signal('');

  protected readonly candidates = computed(() => {
    const checks = this.depositMode() || this.listType() === 'DISTINTA_VERSAMENTO_ASSEGNI';
    return this.store.vault().filter((effect) => isCheck(effect.effect_type) === checks);
  });
  protected readonly bankLine = computed(
    () => this.store.castelletto().find((bank) => bank.bank_account_id === this.bankId()) ?? null,
  );
  protected readonly selectedTotal = computed(() =>
    sumAmounts(
      this.candidates()
        .filter((effect) => this.selected().has(effect.id))
        .map((effect) => effect.amount),
    ),
  );

  constructor() {
    this.form.controls.list_type.valueChanges.subscribe((value) => {
      this.listType.set(value);
      this.selected.set(new Set<string>());
      this.store.clearQuote();
    });
    this.form.controls.company_bank_account_id.valueChanges.subscribe((value) =>
      this.bankId.set(value),
    );
    effect(() => {
      // The simulation is stale as soon as the selection changes.
      this.selected();
      this.store.clearQuote();
    });
  }

  async ngOnInit(): Promise<void> {
    await this.store.init();
    const params = this.route.snapshot.queryParamMap;
    const effectId = params.get('effect');
    if (params.get('mode') === 'deposit') {
      await this.openBuilder(true);
    } else if (effectId) {
      await this.openBuilder(false);
    }
    if (effectId) {
      this.selected.set(new Set<string>([effectId]));
    }
  }

  protected async openBuilder(deposit: boolean): Promise<void> {
    this.depositMode.set(deposit);
    this.step.set(0);
    this.selected.set(new Set<string>());
    this.store.clearQuote();
    const listType: BpListType = deposit ? 'DISTINTA_VERSAMENTO_ASSEGNI' : 'DISTINTA_SCONTO';
    this.form.reset({
      list_type: listType,
      company_bank_account_id: this.store.banks()[0]?.id ?? '',
      presentation_date: todayParam(),
      discount_rate_percentage: 0,
      advance_percentage: 80,
      value_days: 0,
      commission_percentage: 0,
      commission_fixed_per_effect: 0,
      notes: '',
    });
    this.listType.set(listType);
    this.bankId.set(this.form.controls.company_bank_account_id.value);
    this.builderOpen.set(true);
    await this.store.loadVault();
  }

  protected closeBuilder(): void {
    this.builderOpen.set(false);
    this.store.clearQuote();
  }

  protected toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.selected.set(next);
  }

  protected canAdvance(): boolean {
    switch (this.stepKey()) {
      case 'bank':
        return (
          this.form.controls.company_bank_account_id.valid &&
          this.form.controls.presentation_date.valid
        );
      case 'effects':
        return this.selected().size > 0;
      case 'terms':
        return this.store.quote() !== null;
      default:
        return false;
    }
  }

  protected canConfirm(): boolean {
    const quote = this.store.quote();
    if (this.depositMode()) {
      return this.form.valid && this.selected().size > 0;
    }
    return quote !== null && quote.castelletto.fits && this.form.valid;
  }

  protected next(): void {
    this.step.update((value) => value + 1);
    if (this.stepKey() === 'terms') {
      void this.simulate();
    }
  }

  protected back(): void {
    this.step.update((value) => Math.max(0, value - 1));
  }

  private payload(): BpListPayload {
    const value = this.form.getRawValue();
    const base: BpListPayload = {
      list_type: value.list_type,
      company_bank_account_id: value.company_bank_account_id,
      effect_ids: [...this.selected()],
      presentation_date: blankToNull(value.presentation_date),
      notes: blankToNull(value.notes),
    };
    if (this.depositMode()) {
      return { ...base, value_days: value.value_days };
    }
    return {
      ...base,
      discount_rate_percentage: value.discount_rate_percentage,
      advance_percentage: value.list_type === 'DISTINTA_SBF' ? value.advance_percentage : null,
      value_days: value.value_days,
      commission_percentage: value.commission_percentage,
      commission_fixed_per_effect: value.commission_fixed_per_effect,
    };
  }

  protected async simulate(): Promise<void> {
    const outcome = await this.store.requestQuote(this.payload());
    if (!outcome.ok) {
      reportOutcome(this.message, this.translate, outcome, 'portfolio.message.listQuoted');
    }
  }

  protected async confirm(present: boolean): Promise<void> {
    const payload = this.payload();
    const outcome = this.depositMode()
      ? await this.store.deposit(payload)
      : await this.store.create(payload, present);
    const key = this.depositMode()
      ? 'portfolio.message.checksDeposited'
      : present
        ? 'portfolio.message.listPresented'
        : 'portfolio.message.listSaved';
    if (reportOutcome(this.message, this.translate, outcome, key)) {
      this.closeBuilder();
    }
  }

  protected async run(call: Promise<BpOutcome>, successKey: string): Promise<void> {
    reportOutcome(this.message, this.translate, await call, successKey);
  }

  protected async download(list: BpList, kind: 'pdf' | 'csv'): Promise<void> {
    const outcome =
      kind === 'pdf'
        ? await this.store.downloadPdf(list, null)
        : await this.store.downloadCsv(list);
    if (!outcome.ok) {
      reportOutcome(this.message, this.translate, outcome, 'portfolio.message.downloaded');
    }
  }
}
