import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WTS_BAY_TYPES, WtsBayType, WtsPlannerBay, WtsPlannerBooking } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsBayStore, WtsLookupStore, WtsPlannerStore } from './workshop-tire-shop.stores';
import {
  addDays,
  blankToNull,
  bookingsOn,
  dateOf,
  dayWindow,
  defaultEnd,
  feedbackOf,
  hourMarks,
  isoOf,
  moveBooking,
  offsetPercent,
  placementOf,
  rowIndexAt,
  startOfDay,
  startOfWeek,
  T,
  tiresReady,
  timeAtOffset,
  WtsFeedback,
  WtsOutcome,
} from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';
import { WtsVehicleSelectComponent } from './wts-vehicle-select.component';

/** Height of a bay lane of the timeline, used to find the lane under the pointer of a drag. */
export const LANE_HEIGHT = 56;
/** Movement (percent of the lane) below which a pointer gesture is a click, not a drag. */
export const DRAG_THRESHOLD = 0.8;

interface BookingForm {
  id: string | null;
  orderNumber: string | null;
  plate: string | null;
  vehicleId: string | null;
  bayId: string | null;
  kind: WtsBayType;
  start: Date | null;
  end: Date | null;
  notes: string;
}

interface BayForm {
  id: string | null;
  code: string;
  name: string;
  type: WtsBayType;
  capacity: number;
  color: string;
  active: boolean;
}

interface Drag {
  booking: WtsPlannerBooking;
  startX: number;
  startY: number;
  laneRect: { left: number; width: number };
  gridTop: number;
}

/**
 * Multi-bay planner: a timeline per bay (mechanic, alignment, tire change) for a day, or a week grid. A click on a free spot of a lane opens the
 * booking form at that time; a booking is moved by dragging it along its lane or onto another lane. Every booking shows whether the stored tires
 * of the vehicle are ready on the bay; a bay that is already taken answers with its overlap error.
 */
