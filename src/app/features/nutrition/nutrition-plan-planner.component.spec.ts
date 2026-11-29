import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { I18nService, NutritionApiService } from '@core';
import { NutritionPlanPlannerComponent } from './nutrition-plan-planner.component';
import { NutritionPlansStore } from './nutrition.stores';
import { foodOf, mealPlan, paged, planItem, translateSpy, wrap } from './nutrition.testing';
import { NU_DAYS, NuItemDraft } from './nutrition.util';

/** Protected members of the planner the specs drive (the template calls them on a click). */
interface Internals {
  openCell(day: number, slot: string): void;
  addFood(): void;
  addFree(): void;
  changeQuantity(item: NuItemDraft, grams: number | null): void;
  startSubstitution(item: NuItemDraft): void;
  calculateSubstitution(item: NuItemDraft): Promise<void>;
  saveSubstitution(item: NuItemDraft): void;
  copy(): void;
  foodId: WritableSignal<string | null>;
  grams: WritableSignal<number | null>;
  candidateId: WritableSignal<string | null>;
  freeText: WritableSignal<boolean>;
  freeName: WritableSignal<string>;
  freeKcal: WritableSignal<number | null>;
  copyFrom: WritableSignal<number>;
  copyTo: WritableSignal<number[]>;
}

const totals = {
  days: { '1': { totals: { kcal: 195 } } },
  weekly_total: { kcal: 195 },
  daily_average: { kcal: 195 },
  days_with_items: 1,
  macro_split: { proteins_pct: 18, carbs_pct: 66, fats_pct: 16 },
  daily_kcal_target: 1900,
  macros_target: null,
  average_kcal_vs_target_pct: 10.3,
};

