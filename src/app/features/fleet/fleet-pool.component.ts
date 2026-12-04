import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCalendarModule } from 'ng-zorro-antd/calendar';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EmployeeResource,
  FleetFiscalApiService,
  FleetPoolAvailability,
  FleetPoolBooking,
  FleetPoolStatus,
  HrApiService,
  TranslateService,
} from '@core';
import { ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { apiDatetime, dayKey, localDatetimeInput } from './fleet-fiscal.util';
import { apiErrorText, blankToNull, loadEmployees, todayIso } from './fleet.util';

const POOL_STATUS_COLORS: Readonly<Record<FleetPoolStatus, string>> = {
  booked: 'blue',
  in_progress: 'orange',
  completed: 'green',
  cancelled: 'default',
};

type PoolAction = 'start' | 'complete';

/** Pool vehicle bookings (Mod 110): availability, booking calendar and log with the odometer and the damage check at start and return. */
@Component({
  selector: 'app-fleet-pool',
  styleUrl: './fleet.scss',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCalendarModule,
    NzCardModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'FLEET_FISCAL.POOL_TITLE' | translate"
      [subtitle]="'FLEET_FISCAL.POOL_SUBTITLE' | translate"
    >
      <button nz-button nzType="primary" (click)="openBook()">
        {{ 'FLEET_FISCAL.BOOK' | translate }}
      </button>
    </app-page-header>

    <nz-tabs>
      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_AVAILABILITY' | translate">
        <div class="toolbar">
          <input
            nz-input
            type="datetime-local"
            style="width: 220px"
            [ngModel]="from()"
            (ngModelChange)="from.set($event)"
            [attr.aria-label]="'FLEET_FISCAL.FROM' | translate"
          />
          <input
            nz-input
            type="datetime-local"
            style="width: 220px"
            [ngModel]="to()"
            (ngModelChange)="to.set($event)"
            [attr.aria-label]="'FLEET_FISCAL.TO' | translate"
          />
          <button nz-button (click)="checkAvailability()">
            {{ 'FLEET_FISCAL.CHECK_AVAILABILITY' | translate }}
          </button>
        </div>
        <nz-card class="main-card">
          <nz-table
            #availabilityTable
            [nzData]="availability()"
            nzSize="small"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.MAKE_MODEL' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.STATUS' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.BOOKINGS' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of availabilityTable.data; track row.vehicle.id) {
                <tr>
                  <td>{{ row.vehicle.license_plate }}</td>
                  <td>{{ row.vehicle.make }} {{ row.vehicle.model }}</td>
                  <td>
                    <nz-tag [nzColor]="row.is_available ? 'green' : 'red'">{{
                      (row.is_available ? 'FLEET_FISCAL.AVAILABLE' : 'FLEET_FISCAL.BUSY')
                        | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    @for (booking of row.bookings; track booking.id) {
                      <div class="muted">
                        {{ booking.start_datetime.slice(0, 16).replace('T', ' ') }} -
                        {{ booking.end_datetime.slice(0, 16).replace('T', ' ') }} ({{
                          booking.employee?.full_name
                        }})
                      </div>
                    }
                  </td>
                  <td>
                    <button
                      nz-button
                      nzType="default"
                      [disabled]="!row.is_available"
                      (click)="openBook(row.vehicle.id)"
                    >
                      {{ 'FLEET_FISCAL.BOOK' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (availability().length === 0) {
            <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_POOL' | translate"></nz-empty>
          }
        </nz-card>
      </nz-tab>

      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_CALENDAR' | translate">
        <nz-card class="main-card">
          <nz-calendar [nzDateCell]="dayCell" (nzPanelChange)="onPanel($event.date)"></nz-calendar>
          <ng-template #dayCell let-date>
            @for (booking of bookingsOn(date); track booking.id) {
              <span class="calendar-badge"
                >{{ booking.vehicle?.license_plate }} - {{ booking.employee?.full_name }}</span
              >
            }
          </ng-template>
        </nz-card>
      </nz-tab>

      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_BOOKINGS' | translate">
        <nz-card class="main-card">
          <nz-table
            #bookingTable
            [nzData]="bookings()"
            [nzLoading]="loading()"
            nzSize="small"
            [nzPageSize]="25"
          >
            <thead>
              <tr>
                <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.EMPLOYEE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.FROM' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.TO' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.PURPOSE' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.START_ODOMETER' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.END_ODOMETER' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.DAMAGE_NOTES' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.STATUS' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of bookingTable.data; track row.id) {
                <tr>
                  <td>{{ row.vehicle?.license_plate }}</td>
                  <td>{{ row.employee?.full_name }}</td>
                  <td>{{ row.start_datetime.slice(0, 16).replace('T', ' ') }}</td>
                  <td>{{ row.end_datetime.slice(0, 16).replace('T', ' ') }}</td>
                  <td>{{ row.purpose }}</td>
                  <td class="num">{{ row.start_odometer_km ?? '-' }}</td>
                  <td class="num">{{ row.end_odometer_km ?? '-' }}</td>
                  <td>{{ row.damage_check_notes }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColors[row.status]">{{
                      'FLEET_FISCAL.POOL_' + row.status.toUpperCase() | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <div class="row-actions">
                      @if (row.status === 'booked') {
                        <button nz-button nzType="default" (click)="openAction(row, 'start')">
                          {{ 'FLEET_FISCAL.START' | translate }}
                        </button>
                        <button
                          nz-button
                          nzType="text"
                          nzDanger
                          nz-popconfirm
                          [nzPopconfirmTitle]="'FLEET_FISCAL.CANCEL_CONFIRM' | translate"
                          (nzOnConfirm)="cancel(row)"
                        >
                          {{ 'FLEET_FISCAL.CANCEL' | translate }}
                        </button>
                      }
                      @if (row.status === 'booked' || row.status === 'in_progress') {
                        <button nz-button nzType="primary" (click)="openAction(row, 'complete')">
                          {{ 'FLEET_FISCAL.RETURN' | translate }}
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!loading() && bookings().length === 0) {
            <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_BOOKINGS' | translate"></nz-empty>
          }
        </nz-card>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      appModalActions
      [(nzVisible)]="bookVisible"
      [nzTitle]="'FLEET_FISCAL.BOOK' | translate"
      (nzOnCancel)="bookVisible.set(false)"
      (nzOnOk)="saveBooking()"
      okAction="save"
      [nzOkDisabled]="bookForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="bookForm" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'FLEET_FISCAL.VEHICLE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="vehicle_id" nzShowSearch>
                @for (row of availability(); track row.vehicle.id) {
                  <nz-option
                    [nzValue]="row.vehicle.id"
                    [nzLabel]="
                      row.vehicle.license_plate + ' - ' + row.vehicle.make + ' ' + row.vehicle.model
                    "
                  ></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'FLEET_FISCAL.EMPLOYEE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="employee_id" nzShowSearch>
                @for (employee of employees(); track employee.id) {
                  <nz-option [nzValue]="employee.id" [nzLabel]="employee.full_name"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="book-start">{{
                'FLEET_FISCAL.FROM' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="book-start"
                  type="datetime-local"
                  formControlName="start_datetime"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="book-end">{{
                'FLEET_FISCAL.TO' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="book-end" type="datetime-local" formControlName="end_datetime"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label nzFor="book-purpose">{{
              'FLEET_FISCAL.PURPOSE' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input nz-input id="book-purpose" formControlName="purpose" maxlength="255"
            /></nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      appModalActions
      [(nzVisible)]="actionVisible"
      [nzTitle]="(action() === 'start' ? 'FLEET_FISCAL.START' : 'FLEET_FISCAL.RETURN') | translate"
      (nzOnCancel)="actionVisible.set(false)"
      (nzOnOk)="saveAction()"
      okAction="save"
      [nzOkDisabled]="actionForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="actionForm" nzLayout="vertical">
          @if (action() === 'start' || selected()?.status === 'booked') {
            <nz-form-item>
              <nz-form-label nzFor="act-start">{{
                'FLEET_FISCAL.START_ODOMETER' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="act-start"
                  type="number"
                  min="0"
                  formControlName="start_odometer_km"
              /></nz-form-control>
            </nz-form-item>
          }
          @if (action() === 'complete') {
            <nz-form-item>
              <nz-form-label nzRequired nzFor="act-end">{{
                'FLEET_FISCAL.END_ODOMETER' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="act-end"
                  type="number"
                  min="0"
                  formControlName="end_odometer_km"
              /></nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label nzFor="act-notes">{{
              'FLEET_FISCAL.DAMAGE_NOTES' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea
                nz-input
                id="act-notes"
                rows="3"
                formControlName="damage_check_notes"
                maxlength="2000"
              ></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class FleetPoolComponent implements OnInit {
  private readonly api = inject(FleetFiscalApiService);
  private readonly hr = inject(HrApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly statusColors = POOL_STATUS_COLORS;

  readonly availability = signal<FleetPoolAvailability[]>([]);
  readonly bookings = signal<FleetPoolBooking[]>([]);
  readonly employees = signal<EmployeeResource[]>([]);
  readonly loading = signal(false);
  readonly from = signal(`${todayIso()}T08:00`);
  readonly to = signal(`${todayIso()}T18:00`);

  readonly bookVisible = signal(false);
  readonly actionVisible = signal(false);
  readonly action = signal<PoolAction>('start');
  readonly selected = signal<FleetPoolBooking | null>(null);

  readonly bookForm = this.fb.group({
    vehicle_id: ['', [Validators.required]],
    employee_id: ['', [Validators.required]],
    start_datetime: [`${todayIso()}T08:00`, [Validators.required]],
    end_datetime: [`${todayIso()}T18:00`, [Validators.required]],
    purpose: [''],
  });

  readonly actionForm = this.fb.group({
    start_odometer_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    end_odometer_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    damage_check_notes: [''],
  });

  ngOnInit(): void {
    loadEmployees(this.hr).subscribe((employees) => this.employees.set(employees));
    this.checkAvailability();
    this.loadBookings();
  }

  checkAvailability(): void {
    this.api.getPoolAvailability(apiDatetime(this.from()), apiDatetime(this.to())).subscribe({
      next: (response) => this.availability.set(response.data),
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }

  loadBookings(): void {
    this.loading.set(true);
    this.api.getPoolBookings({ per_page: 100 }).subscribe({
      next: (response) => {
        this.bookings.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR'));
      },
    });
  }

  /** The bookings that cover a day of the calendar (not the cancelled ones). */
  bookingsOn(date: Date): FleetPoolBooking[] {
    const key = dayKey(date);

    return this.bookings().filter(
      (booking) =>
        booking.status !== 'cancelled' &&
        booking.start_datetime.slice(0, 10) <= key &&
        booking.end_datetime.slice(0, 10) >= key,
    );
  }

  onPanel(date: Date): void {
    this.from.set(`${dayKey(date).slice(0, 8)}01T00:00`);
    this.loadBookings();
  }

  openBook(vehicleId: string | null = null): void {
    this.bookForm.reset({
      vehicle_id: vehicleId ?? '',
      employee_id: '',
      start_datetime: this.from(),
      end_datetime: this.to(),
      purpose: '',
    });
    this.bookVisible.set(true);
  }

  saveBooking(): void {
    const value = this.bookForm.getRawValue();
    this.api
      .bookPoolVehicle({
        vehicle_id: value.vehicle_id,
        employee_id: value.employee_id,
        start_datetime: apiDatetime(value.start_datetime),
        end_datetime: apiDatetime(value.end_datetime),
        purpose: blankToNull(value.purpose),
      })
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('FLEET_FISCAL.BOOKED'));
          this.bookVisible.set(false);
          this.checkAvailability();
          this.loadBookings();
        },
        error: (error: unknown) =>
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          ),
      });
  }

  openAction(booking: FleetPoolBooking, action: PoolAction): void {
    this.selected.set(booking);
    this.action.set(action);
    this.actionForm.reset({
      start_odometer_km: booking.start_odometer_km,
      end_odometer_km: null,
      damage_check_notes: booking.damage_check_notes ?? '',
    });
    this.actionVisible.set(true);
  }

  saveAction(): void {
    const booking = this.selected();
    if (!booking) {
      return;
    }

    const value = this.actionForm.getRawValue();
    const request =
      this.action() === 'start'
        ? this.api.startPoolBooking(booking.id, {
            start_odometer_km: value.start_odometer_km,
            damage_check_notes: blankToNull(value.damage_check_notes),
          })
        : this.api.completePoolBooking(booking.id, {
            end_odometer_km: value.end_odometer_km ?? 0,
            start_odometer_km: value.start_odometer_km,
            damage_check_notes: blankToNull(value.damage_check_notes),
          });

    request.subscribe({
      next: () => {
        this.message.success(
          this.translate.instant(
            this.action() === 'start' ? 'FLEET_FISCAL.STARTED' : 'FLEET_FISCAL.RETURNED',
          ),
        );
        this.actionVisible.set(false);
        this.checkAvailability();
        this.loadBookings();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }

  cancel(booking: FleetPoolBooking): void {
    this.api.cancelPoolBooking(booking.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('FLEET_FISCAL.CANCELLED'));
        this.checkAvailability();
        this.loadBookings();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }

  /** Local value of a datetime-local input from an API datetime. */
  protected readonly toInput = localDatetimeInput;
}
