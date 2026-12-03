/**
 * Industrial IoT connector, CNC/PLC telemetry, OEE, Andon board and Industry 4.0 / Transition 5.0 compliance (Mod 163), served under `/api/v1/iot`.
 * Decimals travel as strings, datetimes as ISO-8601.
 */

export const IOT_PROTOCOLS = ['OPC_UA', 'MQTT_SPARKPLUG_B', 'MODBUS_TCP', 'MTCONNECT'] as const;
export type IotProtocol = (typeof IOT_PROTOCOLS)[number];

export const IOT_MACHINE_STATUSES = [
  'RUNNING_PRODUCTION',
  'SETUP',
  'IDLE_STARVED',
  'UNPLANNED_BREAKDOWN',
  'PLANNED_MAINTENANCE',
] as const;
export type IotMachineStatus = (typeof IOT_MACHINE_STATUSES)[number];

export const IOT_DISPLAY_STATUSES = [...IOT_MACHINE_STATUSES, 'OFFLINE'] as const;
export type IotDisplayStatus = (typeof IOT_DISPLAY_STATUSES)[number];

export const IOT_STOP_CATEGORIES = [
  'UNPLANNED_BREAKDOWN',
  'IDLE_STARVED',
  'SETUP',
  'PLANNED_MAINTENANCE',
] as const;
export type IotStopCategory = (typeof IOT_STOP_CATEGORIES)[number];

export const IOT_DISPATCH_STATUSES = ['QUEUED', 'ACKNOWLEDGED', 'FAILED'] as const;
export type IotDispatchStatus = (typeof IOT_DISPATCH_STATUSES)[number];

export const IOT_HEARTBEAT_STATUSES = ['ONLINE', 'OFFLINE', 'DEGRADED'] as const;
export type IotHeartbeatStatus = (typeof IOT_HEARTBEAT_STATUSES)[number];

export const IOT_REASON_CODES = [
  'MATERIAL_SHORTAGE',
  'TOOL_CHANGE',
  'OPERATOR_ABSENT',
  'MECHANICAL_FAILURE',
  'ELECTRICAL_FAILURE',
  'QUALITY_ISSUE',
  'NO_ORDER',
  'CLEANING',
  'OTHER',
] as const;
export type IotReasonCode = (typeof IOT_REASON_CODES)[number];

export const IOT_NODE_MAPPING_KEYS = [
  'machine_state_node',
  'good_parts_counter_node',
  'scrap_counter_node',
  'part_program_recipe_node',
  'target_quantity_node',
  'work_order_number_node',
  'active_power_kw_node',
  'cumulative_energy_kwh_node',
  'alarm_code_node',
] as const;
export type IotNodeMappingKey = (typeof IOT_NODE_MAPPING_KEYS)[number];

export const IOT_EXPORT_FORMATS = ['json', 'csv', 'pdf'] as const;
export type IotExportFormat = (typeof IOT_EXPORT_FORMATS)[number];

export type IotComplianceProfile = 'IT' | 'CH';

/** Error codes the API reports (`iot.error.<code>`). */
export const IOT_ERROR_CODES = [
  'generic',
  'gateway_not_found',
  'stop_event_not_found',
  'work_order_not_found',
  'gateway_inactive',
  'invalid_node_mapping',
  'dispatch_failed',
  'duplicate_code',
  'validation_failed',
] as const;

/** Issue codes of a connection test (`iot.issue.<code>`). */
export const IOT_CONNECTION_ISSUES = [
  'endpoint_missing',
  'endpoint_invalid',
  'unreachable',
  'timeout',
  'auth_failed',
  'no_mappings',
  'gateway_inactive',
] as const;

