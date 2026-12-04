import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DOCK_LIABILITIES, DOCK_MILESTONES, DockDwellRecord, DockLiability } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DockCertificateModalComponent } from './dock-certificate-modal.component';
import { DockDwellStore } from './dock-scheduling.stores';
import {
  activeFilters,
  addDays,
  DockProblem,
  dateTimeLabel,
  isoDate,
  liabilityColor,
  parseIsoDate,
} from './dock-scheduling.util';

/**
 * Dwell time compliance and demurrage audit: every visit with the minutes lost before the dock and at the dock, the share of the delay that
 * belongs to the carrier (arrival outside the booked window) and the immutable timestamps of the milestones, with the certificate to print.
 */
@Component({
  selector: 'app-dwell-compliance',
  imports: [
    DecimalPipe,
    DockCertificateModalComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [DockDwellStore],
  styleUrl: './dock-scheduling.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DOCK_DWELL' | translate"
      [subtitle]="'DOCK_SCHEDULING.UI.dwell_hint' | translate"
    ></app-page-header>

    @if (feedback(); as problem) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.save_error' | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as problem) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.date_from' | translate }}</span>
        <nz-date-picker data-test="date-from" [(ngModel)]="dateFrom"></nz-date-picker>
      </label>
      <label class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.date_to' | translate }}</span>
        <nz-date-picker data-test="date-to" [(ngModel)]="dateTo"></nz-date-picker>
      </label>
      <label class="field grow">
        <span>{{ 'DOCK_SCHEDULING.UI.carrier' | translate }}</span>
        <input nz-input data-test="carrier" [(ngModel)]="carrier" (keydown.enter)="reload(1)" />
      </label>
      <label class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.liability' | translate }}</span>
        <nz-select nzAllowClear data-test="liability" [(ngModel)]="liability">
          @for (value of liabilities; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'DOCK_SCHEDULING.UI.LIABILITY.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button nzType="primary" type="button" data-test="apply" (click)="reload(1)">
        {{ 'DOCK_SCHEDULING.UI.search' | translate }}
      </button>
    </div>

    @if (store.kpis(); as kpis) {
      <div class="kpi-grid" data-test="kpis">
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_total' | translate"
            [nzValue]="kpis.total_records"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_on_time' | translate"
            [nzValue]="(kpis.on_time_carrier_rate | number: '1.0-1') ?? ''"
            nzSuffix="%"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_avg_dwell' | translate"
            [nzValue]="(kpis.average_dwell_minutes | number: '1.0-0') ?? ''"
            [nzSuffix]="'DOCK_SCHEDULING.UI.min_suffix' | translate"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small" [class.danger]="kpis.breaches_over_grace > 0">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_breaches' | translate"
            [nzValue]="kpis.breaches_over_grace"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_rejected' | translate"
            [nzValue]="kpis.demurrage_claims_rejected_late_arrival"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small" [class.warn]="kpis.facility_delay_count > 0">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_facility' | translate"
            [nzValue]="kpis.facility_delay_count"
          ></nz-statistic>
        </nz-card>
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="dwell-table"
        [nzData]="store.items()"
        [nzFrontPagination]="false"
        [nzTotal]="store.meta()?.total ?? store.items().length"
        [nzPageIndex]="store.meta()?.page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzNoResult]="'DOCK_SCHEDULING.UI.empty' | translate"
        (nzPageIndexChange)="reload($event)"
      >
        <thead>
          <tr>
            <th>{{ 'DOCK_SCHEDULING.UI.booking_reference' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.carrier' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.window' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.arrival' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.carrier_delay' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.waiting_before_dock' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.active_operation' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.total_dwell' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.excess_dwell' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.liability' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (record of store.items(); track record.appointment_id) {
            <tr data-test="dwell-row">
              <td>{{ record.booking_reference }}</td>
              <td>{{ record.carrier_company_name ?? '' }} {{ record.tractor_plate ?? '' }}</td>
              <td>
                {{ stamp(record.scheduled_window_start) }} –
                {{ stamp(record.scheduled_window_end) }}
              </td>
              <td>{{ stamp(record.actual_arrival_at) }}</td>
              <td class="num">{{ record.carrier_delay_minutes }}</td>
              <td class="num">{{ record.waiting_before_dock_minutes }}</td>
              <td class="num">{{ record.active_operation_minutes }}</td>
              <td class="num">{{ record.total_yard_dwell_minutes }}</td>
              <td class="num">
                <span [class.error-text]="record.excess_dwell_minutes > 0">{{
                  record.excess_dwell_minutes
                }}</span>
              </td>
              <td>
                <nz-tag
                  [nzColor]="liabilityColor(record.liability_classification)"
                  data-test="liability-tag"
                >
                  {{
                    'DOCK_SCHEDULING.UI.LIABILITY.' + record.liability_classification | translate
                  }}
                </nz-tag>
                @if (!record.chain_valid) {
                  <nz-tag nzColor="red" data-test="chain-broken">{{
                    'DOCK_SCHEDULING.UI.chain_broken' | translate
                  }}</nz-tag>
                }
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="toggle"
                  (click)="toggle(record)"
                >
                  {{
                    (isOpen(record)
                      ? 'DOCK_SCHEDULING.UI.hide_details'
                      : 'DOCK_SCHEDULING.UI.details'
                    ) | translate
                  }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="certificate"
                  (click)="certificate(record)"
                >
                  {{ 'DOCK_SCHEDULING.UI.certificate' | translate }}
                </button>
              </td>
            </tr>
            @if (isOpen(record)) {
              <tr data-test="breakdown">
                <td colspan="11">
                  <dl class="milestones">
                    @for (milestone of milestones; track milestone) {
                      <dt>{{ 'DOCK_SCHEDULING.UI.MILESTONE.' + milestone | translate }}</dt>
                      <dd>{{ stamp(record.milestones[milestone]) || '-' }}</dd>
                    }
                  </dl>
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-dock-certificate-modal
      [certificate]="store.certificate()"
      (closed)="store.closeCertificate()"
    />
  `,
})
export class DwellComplianceComponent implements OnInit {
  protected readonly store = inject(DockDwellStore);

  protected readonly liabilities = DOCK_LIABILITIES;
  protected readonly milestones = DOCK_MILESTONES;
  protected readonly liabilityColor = liabilityColor;
  protected readonly stamp = dateTimeLabel;

  protected dateFrom: Date | null = parseIsoDate(addDays(isoDate(new Date()), -30));
  protected dateTo: Date | null = new Date();
  protected carrier = '';
  protected liability: DockLiability | null = null;

  protected readonly feedback = signal<DockProblem | null>(null);
  private readonly openIds = signal<ReadonlySet<string>>(new Set());

  ngOnInit(): void {
    void this.reload(1);
  }

  protected reload(page: number): Promise<void> {
    return this.store.load(
      activeFilters({
        date_from: this.dateFrom ? isoDate(this.dateFrom) : undefined,
        date_to: this.dateTo ? isoDate(this.dateTo) : undefined,
        carrier: this.carrier.trim(),
        liability: this.liability ?? undefined,
        page,
      }),
    );
  }

  protected isOpen(record: DockDwellRecord): boolean {
    return this.openIds().has(record.appointment_id);
  }

  protected toggle(record: DockDwellRecord): void {
    this.openIds.update((current) => {
      const next = new Set(current);
      if (!next.delete(record.appointment_id)) {
        next.add(record.appointment_id);
      }
      return next;
    });
  }

  protected async certificate(record: DockDwellRecord): Promise<void> {
    const outcome = await this.store.openCertificate(record.appointment_id);
    if (!outcome.ok) {
      this.feedback.set(outcome.problem);
    }
  }
}
