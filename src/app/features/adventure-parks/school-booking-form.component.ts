import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { ApSchoolBooking, ApSchoolBookingPayload, ApWorkshop } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { blankToNull, numberOrZero } from './adventure-parks.util';
import { SchoolStore } from './school.store';

/**
 * Form of a school trip booking: the institute with its PA data (IPA office code for the electronic invoice, CIG, CUP and the
 * split payment), the date and time, the workshops, the picnic area and the head count. The calculator under the form answers,
 * while the user types, how many teachers travel free (one per group of paying students plus the support teachers of
 * the disabled students), how many are charged, the picnic seats and the total. With a `booking` the form edits it.
 */
@Component({
  selector: 'app-ap-school-booking-form',
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  template: `
    <nz-modal
      nzWidth="720px"
      [nzVisible]="visible()"
      [nzTitle]="titleKey() | translate"
      [nzOkText]="'adventureParks.action.save' | translate"
      [nzCancelText]="'adventureParks.action.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      [nzOkLoading]="saving()"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <form
          [formGroup]="form"
          class="grid"
          data-test="booking-form"
          (submit)="$event.preventDefault()"
        >
          <label class="field wide" for="ap-sb-institute">
            <span>{{ 'adventureParks.field.institute' | translate }}</span>
            <input id="ap-sb-institute" nz-input formControlName="institute_name" />
          </label>
          <label class="field" for="ap-sb-mechanographic">
            <span>{{ 'adventureParks.field.mechanographicCode' | translate }}</span>
            <input id="ap-sb-mechanographic" nz-input formControlName="mechanographic_code" />
          </label>
          <label class="field" for="ap-sb-ipa">
            <span>{{ 'adventureParks.field.ipaOfficeCode' | translate }}</span>
            <input id="ap-sb-ipa" nz-input data-test="ipa" formControlName="ipa_office_code" />
          </label>
          <label class="field" for="ap-sb-cig">
            <span>{{ 'adventureParks.field.cig' | translate }}</span>
            <input id="ap-sb-cig" nz-input data-test="cig" formControlName="cig_code" />
          </label>
          <label class="field" for="ap-sb-cup">
            <span>{{ 'adventureParks.field.cup' | translate }}</span>
            <input id="ap-sb-cup" nz-input formControlName="cup_code" />
          </label>
          <div class="field switch">
            <nz-switch
              nzId="ap-sb-split"
              data-test="split"
              formControlName="split_payment"
            ></nz-switch>
            <label for="ap-sb-split">{{ 'adventureParks.field.splitPayment' | translate }}</label>
          </div>
          <label class="field" for="ap-sb-date">
            <span>{{ 'adventureParks.field.visitDate' | translate }}</span>
            <input id="ap-sb-date" nz-input type="date" formControlName="visit_date" />
          </label>
          <label class="field" for="ap-sb-start">
            <span>{{ 'adventureParks.field.startTime' | translate }}</span>
            <input id="ap-sb-start" nz-input type="time" formControlName="start_time" />
          </label>
          <label class="field" for="ap-sb-end">
            <span>{{ 'adventureParks.field.endTime' | translate }}</span>
            <input id="ap-sb-end" nz-input type="time" formControlName="end_time" />
          </label>
          <label class="field wide" for="ap-sb-workshops">
            <span>{{ 'adventureParks.field.workshops' | translate }}</span>
            <nz-select
              nzId="ap-sb-workshops"
              nzMode="multiple"
              data-test="workshops"
              formControlName="workshop_ids"
              [nzPlaceHolder]="'adventureParks.field.workshops' | translate"
            >
              @for (workshop of activeWorkshops(); track workshop.id) {
                <nz-option
                  [nzValue]="workshop.id"
                  [nzLabel]="'adventure_parks.workshop.' + workshop.code + '.name' | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-sb-paying">
            <span>{{ 'adventureParks.field.payingStudents' | translate }}</span>
            <input
              id="ap-sb-paying"
              nz-input
              type="number"
              min="1"
              data-test="paying"
              formControlName="paying_students"
            />
          </label>
          <label class="field" for="ap-sb-disabled">
            <span>{{ 'adventureParks.field.disabledStudents' | translate }}</span>
            <input
              id="ap-sb-disabled"
              nz-input
              type="number"
              min="0"
              data-test="disabled"
              formControlName="disabled_students"
            />
          </label>
          <label class="field" for="ap-sb-teachers">
            <span>{{ 'adventureParks.field.accompanyingTeachers' | translate }}</span>
            <input
              id="ap-sb-teachers"
              nz-input
              type="number"
              min="0"
              data-test="teachers"
              formControlName="accompanying_teachers"
            />
          </label>
          <div class="field switch">
            <nz-switch
              nzId="ap-sb-picnic"
              data-test="picnic"
              formControlName="picnic_reserved"
            ></nz-switch>
            <label for="ap-sb-picnic">{{ 'adventureParks.field.picnic' | translate }}</label>
          </div>
        </form>

        <section class="quote" data-test="quote" aria-live="polite">
          <h3>{{ 'adventureParks.school.calculator' | translate }}</h3>
          @if (store.quote(); as quote) {
            <dl>
              <dt>{{ 'adventureParks.school.freeTeachers' | translate }}</dt>
              <dd data-test="quote-free">{{ quote.free_teachers }}</dd>
              <dt>{{ 'adventureParks.school.chargedTeachers' | translate }}</dt>
              <dd data-test="quote-charged">{{ quote.charged_teachers }}</dd>
              <dt>{{ 'adventureParks.school.picnicSeats' | translate }}</dt>
              <dd data-test="quote-picnic">{{ quote.picnic_seats }}</dd>
              <dt>{{ 'adventureParks.school.total' | translate }}</dt>
              <dd data-test="quote-total">{{ total() | money: 'EUR' }}</dd>
            </dl>
          } @else {
            <span class="muted">{{ 'adventureParks.school.calculatorHint' | translate }}</span>
          }
        </section>

        @if (error(); as key) {
          <nz-alert
            nzType="error"
            nzShowIcon
            data-test="booking-error"
            [nzMessage]="key | translate"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
    }
    .field.wide {
      grid-column: 1 / -1;
    }
    .field.switch {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .quote {
      margin: 16px 0;
      padding: 12px;
      border-radius: 8px;
      background: rgb(22 119 255 / 8%);
    }
    .quote h3 {
      margin: 0 0 8px;
      font-size: 14px;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 0;
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class SchoolBookingFormComponent {
  protected readonly store = inject(SchoolStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input(false);
  readonly workshops = input<readonly ApWorkshop[]>([]);
  /** The booking to edit; null for a new one. */
  readonly booking = input<ApSchoolBooking | null>(null);
  readonly closed = output<void>();
  readonly created = output<void>();

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly titleKey = computed(() =>
    this.booking() ? 'adventureParks.school.editBooking' : 'adventureParks.school.newBooking',
  );
  /** The workshops on offer, plus the retired ones the edited booking already holds. */
  protected readonly activeWorkshops = computed(() => {
    const booked = this.booking()?.workshops.map((w) => w.workshop_id) ?? [];
    return this.workshops().filter((w) => w.is_active || booked.includes(w.id));
  });
  protected readonly total = computed(() => numberOrZero(this.store.quote()?.total_amount));

  protected readonly form = this.fb.group({
    institute_name: ['', Validators.required],
    mechanographic_code: [''],
    ipa_office_code: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]],
    cig_code: [''],
    cup_code: [''],
    split_payment: [true],
    visit_date: ['', Validators.required],
    start_time: ['', Validators.required],
    end_time: ['', Validators.required],
    workshop_ids: this.fb.control<string[]>([], Validators.required),
    picnic_reserved: [false],
    paying_students: [1, [Validators.required, Validators.min(1)]],
    disabled_students: [0, Validators.min(0)],
    accompanying_teachers: [0, Validators.min(0)],
  });

  /** True while the form holds the values of an edited booking: a new booking then starts from an empty form. */
  private holdsBooking = false;

  constructor() {
    // The CIG is mandatory on a split payment invoice to a public administration.
    this.form.controls.split_payment.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((split) => this.requireCig(split));
    this.requireCig(this.form.controls.split_payment.value);

    this.form.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => void this.refreshQuote());
    // The calculator answers as soon as the dialog opens, with the default head count.
    effect(() => {
      if (this.visible()) {
        this.fill(this.booking());
        void this.refreshQuote();
      }
    });
  }

  private fill(booking: ApSchoolBooking | null): void {
    this.error.set(null);
    if (booking) {
      this.form.setValue({
        institute_name: booking.institute_name,
        mechanographic_code: booking.mechanographic_code ?? '',
        ipa_office_code: booking.ipa_office_code ?? '',
        cig_code: booking.cig_code ?? '',
        cup_code: booking.cup_code ?? '',
        split_payment: booking.split_payment,
        visit_date: booking.visit_date.slice(0, 10),
        start_time: booking.start_time.slice(0, 5),
        end_time: booking.end_time.slice(0, 5),
        workshop_ids: booking.workshops.map((workshop) => workshop.workshop_id),
        picnic_reserved: booking.picnic_reserved,
        paying_students: booking.paying_students,
        disabled_students: booking.disabled_students,
        accompanying_teachers: booking.accompanying_teachers,
      });
    } else if (this.holdsBooking) {
      this.form.reset();
    }
    this.holdsBooking = booking !== null;
  }

  private requireCig(split: boolean): void {
    const control = this.form.controls.cig_code;
    control.setValidators(split ? [Validators.required] : []);
    control.updateValueAndValidity({ emitEvent: false });
  }

  private async refreshQuote(): Promise<void> {
    const value = this.form.getRawValue();
    if (Number(value.paying_students) < 1) {
      this.store.clearQuote();
      return;
    }
    await this.store.requestQuote({
      paying_students: Number(value.paying_students),
      disabled_students: Number(value.disabled_students) || 0,
      accompanying_teachers: Number(value.accompanying_teachers) || 0,
      workshop_ids: value.workshop_ids,
    });
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    const payload: ApSchoolBookingPayload = {
      institute_name: value.institute_name.trim(),
      mechanographic_code: blankToNull(value.mechanographic_code),
      ipa_office_code: value.ipa_office_code.trim().toUpperCase(),
      cig_code: blankToNull(value.cig_code),
      cup_code: blankToNull(value.cup_code),
      split_payment: value.split_payment,
      visit_date: value.visit_date,
      start_time: value.start_time,
      end_time: value.end_time,
      workshop_ids: value.workshop_ids,
      picnic_reserved: value.picnic_reserved,
      paying_students: Number(value.paying_students),
      disabled_students: Number(value.disabled_students) || 0,
      accompanying_teachers: Number(value.accompanying_teachers) || 0,
    };
    const booking = this.booking();
    const outcome = booking
      ? await this.store.update(booking.id, payload)
      : await this.store.create(payload);
    this.saving.set(false);
    if (outcome.ok) {
      this.created.emit();
      this.closed.emit();
    } else {
      this.error.set(outcome.errorKey);
    }
  }
}