export interface IotEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface IotPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface IotPage<T> extends IotEnvelope<T[], IotPageMeta> {
  meta: IotPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `iot.error.<code>`. */
export interface IotProblem {
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export interface IotDictionary {
  protocol_types: IotProtocol[];
  machine_statuses: IotMachineStatus[];
  display_statuses: IotDisplayStatus[];
  stop_categories: IotStopCategory[];
  dispatch_statuses: IotDispatchStatus[];
  heartbeat_statuses: IotHeartbeatStatus[];
  reason_codes: IotReasonCode[];
  node_mapping_keys: IotNodeMappingKey[];
  export_formats: IotExportFormat[];
  tenant_country: string;
  compliance_profile: IotComplianceProfile;
}

export interface IotLookups {
  work_centers: { id: string; code: string; name: string }[];
  work_orders: { id: string; order_number: string; status: string }[];
  phases: { id: string; production_order_id: string; sequence: number; name: string }[];
  shifts: { id: string; name: string }[];
}

// --- Gateways ---

export type IotNodeMappings = Record<IotNodeMappingKey, string | null>;

export interface IotGateway {
  id: string;
  work_center_id: string | null;
  work_center: { id: string; code: string; name: string } | null;
  asset_id: string | null;
  name: string;
  code: string;
  protocol_type: IotProtocol;
  endpoint_url_or_topic: string;
  node_mappings: Partial<IotNodeMappings>;
  has_auth_config: boolean;
  micro_stop_threshold_seconds: number;
  nominal_cycle_time_seconds: string;
  kwh_unit_cost_rate: string;
  heartbeat_status: IotHeartbeatStatus;
  last_heartbeat_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface IotGatewayPayload {
  work_center_id: string | null;
  asset_id?: string | null;
  name: string;
  code: string;
  protocol_type: IotProtocol;
  endpoint_url_or_topic: string;
  node_mappings: Partial<IotNodeMappings>;
  auth_config?: Record<string, string> | null;
  micro_stop_threshold_seconds: number;
  nominal_cycle_time_seconds: number;
  kwh_unit_cost_rate: number;
  is_active: boolean;
}

export interface IotGatewayFilters {
  search?: string;
  protocol_type?: string;
  page?: number;
  per_page?: number;
}

export interface IotConnectionTest {
  reachable: boolean;
  latency_ms: number | null;
  protocol_type: IotProtocol;
  issues: string[];
}

export interface IotMappingValidation {
  valid: boolean;
  errors: Record<string, string[]>;
}

export interface IotUplinkLog {
  id: string;
  recorded_at: string;
  machine_status: IotMachineStatus;
  good_parts_delta: number;
  scrap_parts_delta: number;
  instant_power_kw: string | null;
  energy_delta_kwh: string | null;
  alarm_code: string | null;
}

export interface IotDispatch {
  id: string;
  gateway_id: string;
  work_order_id: string;
  work_order_phase_id: string | null;
  dispatched_by_user_id: string | null;
  part_program_code: string;
  recipe_parameters: Record<string, string | number> | null;
  target_quantity: string;
  protocol_used: IotProtocol;
  dispatch_status: IotDispatchStatus;
  machine_ack_payload: Record<string, unknown> | null;
  dispatched_at: string;
  acknowledged_at: string | null;
}

export interface IotGatewayLogs {
  downlinks: IotDispatch[];
  uplinks: IotUplinkLog[];
}

export interface IotDispatchPayload {
  work_order_id: string;
  work_order_phase_id?: string | null;
  part_program_code: string;
  target_quantity: number;
  recipe_parameters: Record<string, string>;
}

// --- Stop events ---

export interface IotStopEvent {
  id: string;
  gateway_id: string;
  gateway_name: string;
  work_center_id: string | null;
  work_order_id: string | null;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  is_micro_stop: boolean;
  stop_category: IotStopCategory;
  operator_reason_code: IotReasonCode | null;
  operator_notes: string | null;
  requires_operator_reason: boolean;
}

export interface IotStopFilters {
  open?: number;
  requires_reason?: number;
  gateway_id?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

// --- Andon board ---

export interface IotOee {
  total: number;
  availability: number;
  performance: number;
  quality: number;
}

export interface IotBoardMachine {
  gateway_id: string;
  gateway_code: string;
  gateway_name: string;
  work_center_id: string | null;
  work_center_name: string | null;
  protocol_type: IotProtocol;
  heartbeat_status: IotHeartbeatStatus;
  last_heartbeat_at: string | null;
  display_status: IotDisplayStatus;
  work_order: { id: string; order_number: string } | null;
  part_program_code: string | null;
  target_quantity: string | null;
  good_parts: number;
  scrap_parts: number;
  instant_power_kw: string | null;
  kwh_per_unit: string | null;
  alarm_code: string | null;
  oee: IotOee;
  open_stop: {
    id: string;
    started_at: string;
    duration_seconds: number;
    stop_category: IotStopCategory;
    is_micro_stop: boolean;
    requires_operator_reason: boolean;
  } | null;
}

export type IotBoardSummary = Record<IotDisplayStatus, number> & {
  total: number;
  awaiting_reason: number;
};

export interface IotBoard {
  generated_at: string;
  summary: IotBoardSummary;
  machines: IotBoardMachine[];
}

// --- Analytics ---

export interface IotAnalyticsFilters {
  from?: string;
  to?: string;
  work_center_id?: string;
  shift_id?: string;
  work_order_id?: string;
}

export interface IotParetoItem {
  category: string;
  seconds: number;
  count: number;
  pct: number;
  cumulative_pct: number;
}

export interface IotPareto {
  total_seconds: number;
  items: IotParetoItem[];
  micro_stop: { count: number; seconds: number };
  prolonged: { count: number; seconds: number };
}

export interface IotEnergy {
  period: { from: string | null; to: string | null };
  totals: {
    kwh: string;
    energy_cost: string;
    good_parts: number;
    kwh_per_unit: string;
    avg_kw: string;
    peak_kw: string;
  };
  work_orders: {
    work_order_id: string;
    order_number: string;
    kwh: string;
    energy_cost: string;
    good_parts: number;
    kwh_per_unit: string;
  }[];
  load_trend: { recorded_at: string; kw: string }[];
  baseline: {
    ex_ante_kwh_per_unit: string | null;
    ex_post_kwh_per_unit: string | null;
    reduction_pct: string | null;
  };
}

export interface IotComplianceReport {
  profile: IotComplianceProfile;
  country: string;
  period: { from: string | null; to: string | null };
  generated_at: string;
  summary: Record<string, string | number | boolean | null>;
  sections: Record<string, unknown>;
}
