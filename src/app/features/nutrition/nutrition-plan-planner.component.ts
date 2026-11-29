import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  NU_FOOD_CATEGORIES,
  NU_MEAL_SLOTS,
  NuFoodCategory,
  NuMealSlot,
  NuSubstitutionBasis,
} from '@core';
import { RadioControlDirective, TranslatePipe } from '@shared';
import { NutritionMacroBarComponent } from './nutrition-macro-bar.component';
import { NutritionFeedbackComponent, NutritionFoodNamePipe } from './nutrition-shared.components';
import { NutritionPlansStore } from './nutrition.stores';
import {
  aggregateItems,
  copyDay,
  draftOfFood,
  feedbackOf,
  freeTextDraft,
  itemsOfCell,
  kcalVsTarget,
  NU_DAYS,
  NuFeedback,
  NuItemDraft,
  rescaleItem,
  targetStatus,
  toNumber,
} from './nutrition.util';

const FOOD_SEARCH_DELAY_MS = 300;

/**
 * Interactive weekly planner: seven day columns (Monday first) by the eight meal slots. A cell opens the editor of its items (reference or free text
 * food, quantity in grams, isocaloric substitutions). The daily and weekly energy and the macro distribution against the targets are computed on the
 * client while the plan is edited and confirmed by the API totals. The state lives in the {@link NutritionPlansStore} of the page.
 */
