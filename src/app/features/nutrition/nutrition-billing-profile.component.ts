import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NuBillingProfilePayload, NuJurisdiction, NuPractitionerCategory } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionBillingStore, NutritionLookupStore } from './nutrition.stores';
import { blankToNull, feedbackOf, GLN_PATTERN, NuFeedback, ZSR_PATTERN } from './nutrition.util';

/**
 * Form of the fiscal profile of the practice. Italy: the social security fund of the category (ENPAB 4 %, ENPAM 2 %), the stamp duty charged to the
 * patient, the Sistema TS and the VAT of wellness services. Switzerland: ZSR, GLN, canton and the tax point value of tariff 590. The host provides the
 * {@link NutritionBillingStore}.
 */
@Component({
  selector: 'app-nutrition-billing-profile-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NutritionFeedbackComponent,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <form [formGroup]="form" (ngSubmit)="save()" data-test="profile-form" novalidate>
        <div class="form-grid">
          <label class="field" for="nu-prof-jurisdiction">
            <span>{{ 'NUTRITION.PROF.jurisdiction' | translate }}</span>
            <nz-select nzId="nu-prof-jurisdiction" formControlName="jurisdiction">
              @for (item of jurisdictions(); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'NUTRITION.V.JURISDICTION.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="nu-prof-category">
            <span>{{ 'NUTRITION.FIELD.practitionerCategory' | translate }}</span>
            <nz-select nzId="nu-prof-category" formControlName="practitioner_category">
              @for (item of categories(); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'NUTRITION.V.PRACTITIONER_CATEGORY.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="nu-prof-register">
            <span>{{ 'NUTRITION.FIELD.registerNumber' | translate }}</span>
            <input
              nz-input
              id="nu-prof-register"
              maxlength="60"
              formControlName="professional_register_number"
            />
          </label>
        </div>

        @if (isItaly()) {
          <h4 class="section-title">{{ 'NUTRITION.PROF.sectionItaly' | translate }}</h4>
          <p class="hint" data-test="fund-hint">
            {{
              'NUTRITION.PROF.fundHint' | translate: { fund: fund().fund ?? '—', rate: fund().rate }
            }}
          </p>
          <div class="form-grid" data-test="profile-it">
            <label class="field" for="nu-prof-cassa">
              <span>{{ 'NUTRITION.PROF.cassaOverride' | translate }} (%)</span>
              <nz-input-number
                nzId="nu-prof-cassa"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="0.5"
                formControlName="cassa_rate_override"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-prof-vat">
              <span>{{ 'NUTRITION.PROF.wellnessVat' | translate }} (%)</span>
              <nz-input-number
                nzId="nu-prof-vat"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="0.5"
                formControlName="wellness_vat_rate"
              ></nz-input-number>
            </label>
            <label class="field inline wide" for="nu-prof-bollo">
              <nz-switch
                nzId="nu-prof-bollo"
                formControlName="bollo_charged_to_patient"
              ></nz-switch>
              <span>{{
                'NUTRITION.PROF.bolloCharged' | translate: { amount: stampAmount() }
              }}</span>
            </label>
            <label class="field inline wide" for="nu-prof-ts">
              <nz-switch
                nzId="nu-prof-ts"
                formControlName="sistema_ts_enabled"
                data-test="ts-switch"
              ></nz-switch>
              <span>{{ 'NUTRITION.PROF.sistemaTs' | translate }}</span>
            </label>
          </div>
        } @else {
          <h4 class="section-title">{{ 'NUTRITION.PROF.sectionSwitzerland' | translate }}</h4>
          <div class="form-grid" data-test="profile-ch">
            <label class="field" for="nu-prof-zsr">
              <span>ZSR</span>
              <input
                nz-input
                id="nu-prof-zsr"
                maxlength="7"
                placeholder="A123456"
                formControlName="zsr_number"
              />
              @if (form.controls.zsr_number.invalid) {
                <span class="hint" role="alert">{{ 'NUTRITION.PROF.zsrInvalid' | translate }}</span>
              }
            </label>
            <label class="field" for="nu-prof-gln">
              <span>GLN</span>
              <input
                nz-input
                id="nu-prof-gln"
                maxlength="13"
                inputmode="numeric"
                formControlName="gln"
              />
              @if (form.controls.gln.invalid) {
                <span class="hint" role="alert">{{ 'NUTRITION.PROF.glnInvalid' | translate }}</span>
              }
            </label>
            <label class="field" for="nu-prof-canton">
              <span>{{ 'NUTRITION.PROF.canton' | translate }}</span>
              <nz-select nzId="nu-prof-canton" nzAllowClear formControlName="canton">
                @for (item of cantons(); track item) {
                  <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-prof-point">
              <span>{{ 'NUTRITION.PROF.taxPointValue' | translate }} (CHF)</span>
              <nz-input-number
                nzId="nu-prof-point"
                [nzMin]="0.01"
                [nzMax]="10"
                [nzStep]="0.01"
                formControlName="tax_point_value"
              ></nz-input-number>
            </label>
          </div>
        }

        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="save-profile"
            [disabled]="form.invalid"
            [nzLoading]="store.busy()"
          >
            {{ 'NUTRITION.BTN.save' | translate }}
          </button>
        </div>
      </form>
    </nz-spin>
  `,
})
export class NutritionBillingProfileFormComponent implements OnInit {
  protected readonly store = inject(NutritionBillingStore);
  private readonly lookup = inject(NutritionLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly feedback = signal<NuFeedback | null>(null);

  protected readonly form = this.fb.group({
    jurisdiction: this.fb.control<NuJurisdiction>('IT'),
    practitioner_category: this.fb.control<NuPractitionerCategory>('biologist_nutritionist'),
    professional_register_number: this.fb.control(''),
    cassa_rate_override: this.fb.control<number | null>(null),
    wellness_vat_rate: this.fb.control<number | null>(null),
    bollo_charged_to_patient: this.fb.control(false),
    sistema_ts_enabled: this.fb.control(false),
    zsr_number: this.fb.control('', Validators.pattern(ZSR_PATTERN)),
    gln: this.fb.control('', Validators.pattern(GLN_PATTERN)),
    canton: this.fb.control<string | null>(null),
    tax_point_value: this.fb.control<number | null>(null, [
      Validators.min(0.01),
      Validators.max(10),
    ]),
  });

  private readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly jurisdictions = computed(
    () => this.lookup.catalogs()?.jurisdictions ?? ['IT', 'CH'],
  );
  protected readonly categories = computed(
    () => this.lookup.catalogs()?.practitioner_categories ?? [],
  );
  protected readonly cantons = computed(() => this.lookup.catalogs()?.cantons ?? []);
  protected readonly isItaly = computed(() => (this.value().jurisdiction ?? 'IT') === 'IT');
  protected readonly fund = computed(() => {
    const category = this.value().practitioner_category ?? 'biologist_nutritionist';
    return this.lookup.catalogs()?.fiscal.social_security[category] ?? { fund: null, rate: 0 };
  });
  protected readonly stampAmount = computed(
    () => `${this.lookup.catalogs()?.fiscal.stamp_duty.amount ?? 2}`,
  );

  constructor() {
    // The form follows the profile the store holds.
    effect(() => {
      const profile = this.store.profile();
      untracked(() => {
        if (profile) {
          this.form.reset({
            jurisdiction: profile.jurisdiction,
            practitioner_category: profile.practitioner_category,
            professional_register_number: profile.professional_register_number ?? '',
            cassa_rate_override: profile.cassa_rate_override,
            wellness_vat_rate: profile.wellness_vat_rate,
            bollo_charged_to_patient: profile.bollo_charged_to_patient,
            sistema_ts_enabled: profile.sistema_ts_enabled,
            zsr_number: profile.zsr_number ?? '',
            gln: profile.gln ?? '',
            canton: profile.canton,
            tax_point_value: profile.tax_point_value,
          });
        }
      });
    });
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([
      this.lookup.load(),
      this.store.profile() ? Promise.resolve() : this.store.loadProfile(),
    ]);
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const payload: NuBillingProfilePayload = {
      jurisdiction: value.jurisdiction,
      practitioner_category: value.practitioner_category,
      professional_register_number: blankToNull(value.professional_register_number),
      cassa_rate_override: value.cassa_rate_override,
      wellness_vat_rate: value.wellness_vat_rate,
      bollo_charged_to_patient: value.bollo_charged_to_patient,
      sistema_ts_enabled: value.sistema_ts_enabled,
      zsr_number: blankToNull(value.zsr_number),
      gln: blankToNull(value.gln),
      canton: value.canton,
      tax_point_value: value.tax_point_value,
    };
    const outcome = await this.store.saveProfile(payload);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.profileSaved'));
  }
}

/** Page of the fiscal profile (settings): the form with its own store. */
@Component({
  selector: 'app-nutrition-billing-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NutritionBillingProfileFormComponent, PageHeaderComponent, TranslatePipe],
  providers: [NutritionBillingStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NUTRITION_BILLING_PROFILE' | translate"
      [subtitle]="'NUTRITION.PROF.subtitle' | translate"
    ></app-page-header>
    <app-nutrition-billing-profile-form></app-nutrition-billing-profile-form>
  `,
})
export class NutritionBillingProfilePageComponent {}
