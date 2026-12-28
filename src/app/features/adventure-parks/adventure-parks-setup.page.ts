import { AdventureParksSetupResourceService } from '@core/api/adventure-parks-setup-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

/** Module of the setup writes: the operators of the desk may read the slots but not change them. */
const MODULE = 'adventure_parks_manage';

const WRISTBAND_COLORS = [
  'RED',
  'BLUE',
  'GREEN',
  'YELLOW',
  'ORANGE',
  'PURPLE',
  'PINK',
  'WHITE',
] as const;

const PPE_CATEGORIES = [
  'HARNESS',
  'LANYARD_LONGE',
  'CARABINER',
  'PULLEY',
  'ENERGY_ABSORBER',
  'HELMET',
  'COURSE_CABLE',
] as const;
const PPE_SIZES = ['BABY', 'JUNIOR', 'ADULT', 'XL', 'UNIVERSAL'] as const;
const PPE_STATUSES = [
  'AVAILABLE',
  'IN_USE',
  'MAINTENANCE_REQUIRED',
  'EXPIRED_BLOCKED',
  'DECOMMISSIONED',
] as const;

const PPE_FIELDS = [
  req(rf.text('serial_code', { maxLength: 60 })),
  req(rf.select('category', PPE_CATEGORIES)),
  rf.select('size', PPE_SIZES),
  rf.integer('min_height_cm', { min: 30, max: 260 }),
  rf.integer('max_height_cm', { min: 30, max: 260, atLeastField: 'min_height_cm' }),
  rf.integer('min_weight_kg', { min: 1, max: 320 }),
  rf.integer('max_weight_kg', { min: 1, max: 320, atLeastField: 'min_weight_kg' }),
  rf.text('brand', { maxLength: 100 }),
  rf.text('model', { maxLength: 100 }),
  rf.text('batch_number', { maxLength: 60 }),
  rf.date('purchase_date'),
  rf.date('first_use_date'),
  req(rf.date('manufacturer_max_lifespan_date')),
  rf.integer('rental_cycle_count', { min: 0 }),
  rf.decimal('cumulative_usage_hours', { min: 0, max: 99999999.99 }),
  rf.date('last_inspection_date'),
  rf.date('next_inspection_due_date'),
  rf.select('status', PPE_STATUSES),
  rf.textarea('notes', { maxLength: 2000 }),
];

const SLOT_FIELDS = [
  req(rf.time('start_time')),
  req(rf.time('end_time')),
  req(rf.select('wristband_color', WRISTBAND_COLORS)),
  rf.tags('weekdays', { labelKey: 'RES.F.iso_weekdays' }),
  rf.bool('is_active', { defaultValue: true }),
];

const WORKSHOP_EDIT_FIELDS = [
  req(rf.integer('duration_minutes', { min: 1 })),
  req(rf.integer('max_participants', { min: 1 })),
  req(rf.decimal('price_per_student', { min: 0 })),
  req(rf.json('name_translations')),
  rf.json('description_translations'),
  rf.bool('is_active', { defaultValue: true }),
];

/** Setup of the park: entry slots with their wristband colour, educational workshops for schools and the PPE master data. */
export const ADVENTURE_PARKS_SETUP_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.ADVENTURE_PARKS_SETUP',
  api: AdventureParksSetupResourceService,
  tabs: [
    {
      id: 'slots',
      titleKey: 'RES.P.park_slots',
      module: MODULE,
      list: {
        path: '/adventure-parks/slots',
        columns: [
          ...cols('start_time', 'end_time', 'duration_minutes'),
          tagCol('wristband_color'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_park_slot', '/adventure-parks/slots', { fields: SLOT_FIELDS }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/adventure-parks/slots/{id}', {
          fields: SLOT_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/adventure-parks/slots/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'workshops',
      titleKey: 'RES.P.park_workshops',
      module: MODULE,
      list: {
        path: '/adventure-parks/workshops',
        columns: [
          ...cols('code', 'name', 'duration_minutes', 'max_participants'),
          col('price_per_student', 'decimal'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_park_workshop', '/adventure-parks/workshops', {
        fields: [req(rf.text('code', { maxLength: 40 })), ...WORKSHOP_EDIT_FIELDS],
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/adventure-parks/workshops/{id}', {
          fields: WORKSHOP_EDIT_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/adventure-parks/workshops/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'ppe',
      titleKey: 'RES.P.park_ppe',
      module: MODULE,
      list: {
        path: '/adventure-parks/ppe',
        columns: [
          ...cols('serial_code'),
          tagCol('category'),
          tagCol('size'),
          ...cols('brand', 'model'),
          col('next_inspection_due_date', 'date'),
          col('manufacturer_max_lifespan_date', 'date'),
          tagCol('status'),
        ],
        filters: [
          rf.text('search'),
          rf.select('category', PPE_CATEGORIES),
          rf.select('size', PPE_SIZES),
          rf.select('status', PPE_STATUSES),
        ],
      },
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/adventure-parks/ppe/{id}', {
          fields: PPE_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/adventure-parks/ppe/{id}', {
          confirm: true,
          danger: true,
          visible: (row) => row['status'] !== 'IN_USE',
        }),
      ],
    },
  ],
};