@Component({
  selector: 'app-nutrition-plan-planner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NutritionFeedbackComponent,
    NutritionFoodNamePipe,
    NutritionMacroBarComponent,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    RadioControlDirective,
    TranslatePipe,
  ],
  styleUrl: './nutrition.scss',
  template: `
    <div class="toolbar">
      <label class="field" for="nu-copy-from">
        <span>{{ 'NUTRITION.PLAN.copyFrom' | translate }}</span>
        <nz-select
          nzId="nu-copy-from"
          [ngModel]="copyFrom()"
          (ngModelChange)="copyFrom.set($event)"
        >
          @for (day of days; track day) {
            <nz-option [nzValue]="day" [nzLabel]="'NUTRITION.DAY.' + day | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="nu-copy-to">
        <span>{{ 'NUTRITION.PLAN.copyTo' | translate }}</span>
        <nz-select
          nzId="nu-copy-to"
          nzMode="multiple"
          [ngModel]="copyTo()"
          (ngModelChange)="copyTo.set($event)"
        >
          @for (day of days; track day) {
            <nz-option [nzValue]="day" [nzLabel]="'NUTRITION.DAY.' + day | translate"></nz-option>
          }
        </nz-select>
      </label>
      <button
        nz-button
        data-test="copy-day"
        [disabled]="store.locked() || copyTo().length === 0"
        (click)="copy()"
      >
        {{ 'NUTRITION.PLAN.copyDay' | translate }}
      </button>
    </div>

    <div class="planner-scroll">
      <table
        class="planner"
        data-test="planner"
        [attr.aria-label]="'NUTRITION.PLAN.plannerLabel' | translate"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'NUTRITION.PLAN.slot' | translate }}</th>
            @for (day of days; track day) {
              <th scope="col">{{ 'NUTRITION.DAY.' + day | translate }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (slot of slots; track slot) {
            <tr>
              <th scope="row">{{ 'NUTRITION.V.MEAL_SLOT.' + slot | translate }}</th>
              @for (day of days; track day) {
                <td>
                  <button
                    type="button"
                    class="cell-button"
                    [attr.data-test]="'cell-' + day + '-' + slot"
                    [disabled]="store.locked()"
                    [attr.aria-label]="
                      ('NUTRITION.DAY.' + day | translate) +
                      ' · ' +
                      ('NUTRITION.V.MEAL_SLOT.' + slot | translate)
                    "
                    (click)="openCell(day, slot)"
                  >
                    @for (item of cellItems(day, slot); track item.key) {
                      <span class="entry" [attr.data-test]="'entry-' + item.key">
                        {{ item.food_name | foodName }} ·
                        {{ item.quantity_grams | number: '1.0-1' }} g
                        <span class="entry-kcal">{{ item.kcal | number: '1.0-0' }} kcal</span>
                      </span>
                    } @empty {
                      <span class="hint" aria-hidden="true">+</span>
                    }
                  </button>
                </td>
              }
            </tr>
          }
        </tbody>
        <tfoot>
          <tr data-test="day-kcal">
            <th scope="row">{{ 'NUTRITION.PLAN.dayKcal' | translate }}</th>
            @for (day of days; track day) {
              <td [attr.data-test]="'day-total-' + day">
                {{ dayKcal(day) | number: '1.0-0' }} kcal
                @if (dayPct(day); as pct) {
                  <nz-tag [nzColor]="pct > 115 ? 'red' : pct >= 90 ? 'green' : 'gold'"
                    >{{ pct | number: '1.0-0' }} %</nz-tag
                  >
                }
              </td>
            }
          </tr>
          <tr>
            <th scope="row">{{ 'NUTRITION.PLAN.dayMacros' | translate }}</th>
            @for (day of days; track day) {
              <td>{{ dayMacros(day) }}</td>
            }
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="cards">
      <div data-test="average-card">
        <h4>{{ 'NUTRITION.PLAN.dailyAverage' | translate }}</h4>
        <div>
          <strong data-test="average-kcal">{{
            aggregate().dailyAverage.kcal | number: '1.0-0'
          }}</strong>
          kcal
          @if (target() !== null) {
            <span class="hint">/ {{ target() }} kcal</span>
          }
        </div>
        @if (averagePct() !== null) {
          <nz-progress
            [nzPercent]="averagePct()!"
            [nzStatus]="averageStatus()"
            nzSize="small"
            data-test="average-progress"
          ></nz-progress>
        }
        <app-nutrition-macro-bar
          [split]="store.split()"
          [target]="macrosTarget()"
        ></app-nutrition-macro-bar>
      </div>
      <div data-test="weekly-card">
        <h4>{{ 'NUTRITION.PLAN.weeklyTotal' | translate }}</h4>
        <div>
          <strong data-test="weekly-kcal">{{ aggregate().weekly.kcal | number: '1.0-0' }}</strong>
          kcal
        </div>
        <p class="hint">
          {{
            'NUTRITION.PLAN.weeklyMacros'
              | translate
                : {
                    proteins: (aggregate().weekly.proteins_g | number: '1.0-0') ?? '',
                    carbs: (aggregate().weekly.carbs_g | number: '1.0-0') ?? '',
                    fats: (aggregate().weekly.fats_g | number: '1.0-0') ?? '',
                  }
          }}
        </p>
      </div>
      <div data-test="server-card">
        <h4>{{ 'NUTRITION.PLAN.confirmedByApi' | translate }}</h4>
        @if (store.serverTotals(); as totals) {
          <div>
            <strong data-test="server-kcal">{{
              totals.daily_average.kcal | number: '1.0-0'
            }}</strong>
            kcal
            @if (totals.average_kcal_vs_target_pct !== null) {
              <nz-tag>{{ totals.average_kcal_vs_target_pct | number: '1.0-0' }} %</nz-tag>
            }
          </div>
        }
        @if (store.dirty()) {
          <nz-tag nzColor="gold" data-test="unsaved-tag">{{
            'NUTRITION.PLAN.unsaved' | translate
          }}</nz-tag>
        } @else {
          <nz-tag nzColor="green" data-test="saved-tag">{{
            'NUTRITION.PLAN.inSync' | translate
          }}</nz-tag>
        }
        <div>
          <button
            nz-button
            nzSize="small"
            data-test="refresh-totals"
            (click)="store.refreshTotals()"
          >
            {{ 'NUTRITION.PLAN.refreshTotals' | translate }}
          </button>
        </div>
      </div>
    </div>

    <ng-template #cellTitleTpl>
      @if (cell(); as current) {
        {{ 'NUTRITION.DAY.' + current.day | translate }} ·
        {{ 'NUTRITION.V.MEAL_SLOT.' + current.slot | translate }}
      }
    </ng-template>

    <nz-modal
      [nzVisible]="cell() !== null"
      [nzTitle]="cellTitleTpl"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="closeCell()"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>

        @for (item of currentItems(); track item.key) {
          <div class="preview-panel" [attr.data-test]="'editor-item-' + item.key">
            <div class="toolbar">
              <strong class="grow">{{ item.food_name | foodName }}</strong>
              <label class="field" [for]="'nu-qty-' + item.key">
                <span>{{ 'NUTRITION.PLAN.quantity' | translate }} (g)</span>
                <nz-input-number
                  [nzId]="'nu-qty-' + item.key"
                  [nzMin]="0.1"
                  [nzMax]="5000"
                  [ngModel]="item.quantity_grams"
                  (ngModelChange)="changeQuantity(item, $event)"
                ></nz-input-number>
              </label>
              <button
                nz-button
                nzSize="small"
                nzDanger
                [attr.data-test]="'remove-' + item.key"
                (click)="remove(item)"
              >
                {{ 'NUTRITION.BTN.remove' | translate }}
              </button>
              <button
                nz-button
                nzSize="small"
                [attr.data-test]="'substitute-' + item.key"
                (click)="startSubstitution(item)"
              >
                {{ 'NUTRITION.PLAN.substitutions' | translate }}
              </button>
            </div>
            <div class="hint">
              {{ item.kcal | number: '1.0-0' }} kcal · {{ 'NUTRITION.PLAN.proteins' | translate }}
              {{ item.proteins_g | number: '1.0-1' }} g · {{ 'NUTRITION.PLAN.carbs' | translate }}
              {{ item.carbs_g | number: '1.0-1' }} g · {{ 'NUTRITION.PLAN.fats' | translate }}
              {{ item.fats_g | number: '1.0-1' }} g
            </div>
            <label class="field" [for]="'nu-notes-' + item.key">
              <span>{{ 'NUTRITION.PLAN.preparationNotes' | translate }}</span>
              <input
                nz-input
                [id]="'nu-notes-' + item.key"
                maxlength="2000"
                [ngModel]="item.preparation_notes ?? ''"
                (ngModelChange)="changeNotes(item, $event)"
              />
            </label>

            @if (item.allowed_substitutions.length > 0) {
              <ul class="plain-list" [attr.data-test]="'substitutions-' + item.key">
                @for (substitution of item.allowed_substitutions; track $index) {
                  <li>
                    {{ substitution.food_name | foodName }} ·
                    {{ substitution.grams | number: '1.0-1' }} g ({{
                      'NUTRITION.PLAN.basis.' + (substitution.basis ?? 'kcal') | translate
                    }})
                    <button
                      nz-button
                      nzSize="small"
                      nzType="link"
                      (click)="removeSubstitution(item, $index)"
                    >
                      {{ 'NUTRITION.BTN.remove' | translate }}
                    </button>
                  </li>
                }
              </ul>
            }

            @if (subjectKey() === item.key) {
              <div class="toolbar" data-test="substitution-form">
                <label class="field grow" for="nu-sub-candidate">
                  <span>{{ 'NUTRITION.PLAN.substituteWith' | translate }}</span>
                  <nz-select
                    nzId="nu-sub-candidate"
                    nzShowSearch
                    nzServerSearch
                    [ngModel]="candidateId()"
                    (ngModelChange)="candidateId.set($event)"
                    (nzOnSearch)="searchFoods($event)"
                  >
                    @for (food of store.foods(); track food.id) {
                      <nz-option
                        [nzValue]="food.id"
                        [nzLabel]="food.label || food.name"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <nz-radio-group
                  [ngModel]="basis()"
                  (ngModelChange)="basis.set($event)"
                  [attr.aria-label]="'NUTRITION.PLAN.basisLabel' | translate"
                >
                  <label
                    appRadioControl
                    [attr.for]="'nu-sub-basis-kcal-' + item.key"
                    nz-radio
                    nzValue="kcal"
                    >{{ 'NUTRITION.PLAN.basis.kcal' | translate }}</label
                  >
                  <label
                    appRadioControl
                    [attr.for]="'nu-sub-basis-macro-' + item.key"
                    nz-radio
                    nzValue="macro"
                    >{{ 'NUTRITION.PLAN.basis.macro' | translate }}</label
                  >
                </nz-radio-group>
                <button
                  nz-button
                  data-test="calculate-substitution"
                  [disabled]="!candidateId()"
                  [nzLoading]="store.substituting()"
                  (click)="calculateSubstitution(item)"
                >
                  {{ 'NUTRITION.PLAN.calculate' | translate }}
                </button>
              </div>
              @if (store.substitution(); as result) {
                <p data-test="substitution-result">
                  {{
                    'NUTRITION.PLAN.equivalent'
                      | translate
                        : {
                            grams: (result.grams | number: '1.0-1') ?? '',
                            food: (result.food.name | foodName),
                            kcal: (result.nutrients.kcal | number: '1.0-0') ?? '',
                          }
                  }}
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="save-substitution"
                    (click)="saveSubstitution(item)"
                  >
                    {{ 'NUTRITION.PLAN.saveSubstitution' | translate }}
                  </button>
                </p>
              }
            }
          </div>
        }

        <h4 class="section-title">{{ 'NUTRITION.PLAN.addFood' | translate }}</h4>
        <label class="field inline" for="nu-free-switch">
          <nz-switch
            nzId="nu-free-switch"
            [ngModel]="freeText()"
            (ngModelChange)="freeText.set($event)"
          ></nz-switch>
          <span>{{ 'NUTRITION.PLAN.freeText' | translate }}</span>
        </label>

        @if (!freeText()) {
          <div class="form-grid">
            <label class="field" for="nu-food-category">
              <span>{{ 'NUTRITION.PLAN.category' | translate }}</span>
              <nz-select
                nzId="nu-food-category"
                nzAllowClear
                [ngModel]="foodCategory()"
                (ngModelChange)="foodCategory.set($event ?? null); searchFoods(foodQuery())"
              >
                @for (item of categories; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="'NUTRITION.V.FOOD_CATEGORY.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-food-pick">
              <span>{{ 'NUTRITION.PLAN.food' | translate }}</span>
              <nz-select
                nzId="nu-food-pick"
                nzShowSearch
                nzServerSearch
                [ngModel]="foodId()"
                (ngModelChange)="foodId.set($event)"
                (nzOnSearch)="searchFoods($event)"
              >
                @for (food of store.foods(); track food.id) {
                  <nz-option
                    [nzValue]="food.id"
                    [nzLabel]="
                      (food.label || food.name) + ' · ' + food.kcal_per_100g + ' kcal/100 g'
                    "
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-food-grams">
              <span>{{ 'NUTRITION.PLAN.quantity' | translate }} (g)</span>
              <nz-input-number
                nzId="nu-food-grams"
                [nzMin]="0.1"
                [nzMax]="5000"
                [ngModel]="grams()"
                (ngModelChange)="grams.set($event)"
              ></nz-input-number>
            </label>
          </div>
          <button
            nz-button
            nzType="primary"
            data-test="add-food"
            [disabled]="!canAddFood()"
            (click)="addFood()"
          >
            {{ 'NUTRITION.BTN.add' | translate }}
          </button>
        } @else {
          <div class="form-grid">
            <label class="field" for="nu-free-name">
              <span>{{ 'NUTRITION.PLAN.foodName' | translate }}</span>
              <input
                nz-input
                id="nu-free-name"
                maxlength="160"
                [ngModel]="freeName()"
                (ngModelChange)="freeName.set($event)"
              />
            </label>
            <label class="field" for="nu-free-category">
              <span>{{ 'NUTRITION.PLAN.category' | translate }}</span>
              <nz-select
                nzId="nu-free-category"
                [ngModel]="freeCategory()"
                (ngModelChange)="freeCategory.set($event)"
              >
                @for (item of categories; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="'NUTRITION.V.FOOD_CATEGORY.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="nu-free-grams">
              <span>{{ 'NUTRITION.PLAN.quantity' | translate }} (g)</span>
              <nz-input-number
                nzId="nu-free-grams"
                [nzMin]="0.1"
                [nzMax]="5000"
                [ngModel]="grams()"
                (ngModelChange)="grams.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-free-kcal">
              <span>kcal *</span>
              <nz-input-number
                nzId="nu-free-kcal"
                [nzMin]="0"
                [nzMax]="5000"
                [ngModel]="freeKcal()"
                (ngModelChange)="freeKcal.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-free-proteins">
              <span>{{ 'NUTRITION.PLAN.proteins' | translate }} (g)</span>
              <nz-input-number
                nzId="nu-free-proteins"
                [nzMin]="0"
                [ngModel]="freeProteins()"
                (ngModelChange)="freeProteins.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-free-carbs">
              <span>{{ 'NUTRITION.PLAN.carbs' | translate }} (g)</span>
              <nz-input-number
                nzId="nu-free-carbs"
                [nzMin]="0"
                [ngModel]="freeCarbs()"
                (ngModelChange)="freeCarbs.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nu-free-fats">
              <span>{{ 'NUTRITION.PLAN.fats' | translate }} (g)</span>
              <nz-input-number
                nzId="nu-free-fats"
                [nzMin]="0"
                [ngModel]="freeFats()"
                (ngModelChange)="freeFats.set($event)"
              ></nz-input-number>
            </label>
          </div>
          <button
            nz-button
            nzType="primary"
            data-test="add-free"
            [disabled]="!canAddFree()"
            (click)="addFree()"
          >
            {{ 'NUTRITION.BTN.add' | translate }}
          </button>
        }

        <div class="row-actions">
          <button nz-button data-test="close-cell" (click)="closeCell()">
            {{ 'NUTRITION.BTN.close' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class NutritionPlanPlannerComponent implements OnInit {
  protected readonly store = inject(NutritionPlansStore);

  protected readonly days = NU_DAYS;
  protected readonly slots = NU_MEAL_SLOTS;
  protected readonly categories = NU_FOOD_CATEGORIES;

  protected readonly cell = signal<{ day: number; slot: NuMealSlot } | null>(null);
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly foodQuery = signal('');
  protected readonly foodCategory = signal<NuFoodCategory | null>(null);
  protected readonly foodId = signal<string | null>(null);
  protected readonly grams = signal<number | null>(100);
  protected readonly freeText = signal(false);
  protected readonly freeName = signal('');
  protected readonly freeCategory = signal<NuFoodCategory>('beverages_other');
  protected readonly freeKcal = signal<number | null>(null);
  protected readonly freeProteins = signal<number | null>(null);
  protected readonly freeCarbs = signal<number | null>(null);
  protected readonly freeFats = signal<number | null>(null);
  protected readonly subjectKey = signal<string | null>(null);
  protected readonly candidateId = signal<string | null>(null);
  protected readonly basis = signal<NuSubstitutionBasis>('kcal');
  protected readonly copyFrom = signal(1);
  protected readonly copyTo = signal<number[]>([]);

  protected readonly aggregate = computed(() => aggregateItems(this.store.items()));
  protected readonly target = computed(() => this.store.plan()?.daily_kcal_target ?? null);
  protected readonly macrosTarget = computed(() => this.store.plan()?.macros_target ?? null);
  protected readonly averagePct = computed(() =>
    kcalVsTarget(this.aggregate().dailyAverage.kcal, this.target()),
  );
  protected readonly averageStatus = computed(() => targetStatus(this.averagePct()));
  protected readonly currentItems = computed(() => {
    const cell = this.cell();
    return cell ? itemsOfCell(this.store.items(), cell.day, cell.slot) : [];
  });
  protected readonly canAddFood = computed(() => !!this.foodId() && toNumber(this.grams()) > 0);
  protected readonly canAddFree = computed(
    () => this.freeName().trim() !== '' && toNumber(this.grams()) > 0 && this.freeKcal() !== null,
  );

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.searchTimer !== null) {
        clearTimeout(this.searchTimer);
      }
    });
  }

  ngOnInit(): Promise<void> {
    return this.store.loadFoods({});
  }

  protected cellItems(day: number, slot: NuMealSlot): NuItemDraft[] {
    return itemsOfCell(this.store.items(), day, slot);
  }

  protected dayKcal(day: number): number {
    return this.aggregate().days[day]?.totals.kcal ?? 0;
  }

  protected dayPct(day: number): number | null {
    return this.aggregate().days[day] ? kcalVsTarget(this.dayKcal(day), this.target()) : null;
  }

  protected dayMacros(day: number): string {
    const totals = this.aggregate().days[day]?.totals;
    return totals
      ? `${Math.round(totals.proteins_g)} / ${Math.round(totals.carbs_g)} / ${Math.round(totals.fats_g)} g`
      : '—';
  }

  protected openCell(day: number, slot: NuMealSlot): void {
    this.feedback.set(null);
    this.subjectKey.set(null);
    this.store.clearSubstitution();
    this.cell.set({ day, slot });
  }

  protected closeCell(): void {
    this.cell.set(null);
    this.subjectKey.set(null);
    this.store.clearSubstitution();
  }

  protected searchFoods(term: string): void {
    this.foodQuery.set(term);
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      void this.store.loadFoods({
        ...(term.trim() ? { q: term.trim() } : {}),
        ...(this.foodCategory() ? { category: this.foodCategory() as NuFoodCategory } : {}),
      });
    }, FOOD_SEARCH_DELAY_MS);
  }

  protected addFood(): void {
    const cell = this.cell();
    const food = this.store.foods().find((item) => item.id === this.foodId());
    if (!cell || !food || !this.canAddFood()) {
      return;
    }
    this.store.setItems([
      ...this.store.items(),
      draftOfFood(food, toNumber(this.grams()), cell.day, cell.slot),
    ]);
    this.foodId.set(null);
  }

  protected addFree(): void {
    const cell = this.cell();
    if (!cell || !this.canAddFree()) {
      return;
    }
    this.store.setItems([
      ...this.store.items(),
      freeTextDraft(
        this.freeName(),
        this.freeCategory(),
        toNumber(this.grams()),
        {
          kcal: toNumber(this.freeKcal()),
          proteins_g: toNumber(this.freeProteins()),
          carbs_g: toNumber(this.freeCarbs()),
          fats_g: toNumber(this.freeFats()),
        },
        cell.day,
        cell.slot,
      ),
    ]);
    this.freeName.set('');
    this.freeKcal.set(null);
    this.freeProteins.set(null);
    this.freeCarbs.set(null);
    this.freeFats.set(null);
  }

  protected remove(item: NuItemDraft): void {
    this.store.setItems(this.store.items().filter((entry) => entry.key !== item.key));
  }

  protected changeQuantity(item: NuItemDraft, grams: number | null): void {
    if (grams === null || grams <= 0) {
      return;
    }
    this.replace(item.key, (entry) => rescaleItem(entry, grams));
  }

  protected changeNotes(item: NuItemDraft, notes: string): void {
    this.replace(item.key, (entry) => ({ ...entry, preparation_notes: notes }));
  }

  protected copy(): void {
    this.store.setItems(copyDay(this.store.items(), this.copyFrom(), this.copyTo()));
    this.copyTo.set([]);
  }

  protected startSubstitution(item: NuItemDraft): void {
    this.store.clearSubstitution();
    this.candidateId.set(null);
    this.subjectKey.set(this.subjectKey() === item.key ? null : item.key);
  }

  protected async calculateSubstitution(item: NuItemDraft): Promise<void> {
    const candidate = this.candidateId();
    if (!candidate) {
      return;
    }
    const outcome = await this.store.previewSubstitution({
      candidate_food_reference_id: candidate,
      basis: this.basis(),
      quantity_grams: item.quantity_grams,
      kcal: item.kcal,
      proteins_g: item.proteins_g,
      carbs_g: item.carbs_g,
      fats_g: item.fats_g,
    });
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  /** Keeps the calculated equivalent in the `allowed_substitutions` of the item (saved with the plan). */
  protected saveSubstitution(item: NuItemDraft): void {
    const result = this.store.substitution();
    if (!result) {
      return;
    }
    this.replace(item.key, (entry) => ({
      ...entry,
      allowed_substitutions: [
        ...entry.allowed_substitutions.filter(
          (current) => current.food_reference_id !== result.food.id,
        ),
        {
          food_reference_id: result.food.id,
          food_name: result.food.name,
          basis: result.basis,
          grams: result.grams,
          factor: result.factor,
        },
      ],
    }));
    this.store.clearSubstitution();
    this.subjectKey.set(null);
  }

  protected removeSubstitution(item: NuItemDraft, index: number): void {
    this.replace(item.key, (entry) => ({
      ...entry,
      allowed_substitutions: entry.allowed_substitutions.filter(
        (_, position) => position !== index,
      ),
    }));
  }

  private replace(key: string, change: (item: NuItemDraft) => NuItemDraft): void {
    this.store.setItems(
      this.store.items().map((entry) => (entry.key === key ? change(entry) : entry)),
    );
  }
}
