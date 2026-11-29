import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  NU_SKINFOLD_SITES,
  NuMeasurementPayload,
  NuPackage,
  NuSkinfoldSite,
  NuVisitType,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionPreviewStore } from './nutrition.stores';
import {
  bmiColor,
  blankMeasurementForm,
  canPreviewMeasurement,
  errorText,
  hydrationColor,
  measurementPayloadOf,
  metricValue,
  NU_BIA_RAW_FIELDS,
  NU_BODY_FIELDS,
  NU_COMPOSITION_FIELDS,
  NU_FIELD_UNITS,
  NU_MEASUREMENT_NUMERIC_FIELDS,
  NU_METRICS,
  NU_PREVIEW_SECTIONS,
  NU_WATER_FIELDS,
  NuFeedback,
  NuMeasurementFormValue,
  NuMeasurementNumericField,
  PREVIEW_DEBOUNCE_MS,
  riskColor,
} from './nutrition.util';

/**
 * Visit form of the anthropometry and BIA lab. Every change of the values asks the API for the live calculation (debounced, a new request cancels the
 * one in flight): BMI and class, waist ratios with their risk, skinfold body fat (JP3, JP7, DW), the three BMR equations, TDEE, ECW/TBW with the
 * hydration status, phase angle and its percentile. Nothing is saved until the visit is submitted.
 */
