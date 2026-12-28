import { ResourcePageQuery } from './resource.model';

/** DTOs of the `GELATO_CATALOG_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface IngredientsQuery extends ResourcePageQuery {
  q?: string;
  category?: string;
}

export interface GelatoIngredient {
  id?: string;
  tenant_id?: string | null;
  code?: string;
  name?: Record<string, string>;
  category?: string;
  pod?: number;
  pac?: number;
  milk_fat_percent?: number;
  other_fat_percent?: number;
  slng_percent?: number;
  total_solids_percent?: number;
  water_percent?: number;
  sugar_percent?: number;
  solute_class?: string;
  fiber_percent?: number;
  protein_percent?: number;
  kcal_per_100g?: number;
  cost_per_kg?: number;
  brix?: number | null;
  cocoa_butter_percent?: number | null;
  cocoa_mass_percent?: number | null;
  allergens?: string[];
  is_vegan?: boolean;
  is_defrosted?: boolean;
  is_active?: boolean;
  stock_item_id?: string | null;
  stock_unit_grams?: number;
}

export interface CreateIngredientRequest {
  code: string;
  name: unknown;
  category: string;
  pod?: number | string;
  pac?: number | string;
  milk_fat_percent?: number | string;
  other_fat_percent?: number | string;
  slng_percent?: number | string;
  total_solids_percent?: number | string;
  water_percent?: number | string;
  sugar_percent?: number | string;
  solute_class?: 'none' | 'sucrose' | 'glucose' | 'invert' | 'sorbitol';
  fiber_percent?: number | string;
  protein_percent?: number | string;
  brix?: number | string;
  cocoa_butter_percent?: number | string;
  cocoa_mass_percent?: number | string;
  kcal_per_100g?: number | string;
  cost_per_kg?: number | string;
  allergens?: (
    | 'gluten'
    | 'crustaceans'
    | 'eggs'
    | 'fish'
    | 'peanuts'
    | 'soy'
    | 'milk'
    | 'nuts'
    | 'celery'
    | 'mustard'
    | 'sesame'
    | 'sulphites'
    | 'lupin'
    | 'molluscs'
  )[];
  is_vegan?: boolean;
  is_defrosted?: boolean;
  is_active?: boolean;
  stock_item_id?: string;
  stock_unit_grams?: number | string;
}

export interface RecipesQuery extends ResourcePageQuery {
  kind?: 'base_mix' | 'flavor' | 'sorbet' | 'semifreddo' | 'ganache' | 'paste' | 'variegato';
}

export interface GelatoRecipe {
  id?: string;
  code?: string;
  name?: Record<string, string>;
  category?: string;
  kind?: string;
  batch_weight_grams?: number;
  serving_portion_grams?: number;
  tub_weight_grams?: number;
  is_defrosted?: boolean;
  calculated_pod_percent?: number;
  calculated_pac_index?: number;
  milk_fat_percent?: number;
  other_fat_percent?: number;
  slng_percent?: number;
  slng_max_safe_threshold?: number;
  total_solids_percent?: number;
  ideal_serving_temp_celsius?: number;
  overrun_percent?: number;
  food_cost_per_kg?: number;
  metrics?: unknown | null;
  allergens?: string[] | null;
  dietary?: unknown | null;
  lines?: GelatoRecipeLine[] | null;
}

export interface GelatoRecipeLine {
  ingredient_id?: string | null;
  sub_recipe_id?: string | null;
  grams?: number;
  position?: number;
}

export interface CloneRecipeRequest {
  code?: string;
}

export interface UpdateRecipeGanacheSpecRequest {
  chocolate_type?: 'dark' | 'milk' | 'white';
  cocoa_butter_percent?: number | string;
  cocoa_mass_percent?: number | string;
  tempering?: unknown;
}

export interface GelatoSaveGanacheSpecResult {
  spec?: GelatoGanacheSpec;
  calculation?: GanacheCalculation;
  tempering?: GelatoTemperingValidation | null;
}

export interface GelatoGanacheSpec {
  id?: string;
  recipe_id?: string;
  chocolate_type?: string;
  cocoa_butter_percent?: number;
  cocoa_mass_percent?: number;
  water_percent?: number;
  water_activity?: number;
  shelf_life_days?: number;
  risk_band?: string;
  tempering_curve?: unknown | null;
}

export interface GanacheCalculation {
  water_percent: number;
  water_activity: number;
  shelf_life_days: number;
  risk_band: string;
  solute_grams: Record<string, number>;
}

export interface GelatoTemperingValidation {
  valid?: boolean;
  stages?: Record<string, GelatoTemperingStageValidation>;
}

export interface GelatoTemperingStageValidation {
  value?: number;
  min?: number;
  max?: number;
  ok?: boolean;
}

export interface LotsQuery extends ResourcePageQuery {
  kind?: 'base' | 'flavor';
}

export interface GelatoLot {
  id?: string;
  lot_code?: string;
  kind?: string;
  method?: string;
  recipe_id?: string | null;
  parent_lot_id?: string | null;
  status?: string;
  operator_id?: string | null;
  equipment?: string | null;
  mix_weight_grams?: number;
  mix_volume_liters?: number;
  gelato_volume_liters?: number | null;
  overrun_percent?: number | null;
  yield_grams?: number | null;
  yield_tubs?: number | null;
  aged_since?: string | null;
  aging_minutes?: number | null;
  haccp_readings?: GelatoHaccpReading[] | null;
  haccp_passed?: boolean | null;
  haccp_findings?: string[] | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface GelatoHaccpReading {
  at: string;
  temperature_celsius: number;
  phase: string | null;
}

export interface GelatoLotGenealogy {
  lot: GelatoLotGenealogyNode;
  ancestors: GelatoLotGenealogyNode[];
  descendants: GelatoLotGenealogyNode[];
}

export interface GelatoLotGenealogyNode {
  id?: string;
  lot_code?: string;
  kind?: string;
  status?: string;
  recipe_id?: string | null;
  yield_grams?: number | null;
  consumptions?: GelatoLotConsumption[];
  descendants?: GelatoLotGenealogyNode[] | null;
}

export interface GelatoLotConsumption {
  ingredient_id: string | null;
  source_lot_id: string | null;
  raw_lot_code: string | null;
  grams: number;
}

export interface CreateScaleReadingRequest {
  grams?: number | string;
  lot_id?: string;
  ingredient_id?: string;
  device?: string;
}

export interface GelatoScaleReading {
  id?: string;
  lot_id?: string | null;
  ingredient_id?: string | null;
  grams?: number;
  source?: string;
  device?: string | null;
  read_at?: string;
}

export interface GelatoReference {
  categories?: GelatoReferenceCategory[];
  allergens?: Record<string, Record<string, string>>;
  tempering_curves?: Record<string, Record<string, number[]>>;
  curve_temperatures?: number[];
}

export interface GelatoReferenceCategory {
  code?: string;
  bands?: Record<string, number[]>;
  frozen?: boolean;
}
