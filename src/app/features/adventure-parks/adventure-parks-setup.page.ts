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

/** Setup of the park: entry slots with their wristband colour and the educational workshops offered to schools. */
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
  ],
};
