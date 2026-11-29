import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  NU_ADHERENCE_STATUSES,
  NU_MEAL_SLOTS,
  NuAdherenceStatus,
  NuLogMealPayload,
  NuMealPlanItem,
  NuMealSlot,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  NutritionFeedbackComponent,
  NutritionFoodNamePipe,
  NutritionPhotoComponent,
} from './nutrition-shared.components';
import { NutritionPortalStore } from './nutrition.stores';
import {
  adherenceColor,
  blankToNull,
  feedbackOf,
  groupShopping,
  NU_DAYS,
  NuFeedback,
  waterPercent,
} from './nutrition.util';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Most photos the API accepts for a meal. */
export const MAX_PHOTOS = 4;

type FoodGroup = FormGroup<{
  name: FormControl<string>;
  grams: FormControl<number | null>;
  kcal: FormControl<number | null>;
}>;

/**
 * Minimal patient portal (the web counterpart of the patient app): the plan published by the practitioner, the shopping list to check off, the meal log
 * with photos and the water drunk today against the hydration target. A patient reaches the own record only, the API enforces it.
 */
@Component({
  selector: 'app-nutrition-portal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NutritionFeedbackComponent,
    NutritionFoodNamePipe,
    NutritionPhotoComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzCollapseModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [NutritionPortalStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NUTRITION_PORTAL' | translate"
      [subtitle]="'NUTRITION.PORTAL.subtitle' | translate"
    ></app-page-header>

    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>

    @if (!recordId()) {
      <nz-card [nzTitle]="'NUTRITION.PORTAL.openRecord' | translate" data-test="record-chooser">
        <label class="field" for="nu-portal-record">
          <span>{{ 'NUTRITION.PORTAL.recordId' | translate }}</span>
          <input
            nz-input
            id="nu-portal-record"
            [ngModel]="typedId()"
            (ngModelChange)="typedId.set($event)"
            (keyup.enter)="openRecord()"
          />
          <span class="hint">{{ 'NUTRITION.HINT.portalRecord' | translate }}</span>
        </label>
        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            data-test="open-record"
            [disabled]="!validId()"
            (click)="openRecord()"
          >
            {{ 'NUTRITION.PORTAL.open' | translate }}
          </button>
        </div>
      </nz-card>
    } @else {
      @if (store.error(); as error) {
        <app-nutrition-feedback
          [feedback]="{ type: 'error', key: '', outcome: error }"
        ></app-nutrition-feedback>
      }

      <nz-spin [nzSpinning]="store.loading()">
        <div class="cards">
          <nz-card
            size="small"
            [nzTitle]="'NUTRITION.PORTAL.water' | translate"
            data-test="hydration-card"
          >
            @if (store.hydration(); as hydration) {
              @if (waterPct(); as pct) {
                <nz-progress [nzPercent]="pct" data-test="water-progress"></nz-progress>
              }
              <p data-test="water-text">
                {{
                  'NUTRITION.PORTAL.waterToday'
                    | translate: { intake: hydration.intake_ml, target: hydration.target_ml ?? '—' }
                }}
              </p>
              @if (hydration.reminder_interval_min) {
                <p class="hint">
                  {{
                    'NUTRITION.PORTAL.waterReminder'
                      | translate: { minutes: hydration.reminder_interval_min }
                  }}
                </p>
              }
            }
          </nz-card>

          @if (store.plan(); as plan) {
            <nz-card size="small" [nzTitle]="plan.title" data-test="plan-card">
              <p class="hint">
                {{ plan.start_date | date: 'mediumDate' }}
                @if (plan.end_date) {
                  – {{ plan.end_date | date: 'mediumDate' }}
                }
              </p>
              @if (plan.daily_kcal_target) {
                <p>
                  {{ 'NUTRITION.PLAN.kcalTarget' | translate }}: {{ plan.daily_kcal_target }} kcal
                </p>
              }
              <nz-tag nzColor="green">{{
                'NUTRITION.PORTAL.syncVersion' | translate: { version: plan.app_sync_version }
              }}</nz-tag>
            </nz-card>
          }
        </div>

        @if (store.plan(); as plan) {
          <h3 class="section-title">{{ 'NUTRITION.PORTAL.weekPlan' | translate }}</h3>
          <nz-collapse [nzBordered]="false" data-test="week-plan">
            @for (day of days; track day) {
              <nz-collapse-panel [nzHeader]="dayHeader" [nzActive]="false">
                <ng-template #dayHeader>
                  {{ 'NUTRITION.DAY.' + day | translate }}
                  <span class="hint">{{ dayKcal(day) | number: '1.0-0' }} kcal</span>
                </ng-template>
                @for (slot of slotsOfDay(plan.items ?? [], day); track slot) {
                  <h4>{{ 'NUTRITION.V.MEAL_SLOT.' + slot | translate }}</h4>
                  <ul class="plain-list">
                    @for (item of itemsOf(plan.items ?? [], day, slot); track item.id) {
                      <li>
                        {{ item.food_name | foodName }} · {{ item.quantity_grams }} g
                        @if (item.preparation_notes) {
                          <span class="hint">({{ item.preparation_notes }})</span>
                        }
                        @if (item.allowed_substitutions.length > 0) {
                          <div class="hint">
                            {{ 'NUTRITION.PORTAL.orInstead' | translate }}
                            @for (substitution of item.allowed_substitutions; track $index) {
                              {{ substitution.food_name | foodName }} ({{ substitution.grams }} g)
                              @if (!$last) {
                                ,
                              }
                            }
                          </div>
                        }
                      </li>
                    }
                  </ul>
                } @empty {
                  <p class="hint">{{ 'NUTRITION.PORTAL.noMeals' | translate }}</p>
                }
              </nz-collapse-panel>
            }
          </nz-collapse>

          <h3 class="section-title">{{ 'NUTRITION.PLAN.shoppingList' | translate }}</h3>
          @for (group of shopping(); track group.category) {
            <section class="shopping-group" [attr.data-test]="'shopping-' + group.category">
              <h4>{{ 'NUTRITION.V.FOOD_CATEGORY.' + group.category | translate }}</h4>
              @for (line of group.items; track line.food_name; let index = $index) {
                <div>
                  <label
                    nz-checkbox
                    [attr.for]="'nu-check-' + group.category + '-' + index"
                    [nzId]="'nu-check-' + group.category + '-' + index"
                    [ngModel]="line.checked"
                    (ngModelChange)="check(line.food_name, $event)"
                    [attr.data-test]="'check-' + line.food_name"
                  >
                    {{ line.food_name | foodName }} · {{ line.grams | number: '1.0-0' }} g
                    @if (line.units !== null) {
                      <span class="hint"
                        >({{ 'NUTRITION.PLAN.units' | translate: { count: line.units } }})</span
                      >
                    }
                  </label>
                </div>
              }
            </section>
          } @empty {
            <p class="hint">{{ 'NUTRITION.EMPTY.shopping' | translate }}</p>
          }
        } @else if (!store.loading()) {
          <p class="hint" data-test="no-published-plan">
            {{ 'NUTRITION.PORTAL.noPlan' | translate }}
          </p>
        }

        <h3 class="section-title">{{ 'NUTRITION.PORTAL.logMeal' | translate }}</h3>
        <form [formGroup]="form" (ngSubmit)="submit()" data-test="meal-form" novalidate>
          <div class="form-grid">
            <label class="field" for="nu-log-slot">
              <span>{{ 'NUTRITION.FIELD.mealSlot' | translate }} *</span>
              <nz-select nzId="nu-log-slot" formControlName="meal_slot">
                @for (item of slots; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="'NUTRITION.V.MEAL_SLOT.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-log-adherence">
              <span>{{ 'NUTRITION.FIELD.adherenceStatus' | translate }}</span>
              <nz-select nzId="nu-log-adherence" formControlName="adherence_status">
                @for (item of statuses; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="'NUTRITION.V.ADHERENCE_STATUS.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-log-water">
              <span>{{ 'NUTRITION.PORTAL.waterDrunk' | translate }} (ml)</span>
              <nz-input-number
                nzId="nu-log-water"
                [nzMin]="0"
                [nzMax]="10000"
                [nzStep]="100"
                formControlName="water_intake_ml"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-log-hunger">
              <span>{{ 'NUTRITION.DIARY.hunger' | translate }} (1-5)</span>
              <nz-input-number
                nzId="nu-log-hunger"
                [nzMin]="1"
                [nzMax]="5"
                formControlName="hunger_level_1_5"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-log-satiety">
              <span>{{ 'NUTRITION.DIARY.satiety' | translate }} (1-5)</span>
              <nz-input-number
                nzId="nu-log-satiety"
                [nzMin]="1"
                [nzMax]="5"
                formControlName="satiety_level_1_5"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-log-mood">
              <span>{{ 'NUTRITION.PORTAL.mood' | translate }}</span>
              <input nz-input id="nu-log-mood" maxlength="40" formControlName="mood_energy_tag" />
            </label>
          </div>

          <h4>{{ 'NUTRITION.PORTAL.foodsEaten' | translate }}</h4>
          <div formArrayName="foods">
            @for (food of foods.controls; track food; let index = $index) {
              <div class="line-row" [formGroupName]="index" [attr.data-test]="'food-' + index">
                <label class="field" [for]="'nu-food-name-' + index">
                  <span>{{ 'NUTRITION.PLAN.foodName' | translate }}</span>
                  <input
                    nz-input
                    [id]="'nu-food-name-' + index"
                    maxlength="160"
                    formControlName="name"
                  />
                </label>
                <label class="field" [for]="'nu-food-grams-' + index">
                  <span>{{ 'NUTRITION.PLAN.quantity' | translate }} (g)</span>
                  <nz-input-number
                    [nzId]="'nu-food-grams-' + index"
                    [nzMin]="0"
                    [nzMax]="5000"
                    formControlName="grams"
                  ></nz-input-number>
                </label>
                <button nz-button nzDanger type="button" (click)="removeFood(index)">
                  {{ 'NUTRITION.BTN.remove' | translate }}
                </button>
              </div>
            }
          </div>
          <button nz-button type="button" data-test="add-food" (click)="addFood()">
            {{ 'NUTRITION.PORTAL.addFood' | translate }}
          </button>

          <label class="field" for="nu-log-comment">
            <span>{{ 'NUTRITION.PORTAL.comment' | translate }}</span>
            <textarea
              nz-input
              id="nu-log-comment"
              rows="2"
              maxlength="2000"
              formControlName="patient_comment"
            ></textarea>
          </label>

          <label class="field" for="nu-log-photos">
            <span>{{ 'NUTRITION.PORTAL.photos' | translate: { max: maxPhotos } }}</span>
            <input
              id="nu-log-photos"
              type="file"
              accept="image/*"
              multiple
              data-test="photos"
              (change)="pickPhotos($event)"
            />
            <span class="hint" data-test="photo-count">{{
              'NUTRITION.PORTAL.photosSelected' | translate: { count: photos().length }
            }}</span>
          </label>

          <div class="row-actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="send-meal"
              [disabled]="form.invalid"
              [nzLoading]="store.busy()"
            >
              {{ 'NUTRITION.PORTAL.send' | translate }}
            </button>
          </div>
        </form>

        <h3 class="section-title">{{ 'NUTRITION.PORTAL.myDiary' | translate }}</h3>
        @for (entry of store.diary(); track entry.id) {
          <nz-card size="small" class="entry-card" [attr.data-test]="'entry-' + entry.id">
            <div class="meta">
              <strong>{{ entry.logged_at | date: 'medium' }}</strong>
              <nz-tag>{{ 'NUTRITION.V.MEAL_SLOT.' + entry.meal_slot | translate }}</nz-tag>
              <nz-tag [nzColor]="statusColor(entry.adherence_status)">{{
                'NUTRITION.V.ADHERENCE_STATUS.' + entry.adherence_status | translate
              }}</nz-tag>
            </div>
            @if (entry.photo_count > 0) {
              <div class="photo-strip">
                @for (index of photoIndexes(entry.photo_count); track index) {
                  <span class="thumb">
                    <app-nutrition-photo
                      [entryId]="entry.id"
                      [index]="index"
                      [patient]="true"
                      [alt]="'NUTRITION.DIARY.photoAlt' | translate"
                    ></app-nutrition-photo>
                  </span>
                }
              </div>
            }
            @if (entry.practitioner_feedback) {
              <div class="feedback-box" data-test="practitioner-feedback">
                <strong>{{ 'NUTRITION.PORTAL.practitionerReply' | translate }}</strong>
                <div>{{ entry.practitioner_feedback }}</div>
              </div>
            }
          </nz-card>
        } @empty {
          <p class="hint">{{ 'NUTRITION.EMPTY.diary' | translate }}</p>
        }
      </nz-spin>
    }
  `,
})
export class NutritionPortalComponent {
  protected readonly store = inject(NutritionPortalStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly days = NU_DAYS;
  protected readonly slots = NU_MEAL_SLOTS;
  protected readonly statuses = NU_ADHERENCE_STATUSES;
  protected readonly maxPhotos = MAX_PHOTOS;

  protected readonly recordId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('recordId'))),
    {
      initialValue: this.route.snapshot.paramMap.get('recordId'),
    },
  );
  protected readonly typedId = signal('');
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly photos = signal<File[]>([]);

  protected readonly foods = this.fb.array<FoodGroup>([]);
  protected readonly form = this.fb.group({
    meal_slot: this.fb.control<NuMealSlot>('breakfast', Validators.required),
    adherence_status: this.fb.control<NuAdherenceStatus>('followed'),
    water_intake_ml: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(10000),
    ]),
    hunger_level_1_5: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(5)]),
    satiety_level_1_5: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(5)]),
    mood_energy_tag: this.fb.control(''),
    patient_comment: this.fb.control(''),
    foods: this.foods,
  });

  protected readonly validId = computed(() => UUID.test(this.typedId().trim()));
  protected readonly shopping = computed(() => groupShopping(this.store.shoppingItems()));
  protected readonly waterPct = computed(() => {
    const hydration = this.store.hydration();
    return hydration ? waterPercent(hydration.intake_ml, hydration.target_ml) : null;
  });

  constructor() {
    effect(() => {
      const id = this.recordId();
      if (id) {
        untracked(() => void this.store.load(id));
      }
    });
  }

  protected async openRecord(): Promise<void> {
    if (this.validId()) {
      await this.router.navigate(['/nutrition/my', this.typedId().trim()]);
    }
  }

  protected itemsOf(
    items: readonly NuMealPlanItem[],
    day: number,
    slot: NuMealSlot,
  ): NuMealPlanItem[] {
    return items.filter((item) => item.day_of_week === day && item.meal_slot === slot);
  }

  protected slotsOfDay(items: readonly NuMealPlanItem[], day: number): NuMealSlot[] {
    return NU_MEAL_SLOTS.filter((slot) =>
      items.some((item) => item.day_of_week === day && item.meal_slot === slot),
    );
  }

  protected dayKcal(day: number): number {
    const days = this.store.totals()?.days;
    return days && !Array.isArray(days) ? (days[`${day}`]?.totals.kcal ?? 0) : 0;
  }

  protected async check(foodName: string, checked: boolean): Promise<void> {
    const outcome = await this.store.checkItem(foodName, checked);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected addFood(): void {
    this.foods.push(
      this.fb.group({
        name: this.fb.control('', Validators.required),
        grams: this.fb.control<number | null>(null),
        kcal: this.fb.control<number | null>(null),
      }),
    );
  }

  protected removeFood(index: number): void {
    this.foods.removeAt(index);
  }

  protected pickPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.photos.set(Array.from(input.files ?? []).slice(0, MAX_PHOTOS));
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const payload: NuLogMealPayload = {
      meal_slot: value.meal_slot,
      adherence_status: value.adherence_status,
      water_intake_ml: value.water_intake_ml,
      hunger_level_1_5: value.hunger_level_1_5,
      satiety_level_1_5: value.satiety_level_1_5,
      mood_energy_tag: blankToNull(value.mood_energy_tag),
      patient_comment: blankToNull(value.patient_comment),
      actual_foods: value.foods
        .filter((food) => food.name.trim() !== '')
        .map((food) => ({ name: food.name.trim(), grams: food.grams, kcal: food.kcal })),
    };
    const outcome = await this.store.logMeal(payload, this.photos());
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.mealLogged'));
    if (outcome.ok) {
      this.foods.clear();
      this.form.patchValue({
        water_intake_ml: null,
        hunger_level_1_5: null,
        satiety_level_1_5: null,
        mood_energy_tag: '',
        patient_comment: '',
      });
      this.photos.set([]);
    }
  }

  protected statusColor(status: NuAdherenceStatus): string {
    return adherenceColor(status);
  }

  protected photoIndexes(count: number): number[] {
    return Array.from({ length: count }, (_, index) => index);
  }
}
