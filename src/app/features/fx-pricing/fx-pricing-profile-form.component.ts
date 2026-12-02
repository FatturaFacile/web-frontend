import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormsModule,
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
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  FXP_CURRENCIES,
  FXP_ROUNDING_DIRECTIONS,
  FXP_ROUNDING_STRATEGIES,
  FxpRoundingDirection,
  FxpRoundingProfilePayload,
  FxpRoundingStrategy,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  FxPricingFeedbackComponent,
  FxRoundingTesterComponent,
} from './fx-pricing-shared.components';
import {
  blankProfileForm,
  blankTier,
  FxpFeedback,
  FxpProfileFormValue,
  FxpTierDraft,
  needsStep,
  profileFormValid,
  profilePayloadOf,
  roundingRulesOf,
  tiersValid,
} from './fx-pricing.util';

/** Create and edit form of a rounding profile: the base rule, the price tiers and the live rounding tester on the rules being typed. */
@Component({
  selector: 'app-fx-profile-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxPricingFeedbackComponent,
    FxRoundingTesterComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './fx-pricing.scss',
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" data-test="profile-form" novalidate>
      <app-fx-pricing-feedback [feedback]="error()"></app-fx-pricing-feedback>
      @if (readOnly()) {
        <nz-alert
          class="feedback"
          nzType="info"
          nzShowIcon
          data-test="read-only"
          [nzMessage]="'FXP.ERR.rounding_profile_read_only' | translate"
        ></nz-alert>
      }

      <div class="form-grid">
        <label class="field" for="fxp-pr-code">
          <span>{{ 'FXP.UI.field.code' | translate }} *</span>
          <input
            nz-input
            id="fxp-pr-code"
            maxlength="40"
            formControlName="code"
            aria-required="true"
          />
        </label>
        <label class="field wide" for="fxp-pr-name">
          <span>{{ 'FXP.UI.field.name' | translate }} *</span>
          <input
            nz-input
            id="fxp-pr-name"
            maxlength="160"
            formControlName="name"
            aria-required="true"
          />
        </label>
        <label class="field" for="fxp-pr-currency">
          <span>{{ 'FXP.UI.field.currency' | translate }} *</span>
          <nz-select nzId="fxp-pr-currency" formControlName="currency_code">
            <nz-option nzValue="*" [nzLabel]="'FXP.V.CURRENCY.ANY' | translate"></nz-option>
            @for (item of currencies; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.CURRENCY.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="fxp-pr-strategy">
          <span>{{ 'FXP.UI.field.strategy' | translate }} *</span>
          <nz-select nzId="fxp-pr-strategy" formControlName="strategy">
            @for (item of strategies; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.ROUNDING_STRATEGY.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="fxp-pr-direction">
          <span>{{ 'FXP.UI.field.direction' | translate }}</span>
          <nz-select nzId="fxp-pr-direction" formControlName="direction">
            @for (item of directions; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.ROUNDING_DIRECTION.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (stepNeeded()) {
          <label class="field" for="fxp-pr-step">
            <span>{{ 'FXP.UI.field.step' | translate }} *</span>
            <nz-input-number
              nzId="fxp-pr-step"
              data-test="profile-step"
              [nzMin]="0.0001"
              [nzStep]="0.05"
              formControlName="step_value"
            ></nz-input-number>
            <span class="hint">{{ 'FXP.ERR.rounding_step_required' | translate }}</span>
          </label>
        }
        <label class="field" for="fxp-pr-decimals">
          <span>{{ 'FXP.UI.field.decimals' | translate }}</span>
          <nz-input-number
            nzId="fxp-pr-decimals"
            [nzMin]="0"
            [nzMax]="6"
            [nzStep]="1"
            formControlName="decimal_places"
          ></nz-input-number>
        </label>
        <label class="field inline" for="fxp-pr-default">
          <nz-switch nzId="fxp-pr-default" formControlName="is_default"></nz-switch>
          <span>{{ 'FXP.UI.field.default' | translate }}</span>
        </label>
        <label class="field inline" for="fxp-pr-active">
          <nz-switch nzId="fxp-pr-active" formControlName="is_active"></nz-switch>
          <span>{{ 'FXP.UI.field.active' | translate }}</span>
        </label>
      </div>

      <h4 class="section-title">{{ 'FXP.UI.profiles.tiers' | translate }}</h4>
      <span class="hint">{{ 'FXP.UI.profiles.tiersHint' | translate }}</span>
      @for (tier of tiers(); track tier.key; let index = $index) {
        <div class="tier-row" data-test="tier-row">
          <label class="field" [attr.for]="'fxp-tier-from-' + index">
            <span>{{ 'FXP.UI.profiles.tierFrom' | translate }}</span>
            <nz-input-number
              [nzId]="'fxp-tier-from-' + index"
              [nzMin]="0"
              [nzDisabled]="readOnly()"
              [ngModel]="tier.from"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { from: $event })"
            ></nz-input-number>
          </label>
          <label class="field" [attr.for]="'fxp-tier-to-' + index">
            <span>{{ 'FXP.UI.profiles.tierTo' | translate }}</span>
            <nz-input-number
              [nzId]="'fxp-tier-to-' + index"
              [nzMin]="0"
              [nzDisabled]="readOnly()"
              [ngModel]="tier.to"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { to: $event })"
            ></nz-input-number>
          </label>
          <label class="field" [attr.for]="'fxp-tier-strategy-' + index">
            <span>{{ 'FXP.UI.field.strategy' | translate }}</span>
            <nz-select
              [nzId]="'fxp-tier-strategy-' + index"
              [nzDisabled]="readOnly()"
              [ngModel]="tier.strategy"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { strategy: $event })"
            >
              @for (item of strategies; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'FXP.V.ROUNDING_STRATEGY.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" [attr.for]="'fxp-tier-step-' + index">
            <span>{{ 'FXP.UI.field.step' | translate }}</span>
            <nz-input-number
              [nzId]="'fxp-tier-step-' + index"
              [nzMin]="0.0001"
              [nzStep]="0.05"
              [nzDisabled]="readOnly() || !stepOf(tier)"
              [ngModel]="tier.step_value"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { step_value: $event })"
            ></nz-input-number>
          </label>
          <label class="field" [attr.for]="'fxp-tier-decimals-' + index">
            <span>{{ 'FXP.UI.field.decimals' | translate }}</span>
            <nz-input-number
              [nzId]="'fxp-tier-decimals-' + index"
              [nzMin]="0"
              [nzMax]="6"
              [nzDisabled]="readOnly()"
              [ngModel]="tier.decimal_places"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { decimal_places: $event })"
            ></nz-input-number>
          </label>
          <label class="field" [attr.for]="'fxp-tier-direction-' + index">
            <span>{{ 'FXP.UI.field.direction' | translate }}</span>
            <nz-select
              nzAllowClear
              [nzId]="'fxp-tier-direction-' + index"
              [nzDisabled]="readOnly()"
              [nzPlaceHolder]="'FXP.UI.profiles.inheritDirection' | translate"
              [ngModel]="tier.direction"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="updateTier(tier.key, { direction: $event ?? null })"
            >
              @for (item of directions; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'FXP.V.ROUNDING_DIRECTION.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (!readOnly()) {
            <button
              nz-button
              type="button"
              nzDanger
              data-test="remove-tier"
              (click)="removeTier(tier.key)"
            >
              {{ 'FXP.UI.btn.delete' | translate }}
            </button>
          }
        </div>
      }
      @if (tiers().length > 0 && !tiersOk()) {
        <span class="hint" role="alert" data-test="tiers-error">{{
          'FXP.UI.profiles.tiersInvalid' | translate
        }}</span>
      }
      @if (!readOnly()) {
        <div class="row-actions">
          <button nz-button type="button" data-test="add-tier" (click)="addTier()">
            {{ 'FXP.UI.profiles.addTier' | translate }}
          </button>
        </div>
      }

      <app-fx-rounding-tester
        inputId="fxp-pr-tester-amount"
        [rules]="rules()"
      ></app-fx-rounding-tester>

      <div class="row-actions">
        @if (!readOnly()) {
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="save"
            [disabled]="!canSubmit() || busy()"
            [nzLoading]="busy()"
          >
            {{ 'FXP.UI.btn.save' | translate }}
          </button>
        }
        <button nz-button type="button" data-test="cancel" (click)="cancelled.emit()">
          {{ (readOnly() ? 'FXP.UI.btn.close' : 'FXP.UI.btn.cancel') | translate }}
        </button>
      </div>
    </form>
  `,
})
export class FxProfileFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  /** The values to edit (a stored profile or the duplicate of a shipped one); null opens a blank form. */
  readonly initial = input<FxpProfileFormValue | null>(null);
  /** Shipped profiles are shown without the possibility to change them. */
  readonly readOnly = input<boolean>(false);
  readonly busy = input<boolean>(false);
  readonly error = input<FxpFeedback | null>(null);

  readonly submitted = output<FxpRoundingProfilePayload>();
  readonly cancelled = output<void>();

  protected readonly currencies = FXP_CURRENCIES;
  protected readonly strategies = FXP_ROUNDING_STRATEGIES;
  protected readonly directions = FXP_ROUNDING_DIRECTIONS;

  protected readonly form = this.fb.group({
    code: this.fb.control('', [Validators.required, Validators.maxLength(40)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
    currency_code: this.fb.control('*'),
    strategy: this.fb.control<FxpRoundingStrategy>('SWISS_5_RAPPEN'),
    direction: this.fb.control<FxpRoundingDirection>('NEAREST'),
    step_value: this.fb.control<number | null>(null),
    decimal_places: this.fb.control<number | null>(null),
    is_default: this.fb.control(false),
    is_active: this.fb.control(true),
  });

  protected readonly tiers = signal<FxpTierDraft[]>([]);

  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  /** The whole form value: the controls and the tiers of the editor. */
  protected readonly formValue = computed<FxpProfileFormValue>(() => ({
    ...this.value(),
    tiers: this.tiers(),
  }));
  protected readonly stepNeeded = computed(() => needsStep(this.value().strategy));
  protected readonly tiersOk = computed(() => tiersValid(this.tiers()));
  protected readonly rules = computed(() => roundingRulesOf(this.formValue()));
  protected readonly canSubmit = computed(
    () => !this.readOnly() && profileFormValid(this.formValue()),
  );

  constructor() {
    effect(() => {
      const initial = this.initial() ?? blankProfileForm();
      const readOnly = this.readOnly();

      untracked(() => {
        const { tiers, ...controls } = initial;
        this.form.reset(controls);
        this.tiers.set(tiers.map((tier) => ({ ...tier })));
        if (readOnly) {
          this.form.disable({ emitEvent: false });
        } else {
          this.form.enable({ emitEvent: false });
        }
      });
    });
  }

  protected stepOf(tier: FxpTierDraft): boolean {
    return needsStep(tier.strategy);
  }

  protected addTier(): void {
    this.tiers.update((tiers) => [...tiers, blankTier()]);
  }

  protected removeTier(key: string): void {
    this.tiers.update((tiers) => tiers.filter((tier) => tier.key !== key));
  }

  protected updateTier(key: string, patch: Partial<FxpTierDraft>): void {
    this.tiers.update((tiers) =>
      tiers.map((tier) => (tier.key === key ? { ...tier, ...patch } : tier)),
    );
  }

  protected submit(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.submitted.emit(profilePayloadOf(this.formValue()));
  }
}
