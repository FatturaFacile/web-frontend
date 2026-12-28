import { MachineSignalsResourceService } from '@core/api/machine-signals-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const SIGNAL_MAP_FIELDS = [
  req(rf.lookup('machine_id', 'machines')),
  rf.uuid('gateway_id'),
  req(rf.select('protocol', ['opcua', 'mqtt', 'modbus'])),
  req(rf.text('source_key', { maxLength: 255 })),
  req(rf.select('signal', ['state', 'piece_count', 'spindle_speed', 'energy_kwh', 'power_kw'])),
  rf.select('data_type', ['bool', 'int16', 'uint16', 'int32', 'uint32', 'float32']),
  rf.select('word_order', ['big', 'little']),
  rf.decimal('scale_factor'),
  rf.decimal('offset_value'),
  rf.text('value_path', { maxLength: 255 }),
  rf.json('state_map'),
  rf.text('unit', { maxLength: 12 }),
  rf.bool('is_active', { defaultValue: true }),
];

/** Mapping of the OPC UA, MQTT and Modbus signals of the shop floor to the production data of the machines. */
export const MACHINE_SIGNALS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.MACHINE_SIGNALS',
  api: MachineSignalsResourceService,
  tabs: [
    {
      id: 'signal-maps',
      titleKey: 'RES.P.machine_signal_maps',
      module: 'manufacturing',
      list: {
        path: '/manufacturing/machine-signal-maps',
        columns: [
          ...cols('machine_id'),
          tagCol('protocol'),
          ...cols('source_key'),
          tagCol('signal'),
          ...cols('data_type', 'unit'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_signal_map', '/manufacturing/machine-signal-maps', {
        fields: SIGNAL_MAP_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/manufacturing/machine-signal-maps/{id}', {
          fields: SIGNAL_MAP_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/manufacturing/machine-signal-maps/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
  ],
};
