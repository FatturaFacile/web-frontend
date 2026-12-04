import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DOCK_APPOINTMENT_STATUSES, DockAppointment, DockWindow } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DockAppointmentDrawerComponent } from './dock-appointment-drawer.component';
import { DockLookupsStore, DockSchedulerStore } from './dock-scheduling.stores';
import {
  absoluteBookingUrl,
  BlockGeometry,
  closedSegments,
  copyText,
  DockProblem,
  hourMarks,
  isEditableStatus,
  isoDate,
  nowOffset,
  parseIsoDate,
  statusColor,
  timeOf,
} from './dock-scheduling.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Dock scheduler: the multi-dock timeline of a day or a week. Every booking is a block coloured by status; the drawer creates an appointment
 * with the live duration estimate and the availability picker, the detail drawer moves or cancels it and hands the booking link to the carrier.
 */
@Component({
  selector: 'app-dock-scheduler',
  imports: [
    DockAppointmentDrawerComponent,
    FormsModule,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [DockSchedulerStore, DockLookupsStore],
  styleUrl: './dock-scheduling.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DOCK_SCHEDULER' | translate"
      [subtitle]="'DOCK_SCHEDULING.UI.scheduler_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-appointment"
        (click)="openCreate(null)"
      >
        {{ 'DOCK_SCHEDULING.UI.new_appointment' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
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
      <button
        nz-button
        type="button"
        data-test="prev"
        [attr.aria-label]="'DOCK_SCHEDULING.UI.previous' | translate"
        (click)="store.shift(-1)"
      >
        &lsaquo;
      </button>
      <button nz-button type="button" data-test="today" (click)="goToday()">
        {{ 'DOCK_SCHEDULING.UI.today' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="next"
        [attr.aria-label]="'DOCK_SCHEDULING.UI.next' | translate"
        (click)="store.shift(1)"
      >
        &rsaquo;
      </button>
      <label class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.date' | translate }}</span>
        <nz-date-picker
          data-test="date"
          [nzAllowClear]="false"
          [ngModel]="dateModel()"
          (ngModelChange)="onDate($event)"
        ></nz-date-picker>
      </label>
      <div class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.view' | translate }}</span>
        <nz-radio-group
          nzButtonStyle="solid"
          data-test="view"
          [ngModel]="store.view()"
          (ngModelChange)="store.setView($event)"
        >
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button nzValue="day">{{
            'DOCK_SCHEDULING.UI.view_day' | translate
          }}</label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button nzValue="week">{{
            'DOCK_SCHEDULING.UI.view_week' | translate
          }}</label>
        </nz-radio-group>
      </div>
      <label class="field">
        <span>{{ 'DOCK_SCHEDULING.UI.warehouse' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="warehouse"
          [nzPlaceHolder]="'DOCK_SCHEDULING.UI.all_warehouses' | translate"
          [ngModel]="store.warehouseId()"
          (ngModelChange)="store.setWarehouse($event ?? null)"
        >
          @for (warehouse of lookups.warehouses(); track warehouse.id) {
            <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="refresh" (click)="store.load()">
        {{ 'DOCK_SCHEDULING.UI.refresh' | translate }}
      </button>
    </div>

    <div class="toolbar">
      <div class="legend" data-test="legend">
        @for (status of statuses; track status) {
          <nz-tag [nzColor]="color(status)">
            {{ 'DOCK_SCHEDULING.UI.STATUS.' + status | translate }}
          </nz-tag>
        }
      </div>
      <nz-badge
        [nzCount]="store.activeAppointments().length"
        [nzOverflowCount]="999"
        [nzShowZero]="true"
        nzStandalone
        data-test="count"
      ></nz-badge>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.view() === 'day') {
        <div class="timeline" data-test="timeline">
          <div class="timeline-inner" [style.--hour-count]="hours().length">
            <div class="timeline-head">
              <div class="dock-label">{{ 'DOCK_SCHEDULING.UI.dock' | translate }}</div>
              <div class="hours">
                @for (hour of hours(); track hour) {
                  <span>{{ hour }}</span>
                }
              </div>
            </div>
            @for (row of store.rows(); track row.dock.id) {
              <div class="timeline-row" data-test="dock-row">
                <div class="dock-label">
                  <strong>{{ row.dock.code }}</strong>
                  <small>{{ row.dock.name }}</small>
                  <small>{{
                    'DOCK_SCHEDULING.UI.DOCK_TYPE.' + row.dock.dock_type | translate
                  }}</small>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="row-new"
                    (click)="openCreate(row.dock.id)"
                  >
                    {{ 'DOCK_SCHEDULING.UI.add' | translate }}
                  </button>
                </div>
                <div class="lane">
                  @for (
                    segment of closed(row.availability?.open_windows ?? []);
                    track segment.left
                  ) {
                    <div
                      class="closed-window"
                      [style.left.%]="segment.left"
                      [style.width.%]="segment.width"
                    ></div>
                  }
                  @for (block of row.blocks; track block.appointment.id) {
                    <button
                      type="button"
                      class="block"
                      data-test="block"
                      [class]="'st-' + block.appointment.status"
                      [style.left.%]="block.geometry.left"
                      [style.width.%]="block.geometry.width"
                      (click)="openDetail(block.appointment)"
                    >
                      <span class="block-title">
                        {{ block.appointment.tractor_plate ?? block.appointment.booking_reference }}
                      </span>
                      <span class="block-meta">
                        {{ time(block.appointment.scheduled_start_at) }}–{{
                          time(block.appointment.scheduled_end_at)
                        }}
                        · {{ block.appointment.carrier_company_name ?? '' }}
                      </span>
                      <span class="block-meta">
                        {{ 'DOCK_SCHEDULING.UI.STATUS.' + block.appointment.status | translate }}
                      </span>
                    </button>
                  }
                  @if (nowPercent(); as percent) {
                    <div class="now-line" data-test="now" [style.left.%]="percent"></div>
                  }
                </div>
              </div>
            } @empty {
              <p class="hint" data-test="no-docks">
                {{ 'DOCK_SCHEDULING.UI.no_docks' | translate }}
              </p>
            }
          </div>
        </div>
      } @else {
        <div class="timeline" data-test="week">
          <table class="week-grid">
            <thead>
              <tr>
                <th>{{ 'DOCK_SCHEDULING.UI.dock' | translate }}</th>
                @for (day of store.weekDays(); track day) {
                  <th>
                    {{ 'DOCK_SCHEDULING.UI.WEEKDAY.' + weekday(day) | translate }}
                    <small>{{ day }}</small>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of store.weekRows(); track row.dock.id) {
                <tr>
                  <th>{{ row.dock.code }} · {{ row.dock.name }}</th>
                  @for (cell of row.cells; track cell.date) {
                    <td>
                      @for (appointment of cell.appointments; track appointment.id) {
                        <button
                          type="button"
                          class="week-item"
                          nz-button
                          nzType="text"
                          nzSize="small"
                          data-test="week-item"
                          (click)="openDetail(appointment)"
                        >
                          <nz-tag [nzColor]="color(appointment.status)">
                            {{ time(appointment.scheduled_start_at) }}
                            {{ appointment.tractor_plate ?? appointment.booking_reference }}
                          </nz-tag>
                        </button>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </nz-spin>

    @if (store.unscheduled().length > 0) {
      <h3>{{ 'DOCK_SCHEDULING.UI.waiting_for_carrier' | translate }}</h3>
      <div class="toolbar" data-test="unscheduled">
        @for (appointment of store.unscheduled(); track appointment.id) {
          <nz-tag [nzColor]="color(appointment.status)" (click)="openDetail(appointment)">
            {{ appointment.booking_reference }} · {{ appointment.carrier_company_name ?? '' }}
          </nz-tag>
        }
      </div>
    }

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="460"
      [nzVisible]="selected() !== null"
      [nzTitle]="selected()?.booking_reference ?? ''"
      (nzOnClose)="selected.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (selected(); as appointment) {
          <nz-tag [nzColor]="color(appointment.status)" data-test="detail-status">
            {{ 'DOCK_SCHEDULING.UI.STATUS.' + appointment.status | translate }}
          </nz-tag>
          <nz-descriptions nzSize="small" [nzColumn]="1" data-test="detail">
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.dock' | translate">
              {{ appointment.dock?.code ?? '-' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.slot' | translate">
              {{ appointment.appointment_date ?? '-' }}
              {{ time(appointment.scheduled_start_at) }}–{{ time(appointment.scheduled_end_at) }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.duration' | translate">
              {{
                'DOCK_SCHEDULING.UI.minutes_value'
                  | translate: { minutes: appointment.calculated_duration_minutes }
              }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.reference_number' | translate">
              {{ 'DOCK_SCHEDULING.UI.REFERENCE_TYPE.' + appointment.reference_type | translate }}
              {{ appointment.reference_number ?? '' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.pallet_count' | translate">
              {{ appointment.pallet_count }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.carrier' | translate">
              {{ appointment.carrier_company_name ?? '-' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.tractor_plate' | translate">
              {{ appointment.tractor_plate ?? '-' }} {{ appointment.trailer_plate ?? '' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.driver_name' | translate">
              {{ appointment.driver_name ?? '-' }} {{ appointment.driver_phone ?? '' }}
            </nz-descriptions-item>
          </nz-descriptions>

          @if (linkUrl(); as url) {
            <div class="link-box" data-test="link-box">
              <input nz-input readonly [value]="url" />
              <button nz-button type="button" data-test="copy-link-again" (click)="copy(url)">
                {{ 'DOCK_SCHEDULING.UI.copy_link' | translate }}
              </button>
            </div>
          }

          <div class="row-actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="copy-booking-link"
              (click)="bookingLink(appointment)"
            >
              {{ 'DOCK_SCHEDULING.UI.copy_send_link' | translate }}
            </button>
            @if (editable(appointment)) {
              <button
                nz-button
                type="button"
                data-test="reschedule"
                (click)="openReschedule(appointment)"
              >
                {{ 'DOCK_SCHEDULING.UI.reschedule' | translate }}
              </button>
              <button
                nz-button
                nzDanger
                type="button"
                data-test="cancel-appointment"
                nz-popconfirm
                [nzPopconfirmTitle]="'DOCK_SCHEDULING.UI.cancel_confirm' | translate"
                (nzOnConfirm)="cancel(appointment)"
              >
                {{ 'DOCK_SCHEDULING.UI.cancel_appointment' | translate }}
              </button>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>

    <app-dock-appointment-drawer
      [open]="drawerOpen()"
      [appointment]="rescheduling()"
      [docks]="store.visibleDocks()"
      [warehouses]="lookups.warehouses()"
      [initialDate]="store.date()"
      [initialDockId]="drawerDockId()"
      (closed)="closeDrawer()"
      (saved)="onSaved($event)"
    />
  `,
})
export class DockSchedulerComponent implements OnInit {
  protected readonly store = inject(DockSchedulerStore);
  protected readonly lookups = inject(DockLookupsStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = DOCK_APPOINTMENT_STATUSES;
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly selected = signal<DockAppointment | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerDockId = signal<string | null>(null);
  protected readonly rescheduling = signal<DockAppointment | null>(null);
  protected readonly linkUrl = signal<string | null>(null);
  private readonly clock = signal(new Date());

  protected readonly dateModel = computed(() => parseIsoDate(this.store.date()));
  protected readonly hours = computed(() => hourMarks(this.store.range()));
  protected readonly nowPercent = computed(() => {
    const now = this.clock();
    if (isoDate(now) !== this.store.date()) {
      return null;
    }
    const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return nowOffset(`${this.store.date()}T${clock}`, this.store.range());
  });

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
    const handle = setInterval(() => this.clock.set(new Date()), 60_000);
    this.destroyRef.onDestroy(() => clearInterval(handle));
  }

  protected color = statusColor;
  protected editable = (appointment: DockAppointment): boolean =>
    isEditableStatus(appointment.status);

  protected time(iso: string | null): string {
    return timeOf(iso);
  }

  protected closed(windows: readonly DockWindow[]): BlockGeometry[] {
    return windows.length === 0 ? [] : closedSegments(windows, this.store.range());
  }

  protected weekday(date: string): string {
    const day = parseIsoDate(date).getDay();
    return String(day === 0 ? 7 : day);
  }

  protected goToday(): void {
    void this.store.setDate(isoDate(new Date()));
  }

  protected onDate(value: Date | null): void {
    if (value) {
      void this.store.setDate(isoDate(value));
    }
  }

  protected openCreate(dockId: string | null): void {
    this.rescheduling.set(null);
    this.drawerDockId.set(dockId);
    this.drawerOpen.set(true);
  }

  protected openReschedule(appointment: DockAppointment): void {
    this.selected.set(null);
    this.rescheduling.set(appointment);
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
    this.rescheduling.set(null);
  }

  protected onSaved(_appointment: DockAppointment): void {
    this.notify('success', 'DOCK_SCHEDULING.UI.saved', null);
    this.selected.set(null);
    void this.store.load();
  }

  protected openDetail(appointment: DockAppointment): void {
    this.linkUrl.set(null);
    this.selected.set(appointment);
  }

  protected async cancel(appointment: DockAppointment): Promise<void> {
    const outcome = await this.store.cancel(appointment.id);
    if (outcome.ok) {
      this.selected.set(null);
      this.notify('success', 'DOCK_SCHEDULING.UI.cancelled', null);
      void this.store.load();
    } else {
      this.fail(outcome.problem);
    }
  }

  /** Creates (or renews) the booking link of the appointment and copies it, ready to paste into a mail or a message to the carrier. */
  protected async bookingLink(appointment: DockAppointment): Promise<void> {
    const outcome = await this.store.bookingLink(appointment.id);
    if (!outcome.ok || !outcome.value) {
      this.fail(outcome.problem);
      return;
    }
    const url = absoluteBookingUrl(outcome.value.path);
    this.linkUrl.set(url);
    await this.copy(url);
  }

  protected async copy(url: string): Promise<void> {
    const copied = await copyText(url);
    this.notify(
      copied ? 'success' : 'error',
      copied ? 'DOCK_SCHEDULING.UI.link_copied' : 'DOCK_SCHEDULING.UI.copy_failed',
      null,
    );
  }

  private fail(problem: DockProblem | null): void {
    this.notify('error', 'DOCK_SCHEDULING.UI.save_error', problem?.detail ?? null);
  }

  private notify(type: Feedback['type'], key: string, text: string | null): void {
    this.feedback.set({ type, key, text });
  }
}
