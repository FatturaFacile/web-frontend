import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PW_VISIT_STATUSES,
  PW_VISIT_TYPES,
  PwVisit,
  PwVisitFilters,
  PwVisitStatus,
  PwVisitType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolVisitExecutionDrawerComponent } from './pool-visit-execution-drawer.component';
import { PoolVisitReportModalComponent } from './pool-visit-report-modal.component';
import { PoolWellnessLookupStore, PoolWellnessVisitsStore } from './pool-wellness.stores';
import {
  blankToNull,
  feedbackOf,
  invoiceChannelLabel,
  isValidPeriod,
  PwFeedback,
  visitStatusColor,
} from './pool-wellness.util';

/** Query filters of the visit list from the screen state. */
export interface PwVisitFilterState {
  status: PwVisitStatus | null;
  type: PwVisitType | null;
  installationId: string | null;
  from: string;
  to: string;
  zone: string;
}

export function visitFilters(state: PwVisitFilterState, page = 1): PwVisitFilters {
  return {
    status: state.status ?? '',
    visit_type: state.type ?? '',
    installation_id: state.installationId ?? '',
    from: state.from,
    to: state.to,
    zone: state.zone.trim(),
    page,
  };
}

/** What the reschedule dialog holds. */
export interface PwRescheduleDraft {
  scheduled_date: string;
  technician_id: string | null;
  crew_label: string;
}

/** The update request of a rescheduled visit: the date and the assignment. */
export function reschedulePayload(draft: PwRescheduleDraft): {
  scheduled_date: string;
  technician_id: string | null;
  crew_label: string | null;
} {
  return {
    scheduled_date: draft.scheduled_date,
    technician_id: draft.technician_id,
    crew_label: blankToNull(draft.crew_label),
  };
}