@Component({
  selector: 'app-nutrition-measurement-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    NutritionFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [NutritionPreviewStore],
  styleUrl: './nutrition.scss',
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" data-test="measurement-form" novalidate>
      <app-nutrition-feedback [feedback]="error()"></app-nutrition-feedback>

      <section class="preview-panel" data-test="preview-panel" aria-live="polite">
        <h4>
          {{ 'NUTRITION.CALC.title' | translate }}
          @if (preview.loading()) {
            <nz-spin nzSimple nzSize="small" data-test="preview-loading"></nz-spin>
          }
        </h4>
        @if (previewError(); as message) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            data-test="preview-error"
            [nzMessage]="message"
          ></nz-alert>
        }
        @if (preview.result(); as result) {
          <div class="tag-row">
            @if (result.derived.bmi_class; as bmiClass) {
              <nz-tag [nzColor]="bmiColor(bmiClass)" data-test="bmi-class">{{
                'NUTRITION.V.BMI_CLASS.' + bmiClass | translate
              }}</nz-tag>
            }
            @if (result.derived.whr_risk; as risk) {
              <nz-tag [nzColor]="riskColor(risk)" data-test="whr-risk"
                >{{ 'NUTRITION.CALC.whrRisk' | translate }}:
                {{ 'NUTRITION.V.RISK_LEVEL.' + risk | translate }}</nz-tag
              >
            }
            @if (result.derived.whtr_risk; as risk) {
              <nz-tag [nzColor]="riskColor(risk)" data-test="whtr-risk"
                >{{ 'NUTRITION.CALC.whtrRisk' | translate }}:
                {{ 'NUTRITION.V.RISK_LEVEL.' + risk | translate }}</nz-tag
              >
            }
            @if (result.hydration_status; as hydration) {
              <nz-tag [nzColor]="hydrationColor(hydration)" data-test="hydration"
                >{{ 'NUTRITION.CALC.hydration' | translate }}:
                {{ 'NUTRITION.V.HYDRATION_STATUS.' + hydration | translate }}</nz-tag
              >
            }
          </div>
          @for (section of sections; track section.title) {
            <h5>{{ section.title | translate }}</h5>
            <div class="metric-grid">
              @for (key of section.metrics; track key) {
                <div class="metric" [attr.data-test]="'metric-' + key">
                  <span class="label">{{ 'NUTRITION.METRIC.' + key | translate }}</span>
                  <span class="value">
                    @if (value(result, key); as number) {
                      {{ number | number: '1.0-2' }} {{ unitOf(key) }}
                    } @else {
                      —
                    }
                  </span>
                </div>
              }
            </div>
          }
          @if (result.derived.tdee_basis; as basis) {
            <p class="hint" data-test="tdee-basis">
              {{
                'NUTRITION.CALC.tdeeBasis'
                  | translate
                    : {
                        basis: ('NUTRITION.CALC.basis.' + basis | translate),
                        pal: result.derived.pal,
                      }
              }}
            </p>
          }
        } @else if (!preview.loading()) {
          <p class="hint" data-test="preview-empty">{{ 'NUTRITION.CALC.empty' | translate }}</p>
        }
      </section>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionVisit' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="nu-m-date">
          <span>{{ 'NUTRITION.FIELD.measuredAt' | translate }}</span>
          <input nz-input id="nu-m-date" type="datetime-local" formControlName="measured_at" />
        </label>
        <label class="field" for="nu-m-type">
          <span>{{ 'NUTRITION.FIELD.visitType' | translate }}</span>
          <nz-select
            nzId="nu-m-type"
            nzAllowClear
            formControlName="visit_type"
            [nzPlaceHolder]="'NUTRITION.HINT.visitTypeAuto' | translate"
          >
            @for (item of visitTypes; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'NUTRITION.V.VISIT_TYPE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="nu-m-package">
          <span>{{ 'NUTRITION.FIELD.carePackage' | translate }}</span>
          <nz-select
            nzId="nu-m-package"
            nzAllowClear
            formControlName="care_package_id"
            [nzPlaceHolder]="'NUTRITION.HINT.noPackage' | translate"
          >
            @for (item of packages(); track item.id) {
              <nz-option
                [nzValue]="item.id"
                [nzLabel]="
                  item.name + ' (' + item.used_visits_count + '/' + item.total_visits_count + ')'
                "
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="nu-m-next">
          <span>{{ 'NUTRITION.FIELD.nextVisitDate' | translate }}</span>
          <input nz-input id="nu-m-next" type="date" formControlName="next_visit_date" />
        </label>
      </div>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionBody' | translate }}</h4>
      <div class="form-grid" formGroupName="numbers">
        @for (field of bodyFields; track field) {
          <label class="field" [for]="'nu-m-' + field">
            <span
              >{{ 'NUTRITION.FIELD.' + field | translate }} ({{ unitOfField(field) }}){{
                field === 'weight_kg' ? ' *' : ''
              }}</span
            >
            <nz-input-number
              [nzId]="'nu-m-' + field"
              [nzMin]="0"
              [nzStep]="0.1"
              [formControlName]="field"
            ></nz-input-number>
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionSkinfolds' | translate }}</h4>
      <div class="form-grid" formGroupName="skinfolds">
        @for (site of skinfoldSites; track site) {
          <label class="field" [for]="'nu-s-' + site">
            <span>{{ 'NUTRITION.SKINFOLD.' + site | translate }} (mm)</span>
            <nz-input-number
              [nzId]="'nu-s-' + site"
              [nzMin]="0"
              [nzMax]="80"
              [nzStep]="0.5"
              [formControlName]="site"
            ></nz-input-number>
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionRaw' | translate }}</h4>
      <div class="form-grid" formGroupName="numbers">
        @for (field of biaRawFields; track field) {
          <label class="field" [for]="'nu-m-' + field">
            <span>{{ 'NUTRITION.FIELD.' + field | translate }} ({{ unitOfField(field) }})</span>
            <nz-input-number
              [nzId]="'nu-m-' + field"
              [nzMin]="0"
              [nzStep]="0.1"
              [formControlName]="field"
            ></nz-input-number>
          </label>
        }
      </div>
      <p class="hint">{{ 'NUTRITION.HINT.biaRaw' | translate }}</p>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionComposition' | translate }}</h4>
      <div class="form-grid" formGroupName="numbers">
        @for (field of compositionFields; track field) {
          <label class="field" [for]="'nu-m-' + field">
            <span>{{ 'NUTRITION.FIELD.' + field | translate }} ({{ unitOfField(field) }})</span>
            <nz-input-number
              [nzId]="'nu-m-' + field"
              [nzMin]="0"
              [nzStep]="0.1"
              [formControlName]="field"
            ></nz-input-number>
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'NUTRITION.BIA.sectionWater' | translate }}</h4>
      <div class="form-grid" formGroupName="numbers">
        @for (field of waterFields; track field) {
          <label class="field" [for]="'nu-m-' + field">
            <span
              >{{ 'NUTRITION.FIELD.' + field | translate
              }}{{ unitOfField(field) ? ' (' + unitOfField(field) + ')' : '' }}</span
            >
            <nz-input-number
              [nzId]="'nu-m-' + field"
              [nzMin]="0"
              [nzStep]="0.01"
              [formControlName]="field"
            ></nz-input-number>
          </label>
        }
      </div>

      <label class="field" for="nu-m-notes">
        <span>{{ 'NUTRITION.FIELD.practitionerNotes' | translate }}</span>
        <textarea
          nz-input
          id="nu-m-notes"
          rows="3"
          maxlength="10000"
          formControlName="practitioner_notes"
        ></textarea>
      </label>

      <div class="row-actions">
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="save"
          [disabled]="!canSubmit() || busy()"
          [nzLoading]="busy()"
        >
          {{ 'NUTRITION.BTN.saveVisit' | translate }}
        </button>
        <button nz-button type="button" data-test="cancel" (click)="cancelled.emit()">
          {{ 'NUTRITION.BTN.cancel' | translate }}
        </button>
      </div>
    </form>
  `,
})
export class NutritionMeasurementFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18nService);
  protected readonly preview = inject(NutritionPreviewStore);

  readonly recordId = input.required<string>();
  /** Height of the patient: it starts the field of the visit. */
  readonly heightCm = input<number | null>(null);
  /** Packages a visit can be linked to (the active ones). */
  readonly packages = input<NuPackage[]>([]);
  readonly busy = input<boolean>(false);
  readonly error = input<NuFeedback | null>(null);

  readonly submitted = output<NuMeasurementPayload>();
  readonly cancelled = output<void>();

  protected readonly bodyFields = NU_BODY_FIELDS;
  protected readonly biaRawFields = NU_BIA_RAW_FIELDS;
  protected readonly compositionFields = NU_COMPOSITION_FIELDS;
  protected readonly waterFields = NU_WATER_FIELDS;
  protected readonly skinfoldSites = NU_SKINFOLD_SITES;
  protected readonly visitTypes: readonly NuVisitType[] = ['initial', 'follow_up'];
  protected readonly sections = NU_PREVIEW_SECTIONS;
  protected readonly bmiColor = bmiColor;
  protected readonly riskColor = riskColor;
  protected readonly hydrationColor = hydrationColor;

  protected readonly form = this.fb.group({
    care_package_id: this.fb.control<string | null>(null),
    visit_type: this.fb.control<NuVisitType | null>(null),
    measured_at: this.fb.control(''),
    next_visit_date: this.fb.control(''),
    numbers: this.fb.group(
      Object.fromEntries(
        NU_MEASUREMENT_NUMERIC_FIELDS.map((field) => [
          field,
          this.fb.control<number | null>(
            null,
            field === 'weight_kg'
              ? [Validators.required, Validators.min(20), Validators.max(500)]
              : [],
          ),
        ]),
      ) as Record<NuMeasurementNumericField, FormControl<number | null>>,
    ),
    skinfolds: this.fb.group(
      Object.fromEntries(
        NU_SKINFOLD_SITES.map((site) => [
          site,
          this.fb.control<number | null>(null, [Validators.min(1), Validators.max(80)]),
        ]),
      ) as Record<NuSkinfoldSite, FormControl<number | null>>,
    ),
    practitioner_notes: this.fb.control(''),
  });

  private readonly formValue = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue() as NuMeasurementFormValue)),
    { initialValue: this.form.getRawValue() as NuMeasurementFormValue },
  );

  protected readonly canSubmit = computed(
    () => canPreviewMeasurement(this.formValue()) && this.form.valid,
  );

  protected readonly previewError = computed(() => {
    const error = this.preview.error();
    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.preview.cancel());

    // The form starts with the height of the patient and the time of now.
    effect(() => {
      const height = this.heightCm();
      untracked(() => this.form.reset(blankMeasurementForm(height)));
    });

    // Live calculation: wait for the typing to settle, then ask the API (the store cancels the request it replaces).
    effect((onCleanup) => {
      const value = this.formValue();
      const id = this.recordId();

      if (!canPreviewMeasurement(value)) {
        untracked(() => this.preview.clear());
        return;
      }

      const timer = setTimeout(
        () => this.preview.preview(id, measurementPayloadOf(value)),
        PREVIEW_DEBOUNCE_MS,
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected submit(): void {
    if (!this.canSubmit()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(measurementPayloadOf(this.form.getRawValue() as NuMeasurementFormValue));
  }

  protected value(source: object, key: string): number | null {
    return metricValue(source, key);
  }

  protected unitOf(key: string): string {
    return NU_METRICS[key] ?? '';
  }

  protected unitOfField(field: NuMeasurementNumericField): string {
    return NU_FIELD_UNITS[field];
  }
}
