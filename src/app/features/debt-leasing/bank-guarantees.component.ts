import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DL_GUARANTEE_PURPOSES,
  DL_GUARANTEE_STATUSES,
  DlAlert,
  DlCommission,
  DlFacility,
  DlGuarantee,
  PermissionsService,
  TranslateService,
} from '@core';
import {
  AppMoneyPipe,
  DateFormatPipe,
  DecimalFormatPipe,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import {
  alertKey,
  asNumber,
  DEBT_LEASING_MODULE,
  DlOutcome,
  guaranteeStatusColor,
  severityAlertType,
  utilizationStatus,
} from './debt-leasing.util';
import { FacilityFormComponent } from './facility-form.component';
import { GuaranteeFormComponent } from './guarantee-form.component';
import { GuaranteeReleaseComponent, GuaranteeTransition } from './guarantee-release.component';
import { GuaranteesStore } from './guarantees.store';
import { DebtLeasingLookupsStore } from './lookups.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/**
 * Bank guarantees: the open alerts (expiry, renewal notice, release due, facility utilization) with a manual check, the facilities
 * (castelletto) with their utilization, the register with the release / escussion workflow, the commission forecast by month and
 * the commission schedule of each guarantee.
 */
@Component({
  selector: 'app-dl-bank-guarantees',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    DecimalFormatPipe,
    FacilityFormComponent,
    FormsModule,
    GuaranteeFormComponent,
    GuaranteeReleaseComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    OutcomeAlertComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [GuaranteesStore, DebtLeasingLookupsStore],
  styleUrl: './debt-leasing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DEBT_LEASING_GUARANTEES' | translate"
      [subtitle]="'debtLeasing.guarantee.subtitle' | translate"
    ></app-page-header>

    <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <section [attr.aria-label]="'debtLeasing.guarantee.alerts' | translate" data-test="alerts">
      <div class="toolbar">
        <h3 class="section-title">{{ 'debtLeasing.guarantee.alerts' | translate }}</h3>
        <span class="spacer"></span>
        @if (canWrite) {
          <button
            nz-button
            type="button"
            data-test="run-check"
            [nzLoading]="store.saving()"
            (click)="checkNow()"
          >
            {{ 'debtLeasing.action.runCheck' | translate }}
          </button>
        }
      </div>
      @if (store.lastCheck(); as check) {
        <p class="muted" data-test="last-check">
          {{
            'debtLeasing.guarantee.checkResult'
              | translate
                : {
                    guarantees: check.guarantees_checked,
                    alerts: check.alerts_created,
                    facilities: check.facilities_checked,
                  }
          }}
        </p>
      }
      @for (alert of store.alerts(); track alert.id) {
        <div class="toolbar" [attr.data-test]="'alert-' + alert.id">
          <nz-alert
            class="spacer"
            nzShowIcon
            [nzType]="alertType(alert.severity)"
            [nzMessage]="alertText(alert) | translate: alertParams(alert)"
            [nzDescription]="alert.due_date | appDate: 'regional'"
          ></nz-alert>
          @if (canWrite && alert.status !== 'acknowledged') {
            <button
              nz-button
              nzSize="small"
              type="button"
              data-test="acknowledge"
              (click)="acknowledge(alert)"
            >
              {{ 'debtLeasing.action.acknowledge' | translate }}
            </button>
          }
        </div>
      } @empty {
        <p class="muted" data-test="no-alerts">
          {{ 'debtLeasing.guarantee.noAlerts' | translate }}
        </p>
      }
    </section>

    <section [attr.aria-label]="'debtLeasing.guarantee.facilities' | translate">
      <div class="toolbar">
        <h3 class="section-title">{{ 'debtLeasing.guarantee.facilities' | translate }}</h3>
        <span class="spacer"></span>
        @if (canWrite) {
          <button nz-button type="button" data-test="create-facility" (click)="editFacility(null)">
            {{ 'debtLeasing.action.newFacility' | translate }}
          </button>
        }
      </div>
      <div class="facility-grid" data-test="facilities">
        @for (facility of store.facilities(); track facility.id) {
          <article class="kpi" [attr.data-test]="'facility-' + facility.code">
            <strong>{{ facility.code }}</strong>
            <span class="muted">{{ facility.issuer_name ?? '—' }}</span>
            <nz-progress
              [nzPercent]="percent(facility)"
              [nzStatus]="utilization(facility)"
              [attr.aria-label]="'debtLeasing.guarantee.utilization' | translate"
            ></nz-progress>
            <small class="kpi-sub">
              {{
                'debtLeasing.guarantee.utilizationLine'
                  | translate
                    : {
                        used: (facility.used_amount | appMoney: facility.currency),
                        ceiling: (facility.ceiling_amount | appMoney: facility.currency),
                        available: (facility.available_amount | appMoney: facility.currency),
                      }
              }}
            </small>
            @if (!facility.is_active) {
              <nz-tag>{{ 'debtLeasing.field.inactive' | translate }}</nz-tag>
            }
            @if (canWrite) {
              <p>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit-facility"
                  (click)="editFacility(facility)"
                >
                  {{ 'debtLeasing.action.edit' | translate }}
                </button>
              </p>
            }
          </article>
        } @empty {
          <nz-empty [nzNotFoundContent]="'debtLeasing.empty.facilities' | translate"></nz-empty>
        }
      </div>
    </section>

    <section [attr.aria-label]="'debtLeasing.guarantee.register' | translate">
      <div class="toolbar">
        <h3 class="section-title">{{ 'debtLeasing.guarantee.register' | translate }}</h3>
        <label class="field" for="dl-g-status-filter">
          <span>{{ 'debtLeasing.field.status' | translate }}</span>
          <nz-select
            nzId="dl-g-status-filter"
            nzAllowClear
            [(ngModel)]="status"
            (ngModelChange)="reload()"
            data-test="status-filter"
          >
            @for (item of statuses; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'debtLeasing.enum.guaranteeStatus.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="dl-g-purpose-filter">
          <span>{{ 'debtLeasing.field.purpose' | translate }}</span>
          <nz-select
            nzId="dl-g-purpose-filter"
            nzAllowClear
            [(ngModel)]="purpose"
            (ngModelChange)="reload()"
            data-test="purpose-filter"
          >
            @for (item of purposes; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'debtLeasing.enum.purpose.' + item | translate"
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
            data-test="create-guarantee"
            (click)="editGuarantee(null)"
          >
            {{ 'debtLeasing.action.newGuarantee' | translate }}
          </button>
        }
      </div>
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table
          #table
          nzSize="small"
          data-test="guarantees"
          [nzFrontPagination]="false"
          [nzData]="store.guarantees()"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 15"
          [nzScroll]="{ x: '1200px' }"
          (nzPageIndexChange)="page($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'debtLeasing.field.guaranteeNumber' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.purpose' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.issuer' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.beneficiary' | translate }}</th>
              <th scope="col" class="num">
                {{ 'debtLeasing.field.guaranteedAmount' | translate }}
              </th>
              <th scope="col">{{ 'debtLeasing.field.expiryDate' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.facility' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
              <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of table.data; track item.id) {
              <tr [attr.data-test]="'guarantee-' + item.guarantee_number">
                <th scope="row">{{ item.guarantee_number }}</th>
                <td>
                  <nz-tag>{{
                    'debtLeasing.enum.purpose.' + item.guarantee_purpose | translate
                  }}</nz-tag>
                </td>
                <td>{{ item.issuer_name ?? '—' }}</td>
                <td>{{ item.beneficiary_name ?? '—' }}</td>
                <td class="num">{{ item.guaranteed_amount | appMoney: item.currency }}</td>
                <td>
                  {{ item.expiry_date | appDate: 'regional' }}
                  @if (item.renewal_notice_deadline) {
                    <small class="muted" data-test="renewal-notice">{{
                      'debtLeasing.guarantee.renewalNotice'
                        | translate: { date: (item.renewal_notice_deadline | appDate: 'regional') }
                    }}</small>
                  }
                </td>
                <td>{{ item.facility_code ?? '—' }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(item.status)">{{
                    'debtLeasing.enum.guaranteeStatus.' + item.status | translate
                  }}</nz-tag>
                </td>
                <td class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="commissions"
                    (click)="store.openCommissions(item)"
                  >
                    {{ 'debtLeasing.action.commissions' | translate }}
                  </button>
                  @if (canWrite && outstanding(item)) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="edit-guarantee"
                      (click)="editGuarantee(item)"
                    >
                      {{ 'debtLeasing.action.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="release"
                      (click)="transition(item, 'release')"
                    >
                      {{ 'debtLeasing.action.release' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-test="call"
                      (click)="transition(item, 'call')"
                    >
                      {{ 'debtLeasing.action.call' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!store.loading() && store.guarantees().length === 0) {
          <nz-empty [nzNotFoundContent]="'debtLeasing.empty.guarantees' | translate"></nz-empty>
        }
      </nz-spin>
    </section>

    <section [attr.aria-label]="'debtLeasing.guarantee.forecast' | translate">
      <h3 class="section-title">{{ 'debtLeasing.guarantee.forecast' | translate }}</h3>
      @if (store.forecast(); as forecast) {
        <nz-table
          #forecastTable
          nzSize="small"
          data-test="forecast"
          [nzData]="store.forecastMonths()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'debtLeasing.field.month' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.guarantee.commission' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of forecastTable.data; track row.month) {
              <tr [attr.data-test]="'forecast-' + row.month">
                <th scope="row">{{ row.month }}</th>
                <td class="num">{{ toNumber(row.amount) | appDecimal: 2 }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <p data-test="forecast-total">
          {{ 'debtLeasing.guarantee.forecastTotal' | translate }}:
          <strong>{{ toNumber(forecast.total) | appDecimal: 2 }}</strong>
        </p>
      }
    </section>

    <nz-drawer
      [nzVisible]="store.commissionsOf() !== null"
      [nzWidth]="720"
      [nzTitle]="'debtLeasing.guarantee.commissionSchedule' | translate"
      (nzOnClose)="store.openCommissions(null)"
    >
      <ng-container *nzDrawerContent>
        @if (store.commissionsOf(); as item) {
          <p>
            <strong>{{ item.guarantee_number }}</strong> · {{ item.commission_rate_percent }} %
            @if (item.renewal_notice_deadline) {
              ·
              {{
                'debtLeasing.guarantee.renewalNotice'
                  | translate: { date: (item.renewal_notice_deadline | appDate: 'regional') }
              }}
            }
          </p>
          <nz-table
            #commissionTable
            nzSize="small"
            data-test="commission-schedule"
            [nzData]="store.commissions()"
            [nzPageSize]="24"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'debtLeasing.guarantee.period' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.schedule.dueDate' | translate }}</th>
                <th scope="col" class="num">
                  {{ 'debtLeasing.guarantee.commission' | translate }}
                </th>
                <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
                <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of commissionTable.data; track row.id) {
                <tr [attr.data-test]="'commission-' + row.id">
                  <td>
                    {{ row.period_start_date | appDate: 'regional' }} →
                    {{ row.period_end_date | appDate: 'regional' }}
                  </td>
                  <td>{{ row.due_date | appDate: 'regional' }}</td>
                  <td class="num">{{ row.commission_amount | appMoney: item.currency }}</td>
                  <td>
                    <nz-tag [nzColor]="row.journal_entry_id ? 'green' : 'default'">{{
                      (row.journal_entry_id
                        ? 'debtLeasing.guarantee.commissionPosted'
                        : 'debtLeasing.guarantee.commissionOpen'
                      ) | translate
                    }}</nz-tag>
                  </td>
                  <td class="row-actions">
                    @if (canWrite && !row.journal_entry_id) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="post-commission"
                        (click)="postCommission(row)"
                      >
                        {{ 'debtLeasing.action.postToLedger' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <app-dl-guarantee-form
      [visible]="guaranteeFormOpen()"
      [guarantee]="editingGuarantee()"
      (closed)="guaranteeFormOpen.set(false)"
      (saved)="guaranteeFormOpen.set(false)"
    />
    <app-dl-facility-form
      [visible]="facilityFormOpen()"
      [facility]="editingFacility()"
      (closed)="facilityFormOpen.set(false)"
      (saved)="facilityFormOpen.set(false)"
    />
    <app-dl-guarantee-release
      [guarantee]="transitioning()"
      [mode]="transitionMode()"
      (closed)="transitioning.set(null)"
      (done)="transitioning.set(null)"
    />
  `,
})
export class BankGuaranteesComponent implements OnInit {
  protected readonly store = inject(GuaranteesStore);
  private readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);
  protected readonly statuses = DL_GUARANTEE_STATUSES;
  protected readonly purposes = DL_GUARANTEE_PURPOSES;
  protected readonly statusColor = guaranteeStatusColor;
  protected readonly alertType = severityAlertType;
  protected readonly toNumber = asNumber;

  protected status: string | null = null;
  protected purpose: string | null = null;

  protected readonly outcome = signal<DlOutcome | null>(null);
  protected readonly guaranteeFormOpen = signal(false);
  protected readonly editingGuarantee = signal<DlGuarantee | null>(null);
  protected readonly facilityFormOpen = signal(false);
  protected readonly editingFacility = signal<DlFacility | null>(null);
  protected readonly transitioning = signal<DlGuarantee | null>(null);
  protected readonly transitionMode = signal<GuaranteeTransition>('release');

  ngOnInit(): void {
    void this.lookups.loadAll();
    void this.store.loadAll();
  }

  protected reload(): void {
    void this.store.load(this.filters(1));
  }

  protected page(index: number): void {
    void this.store.load(this.filters(index));
  }

  private filters(page: number) {
    return {
      page,
      ...(this.status ? { status: this.status } : {}),
      ...(this.purpose ? { purpose: this.purpose } : {}),
    };
  }

  protected alertText(alert: DlAlert): string {
    return alertKey(alert.alert_type);
  }

  /** Only text and numbers go into the translation: the pipe takes no other value. */
  protected alertParams(alert: DlAlert): Record<string, string | number> {
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(alert.params)) {
      if (typeof value === 'string' || typeof value === 'number') {
        params[key] = value;
      }
    }
    return params;
  }

  protected percent(facility: DlFacility): number {
    return Math.min(100, Math.round(asNumber(facility.utilization_percent)));
  }

  protected utilization(facility: DlFacility): 'success' | 'normal' | 'exception' {
    return utilizationStatus(facility.utilization_percent);
  }

  /** A guarantee still outstanding can be changed, released or called. */
  protected outstanding(item: DlGuarantee): boolean {
    return (
      item.status === 'active' ||
      item.status === 'expiring_soon' ||
      item.status === 'pending_release'
    );
  }

  protected editGuarantee(item: DlGuarantee | null): void {
    this.editingGuarantee.set(item);
    this.guaranteeFormOpen.set(true);
  }

  protected editFacility(item: DlFacility | null): void {
    this.editingFacility.set(item);
    this.facilityFormOpen.set(true);
  }

  protected transition(item: DlGuarantee, mode: GuaranteeTransition): void {
    this.transitionMode.set(mode);
    this.transitioning.set(item);
  }

  protected async checkNow(): Promise<void> {
    this.report(await this.store.checkNow(), 'debtLeasing.message.guaranteesChecked');
  }

  protected async acknowledge(alert: DlAlert): Promise<void> {
    this.report(await this.store.acknowledge(alert.id), 'debtLeasing.message.alertAcknowledged');
  }

  protected async postCommission(row: DlCommission): Promise<void> {
    this.report(await this.store.postCommission(row.id), 'debtLeasing.message.commissionPosted');
  }

  private report(outcome: DlOutcome, successKey: string): void {
    if (outcome.ok) {
      this.outcome.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.outcome.set(outcome);
    }
  }
}
