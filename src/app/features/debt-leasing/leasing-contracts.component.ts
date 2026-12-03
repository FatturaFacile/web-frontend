import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DL_LEASING_CLOSE_STATUSES,
  DL_LEASING_STATUSES,
  DlInstallment,
  DlLeasing,
  DlLeasingCloseStatus,
  PermissionsService,
  TranslateService,
} from '@core';
import { AppMoneyPipe, DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  DEBT_LEASING_MODULE,
  DlOutcome,
  installmentStatusColor,
  leasingStatusColor,
} from './debt-leasing.util';
import { LeasingFormComponent } from './leasing-form.component';
import { LeasingNotaIntegrativaComponent } from './leasing-nota-integrativa.component';
import { LeasingStore } from './leasing.store';
import { DebtLeasingLookupsStore } from './lookups.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/**
 * Leasing contracts (OIC 12 / IFRS 16 / FER 13): the register, the create / edit form with the implicit rate (TIR), the schedule,
 * the multi-year maxicanone deferral (risconto attivo) with its yearly posting and the Nota Integrativa reconciliation.
 */
@Component({
  selector: 'app-dl-leasing-contracts',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    FormsModule,
    LeasingFormComponent,
    LeasingNotaIntegrativaComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    OutcomeAlertComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [LeasingStore, DebtLeasingLookupsStore],
  styleUrl: './debt-leasing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DEBT_LEASING_LEASING' | translate"
      [subtitle]="'debtLeasing.leasing.subtitle' | translate"
    ></app-page-header>

    <nz-tabs>
      <nz-tab [nzTitle]="'debtLeasing.leasing.tabContracts' | translate">
        <div class="toolbar">
          <label class="field" for="dl-lc-status">
            <span>{{ 'debtLeasing.field.status' | translate }}</span>
            <nz-select
              nzId="dl-lc-status"
              nzAllowClear
              [(ngModel)]="status"
              (ngModelChange)="reload()"
              data-test="status-filter"
            >
              @for (item of statuses; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'debtLeasing.enum.leasingStatus.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          @if (canWrite) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="create-lease"
              (click)="create()"
            >
              {{ 'debtLeasing.action.newLease' | translate }}
            </button>
          }
        </div>

        @if (store.error(); as error) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="error | translate"
          ></nz-alert>
        }

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #table
            nzSize="small"
            data-test="leases"
            [nzFrontPagination]="false"
            [nzData]="store.contracts()"
            [nzTotal]="store.meta()?.total ?? 0"
            [nzPageIndex]="store.meta()?.current_page ?? 1"
            [nzPageSize]="store.meta()?.per_page ?? 15"
            [nzScroll]="{ x: '1000px' }"
            (nzPageIndexChange)="page($event)"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'debtLeasing.field.contractNumber' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.field.lessor' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.field.accountingMethod' | translate }}</th>
                <th scope="col" class="num">{{ 'debtLeasing.field.assetValue' | translate }}</th>
                <th scope="col" class="num">
                  {{ 'debtLeasing.field.installmentAmount' | translate }}
                </th>
                <th scope="col" class="num">
                  {{ 'debtLeasing.leasing.implicitRateShort' | translate }}
                </th>
                <th scope="col">{{ 'debtLeasing.field.endDate' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (lease of table.data; track lease.id) {
                <tr [attr.data-test]="'lease-' + lease.id">
                  <th scope="row">{{ lease.contract_number }}</th>
                  <td>{{ lease.lessor_name ?? '—' }}</td>
                  <td>
                    {{ 'debtLeasing.enum.leasingMethod.' + lease.accounting_method | translate }}
                  </td>
                  <td class="num">{{ lease.asset_value | appMoney: lease.currency }}</td>
                  <td class="num">
                    {{ lease.periodic_installment_amount | appMoney: lease.currency }}
                  </td>
                  <td class="num">
                    {{
                      lease.implicit_interest_rate_tir
                        ? lease.implicit_interest_rate_tir + ' %'
                        : '—'
                    }}
                  </td>
                  <td>{{ lease.end_date | appDate: 'regional' }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(lease.status)">{{
                      'debtLeasing.enum.leasingStatus.' + lease.status | translate
                    }}</nz-tag>
                  </td>
                  <td class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="open-lease"
                      (click)="open(lease)"
                    >
                      {{ 'debtLeasing.action.open' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!store.loading() && store.contracts().length === 0) {
            <nz-empty [nzNotFoundContent]="'debtLeasing.empty.leases' | translate"></nz-empty>
          }
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'debtLeasing.leasing.tabNota' | translate">
        <ng-template nz-tab>
          <app-dl-leasing-nota />
        </ng-template>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="store.selected() !== null"
      [nzWidth]="1000"
      [nzTitle]="'debtLeasing.leasing.detailTitle' | translate"
      (nzOnClose)="store.close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as lease) {
          <nz-spin [nzSpinning]="store.detailLoading()">
            <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
            <h3 data-test="lease-title">
              {{ lease.contract_number }} · {{ lease.lessor_name ?? lease.lessor_company_id }}
              <nz-tag [nzColor]="statusColor(lease.status)">{{
                'debtLeasing.enum.leasingStatus.' + lease.status | translate
              }}</nz-tag>
            </h3>
            <p data-test="lease-tir">
              {{ 'debtLeasing.leasing.implicitRate' | translate }}:
              <strong>{{
                lease.implicit_interest_rate_tir ? lease.implicit_interest_rate_tir + ' %' : '—'
              }}</strong>
            </p>

            @if (canWrite) {
              <div class="toolbar">
                <button nz-button type="button" data-test="edit" (click)="edit(lease)">
                  {{ 'debtLeasing.action.edit' | translate }}
                </button>
                <button
                  nz-button
                  type="button"
                  data-test="recalculate"
                  [nzLoading]="store.saving()"
                  (click)="run(store.generate(lease.id), 'debtLeasing.message.scheduleGenerated')"
                >
                  {{ 'debtLeasing.action.recalculate' | translate }}
                </button>
                @if (lease.status === 'active') {
                  <label class="field" for="dl-lc-close-status">
                    <span>{{ 'debtLeasing.leasing.closeAs' | translate }}</span>
                    <nz-select
                      nzId="dl-lc-close-status"
                      [(ngModel)]="closeStatus"
                      data-test="close-status"
                    >
                      @for (item of closeStatuses; track item) {
                        <nz-option
                          [nzValue]="item"
                          [nzLabel]="'debtLeasing.enum.leasingStatus.' + item | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <button
                    nz-button
                    type="button"
                    data-test="close-lease"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'debtLeasing.confirm.closeLease' | translate"
                    (nzOnConfirm)="
                      run(
                        store.closeContract(lease.id, closeStatus),
                        'debtLeasing.message.leaseClosed'
                      )
                    "
                  >
                    {{ 'debtLeasing.action.closeLease' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="delete"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'debtLeasing.confirm.deleteLease' | translate"
                  (nzOnConfirm)="run(store.remove(lease.id), 'debtLeasing.message.leaseDeleted')"
                >
                  {{ 'debtLeasing.action.delete' | translate }}
                </button>
              </div>
            }

            <nz-tabs>
              <nz-tab [nzTitle]="'debtLeasing.leasing.tabSchedule' | translate">
                <nz-table
                  #scheduleTable
                  nzSize="small"
                  data-test="lease-schedule"
                  [nzData]="store.schedule()"
                  [nzPageSize]="24"
                  [nzScroll]="{ x: '800px' }"
                >
                  <thead>
                    <tr>
                      <th scope="col" class="num">
                        {{ 'debtLeasing.schedule.number' | translate }}
                      </th>
                      <th scope="col">{{ 'debtLeasing.schedule.dueDate' | translate }}</th>
                      <th scope="col" class="num">
                        {{ 'debtLeasing.schedule.total' | translate }}
                      </th>
                      <th scope="col" class="num">
                        {{ 'debtLeasing.schedule.principal' | translate }}
                      </th>
                      <th scope="col" class="num">
                        {{ 'debtLeasing.schedule.interest' | translate }}
                      </th>
                      <th scope="col" class="num">
                        {{ 'debtLeasing.schedule.residual' | translate }}
                      </th>
                      <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
                      <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of scheduleTable.data; track row.id) {
                      <tr [attr.data-test]="'lease-installment-' + row.installment_number">
                        <td class="num">{{ row.installment_number }}</td>
                        <td>{{ row.due_date | appDate: 'regional' }}</td>
                        <td class="num">
                          {{ row.total_installment_amount | appMoney: lease.currency }}
                        </td>
                        <td class="num">{{ row.principal_share | appMoney: lease.currency }}</td>
                        <td class="num">{{ row.interest_share | appMoney: lease.currency }}</td>
                        <td class="num">{{ row.closing_principal | appMoney: lease.currency }}</td>
                        <td>
                          <nz-tag [nzColor]="installmentColor(row.payment_status)">{{
                            'debtLeasing.enum.installmentStatus.' + row.payment_status | translate
                          }}</nz-tag>
                        </td>
                        <td class="row-actions">
                          @if (canWrite) {
                            @if (canPost(row)) {
                              <button
                                nz-button
                                nzSize="small"
                                type="button"
                                data-test="post-installment"
                                (click)="
                                  run(
                                    store.post(lease.id, row.installment_number),
                                    'debtLeasing.message.installmentPosted'
                                  )
                                "
                              >
                                {{ 'debtLeasing.action.postToLedger' | translate }}
                              </button>
                            }
                            @if (
                              row.payment_status === 'posted_to_ledger' ||
                              row.payment_status === 'overdue'
                            ) {
                              <button
                                nz-button
                                nzSize="small"
                                type="button"
                                data-test="mark-paid"
                                (click)="
                                  run(
                                    store.markPaid(lease.id, row.installment_number),
                                    'debtLeasing.message.installmentPaid'
                                  )
                                "
                              >
                                {{ 'debtLeasing.action.markPaid' | translate }}
                              </button>
                            }
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </nz-tab>

              <nz-tab [nzTitle]="'debtLeasing.leasing.tabMaxicanone' | translate">
                @if (store.maxicanone(); as maxicanone) {
                  @if (!maxicanone.applicable) {
                    <nz-alert
                      nzType="info"
                      nzShowIcon
                      data-test="maxicanone-na"
                      [nzMessage]="'debtLeasing.error.maxicanone_not_applicable' | translate"
                    ></nz-alert>
                  } @else {
                    <p>
                      {{
                        'debtLeasing.leasing.maxicanoneSummary'
                          | translate
                            : {
                                amount: (maxicanone.maxicanone | appMoney: lease.currency),
                                days: maxicanone.total_contract_days,
                              }
                      }}
                    </p>
                  }
                  <nz-table
                    #maxiTable
                    nzSize="small"
                    data-test="maxicanone"
                    [nzData]="maxicanone.rows"
                    [nzShowPagination]="false"
                  >
                    <thead>
                      <tr>
                        <th scope="col">{{ 'debtLeasing.nota.fiscalYear' | translate }}</th>
                        <th scope="col" class="num">
                          {{ 'debtLeasing.schedule.days' | translate }}
                        </th>
                        <th scope="col" class="num">
                          {{ 'debtLeasing.leasing.competence' | translate }}
                        </th>
                        <th scope="col" class="num">
                          {{ 'debtLeasing.leasing.cumulative' | translate }}
                        </th>
                        <th scope="col" class="num">
                          {{ 'debtLeasing.leasing.deferredAsset' | translate }}
                        </th>
                        <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
                        <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of maxiTable.data; track row.fiscal_year) {
                        <tr [attr.data-test]="'deferral-' + row.fiscal_year">
                          <th scope="row">{{ row.fiscal_year }}</th>
                          <td class="num">{{ row.days }}</td>
                          <td class="num">
                            {{ row.competence_amount | appMoney: lease.currency }}
                          </td>
                          <td class="num">
                            {{ row.cumulative_competence | appMoney: lease.currency }}
                          </td>
                          <td class="num">
                            {{ row.deferred_asset_end_of_year | appMoney: lease.currency }}
                          </td>
                          <td>
                            <nz-tag [nzColor]="row.posted ? 'green' : 'default'">{{
                              (row.posted
                                ? 'debtLeasing.leasing.deferralPosted'
                                : 'debtLeasing.leasing.deferralOpen'
                              ) | translate
                            }}</nz-tag>
                          </td>
                          <td class="row-actions">
                            @if (canWrite && maxicanone.applicable && !row.posted) {
                              <button
                                nz-button
                                nzSize="small"
                                type="button"
                                data-test="post-deferral"
                                [nzLoading]="store.saving()"
                                (click)="
                                  run(
                                    store.postDeferral(lease.id, row.fiscal_year),
                                    'debtLeasing.message.deferralPosted'
                                  )
                                "
                              >
                                {{ 'debtLeasing.action.postDeferral' | translate }}
                              </button>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                } @else {
                  <nz-empty
                    [nzNotFoundContent]="'debtLeasing.empty.maxicanone' | translate"
                  ></nz-empty>
                }
              </nz-tab>
            </nz-tabs>
          </nz-spin>
        }
      </ng-container>
    </nz-drawer>

    <app-dl-leasing-form
      [visible]="formOpen()"
      [lease]="editing()"
      (closed)="formOpen.set(false)"
      (saved)="formOpen.set(false)"
    />
  `,
})
export class LeasingContractsComponent implements OnInit {
  protected readonly store = inject(LeasingStore);
  private readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);
  protected readonly statuses = DL_LEASING_STATUSES;
  protected readonly closeStatuses = DL_LEASING_CLOSE_STATUSES;
  protected readonly statusColor = leasingStatusColor;
  protected readonly installmentColor = installmentStatusColor;

  protected status: string | null = null;
  protected closeStatus: DlLeasingCloseStatus = 'redeemed';

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<DlLeasing | null>(null);
  protected readonly outcome = signal<DlOutcome | null>(null);

  ngOnInit(): void {
    void this.lookups.loadAll();
    void this.store.load();
  }

  protected reload(): void {
    void this.store.load(this.status ? { status: this.status } : {});
  }

  protected page(index: number): void {
    void this.store.load({ page: index, ...(this.status ? { status: this.status } : {}) });
  }

  protected create(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected edit(lease: DlLeasing): void {
    this.editing.set(lease);
    this.formOpen.set(true);
  }

  protected open(lease: DlLeasing): void {
    this.outcome.set(null);
    void this.store.open(lease.id);
  }

  /** Only the next installment in order can be posted (the API refuses a gap). */
  protected canPost(row: DlInstallment): boolean {
    const next = this.store.schedule().find((item) => item.payment_status === 'scheduled');
    return row.payment_status === 'scheduled' && next?.id === row.id;
  }

  protected async run(call: Promise<DlOutcome>, successKey: string): Promise<void> {
    const outcome = await call;
    if (outcome.ok) {
      this.outcome.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.outcome.set(outcome);
    }
  }
}