@Component({
  selector: 'app-wts-planner',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
    WtsVehicleSelectComponent,
  ],
  providers: [WtsPlannerStore, WtsBayStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_PLANNER' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-card class="section">
      <div class="toolbar">
        <button
          nz-button
          type="button"
          data-test="prev"
          [attr.aria-label]="T + '.general.previous' | translate"
          (click)="shift(-1)"
        >
          &lsaquo;
        </button>
        <button nz-button type="button" data-test="today" (click)="today()">
          {{ T + '.general.today' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="next"
          [attr.aria-label]="T + '.general.next' | translate"
          (click)="shift(1)"
        >
          &rsaquo;
        </button>
        <label class="field">
          <span>{{ T + '.general.date' | translate }}</span>
          <nz-date-picker
            data-test="planner-date"
            [ngModel]="day()"
            (ngModelChange)="setDay($event)"
          ></nz-date-picker>
        </label>
        <div class="actions" role="group" data-test="view">
          <button
            nz-button
            type="button"
            data-test="view-day"
            [nzType]="view() === 'day' ? 'primary' : 'default'"
            [attr.aria-pressed]="view() === 'day'"
            (click)="setView('day')"
          >
            {{ T + '.planner.day' | translate }}
          </button>
          <button
            nz-button
            type="button"
            data-test="view-week"
            [nzType]="view() === 'week' ? 'primary' : 'default'"
            [attr.aria-pressed]="view() === 'week'"
            (click)="setView('week')"
          >
            {{ T + '.planner.week' | translate }}
          </button>
        </div>
        <label class="field">
          <span>{{ T + '.planner.bayType' | translate }}</span>
          <nz-select
            nzAllowClear
            class="wts-select"
            data-test="bay-type-filter"
            [ngModel]="bayType()"
            (ngModelChange)="setBayType($event)"
          >
            @for (type of bayTypes; track type) {
              <nz-option
                [nzValue]="type"
                [nzLabel]="T + '.enum.BAY_TYPE.' + type | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <span class="spacer"></span>
        <button nz-button type="button" data-test="new-bay" (click)="openBay(null)">
          {{ T + '.planner.newBay' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-booking"
          (click)="openCreate(null, null)"
        >
          {{ T + '.btn.book' | translate }}
        </button>
      </div>

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.planner(); as planner) {
          @if (view() === 'day') {
            <div
              class="timeline"
              data-test="timeline"
              (pointermove)="dragMove($event)"
              (pointerup)="dragEnd($event)"
              (pointercancel)="dragCancel()"
            >
              <div class="timeline-head">
                <div class="lane-label">{{ T + '.planner.bays' | translate }}</div>
                <div class="lane-track hours">
                  @for (mark of marks(); track mark.hour) {
                    <span class="hour" [style.left.%]="mark.left">{{ mark.hour }}</span>
                  }
                </div>
              </div>
              <div class="lanes" #lanes>
                @for (bay of planner.bays; track bay.id; let index = $index) {
                  <div class="lane" [attr.data-bay]="bay.code">
                    <button
                      type="button"
                      class="lane-label"
                      [style.border-left-color]="bay.color"
                      [attr.aria-label]="bay.name"
                      (click)="openBay(bay)"
                    >
                      <strong>{{ bay.code }}</strong>
                      <small>{{ bay.name }}</small>
                      <small class="hint">{{
                        T + '.enum.BAY_TYPE.' + bay.bay_type | translate
                      }}</small>
                    </button>
                    <div
                      class="lane-track"
                      role="presentation"
                      [attr.data-lane]="bay.code"
                      (click)="laneClick($event, bay)"
                      (keydown.enter)="openCreate(bay, null)"
                    >
                      @for (mark of marks(); track mark.hour) {
                        <span class="grid-line" [style.left.%]="mark.left"></span>
                      }
                      @for (booking of bay.bookings; track booking.id) {
                        @if (place(booking); as spot) {
                          <div
                            class="booking"
                            role="button"
                            tabindex="0"
                            [class.dragging]="drag()?.booking?.id === booking.id"
                            [attr.data-status]="booking.status"
                            [attr.data-test]="'booking-' + booking.order_number"
                            [style.left.%]="
                              spot.left + (drag()?.booking?.id === booking.id ? offset() : 0)
                            "
                            [style.width.%]="spot.width"
                            [style.background-color]="bay.color"
                            (pointerdown)="dragStart($event, booking, lanes)"
                            (click)="$event.stopPropagation()"
                            (keydown.enter)="openEdit(booking, bay)"
                          >
                            <span class="booking-plate">{{ booking.license_plate }}</span>
                            <span class="booking-meta">{{ booking.order_number }}</span>
                            @if (readiness(booking); as state) {
                              <span
                                class="ready-dot"
                                [class.ready]="state === 'ready'"
                                [attr.data-ready]="state"
                                [attr.title]="
                                  (state === 'ready'
                                    ? T + '.planner.tireReady'
                                    : T + '.planner.tireNotReady'
                                  ) | translate
                                "
                              >
                                <span class="sr-only">{{
                                  (state === 'ready'
                                    ? T + '.planner.tireReady'
                                    : T + '.planner.tireNotReady'
                                  ) | translate
                                }}</span>
                              </span>
                            } @else if (booking.service_kind === 'tire_change') {
                              <span
                                class="ready-dot none"
                                data-ready="none"
                                [attr.title]="T + '.readiness.noDeposit' | translate"
                              >
                                <span class="sr-only">{{
                                  T + '.readiness.noDeposit' | translate
                                }}</span>
                              </span>
                            }
                          </div>
                        }
                      }
                    </div>
                  </div>
                } @empty {
                  <p class="hint">{{ T + '.general.empty' | translate }}</p>
                }
              </div>
            </div>
          } @else {
            <table class="week-grid" data-test="week-grid">
              <thead>
                <tr>
                  <th>{{ T + '.planner.bays' | translate }}</th>
                  @for (d of weekDays(); track d.getTime()) {
                    <th>{{ d | date: 'EEE d' }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (bay of planner.bays; track bay.id) {
                  <tr [attr.data-bay]="bay.code">
                    <th>
                      <strong>{{ bay.code }}</strong> <small>{{ bay.name }}</small>
                    </th>
                    @for (d of weekDays(); track d.getTime()) {
                      <td
                        class="week-cell"
                        [attr.data-cell]="bay.code + '-' + d.getDate()"
                        (click)="cellClick(d, bay)"
                      >
                        @for (booking of bookingsOn(bay.bookings, d); track booking.id) {
                          <button
                            type="button"
                            class="chip"
                            [attr.data-status]="booking.status"
                            [style.border-left-color]="bay.color"
                            (click)="openEdit(booking, bay); $event.stopPropagation()"
                          >
                            {{ booking.scheduled_start | date: 'shortTime' }}
                            {{ booking.license_plate }}
                            @if (readiness(booking); as state) {
                              <span
                                class="ready-dot"
                                [class.ready]="state === 'ready'"
                                [attr.data-ready]="state"
                              ></span>
                            }
                          </button>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          }

          <h4 class="section-title">{{ T + '.planner.unscheduled' | translate }}</h4>
          <div class="actions" data-test="unscheduled">
            @for (booking of planner.unscheduled; track booking.id) {
              <a
                nz-button
                nzSize="small"
                [routerLink]="['/workshop-tire-shop/work-orders', booking.id]"
                >{{ booking.order_number }} · {{ booking.license_plate }}</a
              >
            } @empty {
              <span class="hint">{{ T + '.general.empty' | translate }}</span>
            }
          </div>
        }
      </nz-spin>
    </nz-card>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="T + '.planner.bookings' | translate"
      [nzOkText]="T + '.btn.save' | translate"
      [nzCancelText]="T + '.btn.cancel' | translate"
      [nzOkDisabled]="!formValid()"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as f) {
          <app-wts-feedback [feedback]="formFeedback()"></app-wts-feedback>
          @if (conflict()) {
            <nz-alert
              class="feedback"
              nzShowIcon
              nzType="warning"
              data-test="conflict"
              [nzMessage]="T + '.planner.conflict' | translate"
            ></nz-alert>
          }
          <div class="form-grid">
            @if (f.id === null) {
              <div class="field wide">
                <span>{{ T + '.order.vehicle' | translate }}</span>
                <app-wts-vehicle-select
                  inputId="wts-booking-vehicle"
                  [value]="f.vehicleId"
                  (valueChange)="patch({ vehicleId: $event })"
                ></app-wts-vehicle-select>
              </div>
            } @else {
              <p class="wide">
                <strong>{{ f.orderNumber }}</strong> {{ f.plate }}
              </p>
            }
            <label class="field">
              <span>{{ T + '.order.serviceKind' | translate }}</span>
              <nz-select
                [ngModel]="f.kind"
                (ngModelChange)="patch({ kind: $event })"
                data-test="b-kind"
              >
                @for (type of bayTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="T + '.enum.BAY_TYPE.' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.order.bay' | translate }}</span>
              <nz-select
                [ngModel]="f.bayId"
                (ngModelChange)="patch({ bayId: $event })"
                data-test="b-bay"
              >
                @for (bay of bayOptions(); track bay.id) {
                  <nz-option [nzValue]="bay.id" [nzLabel]="bay.code + ' · ' + bay.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.order.start' | translate }}</span>
              <nz-date-picker
                [nzShowTime]="{ nzFormat: 'HH:mm' }"
                [ngModel]="f.start"
                (ngModelChange)="patch({ start: $event })"
                data-test="b-start"
              ></nz-date-picker>
            </label>
            <label class="field">
              <span>{{ T + '.order.end' | translate }}</span>
              <nz-date-picker
                [nzShowTime]="{ nzFormat: 'HH:mm' }"
                [ngModel]="f.end"
                (ngModelChange)="patch({ end: $event })"
                data-test="b-end"
              ></nz-date-picker>
            </label>
            @if (f.id === null) {
              <label class="field wide">
                <span>{{ T + '.order.notes' | translate }}</span>
                <textarea
                  nz-input
                  rows="2"
                  [ngModel]="f.notes"
                  (ngModelChange)="patch({ notes: $event })"
                ></textarea>
              </label>
            } @else {
              <div class="wide">
                <a nz-button [routerLink]="['/workshop-tire-shop/work-orders', f.id]">{{
                  'NAV.WTS_WORK_ORDER' | translate
                }}</a>
              </div>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="bayForm() !== null"
      [nzTitle]="T + '.planner.newBay' | translate"
      [nzOkText]="T + '.btn.save' | translate"
      [nzCancelText]="T + '.btn.cancel' | translate"
      [nzOkDisabled]="!bayValid()"
      (nzOnOk)="saveBay()"
      (nzOnCancel)="bayForm.set(null)"
    >
      <ng-container *nzModalContent>
        @if (bayForm(); as b) {
          <app-wts-feedback [feedback]="formFeedback()"></app-wts-feedback>
          <div class="form-grid">
            <label class="field">
              <span>{{ T + '.planner.bayCode' | translate }}</span>
              <input
                nz-input
                data-test="bay-code"
                [disabled]="b.id !== null"
                [ngModel]="b.code"
                (ngModelChange)="patchBay({ code: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.planner.bayName' | translate }}</span>
              <input
                nz-input
                data-test="bay-name"
                [ngModel]="b.name"
                (ngModelChange)="patchBay({ name: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.planner.bayType' | translate }}</span>
              <nz-select [ngModel]="b.type" (ngModelChange)="patchBay({ type: $event })">
                @for (type of bayTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="T + '.enum.BAY_TYPE.' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.planner.capacity' | translate }}</span>
              <nz-input-number
                [nzMin]="1"
                [nzMax]="20"
                [ngModel]="b.capacity"
                (ngModelChange)="patchBay({ capacity: $event ?? 1 })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ T + '.planner.color' | translate }}</span>
              <input
                nz-input
                type="color"
                [ngModel]="b.color"
                (ngModelChange)="patchBay({ color: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.planner.bayActive' | translate }}</span>
              <nz-switch
                [ngModel]="b.active"
                (ngModelChange)="patchBay({ active: $event })"
              ></nz-switch>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WtsPlannerComponent implements OnInit {
  protected readonly store = inject(WtsPlannerStore);
  private readonly bays = inject(WtsBayStore);
  private readonly lookup = inject(WtsLookupStore);

  protected readonly T = T;
  protected readonly bayTypes = WTS_BAY_TYPES;
  protected readonly bookingsOn = bookingsOn;

  protected readonly day = signal<Date>(startOfDay(new Date()));
  protected readonly view = signal<'day' | 'week'>('day');
  protected readonly bayType = signal<WtsBayType | null>(null);
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly formFeedback = signal<WtsFeedback | null>(null);
  protected readonly conflict = signal(false);
  protected readonly form = signal<BookingForm | null>(null);
  protected readonly bayForm = signal<BayForm | null>(null);
  protected readonly drag = signal<Drag | null>(null);
  protected readonly offset = signal(0);

  protected readonly window = computed(() => dayWindow(this.day(), this.lookup.booking()));
  protected readonly marks = computed(() => hourMarks(this.window()));
  protected readonly weekDays = computed(() => {
    const monday = startOfWeek(this.day());
    return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  });
  protected readonly bayOptions = computed(() =>
    (this.store.planner()?.bays ?? []).filter((bay) => bay.is_active),
  );
  protected readonly formValid = computed(() => {
    const f = this.form();
    return (
      f !== null &&
      f.bayId !== null &&
      f.start !== null &&
      f.end !== null &&
      f.end > f.start &&
      (f.id !== null || f.vehicleId !== null)
    );
  });
  protected readonly bayValid = computed(() => {
    const b = this.bayForm();
    return (
      b !== null && b.name.trim() !== '' && (b.id !== null || /^[A-Za-z0-9_-]{1,30}$/.test(b.code))
    );
  });

  ngOnInit(): void {
    void this.lookup.load();
    void this.reload();
  }

  /** The window the planner is asked for: the day, or the Monday to Sunday week of the day. */
  range(): { from: Date; to: Date } {
    if (this.view() === 'week') {
      const monday = startOfWeek(this.day());
      return { from: monday, to: addDays(monday, 7) };
    }
    return { from: this.day(), to: addDays(this.day(), 1) };
  }

  protected reload(): Promise<void> {
    const { from, to } = this.range();
    return this.store.load({
      from: from.toISOString(),
      to: to.toISOString(),
      bay_type: this.bayType() ?? '',
    });
  }

  protected setDay(value: Date | null): void {
    this.day.set(startOfDay(value ?? new Date()));
    void this.reload();
  }

  protected setView(value: 'day' | 'week'): void {
    this.view.set(value);
    void this.reload();
  }

  protected setBayType(value: WtsBayType | null): void {
    this.bayType.set(value ?? null);
    void this.reload();
  }

  protected shift(direction: -1 | 1): void {
    this.setDay(addDays(this.day(), direction * (this.view() === 'week' ? 7 : 1)));
  }

  protected today(): void {
    this.setDay(new Date());
  }

  protected place(booking: WtsPlannerBooking) {
    return placementOf(booking, this.window());
  }

  /** `ready`, `waiting`, or null when the booking has no stored set to wait for. */
  protected readiness(booking: WtsPlannerBooking): 'ready' | 'waiting' | null {
    const ready = tiresReady(booking);
    return ready === null ? null : ready ? 'ready' : 'waiting';
  }

  // --- Click to create ---

  protected laneClick(event: MouseEvent, bay: WtsPlannerBay): void {
    const lane = event.currentTarget as HTMLElement;
    const percent = offsetPercent(event.clientX, lane.getBoundingClientRect());
    const start = timeAtOffset(percent, this.window(), this.lookup.booking().slot_minutes);
    this.openCreate(bay, start);
  }

  protected cellClick(day: Date, bay: WtsPlannerBay): void {
    this.openCreate(bay, new Date(dayWindow(day, this.lookup.booking()).start));
  }

  protected openCreate(bay: WtsPlannerBay | null, start: Date | null): void {
    this.formFeedback.set(null);
    this.conflict.set(false);
    const begin = start ?? new Date(this.window().start);
    const kind = bay?.bay_type ?? 'mechanic';
    this.form.set({
      id: null,
      orderNumber: null,
      plate: null,
      vehicleId: null,
      bayId: bay?.id ?? null,
      kind,
      start: begin,
      end: defaultEnd(begin, { bay_type: kind }, this.lookup.booking()),
      notes: '',
    });
  }

  protected openEdit(booking: WtsPlannerBooking, bay: WtsPlannerBay): void {
    this.formFeedback.set(null);
    this.conflict.set(false);
    this.form.set({
      id: booking.id,
      orderNumber: booking.order_number,
      plate: booking.license_plate,
      vehicleId: null,
      bayId: bay.id,
      kind: booking.service_kind,
      start: dateOf(booking.scheduled_start),
      end: dateOf(booking.scheduled_end),
      notes: '',
    });
  }

  protected patch(change: Partial<BookingForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f || !this.formValid() || !f.start || !f.end || !f.bayId) {
      return;
    }
    const schedule = {
      bay_id: f.bayId,
      service_kind: f.kind,
      scheduled_start: isoOf(f.start),
      scheduled_end: isoOf(f.end),
    };
    const outcome =
      f.id === null
        ? await this.store.create({
            ...schedule,
            vehicle_id: f.vehicleId ?? undefined,
            notes: blankToNull(f.notes),
          })
        : await this.store.reschedule(f.id, schedule);
    this.conflict.set(outcome.code === 'bay_overlap');
    if (outcome.ok) {
      this.form.set(null);
      this.feedback.set(feedbackOf(outcome, `${T}.message.work_order_saved`));
    } else {
      this.formFeedback.set(feedbackOf(outcome, ''));
    }
  }

  // --- Drag to move ---

  protected dragStart(event: PointerEvent, booking: WtsPlannerBooking, lanes: HTMLElement): void {
    const element = event.currentTarget as HTMLElement;
    const lane = element.parentElement as HTMLElement;
    element.setPointerCapture?.(event.pointerId);
    const rect = lane.getBoundingClientRect();
    this.offset.set(0);
    this.drag.set({
      booking,
      startX: event.clientX,
      startY: event.clientY,
      laneRect: { left: rect.left, width: rect.width },
      gridTop: lanes.getBoundingClientRect().top,
    });
  }

  protected dragMove(event: PointerEvent): void {
    const drag = this.drag();
    if (drag) {
      this.offset.set(
        offsetPercent(event.clientX, { left: drag.startX, width: drag.laneRect.width }),
      );
    }
  }

  protected dragCancel(): void {
    this.drag.set(null);
    this.offset.set(0);
  }

  protected async dragEnd(event: PointerEvent): Promise<void> {
    const drag = this.drag();
    if (!drag) {
      return;
    }
    const delta = offsetPercent(event.clientX, { left: drag.startX, width: drag.laneRect.width });
    const bays = this.store.planner()?.bays ?? [];
    const row = rowIndexAt(event.clientY, drag.gridTop, LANE_HEIGHT, bays.length);
    const target = bays[row] ?? null;
    const home =
      bays.find((bay) => bay.bookings.some((item) => item.id === drag.booking.id)) ?? null;
    this.dragCancel();

    if (Math.abs(delta) < DRAG_THRESHOLD && (target === null || target.id === home?.id)) {
      if (home) {
        this.openEdit(drag.booking, home);
      }
      return;
    }
    const moved = moveBooking(
      drag.booking,
      delta,
      this.window(),
      this.lookup.booking().slot_minutes,
    );
    if (!moved) {
      return;
    }
    const outcome: WtsOutcome = await this.store.reschedule(drag.booking.id, {
      bay_id: (target ?? home)?.id ?? null,
      scheduled_start: moved.start.toISOString(),
      scheduled_end: moved.end.toISOString(),
    });
    this.feedback.set(feedbackOf(outcome, `${T}.message.work_order_saved`));
  }

  // --- Bays ---

  protected openBay(bay: WtsPlannerBay | null): void {
    this.formFeedback.set(null);
    this.bayForm.set({
      id: bay?.id ?? null,
      code: bay?.code ?? '',
      name: bay?.name ?? '',
      type: bay?.bay_type ?? 'mechanic',
      capacity: bay?.capacity ?? 1,
      color: bay?.color ?? '#1677ff',
      active: bay?.is_active ?? true,
    });
  }

  protected patchBay(change: Partial<BayForm>): void {
    this.bayForm.update((form) => (form ? { ...form, ...change } : form));
  }

  protected async saveBay(): Promise<void> {
    const b = this.bayForm();
    if (!b || !this.bayValid()) {
      return;
    }
    const outcome = await this.bays.save(b.id, {
      ...(b.id === null ? { code: b.code } : {}),
      name: b.name.trim(),
      bay_type: b.type,
      capacity: b.capacity,
      color: b.color,
      is_active: b.active,
    });
    if (outcome.ok) {
      this.bayForm.set(null);
      this.feedback.set(feedbackOf(outcome, `${T}.message.bay_saved`));
      await this.reload();
    } else {
      this.formFeedback.set(feedbackOf(outcome, ''));
    }
  }
}
