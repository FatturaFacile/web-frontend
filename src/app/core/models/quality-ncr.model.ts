/** Non-conformity workspace (issue #201): NCR record, evidence, root cause analyses (5 Whys, Ishikawa, 8D) and CAPA verification. Mirrors the Quality module API resources. */

export type NcrSource = 'supplier' | 'customer_complaint' | 'internal' | 'audit' | 'manufacturing';
export type NcrSeverity = 'minor' | 'major' | 'critical';
export type NcrPriority = 'low' | 'medium' | 'high' | 'urgent';
export type NcrStatus =
  | 'open'
  | 'investigating'
  | 'containment'
  | 'rca_in_progress'
  | 'capa_in_progress'
  | 'verification'
  | 'closed'
  | 'cancelled';
export type NcrContainmentType =
  'quarantine' | 'rework' | 'scrap' | 'sort' | 'return_to_vendor' | 'use_as_is';
export type NcrRcaMethod = 'five_whys' | 'ishikawa' | 'eight_d';
export type NcrCapaType = 'corrective' | 'preventive';
export type NcrCapaStatus =
  'open' | 'in_progress' | 'completed' | 'verified' | 'ineffective' | 'cancelled';
export type IshikawaCategory =
  'man' | 'machine' | 'method' | 'material' | 'measurement' | 'environment';

export const NCR_SOURCES: readonly NcrSource[] = [
  'internal',
  'supplier',
  'customer_complaint',
  'audit',
  'manufacturing',
];
export const NCR_SEVERITIES: readonly NcrSeverity[] = ['minor', 'major', 'critical'];
export const NCR_PRIORITIES: readonly NcrPriority[] = ['low', 'medium', 'high', 'urgent'];
export const NCR_CONTAINMENT_TYPES: readonly NcrContainmentType[] = [
  'quarantine',
  'rework',
  'scrap',
  'sort',
  'return_to_vendor',
  'use_as_is',
];
export const NCR_STATUSES: readonly NcrStatus[] = [
  'open',
  'investigating',
  'containment',
  'rca_in_progress',
  'capa_in_progress',
  'verification',
  'closed',
  'cancelled',
];
export const NCR_CAPA_STATUSES: readonly NcrCapaStatus[] = [
  'open',
  'in_progress',
  'completed',
  'verified',
  'ineffective',
  'cancelled',
];
export const ISHIKAWA_CATEGORIES: readonly IshikawaCategory[] = [
  'man',
  'machine',
  'method',
  'material',
  'measurement',
  'environment',
];
export const EIGHT_D_DISCIPLINES = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'] as const;
export const FIVE_W_TWO_H = ['who', 'what', 'where', 'when', 'why', 'how', 'how_many'] as const;

/** Workflow moves allowed from each open status (mirrors NonconformityService::Transitions). */
export const NCR_TRANSITIONS: Readonly<Record<string, readonly NcrStatus[]>> = {
  open: ['investigating', 'containment', 'rca_in_progress'],
  investigating: ['containment', 'rca_in_progress', 'capa_in_progress'],
  containment: ['rca_in_progress', 'capa_in_progress'],
  rca_in_progress: ['containment', 'capa_in_progress'],
  capa_in_progress: ['rca_in_progress', 'verification'],
  verification: ['capa_in_progress'],
};

/** Statuses of the stepper, in workflow order. */
export const NCR_STEP_STATUSES: readonly NcrStatus[] = [
  'open',
  'containment',
  'rca_in_progress',
  'capa_in_progress',
  'verification',
  'closed',
];

export interface NcrCapa {
  id: string;
  nonconformity_id: string | null;
  number: string;
  type: NcrCapaType;
  title: string;
  description: string | null;
  owner_id: string;
  due_date: string;
  status: NcrCapaStatus;
  completed_at: string | null;
  effectiveness_check_due_date: string | null;
  effectiveness_checked_at: string | null;
  effectiveness_result: 'effective' | 'not_effective' | null;
  effectiveness_notes: string | null;
  is_overdue: boolean;
  is_verification_overdue: boolean;
  root_cause_analysis_id: string | null;
  follow_up_of_id: string | null;
  implementation_notes: string | null;
  verification_criteria: string | null;
  verification_delay_days: number | null;
  evidence?: NcrEvidence[];
}

export interface NcrEvidence {
  id: string;
  nonconformity_id: string | null;
  capa_action_id: string | null;
  kind: 'photo' | 'document';
  original_name: string;
  mime_type: string;
  size_bytes: number;
  caption: string | null;
  is_image: boolean;
  uploaded_by: string | null;
  created_at: string;
  file_url: string;
}

