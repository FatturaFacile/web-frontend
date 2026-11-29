import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { NuMealPlan, NuMealPlanItem, NuPackage, NuRecord } from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

export const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 25, total: data.length, last_page: 1 },
  });

export function carePackage(changes: Partial<NuPackage> = {}): NuPackage {
  return {
    id: 'p-1',
    nutrition_record_id: 'r-1',
    name: 'Start package',
    follow_up_visits_included: 3,
    total_visits_count: 4,
    used_visits_count: 1,
    remaining_visits_count: 3,
    total_price: 320,
    currency: 'EUR',
    validity_expires_at: null,
    follow_up_interval_days: 30,
    next_recommended_visit_date: '2028-04-01',
    reminder_channel: 'email',
    reminder_days_before: 2,
    last_reminder_sent_at: null,
    status: 'active',
    created_at: null,
    ...changes,
  };
}

export function patientRecord(changes: Partial<NuRecord> = {}): NuRecord {
  return {
    id: 'r-1',
    record_code: 'NP-0001',
    customer_id: 'c-1',
    patient_user_id: null,
    patient_name: 'Giulia Verdi',
    biological_sex: 'female',
    birth_date: '1990-04-02',
    age: 36,
    height_cm: 168,
    activity_level_pal: 1.55,
    clinical_notes: null,
    allergies_intolerances: ['nuts'],
    pathological_conditions: [],
    physiological_state: 'standard',
    target_weight_kg: 62,
    target_kcal: 1900,
    macro_split_target: { proteins_pct: 20, carbs_pct: 50, fats_pct: 30 },
    practitioner_category: 'biologist_nutritionist',
    professional_register_number: null,
    informed_consent_at: '2028-02-01T12:00:00+00:00',
    privacy_policy_version: 'v2',
    sistema_ts_opt_out: false,
    status: 'active',
    created_at: null,
    active_package: carePackage(),
    latest_measurement: null,
    ...changes,
  };
}

export function planItem(changes: Partial<NuMealPlanItem> = {}): NuMealPlanItem {
  return {
    id: 'i-1',
    meal_plan_id: 'mp-1',
    food_reference_id: 'f-oats',
    day_of_week: 1,
    meal_slot: 'breakfast',
    food_name: 'Rolled oats',
    food_category: 'grains_legumes',
    quantity_grams: 50,
    kcal: 195,
    proteins_g: 8.5,
    carbs_g: 33,
    fats_g: 3.5,
    fiber_g: 5.3,
    preparation_notes: null,
    allowed_substitutions: [],
    sort_order: 0,
    ...changes,
  };
}

export function mealPlan(changes: Partial<NuMealPlan> = {}): NuMealPlan {
  return {
    id: 'mp-1',
    nutrition_record_id: 'r-1',
    title: 'Week 1',
    start_date: '2028-03-06',
    end_date: null,
    daily_kcal_target: 1900,
    macros_target: { proteins_pct: 20, carbs_pct: 50, fats_pct: 30 },
    hydration_target_ml: 2000,
    daily_water_reminder_interval_min: 120,
    published_to_app_at: null,
    app_sync_version: 0,
    status: 'draft',
    out_of_sync: false,
    created_at: null,
    items: [planItem()],
    shopping_list: null,
    ...changes,
  };
}

export const foodOf = (id: string, name: string, kcal: number) => ({
  id,
  name,
  label: name,
  category: 'grains_legumes' as const,
  kcal_per_100g: kcal,
  proteins_per_100g: 10,
  carbs_per_100g: 60,
  fats_per_100g: 2,
  fiber_per_100g: 4,
  unit_grams: null,
});

export const CATALOGS = {
  practitioner_categories: ['biologist_nutritionist', 'dietitian', 'medical_dietologist'],
  biological_sexes: ['male', 'female'],
  physiological_states: ['standard'],
  record_statuses: ['active'],
  meal_slots: ['breakfast', 'lunch', 'dinner'],
  adherence_statuses: ['followed', 'substituted', 'off_plan', 'skipped'],
  jurisdictions: ['IT', 'CH'],
  pal_levels: { sedentary: 1.2, moderate: 1.55 },
  cantons: ['TI', 'GE'],
  tariff_590: [{ code: '590.10', units: 12, description: 'Initial consultation' }],
  fiscal: {
    social_security: {
      biologist_nutritionist: { fund: 'ENPAB', rate: 4 },
      dietitian: { fund: null, rate: 0 },
    },
    vat_rate: 22,
    stamp_duty: { threshold: 77.47, amount: 2 },
    healthcare_vat_nature: 'N4',
    default_tax_point_value: 1,
  },
};