/** Visits of the maintenance routes: filter, execute in the field, reschedule or cancel, read the report and see what is still to be invoiced. */
@Component({
  selector: 'app-pool-wellness-visits',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    PoolTagComponent,
    PoolVisitExecutionDrawerComponent,
    PoolVisitReportModalComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessVisitsStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_VISITS' | translate"
      [subtitle]="'POOL.UI.visits.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="visits-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'POOL.UI.visits.tabVisits' | translate">
        <div class="toolbar">
          <label class="field" for="pw-visit-status-filter">
            <span>{{ 'POOL.UI.column.status' | translate }}</span>
            <nz-select
              nzId="pw-visit-status-filter"
              nzAllowClear
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="status()"
              (ngModelChange)="status.set($event ?? null); search()"
            >
              @for (option of statuses; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'POOL.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-visit-type-filter">
            <span>{{ 'POOL.UI.column.visitType' | translate }}</span>
            <nz-select
              nzId="pw-visit-type-filter"
              nzAllowClear
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="type()"
              (ngModelChange)="type.set($event ?? null); search()"
            >
              @for (option of types; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'POOL.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-visit-installation-filter">
            <span>{{ 'POOL.UI.field.installation' | translate }}</span>
            <nz-select
              nzId="pw-visit-installation-filter"
              nzAllowClear
              nzShowSearch
              [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
              [ngModel]="installationId()"
              (ngModelChange)="installationId.set($event ?? null); search()"
            >
              @for (installation of lookup.installations(); track installation.id) {
                <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-visit-from">
            <span>{{ 'POOL.UI.filter.from' | translate }}</span>
            <input
              nz-input
              id="pw-visit-from"
              type="date"
              [ngModel]="from()"
              (ngModelChange)="from.set($event); search()"
            />
          </label>
          <label class="field" for="pw-visit-to">
            <span>{{ 'POOL.UI.filter.to' | translate }}</span>
            <input
              nz-input
              id="pw-visit-to"
              type="date"
              [ngModel]="to()"
              (ngModelChange)="to.set($event); search()"
            />
          </label>
          <label class="field" for="pw-visit-zone">
            <span>{{ 'POOL.UI.field.zone' | translate }}</span>
            <input
              nz-input
              id="pw-visit-zone"
              [ngModel]="zone()"
              (ngModelChange)="zone.set($event)"
              (keyup.enter)="search()"
            />
          </label>
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #visits
            nzSize="small"
            [nzFrontPagination]="false"
            [nzData]="store.visits()"
            [nzTotal]="store.meta()?.total ?? 0"
            [nzPageSize]="store.meta()?.per_page ?? 25"
            [nzPageIndex]="store.meta()?.current_page ?? 1"
            [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
            [nzNoResult]="'POOL.UI.empty.visits' | translate"
            (nzPageIndexChange)="goTo($event)"
          >
            <thead>
              <tr>
                <th>{{ 'POOL.UI.column.number' | translate }}</th>
                <th>{{ 'POOL.UI.column.date' | translate }}</th>
                <th>{{ 'POOL.UI.field.installation' | translate }}</th>
                <th>{{ 'POOL.UI.field.zone' | translate }}</th>
                <th>{{ 'POOL.UI.column.visitType' | translate }}</th>
                <th>{{ 'POOL.UI.column.technician' | translate }}</th>
                <th>{{ 'POOL.UI.column.status' | translate }}</th>
                <th>
                  <span class="visually-hidden">{{ 'POOL.UI.column.actions' | translate }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (visit of visits.data; track visit.id) {
                <tr data-test="visit-row">
                  <td>{{ visit.number }}</td>
                  <td>{{ visit.scheduled_date | date: 'mediumDate' }}</td>
                  <td>
                    <a [routerLink]="['/pool-wellness/installations', visit.installation_id]">{{
                      visit.installation_name ?? '—'
                    }}</a>
                  </td>
                  <td>{{ visit.zone ?? '—' }}</td>
                  <td>{{ 'POOL.V.' + visit.visit_type | translate }}</td>
                  <td>{{ visit.technician_name ?? visit.crew_label ?? '—' }}</td>
                  <td>
                    <app-pool-tag
                      [value]="visit.status"
                      [color]="statusColor(visit.status)"
                    ></app-pool-tag>
                  </td>
                  <td>
                    @if (visit.status === 'PLANNED') {
                      <button
                        nz-button
                        nzType="primary"
                        nzSize="small"
                        data-test="execute-visit"
                        [attr.aria-label]="
                          ('POOL.UI.visit.execute' | translate) + ' ' + visit.number
                        "
                        (click)="execute(visit)"
                      >
                        {{ 'POOL.UI.visit.execute' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        data-test="reschedule-visit"
                        [attr.aria-label]="
                          ('POOL.UI.visit.reschedule' | translate) + ' ' + visit.number
                        "
                        (click)="openReschedule(visit)"
                      >
                        {{ 'POOL.UI.visit.reschedule' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        data-test="cancel-visit"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'POOL.UI.visit.cancelConfirm' | translate"
                        [attr.aria-label]="
                          ('POOL.UI.visit.cancel' | translate) + ' ' + visit.number
                        "
                        (nzOnConfirm)="cancelVisit(visit)"
                      >
                        {{ 'POOL.UI.visit.cancel' | translate }}
                      </button>
                    }
                    @if (visit.status === 'COMPLETED') {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="view-report"
                        [attr.aria-label]="
                          ('POOL.UI.visit.viewReport' | translate) + ' ' + visit.number
                        "
                        (click)="openReport(visit)"
                      >
                        {{ 'POOL.UI.visit.viewReport' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'POOL.UI.visits.tabBilling' | translate">
        <p class="hint">{{ 'POOL.UI.billing.intro' | translate }}</p>
        @for (group of store.billing(); track group.customer_id + group.invoice_channel) {
          <nz-card
            class="feedback"
            data-test="billing-group"
            [nzTitle]="group.customer_name ?? ('POOL.UI.billing.unknownCustomer' | translate)"
            [nzExtra]="channelTag"
          >
            <ng-template #channelTag>
              <nz-tag class="status-tag" nzColor="blue">
                <i class="fa-solid fa-file-invoice" aria-hidden="true"></i>
                <span>{{ channelLabel(group.invoice_channel) }}</span>
              </nz-tag>
            </ng-template>
            <nz-table #lines nzSize="small" [nzData]="group.lines" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'POOL.UI.column.visit' | translate }}</th>
                  <th>{{ 'POOL.UI.column.description' | translate }}</th>
                  <th>{{ 'POOL.UI.column.quantity' | translate }}</th>
                  <th>{{ 'POOL.UI.column.unitPrice' | translate }}</th>
                  <th>{{ 'POOL.UI.column.totalNet' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of lines.data; track line.visit_id + line.description) {
                  <tr data-test="billing-line">
                    <td>{{ line.visit_number }}</td>
                    <td>{{ line.description }}</td>
                    <td>{{ line.quantity }} {{ line.unit }}</td>
                    <td>
                      {{ line.unit_price === null ? '—' : (line.unit_price | number: '1.2-2') }}
                    </td>
                    <td>
                      {{ line.total_net === null ? '—' : (line.total_net | number: '1.2-2') }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <p>
              <strong data-test="billing-total"
                >{{ 'POOL.UI.billing.total' | translate }}:
                {{ group.total_net | number: '1.2-2' }}</strong
              >
            </p>
          </nz-card>
        } @empty {
          <p class="hint" data-test="billing-empty">{{ 'POOL.UI.empty.billing' | translate }}</p>
        }
      </nz-tab>
    </nz-tabs>

    <app-pool-visit-execution-drawer
      [open]="executionOpen()"
      [visit]="selected()"
      (closed)="closeExecution()"
      (reportRequested)="reportAfterCompletion()"
    ></app-pool-visit-execution-drawer>
    <app-pool-visit-report-modal
      [open]="reportOpen()"
      [visitId]="selected()?.id ?? null"
      (closed)="closeReport()"
    ></app-pool-visit-report-modal>

    <nz-modal
      [nzVisible]="rescheduleOpen()"
      [nzTitle]="'POOL.UI.visit.reschedule' | translate"
      [nzOkText]="'POOL.UI.action.save' | translate"
      [nzCancelText]="'POOL.UI.action.cancel' | translate"
      [nzOkDisabled]="reschedule().scheduled_date === ''"
      (nzOnOk)="saveReschedule()"
      (nzOnCancel)="rescheduleOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form-grid single">
          <label class="field" for="pw-reschedule-date">
            <span>{{ 'POOL.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="pw-reschedule-date"
              type="date"
              data-test="reschedule-date"
              [ngModel]="reschedule().scheduled_date"
              (ngModelChange)="patchReschedule({ scheduled_date: $event })"
            />
          </label>
          <label class="field" for="pw-reschedule-technician">
            <span>{{ 'POOL.UI.column.technician' | translate }}</span>
            <nz-select
              nzAllowClear
              nzShowSearch
              nzId="pw-reschedule-technician"
              [ngModel]="reschedule().technician_id"
              (ngModelChange)="patchReschedule({ technician_id: $event ?? null })"
            >
              @for (technician of lookup.technicians(); track technician.id) {
                <nz-option [nzValue]="technician.id" [nzLabel]="technician.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-reschedule-crew">
            <span>{{ 'POOL.UI.field.crewLabel' | translate }}</span>
            <input
              nz-input
              id="pw-reschedule-crew"
              [ngModel]="reschedule().crew_label"
              (ngModelChange)="patchReschedule({ crew_label: $event })"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class PoolWellnessVisitsComponent implements OnInit {
  protected readonly store = inject(PoolWellnessVisitsStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);

  protected readonly statuses = PW_VISIT_STATUSES;
  protected readonly types = PW_VISIT_TYPES;
  protected readonly status = signal<PwVisitStatus | null>(null);
  protected readonly type = signal<PwVisitType | null>(null);
  protected readonly installationId = signal<string | null>(null);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly zone = signal('');

  protected readonly selected = signal<PwVisit | null>(null);
  protected readonly executionOpen = signal(false);
  protected readonly reportOpen = signal(false);
  protected readonly rescheduleOpen = signal(false);
  protected readonly reschedule = signal<PwRescheduleDraft>({
    scheduled_date: '',
    technician_id: null,
    crew_label: '',
  });
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly statusColor = visitStatusColor;
  protected readonly channelLabel = invoiceChannelLabel;

  async ngOnInit(): Promise<void> {
    await Promise.all([this.search(), this.lookup.load(), this.store.loadBilling()]);
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.store.loadBilling();
    }
  }

  protected search(): Promise<void> {
    return this.goTo(1);
  }

  protected goTo(page: number): Promise<void> {
    if (this.from() !== '' && this.to() !== '' && !isValidPeriod(this.from(), this.to())) {
      return Promise.resolve();
    }
    return this.store.load(
      visitFilters(
        {
          status: this.status(),
          type: this.type(),
          installationId: this.installationId(),
          from: this.from(),
          to: this.to(),
          zone: this.zone(),
        },
        page,
      ),
    );
  }

  protected execute(visit: PwVisit): void {
    this.selected.set(visit);
    this.executionOpen.set(true);
  }

  /** Closing the execution drawer after a completion refreshes the list so the visit shows as completed. */
  protected closeExecution(): void {
    this.executionOpen.set(false);
    if (this.store.result() !== null) {
      void this.search();
    }
  }

  protected reportAfterCompletion(): void {
    this.executionOpen.set(false);
    void this.search();
    this.openReport(this.store.result()?.visit ?? this.selected());
  }

  protected openReport(visit: PwVisit | null): void {
    if (visit === null) {
      return;
    }
    this.selected.set(visit);
    this.reportOpen.set(true);
    void this.store.loadReport(visit.id);
  }

  protected closeReport(): void {
    this.reportOpen.set(false);
    this.store.closeReport();
  }

  protected openReschedule(visit: PwVisit): void {
    this.selected.set(visit);
    this.reschedule.set({
      scheduled_date: visit.scheduled_date,
      technician_id: visit.technician_id,
      crew_label: visit.crew_label ?? '',
    });
    this.rescheduleOpen.set(true);
  }

  protected patchReschedule(change: Partial<PwRescheduleDraft>): void {
    this.reschedule.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveReschedule(): Promise<void> {
    const visit = this.selected();
    if (visit === null) {
      return;
    }
    const outcome = await this.store.update(visit.id, reschedulePayload(this.reschedule()));
    this.rescheduleOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.visitRescheduled'));
  }

  protected async cancelVisit(visit: PwVisit): Promise<void> {
    const outcome = await this.store.update(visit.id, { status: 'CANCELLED' });
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.visitCancelled'));
  }
}
