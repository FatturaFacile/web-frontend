import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SVY_AUTHORITIES,
  SVY_STATUSES,
  SvyAuthority,
  SvyObligation,
  SvyObligationPayload,
  SvySeedCalendarPayload,
  SvySeedCalendarResult,
  SvyStatus,
  SvySurveyCode,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SvyObligationFormComponent } from './statistical-surveys-obligation-form.component';
import { SvySeedCalendarComponent } from './statistical-surveys-seed-calendar.component';
import { SvySubmissionComponent } from './statistical-surveys-submission.component';
import { SvyCatalogStore, SvyObligationsStore, SvyRunStore } from './statistical-surveys.stores';
import {
  authorityFlag,
  canCompile,
  canDownload,
  deadlineColor,
  deadlineSeverity,
  feedbackOf,
  plausibilityColor,
  SVY_UNKNOWN_ERROR_KEY,
  SvyFeedback,
  statusColor,
  surveysOf,
  yearOptions,
} from './statistical-surveys.util';

/**
 * Obligations dashboard of the Official Statistical Surveys Center: the KPI cards, the filters, and the table of obligations
 * (UST/BFS Switzerland and ISTAT Italy) with the actions to compile the questionnaire, inspect it, download the official file
 * and register the protocol receipt. It also opens the annual calendar generator and the obligation form.
 */
