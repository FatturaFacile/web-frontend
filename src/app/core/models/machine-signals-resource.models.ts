/** DTOs of the `MACHINE_SIGNALS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SignalMap {
  id: string;
  machine_id: string;
  gateway_id: string | null;
  protocol: string;
  source_key: string;
  signal: string;
  data_type: string | null;
  word_order: string;
  scale_factor: number;
  offset_value: number;
  value_path: string | null;
  state_map: Record<string, string> | null;
  unit: string | null;
  is_active: boolean;
}

export interface CreateMachineSignalMapRequest {
  machine_id: string;
  gateway_id?: string;
  protocol: 'opcua' | 'mqtt' | 'modbus';
  source_key: string;
  signal: 'state' | 'piece_count' | 'spindle_speed' | 'energy_kwh' | 'power_kw';
  data_type?: 'bool' | 'int16' | 'uint16' | 'int32' | 'uint32' | 'float32';
  word_order?: 'big' | 'little';
  scale_factor?: number | string;
  offset_value?: number | string;
  value_path?: string;
  state_map?: unknown;
  unit?: string;
  is_active?: boolean;
}
