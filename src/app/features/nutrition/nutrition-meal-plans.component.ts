import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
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
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NuMealPlan, NuRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NutritionPlanPlannerComponent } from './nutrition-plan-planner.component';
import { NutritionFeedbackComponent, NutritionFoodNamePipe } from './nutrition-shared.components';
import { NutritionPlansStore } from './nutrition.stores';
import {
  blankPlanForm,
  feedbackOf,
  groupShopping,
  macroSplitValid,
  NuFeedback,
  NuPlanFormValue,
  planFormOf,
  planPayloadOf,
  planStatusColor,
  syncState,
} from './nutrition.util';

/**
 * Tab 2, the weekly meal plan builder and the patient app publisher: the plans of the patient, the interactive planner, the shopping list with the
 * pantry exclusions, the publication to the app (hydration target and water reminders, a new sync version) and the sync status of the published plan.
 */
@Component({
  selector: 'app-nutrition-meal-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NutritionFeedbackComponent,
    NutritionFoodNamePipe,
    NutritionPlanPlannerComponent,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [NutritionPlansStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <div class="toolbar">
      <label class="field grow" for="nu-plan-select">
        <span>{{ 'NUTRITION.PLAN.plan' | translate }}</span>
        <nz-select
          nzId="nu-plan-select"
          [nzPlaceHolder]="'NUTRITION.PLAN.noPlan' | translate"
          [ngModel]="store.plan()?.id ?? null"
          (ngModelChange)="selectPlan($event)"
        >
          @for (item of store.plans(); track item.id) {
            <nz-option
              [nzValue]="item.id"
              [nzLabel]="
                item.title +
                ' · ' +
                (item.start_date | date: 'mediumDate') +
                ' · ' +
                ('NUTRITION.V.PLAN_STATUS.' + item.status | translate)
              "
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button nzType="primary" data-test="new-plan" (click)="openCreate()">
        {{ 'NUTRITION.PLAN.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.plan(); as plan) {
        <div class="tag-row" data-test="plan-status">
          <nz-tag [nzColor]="statusColor(plan)">{{
            'NUTRITION.V.PLAN_STATUS.' + plan.status | translate
          }}</nz-tag>
          @switch (sync(plan)) {
            @case ('never') {
              <nz-tag data-test="sync-never">{{ 'NUTRITION.PLAN.syncNever' | translate }}</nz-tag>
            }
            @case ('synced') {
              <nz-tag nzColor="green" data-test="sync-ok">{{
                'NUTRITION.PLAN.syncOk'
                  | translate
                    : {
                        date: (plan.published_to_app_at | date: 'medium') ?? '',
                        version: plan.app_sync_version,
                      }
              }}</nz-tag>
            }
            @default {
              <nz-tag nzColor="gold" data-test="sync-outdated">{{
                'NUTRITION.PLAN.syncOutdated'
                  | translate
                    : {
                        date: (plan.published_to_app_at | date: 'medium') ?? '',
                        version: plan.app_sync_version,
                      }
              }}</nz-tag>
            }
          }
        </div>

        <form [formGroup]="header" class="form-grid" data-test="plan-header" novalidate>
          <label class="field" for="nu-plan-title">
            <span>{{ 'NUTRITION.PLAN.title' | translate }}</span>
            <input nz-input id="nu-plan-title" maxlength="160" formControlName="title" />
          </label>
          <label class="field" for="nu-plan-start">
            <span>{{ 'NUTRITION.PLAN.startDate' | translate }}</span>
            <input nz-input id="nu-plan-start" type="date" formControlName="start_date" />
          </label>
          <label class="field" for="nu-plan-end">
            <span>{{ 'NUTRITION.PLAN.endDate' | translate }}</span>
            <input nz-input id="nu-plan-end" type="date" formControlName="end_date" />
          </label>
          <label class="field" for="nu-plan-kcal">
            <span>{{ 'NUTRITION.PLAN.kcalTarget' | translate }} (kcal)</span>
            <nz-input-number
              nzId="nu-plan-kcal"
              [nzMin]="500"
              [nzMax]="8000"
              [nzStep]="50"
              formControlName="daily_kcal_target"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-plan-proteins">
            <span>{{ 'NUTRITION.FIELD.proteinsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-plan-proteins"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="proteins_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-plan-carbs">
            <span>{{ 'NUTRITION.FIELD.carbsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-plan-carbs"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="carbs_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-plan-fats">
            <span>{{ 'NUTRITION.FIELD.fatsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-plan-fats"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="fats_pct"
            ></nz-input-number>
          </label>
        </form>
        @if (!macrosOk()) {
          <p class="hint" role="alert" data-test="macro-error">
            {{ 'NUTRITION.ERR.macro_split_not_100' | translate }}
          </p>
        }

        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            data-test="save-plan"
            [disabled]="store.locked() || !macrosOk() || header.invalid"
            [nzLoading]="store.busy()"
            (click)="save()"
          >
            {{ 'NUTRITION.BTN.save' | translate }}
          </button>
          <button nz-button data-test="open-shopping" (click)="openShopping()">
            {{ 'NUTRITION.PLAN.shoppingList' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            nzGhost
            data-test="open-publish"
            [disabled]="store.locked() || store.items().length === 0"
            (click)="openPublish()"
          >
            {{ 'NUTRITION.PLAN.publish' | translate }}
          </button>
          <button
            nz-button
            nzDanger
            nz-popconfirm
            data-test="archive-plan"
            [disabled]="store.locked()"
            [nzPopconfirmTitle]="'NUTRITION.PLAN.confirmArchive' | translate"
            [nzOkText]="'NUTRITION.PLAN.archive' | translate"
            [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
            (nzOnConfirm)="archive()"
          >
            {{ 'NUTRITION.PLAN.archive' | translate }}
          </button>
        </div>

        <app-nutrition-plan-planner></app-nutrition-plan-planner>
      } @else if (!store.loading()) {
        <p class="hint" data-test="no-plans">{{ 'NUTRITION.EMPTY.plans' | translate }}</p>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="createOpen()"
      [nzTitle]="'NUTRITION.PLAN.new' | translate"
      [nzOkText]="'NUTRITION.BTN.create' | translate"
      [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
      [nzOkDisabled]="createForm.invalid || !createMacrosOk()"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="create()"
      (nzOnCancel)="createOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="createError()"></app-nutrition-feedback>
        <form [formGroup]="createForm" class="form-grid single" novalidate>
          <label class="field" for="nu-new-title">
            <span>{{ 'NUTRITION.PLAN.title' | translate }} *</span>
            <input nz-input id="nu-new-title" maxlength="160" formControlName="title" />
          </label>
          <label class="field" for="nu-new-start">
            <span>{{ 'NUTRITION.PLAN.startDate' | translate }} *</span>
            <input nz-input id="nu-new-start" type="date" formControlName="start_date" />
          </label>
          <label class="field" for="nu-new-end">
            <span>{{ 'NUTRITION.PLAN.endDate' | translate }}</span>
            <input nz-input id="nu-new-end" type="date" formControlName="end_date" />
          </label>
          <label class="field" for="nu-new-kcal">
            <span>{{ 'NUTRITION.PLAN.kcalTarget' | translate }} (kcal)</span>
            <nz-input-number
              nzId="nu-new-kcal"
              [nzMin]="500"
              [nzMax]="8000"
              [nzStep]="50"
              formControlName="daily_kcal_target"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-new-proteins">
            <span>{{ 'NUTRITION.FIELD.proteinsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-new-proteins"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="proteins_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-new-carbs">
            <span>{{ 'NUTRITION.FIELD.carbsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-new-carbs"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="carbs_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-new-fats">
            <span>{{ 'NUTRITION.FIELD.fatsPct' | translate }} (%)</span>
            <nz-input-number
              nzId="nu-new-fats"
              [nzMin]="0"
              [nzMax]="100"
              formControlName="fats_pct"
            ></nz-input-number>
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="shoppingOpen()"
      nzPlacement="right"
      [nzWidth]="480"
      [nzTitle]="'NUTRITION.PLAN.shoppingList' | translate"
      (nzOnClose)="shoppingOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (store.dirty()) {
          <p class="hint" data-test="shopping-unsaved">
            {{ 'NUTRITION.PLAN.shoppingUnsaved' | translate }}
          </p>
        }
        <label class="field" for="nu-pantry">
          <span>{{ 'NUTRITION.PLAN.pantry' | translate }}</span>
          <nz-select
            nzId="nu-pantry"
            nzMode="tags"
            [nzTokenSeparators]="[',']"
            [ngModel]="pantry()"
            (ngModelChange)="pantry.set($event)"
            [nzPlaceHolder]="'NUTRITION.HINT.pantry' | translate"
          ></nz-select>
        </label>
        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            data-test="regenerate-shopping"
            [nzLoading]="store.busy()"
            (click)="regenerate()"
          >
            {{ 'NUTRITION.PLAN.regenerate' | translate }}
          </button>
        </div>
        @if (store.shopping(); as list) {
          @for (group of groups(); track group.category) {
            <section class="shopping-group" [attr.data-test]="'shopping-' + group.category">
              <h4>{{ 'NUTRITION.V.FOOD_CATEGORY.' + group.category | translate }}</h4>
              <ul class="plain-list">
                @for (line of group.items; track line.food_name) {
                  <li>
                    {{ line.food_name | foodName }} · {{ line.grams | number: '1.0-0' }} g
                    @if (line.units !== null) {
                      <span class="hint"
                        >({{ 'NUTRITION.PLAN.units' | translate: { count: line.units } }})</span
                      >
                    }
                  </li>
                }
              </ul>
            </section>
          } @empty {
            <p class="hint">{{ 'NUTRITION.EMPTY.shopping' | translate }}</p>
          }
          <p class="hint" data-test="shopping-total">
            {{
              'NUTRITION.PLAN.shoppingTotal'
                | translate
                  : {
                      grams: (list.total_weight_grams ?? 0 | number: '1.0-0') ?? '',
                      units: list.total_units ?? 0,
                    }
            }}
          </p>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="publishOpen()"
      [nzTitle]="'NUTRITION.PLAN.publish' | translate"
      [nzFooter]="null"
      [nzWidth]="640"
      (nzOnCancel)="publishOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="publishError()"></app-nutrition-feedback>
        <nz-steps [nzCurrent]="step()" nzSize="small" data-test="publish-steps">
          <nz-step [nzTitle]="'NUTRITION.PLAN.stepReview' | translate"></nz-step>
          <nz-step [nzTitle]="'NUTRITION.PLAN.stepHydration' | translate"></nz-step>
          <nz-step [nzTitle]="'NUTRITION.PLAN.stepConfirm' | translate"></nz-step>
        </nz-steps>

        <div class="preview-panel" [formGroup]="header">
          @switch (step()) {
            @case (0) {
              <p data-test="publish-review">
                {{
                  'NUTRITION.PLAN.reviewText'
                    | translate
                      : {
                          items: store.items().length,
                          version: (store.plan()?.app_sync_version ?? 0) + 1,
                        }
                }}
              </p>
              @if (store.dirty()) {
                <p class="hint">{{ 'NUTRITION.PLAN.publishSavesFirst' | translate }}</p>
              }
            }
            @case (1) {
              <div class="form-grid">
                <label class="field" for="nu-pub-water">
                  <span>{{ 'NUTRITION.PLAN.hydrationTarget' | translate }} (ml)</span>
                  <nz-input-number
                    nzId="nu-pub-water"
                    [nzMin]="0"
                    [nzMax]="10000"
                    [nzStep]="100"
                    formControlName="hydration_target_ml"
                  ></nz-input-number>
                </label>
                <label class="field" for="nu-pub-interval">
                  <span>{{ 'NUTRITION.PLAN.waterInterval' | translate }} (min)</span>
                  <nz-input-number
                    nzId="nu-pub-interval"
                    [nzMin]="15"
                    [nzMax]="480"
                    [nzStep]="15"
                    formControlName="daily_water_reminder_interval_min"
                  ></nz-input-number>
                </label>
              </div>
            }
            @default {
              <p data-test="publish-confirm">{{ 'NUTRITION.PLAN.confirmText' | translate }}</p>
            }
          }
        </div>

        <div class="row-actions">
          <button
            nz-button
            data-test="publish-back"
            [disabled]="step() === 0"
            (click)="step.set(step() - 1)"
          >
            {{ 'NUTRITION.BTN.back' | translate }}
          </button>
          @if (step() < 2) {
            <button
              nz-button
              nzType="primary"
              data-test="publish-next"
              (click)="step.set(step() + 1)"
            >
              {{ 'NUTRITION.BTN.next' | translate }}
            </button>
          } @else {
            <button
              nz-button
              nzType="primary"
              data-test="publish-confirm-button"
              [nzLoading]="store.busy()"
              (click)="publish()"
            >
              {{ 'NUTRITION.PLAN.publish' | translate }}
            </button>
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class NutritionMealPlansComponent implements OnInit {
  protected readonly store = inject(NutritionPlansStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly record = input.required<NuRecord>();
  /** A publication changes what the patient app shows: the page can refresh its header. */
  readonly changed = output<void>();

  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly createOpen = signal(false);
  protected readonly createError = signal<NuFeedback | null>(null);
  protected readonly shoppingOpen = signal(false);
  protected readonly pantry = signal<string[]>([]);
  protected readonly publishOpen = signal(false);
  protected readonly publishError = signal<NuFeedback | null>(null);
  protected readonly step = signal(0);

  private readonly planControls = () => ({
    title: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
    start_date: this.fb.control('', Validators.required),
    end_date: this.fb.control(''),
    daily_kcal_target: this.fb.control<number | null>(null, [
      Validators.min(500),
      Validators.max(8000),
    ]),
    proteins_pct: this.fb.control<number | null>(null),
    carbs_pct: this.fb.control<number | null>(null),
    fats_pct: this.fb.control<number | null>(null),
    hydration_target_ml: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(10000),
    ]),
    daily_water_reminder_interval_min: this.fb.control<number | null>(null, [
      Validators.min(15),
      Validators.max(480),
    ]),
  });

  /** Header of the plan on screen. */
  protected readonly header = this.fb.group(this.planControls());
  /** Header of a new plan. */
  protected readonly createForm = this.fb.group(this.planControls());

  private readonly headerValue = toSignal(
    this.header.valueChanges.pipe(map(() => this.header.getRawValue() as NuPlanFormValue)),
    { initialValue: this.header.getRawValue() as NuPlanFormValue },
  );
  private readonly createValue = toSignal(
    this.createForm.valueChanges.pipe(map(() => this.createForm.getRawValue() as NuPlanFormValue)),
    { initialValue: this.createForm.getRawValue() as NuPlanFormValue },
  );

  protected readonly macrosOk = computed(() => macroSplitValid(this.headerValue()));
  protected readonly createMacrosOk = computed(() => macroSplitValid(this.createValue()));
  protected readonly groups = computed(() => groupShopping(this.store.shopping()?.items ?? []));

  constructor() {
    // The header follows the plan the store holds (selected, saved or published).
    effect(() => {
      const plan = this.store.plan();
      untracked(() => {
        if (plan) {
          this.header.reset(planFormOf(plan));
        }
      });
    });
  }

  ngOnInit(): Promise<void> {
    return this.store.loadPlans(this.record().id);
  }

  protected selectPlan(id: string | null): void {
    if (id) {
      void this.store.select(id);
    }
  }

  protected statusColor(plan: NuMealPlan): string {
    return planStatusColor(plan.status);
  }

  protected sync(plan: NuMealPlan): 'never' | 'synced' | 'outdated' {
    return syncState(plan);
  }

  protected openCreate(): void {
    this.createError.set(null);
    this.createForm.reset(blankPlanForm(this.record()));
    this.createOpen.set(true);
  }

  protected async create(): Promise<void> {
    if (this.createForm.invalid || !this.createMacrosOk()) {
      return;
    }
    const outcome = await this.store.create(
      this.record().id,
      planPayloadOf(this.createForm.getRawValue() as NuPlanFormValue),
    );
    if (!outcome.ok) {
      this.createError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planSaved'));
      return;
    }
    this.createOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planSaved'));
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(
      this.record().id,
      planPayloadOf(this.header.getRawValue() as NuPlanFormValue),
    );
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planSaved'));
  }

  protected async archive(): Promise<void> {
    const outcome = await this.store.archive(this.record().id);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planArchived'));
    if (outcome.ok) {
      this.changed.emit();
    }
  }

  protected async openShopping(): Promise<void> {
    this.pantry.set(this.store.shopping()?.pantry_exclusions ?? []);
    this.shoppingOpen.set(true);
    const outcome = await this.store.loadShopping();
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async regenerate(): Promise<void> {
    const outcome = await this.store.regenerateShopping(this.pantry());
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected openPublish(): void {
    this.publishError.set(null);
    this.step.set(0);
    this.publishOpen.set(true);
  }

  /** Saves the header and the items with the hydration settings (`PUT`), then publishes the plan (`POST`). */
  protected async publish(): Promise<void> {
    const outcome = await this.store.publish(
      this.record().id,
      planPayloadOf(this.header.getRawValue() as NuPlanFormValue),
    );
    if (!outcome.ok) {
      this.publishError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planPublished'));
      return;
    }
    this.publishOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.planPublished'));
    this.changed.emit();
  }
}