export interface NcrEvent {
  id: string;
  event: string;
  from_status: string | null;
  to_status: string | null;
  actor_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface FiveWhysContent {
  whys: { question: string | null; answer: string }[];
}

export interface IshikawaCause {
  text: string;
  sub_causes: string[];
}

export interface IshikawaContent {
  categories: Record<IshikawaCategory, IshikawaCause[]>;
}

export interface EightDContent {
  d1: {
    leader: string | null;
    sponsor: string | null;
    members: { name: string; role: string | null }[];
  };
  d2: Record<string, string | null>;
  d3: { actions: { description: string; owner: string | null; verified: boolean }[] };
  d4: { root_cause: string | null; escape_point: string | null; analysis_ids: string[] };
  d5: { selected_actions: string[] };
  d6: { implementation: string | null; validation: string | null };
  d7: {
    measures: {
      type: 'fmea' | 'control_plan' | 'sop' | 'training' | 'other';
      description: string;
    }[];
  };
  d8: { recognition: string | null; signed_off_by: string | null; closed: boolean };
}

export type NcrRcaContent = FiveWhysContent | IshikawaContent | EightDContent;

export interface NcrAnalysis {
  id: string;
  nonconformity_id: string;
  method: NcrRcaMethod;
  problem_statement: string;
  root_cause: string | null;
  verification_notes: string | null;
  content: NcrRcaContent;
  status: 'draft' | 'concluded';
  concluded_at: string | null;
  created_at: string;
}

export interface NcrRecord {
  id: string;
  number: string;
  title: string;
  description: string | null;
  source: NcrSource;
  severity: NcrSeverity;
  priority: NcrPriority;
  status: NcrStatus;
  detected_at: string;
  due_date: string | null;
  is_overdue: boolean;
  department: string | null;
  owner_id: string | null;
  contact_id: string | null;
  product_id: string | null;
  stock_lot_id: string | null;
  lot_number: string | null;
  purchase_order_id: string | null;
  sales_order_id: string | null;
  production_order_id: string | null;
  inspection_plan_id: string | null;
  affected_quantity: string | null;
  blocked_quantity: string | null;
  containment_action: string | null;
  containment_type: NcrContainmentType | null;
  containment_completed_at: string | null;
  non_quality_cost: string | null;
  cost_currency: string | null;
  root_cause: string | null;
  closed_at: string | null;
  closure_notes: string | null;
  capa_actions?: NcrCapa[];
  rca_analyses?: NcrAnalysis[];
  evidence?: NcrEvidence[];
  events?: NcrEvent[];
}

export interface NcrFormPayload {
  title: string;
  description: string | null;
  source?: NcrSource;
  severity: NcrSeverity;
  priority: NcrPriority;
  department: string | null;
  due_date: string | null;
  detected_at?: string | null;
  owner_id: string | null;
  contact_id: string | null;
  product_id: string | null;
  stock_lot_id: string | null;
  lot_number: string | null;
  purchase_order_id: string | null;
  sales_order_id: string | null;
  production_order_id: string | null;
  inspection_plan_id: string | null;
  affected_quantity: string | null;
  blocked_quantity: string | null;
  containment_type: NcrContainmentType | null;
  containment_action: string | null;
  non_quality_cost: string | null;
  cost_currency: string | null;
  root_cause?: string | null;
}

export interface NcrAnalysisPayload {
  method?: NcrRcaMethod;
  problem_statement: string;
  root_cause?: string | null;
  verification_notes?: string | null;
  content: NcrRcaContent;
}

export interface NcrCapaPayload {
  nonconformity_id?: string | null;
  type?: NcrCapaType;
  title: string;
  description: string | null;
  owner_id: string;
  due_date: string;
  root_cause_analysis_id: string | null;
  verification_criteria: string | null;
  verification_delay_days: number | null;
  effectiveness_check_due_date: string | null;
}

export interface NcrKpis {
  open_nonconformities: {
    total: number;
    overdue: number;
    by_source: Record<string, number>;
    by_severity: Record<string, number>;
    by_status: Record<string, number>;
  };
  capa: { open: number; overdue: number; ineffective: number };
  effectiveness: {
    pending: number;
    overdue: number;
    upcoming_30_days: number;
    unscheduled: number;
    not_effective: number;
    effective: number;
  };
}

export interface NcrListFilters {
  page?: number;
  per_page?: number;
  q?: string;
  status?: string;
  source?: string;
  severity?: string;
  priority?: string;
  owner_id?: string;
  from?: string;
  to?: string;
  overdue?: boolean;
  open?: boolean;
  [key: string]: string | number | boolean | undefined;
}

export interface CapaListFilters {
  page?: number;
  per_page?: number;
  q?: string;
  status?: string;
  type?: string;
  owner_id?: string;
  nonconformity_id?: string;
  overdue?: boolean;
  pending_verification?: boolean;
  verification_overdue?: boolean;
  [key: string]: string | number | boolean | undefined;
}

export interface NcrPage<T> {
  data: T;
  meta?: { total?: number; current_page?: number; last_page?: number; per_page?: number };
}
