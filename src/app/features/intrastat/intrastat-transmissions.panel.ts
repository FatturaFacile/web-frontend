import { act, col, cols, req, ResourcePanelConfig, rf, tagCol } from '@shared';

/** Transmission attempts of a declaration (`{id}` is the declaration). */
export const TRANSMISSIONS_PANEL: ResourcePanelConfig = {
  id: 'transmissions',
  titleKey: 'RES.P.intrastat_transmissions',
  module: 'intrastat',
  list: {
    path: '/intrastat/declarations/{id}/transmissions',
    columns: [
      col('attempted_at', 'datetime'),
      ...cols('channel', 'file_name'),
      tagCol('status'),
      ...cols('protocol_number', 'detail'),
    ],
  },
};

/** The same list with the transmission itself, which the API accepts for validated declarations only. */
export const TRANSMIT_PANEL: ResourcePanelConfig = {
  ...TRANSMISSIONS_PANEL,
  create: act('POST', 'RES.A.transmit_declaration', '/intrastat/declarations/{id}/transmit', {
    fields: [
      req(rf.select('file_channel', ['entratel', 'customs'])),
      rf.select('transmission_channel', ['sandbox', 'adm']),
      req(rf.text('customs_section_code', { maxLength: 6 })),
      rf.text('user_code', {
        maxLength: 4,
        requiredIf: { field: 'file_channel', value: 'customs' },
      }),
      rf.integer('site_progressive', {
        min: 1,
        max: 999,
        requiredIf: { field: 'file_channel', value: 'customs' },
      }),
      rf.text('sender_code', { maxLength: 16 }),
      rf.date('transmission_date'),
      rf.text('sequence', { maxLength: 2 }),
    ],
  }),
};
