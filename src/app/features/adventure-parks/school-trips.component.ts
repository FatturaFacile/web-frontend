import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AP_SCHOOL_STATUSES, ApSchoolBooking, PermissionsService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  ADVENTURE_PARKS_INVOICE_MODULE,
  ADVENTURE_PARKS_MANAGE_MODULE,
  ADVENTURE_PARKS_MODULE,
  numberOrZero,
  schoolTagColor,
} from './adventure-parks.util';
import { SchoolBookingFormComponent } from './school-booking-form.component';
import { SchoolStore } from './school.store';

/**
 * Educational farm and school trips (public administration): the bookings with their workshops, the head count with the free
 * and charged teachers, the picnic seats and the amount; confirm and complete a booking and generate its FatturaPA in one click
 * (split payment, IPA office code, CIG and CUP).
 */
@Component({
  selector: 'app-ap-school-trips',
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    SchoolBookingFormComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [SchoolStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.ADVENTURE_PARKS_SCHOOL_TRIPS' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="ap-school-status">
        <span>{{ 'adventureParks.field.status' | translate }}</span>
        <nz-select
          nzId="ap-school-status"
          nzAllowClear
          [nzPlaceHolder]="'adventureParks.action.all' | translate"
          [ngModel]="store.status()"
          (ngModelChange)="store.setStatus($event ?? null)"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'adventureParks.schoolStatus.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      @if (canWrite()) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-booking"
          (click)="openForm(null)"
        >
          {{ 'adventureParks.school.newBooking' | translate }}
        </button>
      }
    </div>

    @if (store.error(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        data-test="error"
        [nzMessage]="key | translate"
      ></nz-alert>
    }
    @if (actionError(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        data-test="action-error"
        [nzMessage]="key | translate"
        (nzOnClose)="actionError.set(null)"
      ></nz-alert>
    }
    @if (store.invoiced(); as booking) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        data-test="invoice-result"
        [nzMessage]="'adventureParks.school.invoiceGenerated' | translate"
        [nzDescription]="
          'adventureParks.school.invoiceDetail'
            | translate: { number: booking.fattura_number ?? '', institute: booking.institute_name }
        "
        (nzOnClose)="store.dismissInvoiced()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="store.bookings()"
        [nzPageSize]="20"
        [nzNoResult]="'adventureParks.school.empty' | translate"
        data-test="bookings-table"
      >
        <thead>
          <tr>
            <th>{{ 'adventureParks.field.institute' | translate }}</th>
            <th>{{ 'adventureParks.field.visitDate' | translate }}</th>
            <th>{{ 'adventureParks.field.workshops' | translate }}</th>
            <th class="num">{{ 'adventureParks.school.students' | translate }}</th>
            <th class="num">{{ 'adventureParks.school.teachers' | translate }}</th>
            <th class="num">{{ 'adventureParks.school.picnicSeats' | translate }}</th>
            <th class="num">{{ 'adventureParks.school.total' | translate }}</th>
            <th>{{ 'adventureParks.field.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr [attr.data-test]="'booking-' + row.id">
              <td>
                <strong>{{ row.institute_name }}</strong>
                <span class="muted">{{ row.ipa_office_code }}</span>
                @if (row.split_payment) {
                  <nz-tag nzColor="gold">{{
                    'adventureParks.field.splitPayment' | translate
                  }}</nz-tag>
                }
              </td>
              <td>{{ row.visit_date }} {{ row.start_time }}-{{ row.end_time }}</td>
              <td>
                @for (workshop of row.workshops; track workshop.workshop_id) {
                  <nz-tag>{{
                    'adventure_parks.workshop.' + workshop.code + '.name' | translate
                  }}</nz-tag>
                }
              </td>
              <td class="num">{{ row.paying_students + row.disabled_students }}</td>
              <td class="num">
                {{ row.accompanying_teachers }}
                <span class="muted">{{
                  'adventureParks.school.freeCharged'
                    | translate: { free: row.free_teachers, charged: row.charged_teachers }
                }}</span>
              </td>
              <td class="num">{{ row.picnic_seats }}</td>
              <td class="num">{{ amount(row) | money: 'EUR' }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{
                  'adventureParks.schoolStatus.' + row.status | translate
                }}</nz-tag>
                @if (row.fattura_number) {
                  <span class="muted">{{ row.fattura_number }}</span>
                }
              </td>
              <td class="actions">
                @if (canManage() && row.status !== 'INVOICED') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'edit-' + row.id"
                    (click)="openForm(row)"
                  >
                    {{ 'RES.ACTION.EDIT' | translate }}
                  </button>
                }
                @if (canManage() && row.status === 'DRAFT') {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'RES.CONFIRM.GENERIC' | translate"
                    [attr.data-test]="'delete-' + row.id"
                    (nzOnConfirm)="remove(row)"
                  >
                    {{ 'RES.ACTION.DELETE' | translate }}
                  </button>
                }
                @if (canWrite() && row.status === 'DRAFT') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'confirm-' + row.id"
                    (click)="confirm(row)"
                  >
                    {{ 'adventureParks.action.confirm' | translate }}
                  </button>
                }
                @if (canWrite() && row.status === 'CONFIRMED') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'complete-' + row.id"
                    (click)="complete(row)"
                  >
                    {{ 'adventureParks.action.complete' | translate }}
                  </button>
                }
                @if (canInvoice() && (row.status === 'CONFIRMED' || row.status === 'COMPLETED')) {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    [attr.data-test]="'invoice-' + row.id"
                    (click)="invoice(row)"
                  >
                    {{ 'adventureParks.school.generateFatturaPa' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-ap-school-booking-form
      [visible]="formOpen()"
      [workshops]="store.lookups()?.workshops ?? []"
      [booking]="editing()"
      (closed)="formOpen.set(false)"
    ></app-ap-school-booking-form>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 160px;
      font-size: 12px;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .num {
      text-align: right;
      white-space: nowrap;
    }
    .actions {
      display: flex;
      gap: 6px;
      justify-content: flex-end;
    }
    .muted {
      display: block;
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class SchoolTripsComponent implements OnInit {
  protected readonly store = inject(SchoolStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly statuses = AP_SCHOOL_STATUSES;
  protected readonly formOpen = signal(false);
  /** The booking open in the form; null for a new one. */
  protected readonly editing = signal<ApSchoolBooking | null>(null);
  protected readonly actionError = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.loadLookups();
    void this.store.load();
  }

  protected canWrite(): boolean {
    return this.permissions.canWrite(ADVENTURE_PARKS_MODULE);
  }

  /** Changing and deleting a booking are reserved to the managers of the park. */
  protected canManage(): boolean {
    return this.permissions.canWrite(ADVENTURE_PARKS_MANAGE_MODULE);
  }

  protected canInvoice(): boolean {
    return this.permissions.canWrite(ADVENTURE_PARKS_INVOICE_MODULE);
  }

  protected statusColor(status: string): string {
    return schoolTagColor(status);
  }

  protected amount(row: ApSchoolBooking): number {
    return numberOrZero(row.total_amount);
  }

  protected openForm(booking: ApSchoolBooking | null): void {
    this.editing.set(booking);
    this.formOpen.set(true);
  }

  protected async remove(row: ApSchoolBooking): Promise<void> {
    await this.run(() => this.store.remove(row.id));
  }

  protected async confirm(row: ApSchoolBooking): Promise<void> {
    await this.run(() => this.store.confirm(row.id));
  }

  protected async complete(row: ApSchoolBooking): Promise<void> {
    await this.run(() => this.store.complete(row.id));
  }

  protected async invoice(row: ApSchoolBooking): Promise<void> {
    await this.run(() => this.store.generateFatturaPa(row.id));
  }

  private async run(
    action: () => Promise<{ ok: boolean; errorKey: string | null }>,
  ): Promise<void> {
    this.actionError.set(null);
    const outcome = await action();
    if (!outcome.ok) {
      this.actionError.set(outcome.errorKey);
    }
  }
}
