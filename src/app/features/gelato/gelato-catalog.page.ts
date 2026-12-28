import { GelatoCatalogResourceService } from '@core/api/gelato-catalog-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'artisanal_gelato';
const LOCALES = ['it', 'de', 'fr', 'en'] as const;
const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `{ it, de, fr, en }`, every name filled and at most 160 characters. */
const isLocalizedName = (value: unknown): boolean =>
  isRecord(value) &&
  LOCALES.every((locale) => {
    const name = value[locale];
    return typeof name === 'string' && name.trim() !== '' && name.length <= 160;
  });

/** `{ melt, cool, work }`: the three temperatures of the tempering curve, 0-80 degrees. */
const isTemperingCurve = (value: unknown): boolean =>
  isRecord(value) &&
  ['melt', 'cool', 'work'].every((step) => {
    const degrees = value[step];
    return typeof degrees === 'number' && degrees >= 0 && degrees <= 80;
  });

const percent = (key: string) => rf.decimal(key, { min: 0, max: 100 });

/** The update replaces the whole ingredient: every field of the row is sent again. */
const INGREDIENT_FIELDS = [
  req(rf.text('code', { maxLength: 48 })),
  req(rf.json('name', { labelKey: 'RES.F.name_translations', jsonCheck: isLocalizedName })),
  req(rf.text('category', { maxLength: 24 })),
  rf.decimal('pod', { min: 0, max: 1000 }),
  rf.decimal('pac', { min: 0, max: 1000 }),
  percent('milk_fat_percent'),
  percent('other_fat_percent'),
  percent('slng_percent'),
  percent('total_solids_percent'),
  percent('water_percent'),
  percent('sugar_percent'),
  rf.select('solute_class', ['none', 'sucrose', 'glucose', 'invert', 'sorbitol']),
  percent('fiber_percent'),
  percent('protein_percent'),
  percent('brix'),
  percent('cocoa_butter_percent'),
  percent('cocoa_mass_percent'),
  rf.decimal('kcal_per_100g', { min: 0, max: 1000 }),
  rf.decimal('cost_per_kg', { min: 0, max: 100000 }),
  rf.multiselect('allergens', ALLERGENS),
  rf.bool('is_vegan'),
  rf.bool('is_defrosted'),
  rf.bool('is_active', { defaultValue: true }),
  rf.lookup('stock_item_id', 'stockItems'),
  rf.decimal('stock_unit_grams', { positive: true }),
];

/** Master data of the gelato laboratory: ingredients, recipes, traceability of the lots, scale readings and reference values. */
export const GELATO_CATALOG_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.GELATO_CATALOG',
  api: GelatoCatalogResourceService,
  tabs: [
    {
      id: 'ingredients',
      titleKey: 'RES.P.gelato_ingredients',
      module: MODULE,
      list: {
        path: '/gelato/ingredients',
        columns: [
          ...cols('code', 'category'),
          col('pod', 'decimal'),
          col('pac', 'decimal'),
          col('total_solids_percent', 'decimal'),
          col('cost_per_kg', 'decimal'),
          col('is_vegan', 'bool'),
        ],
        filters: [
          rf.text('q', { labelKey: 'RES.F.search' }),
          rf.text('category', { maxLength: 24 }),
        ],
      },
      create: act('POST', 'RES.A.new_gelato_ingredient', '/gelato/ingredients', {
        fields: INGREDIENT_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/gelato/ingredients/{id}', {
          fields: INGREDIENT_FIELDS,
          prefill: true,
          // The shared ingredients of the catalogue belong to no company and are read-only.
          visible: (row) => !!row['tenant_id'],
        }),
      ],
    },
    {
      id: 'recipes',
      titleKey: 'RES.P.gelato_recipes',
      module: MODULE,
      detailPath: '/gelato/recipes/{id}',
      list: {
        path: '/gelato/recipes',
        columns: [
          ...cols('code', 'category'),
          tagCol('kind'),
          col('batch_weight_grams', 'decimal'),
          col('overrun_percent', 'decimal'),
          col('food_cost_per_kg', 'decimal'),
        ],
        filters: [
          rf.select('kind', [
            'base_mix',
            'flavor',
            'sorbet',
            'semifreddo',
            'ganache',
            'paste',
            'variegato',
          ]),
        ],
      },
      rowActions: [
        act('POST', 'RES.A.clone_recipe', '/gelato/recipes/{id}/clone', {
          fields: [rf.text('code', { maxLength: 48 })],
        }),
        act('PUT', 'RES.A.save_ganache_spec', '/gelato/recipes/{id}/ganache-spec', {
          fields: [
            rf.select('chocolate_type', ['dark', 'milk', 'white']),
            percent('cocoa_butter_percent'),
            percent('cocoa_mass_percent'),
            rf.json('tempering', { jsonCheck: isTemperingCurve }),
          ],
          showResult: true,
        }),
      ],
    },
    {
      id: 'lots',
      titleKey: 'RES.P.gelato_lots',
      module: MODULE,
      list: {
        path: '/gelato/lots',
        columns: [
          ...cols('lot_code'),
          tagCol('kind'),
          tagCol('status'),
          col('mix_weight_grams', 'decimal'),
          col('started_at', 'datetime'),
          col('completed_at', 'datetime'),
        ],
        filters: [rf.select('kind', ['base', 'flavor'])],
      },
      rowActions: [
        act('GET', 'RES.A.view_genealogy', '/gelato/lots/{id}/genealogy', { showResult: true }),
      ],
      toolbar: [
        // Without grams the weight is read from the connected scale.
        act('POST', 'RES.A.record_scale_reading', '/gelato/scale-readings', {
          fields: [
            rf.decimal('grams', { positive: true, max: 1000000 }),
            rf.uuid('lot_id'),
            rf.uuid('ingredient_id'),
            rf.text('device', { maxLength: 64 }),
          ],
          showResult: true,
        }),
      ],
    },
    {
      id: 'reference',
      titleKey: 'RES.P.gelato_reference',
      module: MODULE,
      list: { path: '/gelato/reference', columns: [], report: true },
    },
  ],
};