describe('NutritionPlanPlannerComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<NutritionPlanPlannerComponent>;
  let store: InstanceType<typeof NutritionPlansStore>;

  const root = () => fixture.nativeElement as HTMLElement;
  const internals = () => fixture.componentInstance as unknown as Internals;
  const text = (selector: string) =>
    root().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  async function render(plan = mealPlan()): Promise<void> {
    api['listMealPlans'].mockReturnValue(paged([plan]));
    api['getMealPlan'].mockReturnValue(wrap(plan));
    await store.loadPlans('r-1');
    fixture = TestBed.createComponent(NutritionPlanPlannerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      listMealPlans: vi.fn(),
      getMealPlan: vi.fn(),
      getTotals: vi.fn().mockReturnValue(wrap(totals)),
      listFoods: vi
        .fn()
        .mockReturnValue(paged([foodOf('f-rice', 'Rice', 350), foodOf('f-tofu', 'Tofu', 76)])),
      previewSubstitution: vi.fn().mockReturnValue(
        wrap({
          basis: 'kcal',
          grams: 257.2,
          factor: 5.144,
          nutrients: { kcal: 195, proteins_g: 25.7, carbs_g: 154, fats_g: 5.1, fiber_g: 10.3 },
          food: { id: 'f-tofu', name: 'Tofu', category: 'grains_legumes' },
        }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [NutritionPlanPlannerComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        NutritionPlansStore,
        { provide: NutritionApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    store = TestBed.inject(NutritionPlansStore);
  });

  it('draws the seven days (Monday first) by the eight meal slots', async () => {
    await render();

    const headers = Array.from(root().querySelectorAll('table.planner thead th')).map((cell) =>
      cell.textContent?.trim(),
    );
    expect(headers).toEqual([
      'NUTRITION.PLAN.slot',
      ...NU_DAYS.map((day) => `NUTRITION.DAY.${day}`),
    ]);
    expect(root().querySelectorAll('table.planner tbody tr')).toHaveLength(8);
    expect(root().querySelectorAll('button.cell-button')).toHaveLength(56);
    expect(text('[data-test="cell-1-breakfast"]')).toContain('195 kcal');
    expect(text('[data-test="cell-2-breakfast"]')).not.toContain('kcal');
  });

  it('shows the energy of the day against the target and the daily average', async () => {
    await render();

    expect(text('[data-test="day-total-1"]')).toContain('195 kcal');
    expect(text('[data-test="day-total-1"]')).toContain('10 %');
    expect(text('[data-test="average-kcal"]')).toBe('195');
    expect(text('[data-test="weekly-kcal"]')).toBe('195');
    expect(text('[data-test="server-kcal"]')).toBe('195');
    expect(root().querySelector('[data-test="saved-tag"]')).not.toBeNull();
  });

  it('adds a reference food to a cell and updates the totals while the plan is edited', async () => {
    await render();

    internals().openCell(1, 'lunch');
    internals().foodId.set('f-rice');
    internals().grams.set(100);
    internals().addFood();
    fixture.detectChanges();

    expect(store.items()).toHaveLength(2);
    expect(store.dirty()).toBe(true);
    expect(text('[data-test="day-total-1"]')).toContain('545 kcal');
    expect(text('[data-test="average-kcal"]')).toBe('545');
    expect(text('[data-test="cell-1-lunch"]')).toContain('Rice');
    expect(root().querySelector('[data-test="unsaved-tag"]')).not.toBeNull();
  });

  it('adds a free text food with the nutrients typed by the practitioner', async () => {
    await render();

    internals().openCell(3, 'dinner');
    internals().freeText.set(true);
    internals().freeName.set('Homemade soup');
    internals().freeKcal.set(120);
    internals().grams.set(250);
    internals().addFree();
    fixture.detectChanges();

    const added = store.items().find((item) => item.food_name === 'Homemade soup');
    expect(added).toMatchObject({
      food_reference_id: null,
      day_of_week: 3,
      meal_slot: 'dinner',
      kcal: 120,
      quantity_grams: 250,
    });
    expect(text('[data-test="day-total-3"]')).toContain('120 kcal');
  });

  it('rescales the nutrients of an item when its quantity changes', async () => {
    await render();

    internals().changeQuantity(store.items()[0], 100);
    fixture.detectChanges();

    expect(store.items()[0].quantity_grams).toBe(100);
    expect(store.items()[0].kcal).toBe(390);
    expect(text('[data-test="day-total-1"]')).toContain('390 kcal');
  });

  it('calculates an isocaloric substitution and keeps it in the allowed substitutions of the item', async () => {
    await render();
    const item = store.items()[0];

    internals().openCell(1, 'breakfast');
    internals().startSubstitution(item);
    internals().candidateId.set('f-tofu');
    await internals().calculateSubstitution(item);

    expect(api['previewSubstitution']).toHaveBeenCalledWith({
      candidate_food_reference_id: 'f-tofu',
      basis: 'kcal',
      quantity_grams: 50,
      kcal: 195,
      proteins_g: 8.5,
      carbs_g: 33,
      fats_g: 3.5,
    });
    expect(store.substitution()?.grams).toBe(257.2);

    internals().saveSubstitution(item);

    expect(store.items()[0].allowed_substitutions).toEqual([
      {
        food_reference_id: 'f-tofu',
        food_name: 'Tofu',
        basis: 'kcal',
        grams: 257.2,
        factor: 5.144,
      },
    ]);
    expect(store.substitution()).toBeNull();
    expect(store.dirty()).toBe(true);
  });

  it('copies the items of a day onto other days', async () => {
    await render();

    internals().copyFrom.set(1);
    internals().copyTo.set([2, 5]);
    internals().copy();
    fixture.detectChanges();

    expect(store.items()).toHaveLength(3);
    expect(text('[data-test="day-total-2"]')).toContain('195 kcal');
    expect(text('[data-test="day-total-5"]')).toContain('195 kcal');
    expect(text('[data-test="day-total-3"]')).toContain('0 kcal');
    expect(internals().copyTo()).toEqual([]);
  });

  it('shows what the items of the plan hold with their substitutions', async () => {
    await render(
      mealPlan({
        items: [
          planItem({
            allowed_substitutions: [
              {
                food_reference_id: 'f-tofu',
                food_name: 'Tofu',
                basis: 'kcal',
                grams: 250,
                factor: 5,
              },
            ],
          }),
        ],
      }),
    );

    internals().openCell(1, 'breakfast');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const editor = document.body.querySelector('[data-test^="editor-item-"]');
    expect(editor?.textContent).toContain('Tofu');
    expect(editor?.textContent).toContain('250');
  });

  it('does not let an archived plan be edited', async () => {
    await render(mealPlan({ status: 'archived' }));

    const buttons = Array.from(root().querySelectorAll<HTMLButtonElement>('button.cell-button'));
    expect(buttons.every((button) => button.disabled)).toBe(true);
    expect(root().querySelector<HTMLButtonElement>('[data-test="copy-day"]')?.disabled).toBe(true);
  });

  it('confirms the totals with the API on demand', async () => {
    await render();
    api['getTotals'].mockClear();

    root().querySelector<HTMLButtonElement>('[data-test="refresh-totals"]')?.click();

    expect(api['getTotals']).toHaveBeenCalledWith('mp-1');
  });
});
