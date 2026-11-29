import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  NuBiologicalSex,
  NuCatalogs,
  NuPhysiologicalState,
  NuPractitionerCategory,
  NuRecord,
  NuRecordPayload,
  NuRecordStatus,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  NutritionContactSelectComponent,
  NutritionFeedbackComponent,
} from './nutrition-shared.components';
import {
  blankRecordForm,
  macroSplitSum,
  macroSplitValid,
  NuFeedback,
  NuRecordFormValue,
  recordFormOf,
  recordPayloadOf,
} from './nutrition.util';

/** The three macro split targets of the form must add up to 100 percent (half a point of rounding is accepted, like the API). */
function macroSplitValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as Pick<NuRecordFormValue, 'proteins_pct' | 'carbs_pct' | 'fats_pct'>;
  return macroSplitValid(value) ? null : { macroSplit: true };
}

/** Create and edit form of a patient record: demographics, clinical data, targets, consent and the Sistema TS opposition. */
@Component({
  selector: 'app-nutrition-record-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NutritionContactSelectComponent,
    NutritionFeedbackComponent,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './nutrition.scss',
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" data-test="record-form" novalidate>
      <app-nutrition-feedback [feedback]="error()"></app-nutrition-feedback>

      <h4 class="section-title">{{ 'NUTRITION.REC.sectionPatient' | translate }}</h4>
      <div class="form-grid">
        @if (!record()) {
          <label class="field" for="nu-rec-code">
            <span>{{ 'NUTRITION.FIELD.recordCode' | translate }}</span>
            <input nz-input id="nu-rec-code" maxlength="40" formControlName="record_code" />
            <span class="hint">{{ 'NUTRITION.HINT.recordCode' | translate }}</span>
          </label>
        }
        <label class="field wide" for="nu-rec-name">
          <span>{{ 'NUTRITION.FIELD.patientName' | translate }} *</span>
          <input
            nz-input
            id="nu-rec-name"
            maxlength="160"
            formControlName="patient_name"
            aria-required="true"
          />
        </label>
        <label class="field" for="nu-rec-sex">
          <span>{{ 'NUTRITION.FIELD.biologicalSex' | translate }} *</span>
          <nz-select nzId="nu-rec-sex" formControlName="biological_sex">
            @for (item of sexes(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'NUTRITION.V.BIOLOGICAL_SEX.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="nu-rec-birth">
          <span>{{ 'NUTRITION.FIELD.birthDate' | translate }} *</span>
          <input
            nz-input
            id="nu-rec-birth"
            type="date"
            formControlName="birth_date"
            aria-required="true"
          />
        </label>
        <label class="field" for="nu-rec-height">
          <span>{{ 'NUTRITION.FIELD.height_cm' | translate }} (cm) *</span>
          <nz-input-number
            nzId="nu-rec-height"
            [nzMin]="40"
            [nzMax]="250"
            [nzStep]="0.5"
            formControlName="height_cm"
          ></nz-input-number>
        </label>
        <label class="field" for="nu-rec-contact">
          <span>{{ 'NUTRITION.FIELD.linkedContact' | translate }}</span>
          <app-nutrition-contact-select
            inputId="nu-rec-contact"
            [value]="value().customer_id ?? null"
            (valueChange)="form.controls.customer_id.setValue($event)"
          ></app-nutrition-contact-select>
          <span class="hint">{{ 'NUTRITION.HINT.linkedContact' | translate }}</span>
        </label>
      </div>

      <h4 class="section-title">{{ 'NUTRITION.REC.sectionClinical' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="nu-rec-pal">
          <span>{{ 'NUTRITION.FIELD.activityLevel' | translate }}</span>
          <nz-select nzId="nu-rec-pal" nzAllowClear formControlName="activity_level_pal">
            @for (level of palLevels(); track level.key) {
              <nz-option
                [nzValue]="level.value"
                [nzLabel]="'NUTRITION.PAL.' + level.key | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="nu-rec-state">
          <span>{{ 'NUTRITION.FIELD.physiologicalState' | translate }}</span>
          <nz-select nzId="nu-rec-state" formControlName="physiological_state">
            @for (item of states(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'NUTRITION.V.PHYSIOLOGICAL_STATE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field wide" for="nu-rec-allergies">
          <span>{{ 'NUTRITION.FIELD.allergies' | translate }}</span>
          <nz-select
            nzId="nu-rec-allergies"
            nzMode="tags"
            [nzTokenSeparators]="[',']"
            formControlName="allergies_intolerances"
            [nzPlaceHolder]="'NUTRITION.HINT.tags' | translate"
          ></nz-select>
        </label>
        <label class="field wide" for="nu-rec-conditions">
          <span>{{ 'NUTRITION.FIELD.conditions' | translate }}</span>
          <nz-select
            nzId="nu-rec-conditions"
            nzMode="tags"
            [nzTokenSeparators]="[',']"
            formControlName="pathological_conditions"
            [nzPlaceHolder]="'NUTRITION.HINT.tags' | translate"
          ></nz-select>
        </label>
        <label class="field wide" for="nu-rec-notes">
          <span>{{ 'NUTRITION.FIELD.clinicalNotes' | translate }}</span>
          <textarea
            nz-input
            id="nu-rec-notes"
            rows="3"
            maxlength="10000"
            formControlName="clinical_notes"
          ></textarea>
        </label>
      </div>

      <h4 class="section-title">{{ 'NUTRITION.REC.sectionTargets' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="nu-rec-target-weight">
          <span>{{ 'NUTRITION.FIELD.targetWeight' | translate }} (kg)</span>
          <nz-input-number
            nzId="nu-rec-target-weight"
            [nzMin]="20"
            [nzMax]="400"
            [nzStep]="0.5"
            formControlName="target_weight_kg"
          ></nz-input-number>
        </label>
        <label class="field" for="nu-rec-target-kcal">
          <span>{{ 'NUTRITION.FIELD.targetKcal' | translate }} (kcal)</span>
          <nz-input-number
            nzId="nu-rec-target-kcal"
            [nzMin]="500"
            [nzMax]="8000"
            [nzStep]="50"
            formControlName="target_kcal"
          ></nz-input-number>
        </label>
        <label class="field" for="nu-rec-proteins">
          <span>{{ 'NUTRITION.FIELD.proteinsPct' | translate }} (%)</span>
          <nz-input-number
            nzId="nu-rec-proteins"
            [nzMin]="0"
            [nzMax]="100"
            formControlName="proteins_pct"
          ></nz-input-number>
        </label>
        <label class="field" for="nu-rec-carbs">
          <span>{{ 'NUTRITION.FIELD.carbsPct' | translate }} (%)</span>
          <nz-input-number
            nzId="nu-rec-carbs"
            [nzMin]="0"
            [nzMax]="100"
            formControlName="carbs_pct"
          ></nz-input-number>
        </label>
        <label class="field" for="nu-rec-fats">
          <span>{{ 'NUTRITION.FIELD.fatsPct' | translate }} (%)</span>
          <nz-input-number
            nzId="nu-rec-fats"
            [nzMin]="0"
            [nzMax]="100"
            formControlName="fats_pct"
          ></nz-input-number>
        </label>
        <div class="field">
          <span>{{ 'NUTRITION.FIELD.macroSum' | translate }}</span>
          @if (splitSum() !== null) {
            <strong [attr.data-valid]="splitOk()" data-test="macro-sum">{{ splitSum() }} %</strong>
            @if (!splitOk()) {
              <span class="hint" role="alert" data-test="macro-error">{{
                'NUTRITION.ERR.macro_split_not_100' | translate
              }}</span>
            }
          } @else {
            <span class="hint">—</span>
          }
        </div>
      </div>

      <h4 class="section-title">{{ 'NUTRITION.REC.sectionPractice' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="nu-rec-category">
          <span>{{ 'NUTRITION.FIELD.practitionerCategory' | translate }} *</span>
          <nz-select nzId="nu-rec-category" formControlName="practitioner_category">
            @for (item of categories(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'NUTRITION.V.PRACTITIONER_CATEGORY.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="nu-rec-register">
          <span>{{ 'NUTRITION.FIELD.registerNumber' | translate }}</span>
          <input
            nz-input
            id="nu-rec-register"
            maxlength="60"
            formControlName="professional_register_number"
          />
        </label>
        <label class="field" for="nu-rec-consent">
          <span>{{ 'NUTRITION.FIELD.informedConsentAt' | translate }}</span>
          <input
            nz-input
            id="nu-rec-consent"
            type="datetime-local"
            formControlName="informed_consent_at"
          />
        </label>
        <label class="field" for="nu-rec-privacy">
          <span>{{ 'NUTRITION.FIELD.privacyVersion' | translate }}</span>
          <input
            nz-input
            id="nu-rec-privacy"
            maxlength="20"
            formControlName="privacy_policy_version"
          />
        </label>
        @if (record()) {
          <label class="field" for="nu-rec-status">
            <span>{{ 'NUTRITION.FIELD.status' | translate }}</span>
            <nz-select nzId="nu-rec-status" formControlName="status">
              @for (item of statuses(); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'NUTRITION.V.RECORD_STATUS.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        }
        <label class="field inline wide" for="nu-rec-optout">
          <nz-switch
            nzId="nu-rec-optout"
            formControlName="sistema_ts_opt_out"
            data-test="opt-out"
          ></nz-switch>
          <span>{{ 'NUTRITION.FIELD.sistemaTsOptOut' | translate }}</span>
        </label>
        <span class="hint wide">{{ 'NUTRITION.HINT.sistemaTsOptOut' | translate }}</span>
      </div>

      <div class="row-actions">
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="save"
          [disabled]="!canSubmit() || busy()"
          [nzLoading]="busy()"
        >
          {{ 'NUTRITION.BTN.save' | translate }}
        </button>
        <button nz-button type="button" data-test="cancel" (click)="cancelled.emit()">
          {{ 'NUTRITION.BTN.cancel' | translate }}
        </button>
      </div>
    </form>
  `,
})
export class NutritionRecordFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly record = input<NuRecord | null>(null);
  readonly catalogs = input<NuCatalogs | null>(null);
  readonly busy = input<boolean>(false);
  readonly error = input<NuFeedback | null>(null);

  readonly submitted = output<NuRecordPayload>();
  readonly cancelled = output<void>();

  protected readonly form = this.fb.group(
    {
      record_code: this.fb.control(''),
      customer_id: this.fb.control<string | null>(null),
      patient_name: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
      biological_sex: this.fb.control<NuBiologicalSex>('female'),
      birth_date: this.fb.control('', Validators.required),
      height_cm: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(40),
        Validators.max(250),
      ]),
      activity_level_pal: this.fb.control<number | null>(null),
      clinical_notes: this.fb.control(''),
      allergies_intolerances: this.fb.control<string[]>([]),
      pathological_conditions: this.fb.control<string[]>([]),
      physiological_state: this.fb.control<NuPhysiologicalState>('standard'),
      target_weight_kg: this.fb.control<number | null>(null, [
        Validators.min(20),
        Validators.max(400),
      ]),
      target_kcal: this.fb.control<number | null>(null, [
        Validators.min(500),
        Validators.max(8000),
      ]),
      proteins_pct: this.fb.control<number | null>(null),
      carbs_pct: this.fb.control<number | null>(null),
      fats_pct: this.fb.control<number | null>(null),
      practitioner_category: this.fb.control<NuPractitionerCategory>('biologist_nutritionist'),
      professional_register_number: this.fb.control(''),
      informed_consent_at: this.fb.control(''),
      privacy_policy_version: this.fb.control(''),
      sistema_ts_opt_out: this.fb.control(false),
      status: this.fb.control<NuRecordStatus>('active'),
    },
    { validators: macroSplitValidator },
  );

  protected readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly splitSum = computed(() => macroSplitSum(this.value() as NuRecordFormValue));
  protected readonly splitOk = computed(() => macroSplitValid(this.value() as NuRecordFormValue));
  protected readonly canSubmit = computed(() => {
    this.value();
    return this.form.valid;
  });

  protected readonly sexes = computed(() => this.catalogs()?.biological_sexes ?? []);
  protected readonly states = computed(() => this.catalogs()?.physiological_states ?? []);
  protected readonly categories = computed(() => this.catalogs()?.practitioner_categories ?? []);
  protected readonly statuses = computed(() => this.catalogs()?.record_statuses ?? []);
  protected readonly palLevels = computed(() =>
    Object.entries(this.catalogs()?.pal_levels ?? {}).map(([key, value]) => ({ key, value })),
  );

  constructor() {
    effect(() => {
      const record = this.record();
      this.form.reset(record ? recordFormOf(record) : blankRecordForm());
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(
      recordPayloadOf(this.form.getRawValue() as NuRecordFormValue, !this.record()),
    );
  }
}