@Component({
  selector: 'app-svy-obligations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    SvyObligationFormComponent,
    SvySeedCalendarComponent,
    SvySubmissionComponent,
    TranslatePipe,
  ],
  providers: [SvyObligationsStore, SvyRunStore],
  styleUrl: './statistical-surveys.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.STATSURVEYS_DASHBOARD' | translate"
      [subtitle]="'STATSURVEY.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('STATSURVEY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <div class="kpi-grid" data-test="kpis">
      <nz-card data-test="kpi-active">
        <nz-statistic
          [nzTitle]="'STATSURVEY.UI.kpi.active' | translate"
          [nzValue]="store.dashboard()?.active ?? 0"
        ></nz-statistic>
      </nz-card>
      <nz-card data-test="kpi-upcoming">
        <nz-statistic
          [nzTitle]="'STATSURVEY.UI.kpi.upcoming' | translate"
          [nzValue]="store.dashboard()?.upcoming_30_days ?? 0"
        ></nz-statistic>
      </nz-card>
      <nz-card
        data-test="kpi-sanctionable"
        [class.kpi-alert]="(store.dashboard()?.sanctionable_alerts ?? 0) > 0"
      >
        <nz-statistic
          [nzTitle]="'STATSURVEY.UI.kpi.sanctionable' | translate"
          [nzValue]="store.dashboard()?.sanctionable_alerts ?? 0"
        ></nz-statistic>
        <span class="hint">{{ 'STATSURVEY.UI.kpi.sanctionableHint' | translate }}</span>
      </nz-card>
      <nz-card data-test="kpi-submitted">
        <nz-statistic
          [nzTitle]="'STATSURVEY.UI.kpi.submitted' | translate"
          [nzValue]="store.dashboard()?.submitted ?? 0"
        ></nz-statistic>
      </nz-card>
      <nz-card data-test="kpi-overdue" [class.kpi-alert]="(store.dashboard()?.overdue ?? 0) > 0">
        <nz-statistic
          [nzTitle]="'STATSURVEY.UI.kpi.overdue' | translate"
          [nzValue]="store.dashboard()?.overdue ?? 0"
        ></nz-statistic>
      </nz-card>
    </div>

    <div class="toolbar">
      <label class="field" for="ss-filter-authority">
        <span>{{ 'STATSURVEY.UI.field.authority' | translate }}</span>
        <nz-select
          nzId="ss-filter-authority"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="authority()"
          (ngModelChange)="onAuthority($event)"
        >
          @for (item of authorities; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'STATSURVEY.V.AUTHORITY.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ss-filter-survey">
        <span>{{ 'STATSURVEY.UI.field.survey' | translate }}</span>
        <nz-select
          nzId="ss-filter-survey"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="survey()"
          (ngModelChange)="survey.set($event ?? null); apply()"
        >
          @for (item of surveyOptions(); track item.survey_code) {
            <nz-option
              [nzValue]="item.survey_code"
              [nzLabel]="'STATSURVEY.V.SURVEY.' + item.survey_code | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ss-filter-year">
        <span>{{ 'STATSURVEY.UI.field.referenceYear' | translate }}</span>
        <nz-select
          nzId="ss-filter-year"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="year()"
          (ngModelChange)="year.set($event ?? null); apply()"
        >
          @for (item of years; track item) {
            <nz-option [nzValue]="item" [nzLabel]="'' + item"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ss-filter-status">
        <span>{{ 'STATSURVEY.UI.field.status' | translate }}</span>
        <nz-select
          nzId="ss-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); apply()"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'STATSURVEY.V.STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button data-test="seed-calendar" (click)="openSeed()">
        {{ 'STATSURVEY.UI.action.seedCalendar' | translate }}
      </button>
      <button nz-button nzType="primary" data-test="new-obligation" (click)="openForm(null)">
        {{ 'STATSURVEY.UI.action.newObligation' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
        [nzNoResult]="'STATSURVEY.UI.empty.obligations' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'STATSURVEY.UI.column.survey' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.period' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.mandatoryDeadline' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.status' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.plausibility' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.protocolNumber' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            @let due = deadline(item);
            <tr data-test="obligation-row">
              <td>
                <span class="authority-flag" aria-hidden="true">{{ flag(item.authority) }}</span>
                {{ 'STATSURVEY.V.SURVEY.' + item.survey_code | translate }}
                @if (item.is_sanctionable) {
                  <nz-tag nzColor="red" data-test="sanctionable-tag">{{
                    'STATSURVEY.UI.field.sanctionableShort' | translate
                  }}</nz-tag>
                }
                <br />
                <span class="hint">{{
                  'STATSURVEY.V.AUTHORITY.' + item.authority | translate
                }}</span>
              </td>
              <td>
                {{ item.reference_period }}
                <br />
                <span class="hint">{{
                  'STATSURVEY.V.PERIODICITY.' + item.periodicity | translate
                }}</span>
              </td>
              <td>
                {{ item.mandatory_deadline | date: 'mediumDate' }}
                <nz-tag [nzColor]="due.color" data-test="deadline-tag">{{
                  due.key | translate: due.params
                }}</nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(item.status)">{{
                  'STATSURVEY.V.STATUS.' + item.status | translate
                }}</nz-tag>
              </td>
              <td>
                @if (item.latest_run; as latest) {
                  <nz-tag [nzColor]="plausibilityColor(latest.plausibility_status)">{{
                    'STATSURVEY.V.PLAUSIBILITY_STATUS.' + latest.plausibility_status | translate
                  }}</nz-tag>
                } @else {
                  —
                }
              </td>
              <td>{{ item.latest_run?.protocol_receipt_number ?? '—' }}</td>
              <td>
                <div class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="compile"
                    [disabled]="!canCompile(item) || busyId() === item.id"
                    [nzLoading]="busyId() === item.id"
                    (click)="compile(item)"
                  >
                    {{ 'STATSURVEY.UI.action.compileNow' | translate }}
                  </button>
                  @if (item.latest_run; as latest) {
                    <a
                      nz-button
                      nzSize="small"
                      data-test="inspect"
                      [routerLink]="['/statistical-surveys/runs', latest.id]"
                      >{{ 'STATSURVEY.UI.action.inspect' | translate }}</a
                    >
                  } @else {
                    <button nz-button nzSize="small" data-test="inspect" disabled>
                      {{ 'STATSURVEY.UI.action.inspect' | translate }}
                    </button>
                  }
                  <button
                    nz-button
                    nzSize="small"
                    data-test="download"
                    [disabled]="!canDownload(item)"
                    (click)="download(item)"
                  >
                    {{ 'STATSURVEY.UI.action.downloadFile' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="receipt"
                    [disabled]="item.latest_run === null"
                    (click)="registerReceipt(item)"
                  >
                    {{ 'STATSURVEY.UI.action.registerReceipt' | translate }}
                  </button>
                  <button nz-button nzSize="small" data-test="edit" (click)="openForm(item)">
                    {{ 'STATSURVEY.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    data-test="delete"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'STATSURVEY.UI.obligation.confirmDelete' | translate"
                    (nzOnConfirm)="remove(item)"
                  >
                    {{ 'STATSURVEY.UI.action.delete' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-svy-obligation-form
      [open]="formOpen()"
      [obligation]="editing()"
      [saving]="saving()"
      [error]="dialogError()"
      (save)="saveObligation($event)"
      (closed)="formOpen.set(false)"
    ></app-svy-obligation-form>

    <app-svy-seed-calendar
      [open]="seedOpen()"
      [saving]="saving()"
      [error]="dialogError()"
      [result]="seedResult()"
      (generate)="seed($event)"
      (closed)="seedOpen.set(false)"
    ></app-svy-seed-calendar>

    <app-svy-submission
      [open]="submissionOpen()"
      (submitted)="store.refresh()"
      (closed)="submissionOpen.set(false)"
    ></app-svy-submission>
  `,
})
export class SvyObligationsComponent implements OnInit {
  protected readonly store = inject(SvyObligationsStore);
  private readonly runStore = inject(SvyRunStore);
  private readonly catalog = inject(SvyCatalogStore);
  private readonly router = inject(Router);

  protected readonly authorities = SVY_AUTHORITIES;
  protected readonly statuses = SVY_STATUSES;
  protected readonly years = yearOptions();
  protected readonly flag = authorityFlag;
  protected readonly statusColor = statusColor;
  protected readonly plausibilityColor = plausibilityColor;
  protected readonly canCompile = canCompile;
  protected readonly canDownload = canDownload;

  protected readonly authority = signal<SvyAuthority | null>(null);
  protected readonly survey = signal<SvySurveyCode | null>(null);
  protected readonly year = signal<number | null>(new Date().getFullYear());
  protected readonly status = signal<SvyStatus | null>(null);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<SvyObligation | null>(null);
  protected readonly seedOpen = signal(false);
  protected readonly seedResult = signal<SvySeedCalendarResult | null>(null);
  protected readonly submissionOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly dialogError = signal<SvyFeedback | null>(null);
  protected readonly feedback = signal<SvyFeedback | null>(null);

  protected readonly surveyOptions = computed(() =>
    surveysOf(this.catalog.catalog(), this.authority()),
  );

  async ngOnInit(): Promise<void> {
    await Promise.all([this.catalog.load(), this.apply()]);
  }

  protected apply(): Promise<void> {
    return this.store.load({
      authority: this.authority() ?? '',
      survey_code: this.survey() ?? '',
      reference_year: this.year(),
      status: this.status() ?? '',
    });
  }

  protected goTo(page: number): Promise<void> {
    return this.store.load({ page });
  }

  /** A survey of another authority is dropped from the filter. */
  protected onAuthority(authority: SvyAuthority | null): void {
    this.authority.set(authority ?? null);
    const survey = this.survey();
    if (survey !== null && !this.surveyOptions().some((option) => option.survey_code === survey)) {
      this.survey.set(null);
    }
    void this.apply();
  }

  /** The label of the deadline: the days left, the days overdue, or done once handed over. */
  protected deadline(obligation: SvyObligation): {
    key: string;
    params: Record<string, number>;
    color: string;
  } {
    const severity = deadlineSeverity(obligation);
    const color = deadlineColor(severity);
    const days = Math.abs(obligation.days_to_deadline);
    switch (severity) {
      case 'done':
        return { key: 'STATSURVEY.UI.deadline.done', params: {}, color };
      case 'overdue':
        return { key: 'STATSURVEY.UI.deadline.overdueDays', params: { days }, color };
      default:
        return { key: 'STATSURVEY.UI.deadline.inDays', params: { days }, color };
    }
  }

  // --- Row actions ---

  protected async compile(obligation: SvyObligation): Promise<void> {
    this.busyId.set(obligation.id);
    const outcome = await this.store.compile(obligation.id);
    this.busyId.set(null);
    if (outcome.ok && outcome.runId !== null) {
      await this.router.navigate(['/statistical-surveys/runs', outcome.runId]);
      return;
    }
    this.feedback.set(feedbackOf(outcome, SVY_UNKNOWN_ERROR_KEY));
  }

  protected async download(obligation: SvyObligation): Promise<void> {
    if (obligation.latest_run === null) {
      return;
    }
    const outcome = await this.store.download(obligation.latest_run.id);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, SVY_UNKNOWN_ERROR_KEY));
  }

  /** The modal works on the run of the store, so the run is read before the modal opens. */
  protected async registerReceipt(obligation: SvyObligation): Promise<void> {
    if (obligation.latest_run === null) {
      return;
    }
    await this.runStore.load(obligation.latest_run.id);
    if (this.runStore.run() === null) {
      this.feedback.set({
        type: 'error',
        key: SVY_UNKNOWN_ERROR_KEY,
        text: this.runStore.error()?.message ?? null,
      });
      return;
    }
    this.submissionOpen.set(true);
  }

  protected async remove(obligation: SvyObligation): Promise<void> {
    const outcome = await this.store.remove(obligation.id);
    this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.obligationDeleted'));
  }

  // --- Forms ---

  protected openForm(obligation: SvyObligation | null): void {
    this.editing.set(obligation);
    this.dialogError.set(null);
    this.formOpen.set(true);
  }

  protected async saveObligation(payload: SvyObligationPayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const editing = this.editing();
    const outcome =
      editing === null
        ? await this.store.create(payload)
        : await this.store.update(editing.id, payload);
    this.saving.set(false);

    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.obligationSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.obligationSaved'));
  }

  protected openSeed(): void {
    this.seedResult.set(null);
    this.dialogError.set(null);
    this.seedOpen.set(true);
  }

  protected async seed(payload: SvySeedCalendarPayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.seedCalendar(payload);
    this.saving.set(false);
    this.seedResult.set(outcome.result);
    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.calendarSeeded'));
    }
  }
}
