import { Component, computed, inject, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DlInstallment, PermissionsService, TranslateService } from '@core';
import { DateFormatPipe, AppMoneyPipe, TranslatePipe } from '@shared';
import {
  DEBT_LEASING_MODULE,
  DlOutcome,
  findingKey,
  installmentStatusColor,
  loanStatusColor,
  severityAlertType,
  severityColor,
} from './debt-leasing.util';
import { LoanRolComponent } from './loan-rol.component';
import { LoansStore } from './loans.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/**
 * Detail drawer of a loan: terms, TAEG / ISC and the Italian usury (TEGM) badge, the legal findings, the interactive amortization
 * schedule (post an installment to the Prima Nota, mark it as paid), recalculation, activation and the Art. 96 TUIR widget.
 */
@Component({
  selector: 'app-dl-loan-detail',
  imports: [
    DateFormatPipe,
    AppMoneyPipe,
    LoanRolComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    OutcomeAlertComponent,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-drawer
      [nzVisible]="store.selected() !== null"
      [nzWidth]="1120"
      [nzTitle]="'debtLeasing.loan.detailTitle' | translate"
      (nzOnClose)="store.close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as loan) {
          <nz-spin [nzSpinning]="store.detailLoading()">
            <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />

            <h3 data-test="loan-title">
              {{ loan.code }} · {{ loan.bank_name ?? loan.bank_partner_id }}
              <nz-tag [nzColor]="statusColor(loan.status)" data-test="loan-status">{{
                'debtLeasing.enum.loanStatus.' + loan.status | translate
              }}</nz-tag>
              <nz-tag>{{ 'debtLeasing.enum.loanType.' + loan.loan_type | translate }}</nz-tag>
            </h3>

            <div class="kpi-grid">
              <div class="kpi">
                <span>{{ 'debtLeasing.field.principal' | translate }}</span>
                <strong>{{ loan.principal_amount | appMoney: loan.currency }}</strong>
                <small class="kpi-sub"
                  >{{ 'debtLeasing.field.maturityDate' | translate }}:
                  {{ loan.maturity_date | appDate: 'regional' }}</small
                >
              </div>
              <div class="kpi">
                <span>{{ 'debtLeasing.field.residual' | translate }}</span>
                <strong>{{ loan.residual_principal | appMoney: loan.currency }}</strong>
              </div>
              <div class="kpi" data-test="taeg">
                <span>{{ 'debtLeasing.loan.taegIsc' | translate }}</span>
                <strong>{{ loan.taeg_isc_percent ? loan.taeg_isc_percent + ' %' : '—' }}</strong>
                @if (usury(); as badge) {
                  <nz-tag [nzColor]="badge.color" data-test="usury-badge">{{
                    'debtLeasing.finding.' + badge.code | translate: badge.params
                  }}</nz-tag>
                }
              </div>
            </div>

            @for (finding of store.compliance()?.findings ?? []; track finding.code) {
              <nz-alert
                class="feedback"
                data-test="finding"
                nzShowIcon
                [nzType]="alertType(finding.severity)"
                [nzMessage]="findingText(finding.code) | translate: finding.params"
              ></nz-alert>
            }
            @if ((store.compliance()?.violations ?? []).length > 0) {
              <nz-alert
                class="feedback"
                nzType="error"
                nzShowIcon
                data-test="violations-alert"
                [nzMessage]="'debtLeasing.loan.violationsFound' | translate"
                [nzDescription]="violationList"
              ></nz-alert>
              <ng-template #violationList>
                <ul class="violations">
                  @for (code of store.compliance()?.violations ?? []; track code) {
                    <li>{{ 'debtLeasing.violation.' + code | translate }}</li>
                  }
                </ul>
              </ng-template>
            }

            @if (canWrite) {
              <div class="toolbar" data-test="loan-actions">
                @if (loan.status === 'draft') {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    data-test="activate"
                    [nzLoading]="store.saving()"
                    (click)="run(store.activate(loan.id), 'debtLeasing.message.loanActivated')"
                  >
                    {{ 'debtLeasing.action.activate' | translate }}
                  </button>
                }
                @if (
                  store.canChangeTerms() &&
                  loan.status !== 'closed' &&
                  loan.status !== 'early_settled'
                ) {
                  <button nz-button type="button" data-test="edit" (click)="edit.emit()">
                    {{ 'debtLeasing.action.edit' | translate }}
                  </button>
                }
                <button
                  nz-button
                  type="button"
                  data-test="recalculate"
                  [nzLoading]="store.saving()"
                  (click)="run(store.generate(loan.id), 'debtLeasing.message.scheduleGenerated')"
                >
                  {{ 'debtLeasing.action.recalculate' | translate }}
                </button>
                @if (loan.status === 'active' || loan.status === 'renegotiated') {
                  <button
                    nz-button
                    type="button"
                    data-test="post-next"
                    [disabled]="store.nextToPost() === null"
                    [nzLoading]="store.saving()"
                    (click)="run(store.post(loan.id), 'debtLeasing.message.installmentPosted')"
                  >
                    {{ 'debtLeasing.action.postNext' | translate }}
                  </button>
                  <button
                    nz-button
                    type="button"
                    data-test="open-simulator"
                    (click)="simulate.emit()"
                  >
                    {{ 'debtLeasing.action.simulate' | translate }}
                  </button>
                }
                @if (loan.status === 'draft') {
                  <button
                    nz-button
                    nzDanger
                    type="button"
                    data-test="delete"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'debtLeasing.confirm.deleteLoan' | translate"
                    (nzOnConfirm)="run(store.remove(loan.id), 'debtLeasing.message.loanDeleted')"
                  >
                    {{ 'debtLeasing.action.delete' | translate }}
                  </button>
                }
              </div>
            }

            <h4 class="section-title">{{ 'debtLeasing.loan.schedule' | translate }}</h4>
            <nz-table
              #scheduleTable
              nzSize="small"
              data-test="schedule"
              [nzData]="store.schedule()"
              [nzPageSize]="24"
              [nzScroll]="{ x: '1000px' }"
            >
              <thead>
                <tr>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.number' | translate }}</th>
                  <th scope="col">{{ 'debtLeasing.schedule.dueDate' | translate }}</th>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.days' | translate }}</th>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.rate' | translate }}</th>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.total' | translate }}</th>
                  <th scope="col" class="num">
                    {{ 'debtLeasing.schedule.principal' | translate }}
                  </th>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.interest' | translate }}</th>
                  <th scope="col" class="num">{{ 'debtLeasing.schedule.residual' | translate }}</th>
                  <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
                  <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of scheduleTable.data; track row.id) {
                  <tr [attr.data-test]="'installment-' + row.installment_number">
                    <td class="num">
                      {{ row.installment_number }}
                      @if (row.is_recalculated) {
                        <nz-tag nzColor="blue">{{
                          'debtLeasing.schedule.recalculated' | translate
                        }}</nz-tag>
                      }
                    </td>
                    <td>{{ row.due_date | appDate: 'regional' }}</td>
                    <td class="num">{{ row.day_count_days }}</td>
                    <td class="num">{{ row.applied_annual_rate_percent }} %</td>
                    <td class="num">
                      {{ row.total_installment_amount | appMoney: loan.currency }}
                    </td>
                    <td class="num">{{ row.principal_share | appMoney: loan.currency }}</td>
                    <td class="num">{{ row.interest_share | appMoney: loan.currency }}</td>
                    <td class="num">{{ row.closing_principal | appMoney: loan.currency }}</td>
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
                            [nzLoading]="store.saving()"
                            (click)="
                              run(
                                store.post(loan.id, row.installment_number),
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
                            [nzLoading]="store.saving()"
                            (click)="
                              run(
                                store.markPaid(loan.id, row.installment_number),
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
            @if (!store.detailLoading() && store.schedule().length === 0) {
              <nz-empty [nzNotFoundContent]="'debtLeasing.empty.schedule' | translate"></nz-empty>
            }

            @if (loan.jurisdiction === 'IT') {
              <app-dl-loan-rol />
            }
          </nz-spin>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class LoanDetailComponent {
  readonly edit = output<void>();
  readonly simulate = output<void>();

  protected readonly store = inject(LoansStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);
  protected readonly outcome = signal<DlOutcome | null>(null);
  protected readonly statusColor = loanStatusColor;
  protected readonly installmentColor = installmentStatusColor;
  protected readonly alertType = severityAlertType;
  protected readonly findingText = findingKey;

  /** The usury badge: the finding of the API that tells where the TAEG / ISC stands against the TEGM threshold. */
  protected readonly usury = computed(() => {
    const finding = (this.store.compliance()?.findings ?? []).find(
      (item) => item.code.startsWith('usury_threshold') || item.code === 'tegm_reference_missing',
    );
    return finding === undefined
      ? null
      : { code: finding.code, params: finding.params, color: severityColor(finding.severity) };
  });

  /** Only the next installment in order can be posted (the API refuses a gap). */
  protected canPost(row: DlInstallment): boolean {
    return row.payment_status === 'scheduled' && this.store.nextToPost()?.id === row.id;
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
