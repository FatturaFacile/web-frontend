import { DecimalPipe, KeyValuePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import {
  FleetFiscalApiService,
  FleetFringeCalculation,
  FleetFringeResult,
  FleetFringeTotals,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { currentPeriod, PAYROLL_STATUS_COLORS, periodOf } from './fleet-fiscal.util';
import { apiErrorText } from './fleet.util';

/** Fringe benefit and fiscal deductibility matrix (Mod 110): the monthly calculation for IT (ACI) and CH (0.9%), its hand-over to payroll and to the Swiss VAT return. */
@Component({
  selector: 'app-fleet-fringe-benefit',
  styleUrl: './fleet.scss',
  imports: [
    DecimalPipe,
    KeyValuePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
  ],
  template: `
    <app-page-header
      [title]="'FLEET_FISCAL.FRINGE_TITLE' | translate"
      [subtitle]="'FLEET_FISCAL.FRINGE_SUBTITLE' | translate"
    ></app-page-header>

    <div class="toolbar">
      <nz-date-picker
        nzMode="month"
        [ngModel]="monthDate()"
        (ngModelChange)="onMonth($event)"
        [attr.aria-label]="'FLEET_FISCAL.PERIOD' | translate"
      ></nz-date-picker>
      <button nz-button nzType="primary" [nzLoading]="busy()" (click)="calculate(true)">
        {{ 'FLEET_FISCAL.CALCULATE_SYNC' | translate }}
      </button>
      <button nz-button [disabled]="busy()" (click)="calculate(false)">
        {{ 'FLEET_FISCAL.CALCULATE_ONLY' | translate }}
      </button>
      <span class="spacer"></span>
      <button nz-button [disabled]="busy() || !hasSwiss()" (click)="registerVat()">
        {{ 'FLEET_FISCAL.REGISTER_VAT' | translate }}
      </button>
    </div>

    @for (item of totals() | keyvalue; track item.key) {
      <div class="stats-grid">
        <nz-card
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.TOTAL_GROSS_' + item.key | translate"
            [nzValue]="(item.value.gross_benefit | number: '1.2-2') + ' ' + item.value.currency"
          ></nz-statistic
        ></nz-card>
        <nz-card
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.TOTAL_WITHHOLDING' | translate"
            [nzValue]="
              (item.value.employee_withholding | number: '1.2-2') + ' ' + item.value.currency
            "
          ></nz-statistic
        ></nz-card>
        <nz-card
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.TOTAL_NET' | translate"
            [nzValue]="(item.value.net_benefit | number: '1.2-2') + ' ' + item.value.currency"
          ></nz-statistic
        ></nz-card>
        @if (item.key === 'CH') {
          <nz-card
            ><nz-statistic
              [nzTitle]="'FLEET_FISCAL.TOTAL_VAT_SHARE' | translate"
              [nzValue]="
                (item.value.vat_private_share | number: '1.2-2') + ' ' + item.value.currency
              "
            ></nz-statistic
          ></nz-card>
        }
      </div>
    }

    @for (problem of skipped(); track problem.assignment_id) {
      <nz-alert
        class="alert-gap"
        nzType="warning"
        nzShowIcon
        [nzMessage]="problem.license_plate + ': ' + problem.message"
      ></nz-alert>
    }

    @if (vatMessage(); as text) {
      <nz-alert class="alert-gap" nzType="success" nzShowIcon [nzMessage]="text"></nz-alert>
    }

    <nz-card class="main-card">
      <nz-table
        #table
        [nzData]="results()"
        [nzLoading]="loading()"
        nzSize="small"
        [nzPageSize]="25"
      >
        <thead>
          <tr>
            <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
            <th>{{ 'FLEET_FISCAL.EMPLOYEE' | translate }}</th>
            <th>{{ 'FLEET_FISCAL.JURISDICTION' | translate }}</th>
            <th>{{ 'FLEET_FISCAL.REGIME' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.BASE_AMOUNT' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.PERCENT' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.DAYS' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.GROSS_BENEFIT' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.WITHHOLDING' | translate }}</th>
            <th class="num">{{ 'FLEET_FISCAL.NET_BENEFIT' | translate }}</th>
            <th>{{ 'FLEET_FISCAL.PAYROLL' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.vehicle?.license_plate }}</td>
              <td>{{ row.employee?.full_name ?? '-' }}</td>
              <td>{{ 'FLEET_FISCAL.JURISDICTION_' + row.jurisdiction | translate }}</td>
              <td>{{ 'FLEET_FISCAL.REGIME_' + row.regime.toUpperCase() | translate }}</td>
              <td class="num">{{ row.base_amount | number: '1.2-2' }}</td>
              <td class="num">{{ row.percentage | number: '1.0-2' }}%</td>
              <td class="num">{{ row.assigned_days }}/{{ row.days_in_month }}</td>
              <td class="num">{{ row.gross_benefit | number: '1.2-2' }}</td>
              <td class="num">{{ row.employee_withholding | number: '1.2-2' }}</td>
              <td class="num">
                <strong>{{ row.net_benefit | number: '1.2-2' }}</strong> {{ row.currency }}
              </td>
              <td>
                <nz-tag
                  [nzColor]="statusColors[row.payroll_status]"
                  nz-tooltip
                  [nzTooltipTitle]="row.payroll_message ?? ''"
                >
                  {{ 'FLEET_FISCAL.PAYROLL_' + row.payroll_status.toUpperCase() | translate }}
                </nz-tag>
                <span class="muted">{{
                  (row.jurisdiction === 'IT'
                    ? 'FLEET_FISCAL.PAYROLL_TARGET_IT'
                    : 'FLEET_FISCAL.PAYROLL_TARGET_CH'
                  ) | translate
                }}</span>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && results().length === 0) {
        <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_FRINGE' | translate"></nz-empty>
      }
    </nz-card>
  `,
})
export class FleetFringeBenefitComponent implements OnInit {
  private readonly api = inject(FleetFiscalApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly statusColors = PAYROLL_STATUS_COLORS;

  readonly period = signal(currentPeriod());
  readonly monthDate = signal<Date>(new Date());
  readonly results = signal<FleetFringeResult[]>([]);
  readonly totals = signal<Record<string, FleetFringeTotals>>({});
  readonly skipped = signal<FleetFringeCalculation['skipped']>([]);
  readonly vatMessage = signal<string | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);

  hasSwiss(): boolean {
    return this.results().some((row) => row.jurisdiction === 'CH');
  }

  ngOnInit(): void {
    this.load();
  }

  onMonth(date: Date | null): void {
    this.monthDate.set(date ?? new Date());
    this.period.set(periodOf(date));
    this.skipped.set([]);
    this.vatMessage.set(null);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.getFringeBenefits(this.period()).subscribe({
      next: (response) => {
        this.results.set(response.data);
        this.totals.set(response.meta.totals);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR'));
      },
    });
  }

  calculate(sync: boolean): void {
    this.busy.set(true);
    this.api.calculateFringeBenefits(this.period(), sync).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.skipped.set(response.data.skipped);
        this.message.success(
          this.translate.instant(
            sync ? 'FLEET_FISCAL.CALCULATED_SYNCED' : 'FLEET_FISCAL.CALCULATED',
          ),
        );
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        );
      },
    });
  }

  registerVat(): void {
    const year = Number(this.period().slice(0, 4));
    this.busy.set(true);
    this.api.registerSwissVat(year).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.vatMessage.set(
          this.translate.instant(`FLEET_FISCAL.VAT_${response.data.status.toUpperCase()}`, {
            year,
            amount: response.data.amount_chf,
          }),
        );
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        );
      },
    });
  }
}
