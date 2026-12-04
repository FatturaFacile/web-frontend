import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  I18nService,
  SC_CARE_SETTINGS,
  SC_JURISDICTIONS,
  SC_TARIFF_SYSTEMS,
  ScBookingPayload,
  ScProcedure,
  ScSchedulePayload,
} from '@core';
import { TranslatePipe } from '@shared';
import { SurgeryBoardStore, SurgeryLookupStore } from './surgery-clinic.stores';
import {
  AVAILABILITY_DEBOUNCE_MS,
  errorText,
  fromLocalInput,
  ScOutcome,
  toLocalInput,
} from './surgery-clinic.util';

/**
 * Drawer to book (or move) a procedure: room, recovery bed, lead surgeon, assistant, anaesthesiologist, scrub nurse and sterile kit with the real-time
 * availability preview of the API under the form (every conflict names the resource).
 */
@Component({
  selector: 'app-surgery-schedule-drawer',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './surgery-clinic.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      nzPlacement="right"
      [nzWidth]="560"
      [nzTitle]="
        (editing() ? 'SURGERY.UI.schedule.titleMove' : 'SURGERY.UI.schedule.titleNew') | translate
      "
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (errorMessage(); as message) {
          <nz-alert
            class="feedback"
            data-test="schedule-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="message"
          ></nz-alert>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" data-test="schedule-form">
          <div class="form-grid">
            @if (!editing()) {
              <label class="field wide" for="sc-sch-name">
                <span>{{ 'SURGERY.UI.field.patientName' | translate }}</span>
                <input nz-input id="sc-sch-name" formControlName="patient_name" maxlength="160" />
              </label>
              <label class="field" for="sc-sch-birth">
                <span>{{ 'SURGERY.UI.field.patientBirthDate' | translate }}</span>
                <input
                  nz-input
                  id="sc-sch-birth"
                  type="date"
                  formControlName="patient_birth_date"
                />
              </label>
              <label class="field" for="sc-sch-ins">
                <span>{{ 'SURGERY.UI.field.patientInsuranceNumber' | translate }}</span>
                <input
                  nz-input
                  id="sc-sch-ins"
                  formControlName="patient_insurance_number"
                  maxlength="40"
                />
              </label>
              <label class="field wide" for="sc-sch-proc">
                <span>{{ 'SURGERY.UI.field.procedureName' | translate }}</span>
                <input nz-input id="sc-sch-proc" formControlName="procedure_name" maxlength="200" />
              </label>
              <label class="field" for="sc-sch-jur">
                <span>{{ 'SURGERY.UI.field.jurisdiction' | translate }}</span>
                <nz-select nzId="sc-sch-jur" formControlName="jurisdiction">
                  @for (item of jurisdictions; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'SURGERY.V.JURISDICTION.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-sch-care">
                <span>{{ 'SURGERY.UI.field.careSetting' | translate }}</span>
                <nz-select nzId="sc-sch-care" formControlName="care_setting">
                  @for (item of careSettings; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'SURGERY.V.CARE_SETTING.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-sch-tsys">
                <span>{{ 'SURGERY.UI.field.tariffSystem' | translate }}</span>
                <nz-select nzId="sc-sch-tsys" nzAllowClear formControlName="tariff_system">
                  @for (item of tariffSystems; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'SURGERY.V.TARIFF_SYSTEM.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-sch-tcode">
                <span>{{ 'SURGERY.UI.field.tariffCode' | translate }}</span>
                <nz-select
                  nzId="sc-sch-tcode"
                  nzAllowClear
                  nzShowSearch
                  formControlName="tariff_code"
                >
                  @for (code of tariffCodes(); track code.code) {
                    <nz-option
                      [nzValue]="code.code"
                      [nzLabel]="code.code + ' — ' + (code.label_key | translate)"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-sch-amount">
                <span>{{ 'SURGERY.UI.field.billableAmount' | translate }}</span>
                <nz-input-number
                  nzId="sc-sch-amount"
                  [nzMin]="0"
                  [nzStep]="10"
                  formControlName="billable_amount"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-sch-rental">
                <span>{{ 'SURGERY.UI.field.roomRental' | translate }}</span>
                <nz-input-number
                  nzId="sc-sch-rental"
                  [nzMin]="0"
                  [nzStep]="10"
                  formControlName="room_rental_amount"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-sch-materials">
                <span>{{ 'SURGERY.UI.field.materials' | translate }}</span>
                <nz-input-number
                  nzId="sc-sch-materials"
                  [nzMin]="0"
                  [nzStep]="10"
                  formControlName="materials_amount"
                ></nz-input-number>
              </label>
            }

            <label class="field" for="sc-sch-start">
              <span>{{ 'SURGERY.UI.field.surgeryStart' | translate }}</span>
              <input
                nz-input
                id="sc-sch-start"
                type="datetime-local"
                formControlName="surgery_start_at"
              />
            </label>
            <label class="field" for="sc-sch-duration">
              <span>{{ 'SURGERY.UI.field.durationMinutes' | translate }}</span>
              <nz-input-number
                nzId="sc-sch-duration"
                [nzMin]="5"
                [nzMax]="1440"
                [nzStep]="5"
                formControlName="duration_minutes"
              ></nz-input-number>
            </label>
            <label class="field" for="sc-sch-prep">
              <span>{{ 'SURGERY.UI.field.prepMinutes' | translate }}</span>
              <nz-input-number
                nzId="sc-sch-prep"
                [nzMin]="0"
                [nzMax]="240"
                [nzStep]="5"
                formControlName="prep_minutes"
              ></nz-input-number>
            </label>
            <label class="field" for="sc-sch-recmin">
              <span>{{ 'SURGERY.UI.field.recoveryMinutes' | translate }}</span>
              <nz-input-number
                nzId="sc-sch-recmin"
                [nzMin]="0"
                [nzMax]="2880"
                [nzStep]="15"
                formControlName="recovery_minutes"
              ></nz-input-number>
            </label>

            <label class="field" for="sc-sch-room">
              <span>{{ 'SURGERY.UI.field.operatingRoom' | translate }}</span>
              <nz-select nzId="sc-sch-room" formControlName="operating_room_id">
                @for (room of lookups.operatingRooms(); track room.id) {
                  <nz-option
                    [nzValue]="room.id"
                    [nzLabel]="room.code + ' — ' + room.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-bed">
              <span>{{ 'SURGERY.UI.field.recoveryBed' | translate }}</span>
              <nz-select nzId="sc-sch-bed" nzAllowClear formControlName="recovery_room_id">
                @for (room of lookups.recoveryBeds(); track room.id) {
                  <nz-option
                    [nzValue]="room.id"
                    [nzLabel]="room.code + ' — ' + room.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-lead">
              <span>{{ 'SURGERY.UI.field.leadSurgeon' | translate }}</span>
              <nz-select nzId="sc-sch-lead" formControlName="lead_surgeon_id">
                @for (member of lookups.staffOf()('surgeon'); track member.id) {
                  <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-assist">
              <span>{{ 'SURGERY.UI.field.assistantSurgeon' | translate }}</span>
              <nz-select nzId="sc-sch-assist" nzAllowClear formControlName="assistant_surgeon_id">
                @for (member of assistants(); track member.id) {
                  <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-anest">
              <span>{{ 'SURGERY.UI.field.anesthesiologist' | translate }}</span>
              <nz-select nzId="sc-sch-anest" formControlName="anesthesiologist_id">
                @for (member of lookups.staffOf()('anesthesiologist'); track member.id) {
                  <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-scrub">
              <span>{{ 'SURGERY.UI.field.scrubNurse' | translate }}</span>
              <nz-select nzId="sc-sch-scrub" formControlName="scrub_nurse_id">
                @for (member of lookups.staffOf()('scrub_nurse'); track member.id) {
                  <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sc-sch-kit">
              <span>{{ 'SURGERY.UI.field.kit' | translate }}</span>
              <nz-select nzId="sc-sch-kit" nzAllowClear formControlName="sterile_instrument_kit_id">
                @for (kit of lookups.kits(); track kit.id) {
                  <nz-option
                    [nzValue]="kit.id"
                    [nzLabel]="
                      kit.code +
                      ' — ' +
                      kit.name +
                      ' (' +
                      ('SURGERY.V.KIT_STATUS.' + kit.status | translate) +
                      ')'
                    "
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
        </form>

        <h4 class="section-title">{{ 'SURGERY.UI.schedule.availability' | translate }}</h4>
        <nz-spin [nzSpinning]="board.checking()">
          @if (board.availability(); as availability) {
            @if (availability.available) {
              <nz-alert
                data-test="availability-ok"
                nzType="success"
                nzShowIcon
                [nzMessage]="'SURGERY.UI.schedule.available' | translate"
              ></nz-alert>
            } @else {
              @for (conflict of availability.conflicts; track $index) {
                <nz-alert
                  class="blocker"
                  data-test="availability-conflict"
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="'SURGERY.UI.resource.' + conflict.resource | translate"
                  [nzDescription]="'SURGERY.ERR.' + conflict.code | translate"
                ></nz-alert>
              }
            }
          } @else {
            <p class="hint">{{ 'SURGERY.UI.schedule.availabilityHint' | translate }}</p>
          }
        </nz-spin>

        <div class="toolbar" style="margin-top: 16px">
          <button
            nz-button
            nzType="primary"
            class="touch"
            data-test="schedule-save"
            [disabled]="!canSave()"
            (click)="submit()"
          >
            {{ (editing() ? 'SURGERY.UI.btn.move' : 'SURGERY.UI.btn.book') | translate }}
          </button>
          <button nz-button class="touch" (click)="visible.set(false)">
            {{ 'SURGERY.UI.btn.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class SurgeryScheduleDrawerComponent {
  protected readonly board = inject(SurgeryBoardStore);
  protected readonly lookups = inject(SurgeryLookupStore);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);

  /** Procedure to move; null books a new one. */
  readonly procedure = input<ScProcedure | null>(null);
  readonly visible = model(false);
  readonly saved = output<void>();

  protected readonly jurisdictions = SC_JURISDICTIONS;
  protected readonly careSettings = SC_CARE_SETTINGS;
  protected readonly tariffSystems = SC_TARIFF_SYSTEMS;
  protected readonly editing = computed(() => this.procedure() !== null);
  protected readonly outcome = signal<ScOutcome | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    patient_name: ['', [Validators.required, Validators.maxLength(160)]],
    patient_birth_date: [''],
    patient_insurance_number: [''],
    procedure_name: ['', [Validators.required, Validators.maxLength(200)]],
    jurisdiction: this.fb.nonNullable.control<'CH' | 'IT'>('CH'),
    care_setting: this.fb.nonNullable.control<'ambulatory' | 'stationary'>('ambulatory'),
    tariff_system: this.fb.nonNullable.control<string | null>(null),
    tariff_code: this.fb.nonNullable.control<string | null>(null),
    billable_amount: this.fb.nonNullable.control<number | null>(null),
    room_rental_amount: this.fb.nonNullable.control<number | null>(null),
    materials_amount: this.fb.nonNullable.control<number | null>(null),
    surgery_start_at: ['', Validators.required],
    duration_minutes: this.fb.nonNullable.control<number>(60, [
      Validators.required,
      Validators.min(5),
    ]),
    prep_minutes: this.fb.nonNullable.control<number | null>(null),
    recovery_minutes: this.fb.nonNullable.control<number | null>(null),
    operating_room_id: ['', Validators.required],
    recovery_room_id: this.fb.nonNullable.control<string | null>(null),
    lead_surgeon_id: ['', Validators.required],
    assistant_surgeon_id: this.fb.nonNullable.control<string | null>(null),
    anesthesiologist_id: ['', Validators.required],
    scrub_nurse_id: ['', Validators.required],
    sterile_instrument_kit_id: this.fb.nonNullable.control<string | null>(null),
  });

  protected readonly tariffCodes = computed(() => {
    const system = this.systemValue();

    return (this.lookups.catalogs()?.tariff_codes ?? []).filter(
      (code) => system === null || code.system === system,
    );
  });
  protected readonly assistants = computed(() => [
    ...this.lookups.staffOf()('assistant_surgeon'),
    ...this.lookups.staffOf()('surgeon'),
  ]);
  protected readonly errorMessage = computed(() => {
    const outcome = this.outcome();

    return outcome && !outcome.ok
      ? errorText(outcome, (key, params) => this.i18n.translate(key, params))
      : null;
  });
  protected readonly canSave = computed(
    () =>
      this.formValid() && (this.board.availability()?.available ?? false) && !this.board.checking(),
  );

  private readonly systemValue = signal<string | null>(null);
  private readonly formValid = signal(false);

  constructor() {
    this.form.valueChanges
      .pipe(debounceTime(AVAILABILITY_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe(() => {
        this.systemValue.set(this.form.controls.tariff_system.value);
        this.formValid.set(this.bookingValid());
        if (this.bookingValid()) {
          void this.board.checkAvailability(this.bookingPayload(), this.procedure()?.id ?? null);
        } else {
          this.board.clearAvailability();
        }
      });

    effect(() => {
      const open = this.visible();
      const current = this.procedure();
      if (!open) {
        return;
      }
      this.outcome.set(null);
      this.board.clearAvailability();
      void this.lookups.load();
      if (current) {
        this.form.patchValue(
          {
            surgery_start_at: toLocalInput(current.surgery_start_at),
            duration_minutes: current.duration_minutes,
            prep_minutes: current.prep_minutes,
            recovery_minutes: current.recovery_minutes,
            operating_room_id: current.operating_room_id,
            recovery_room_id: current.recovery_room_id,
            lead_surgeon_id: current.lead_surgeon_id,
            assistant_surgeon_id: current.assistant_surgeon_id,
            anesthesiologist_id: current.anesthesiologist_id,
            scrub_nurse_id: current.scrub_nurse_id,
            sterile_instrument_kit_id: current.sterile_instrument_kit_id,
          },
          { emitEvent: true },
        );
      } else {
        this.form.reset({ jurisdiction: 'CH', care_setting: 'ambulatory', duration_minutes: 60 });
      }
    });
  }

  /** The booking fields (the patient fields are not needed to check the availability). */
  private bookingValid(): boolean {
    const value = this.form.getRawValue();

    return !!(
      value.surgery_start_at &&
      value.duration_minutes >= 5 &&
      value.operating_room_id &&
      value.lead_surgeon_id &&
      value.anesthesiologist_id &&
      value.scrub_nurse_id
    );
  }

  private bookingPayload(): ScBookingPayload {
    const value = this.form.getRawValue();

    return {
      operating_room_id: value.operating_room_id,
      recovery_room_id: value.recovery_room_id,
      lead_surgeon_id: value.lead_surgeon_id,
      assistant_surgeon_id: value.assistant_surgeon_id,
      anesthesiologist_id: value.anesthesiologist_id,
      scrub_nurse_id: value.scrub_nurse_id,
      sterile_instrument_kit_id: value.sterile_instrument_kit_id,
      surgery_start_at: fromLocalInput(value.surgery_start_at),
      duration_minutes: value.duration_minutes,
      prep_minutes: value.prep_minutes,
      recovery_minutes: value.recovery_minutes,
    };
  }

  protected async submit(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    const current = this.procedure();
    let outcome: ScOutcome;

    if (current) {
      outcome = await this.board.reschedule(current.id, this.bookingPayload());
    } else {
      if (this.form.invalid) {
        this.form.markAllAsTouched();

        return;
      }
      const value = this.form.getRawValue();
      const payload: ScSchedulePayload = {
        ...this.bookingPayload(),
        patient_name: value.patient_name,
        patient_birth_date: value.patient_birth_date || null,
        patient_insurance_number: value.patient_insurance_number || null,
        procedure_name: value.procedure_name,
        jurisdiction: value.jurisdiction,
        care_setting: value.care_setting,
        tariff_system: value.tariff_system as ScSchedulePayload['tariff_system'],
        tariff_code: value.tariff_code,
        billable_amount: value.billable_amount,
        room_rental_amount: value.room_rental_amount,
        materials_amount: value.materials_amount,
      };
      outcome = await this.board.schedule(payload);
    }

    this.outcome.set(outcome);
    if (outcome.ok) {
      this.visible.set(false);
      this.saved.emit();
    }
  }
}
