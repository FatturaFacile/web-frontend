import { HttpErrorResponse } from '@angular/common/http';
import {
  QiActionKind,
  QiActionStatus,
  QiCheckType,
  QiControlPlan,
  QiDiscipline,
  QiEightD,
  QiEightDAction,
  QiFishboneCategory,
  QiInspection,
  QiInspectionResult,
  QiIshikawa,
  QiMeasurement,
  QiMeasurementInput,
  QiNcr,
  QiNcrSeverity,
  QiNcrStatus,
  QiParameterPayload,
  QiPlanParameter,
  QiProblem,
  QiProblemDescription,
  QiTriggerStage,
  QiWhy,
  QI_DISCIPLINES,
  QI_FISHBONE_CATEGORIES,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): the quality management system. */
export const QUALITY_INSPECTION_MODULE = 'quality';

/** The longest chain of 5 Whys the API accepts. */
export const MAX_WHYS = 7;
/** The most causes per Ishikawa category the API accepts. */
export const MAX_CAUSES = 20;

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error key and the field errors of a 422. */
export interface QiOutcome {
  ok: boolean;
  /** Dictionary key of the refusal (`QI.ERR.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** The text the API sent (validation message), for the cases the key does not cover. */
  detail: string | null;
  params: Record<string, string | number>;
  errors: Record<string, string[]>;
}

export const QI_OK: QiOutcome = {
  ok: true,
  errorKey: null,
  code: null,
  detail: null,
  params: {},
  errors: {},
};

/** Key shown when the API gave no code of its own. */
export const QI_GENERIC_ERROR_KEY = 'QI.M.error_generic';

export function problemOf(error: unknown): QiProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;

  return body !== null && typeof body === 'object' ? (body as QiProblem) : null;
}

function scalarParams(
  params: Record<string, unknown> | undefined,
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (typeof value === 'string' || typeof value === 'number') {
      result[key] = value;
    }
  }

  return result;
}

/** The dictionary key of a problem: its own `error_key`, else `QI.ERR.<code>`, else the generic message. */
export function errorKeyOf(problem: QiProblem | null): string {
  if (problem?.error_key) {
    return problem.error_key;
  }

  return problem?.code ? `QI.ERR.${problem.code}` : QI_GENERIC_ERROR_KEY;
}

/** The outcome of a failed call: the `error_key` of the problem picks the text, a 422 brings the field errors. */
export function failureOf(error: unknown): QiOutcome {
  const problem = problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];

  return {
    ok: false,
    errorKey: errorKeyOf(problem),
    code: problem?.code ?? null,
    detail: first ?? (problem?.code ? null : (problem?.detail ?? problem?.message ?? null)),
    params: scalarParams(problem?.context),
    errors,
  };
}

// --- Tolerance and gauge ---

export type ToleranceState = 'pass' | 'fail' | 'empty';

/** Parses what a user typed: a comma or a point as decimal separator, null for an empty or invalid entry. */
export function parseNumber(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) {
    return null;
  }
  if (typeof text === 'number') {
    return Number.isFinite(text) ? text : null;
  }
  const normalised = text.trim().replace(',', '.');
  if (normalised === '') {
    return null;
  }
  const value = Number(normalised);

  return Number.isFinite(value) ? value : null;
}

/** LSL <= value <= USL (a missing limit is open); the same rule and tolerance as the API. */
export function evaluateTolerance(
  value: number | null,
  lsl: number | null,
  usl: number | null,
): ToleranceState {
  if (value === null) {
    return 'empty';
  }
  if (lsl !== null && value < lsl - 1e-12) {
    return 'fail';
  }
  if (usl !== null && value > usl + 1e-12) {
    return 'fail';
  }

  return 'pass';
}

export interface GaugeModel {
  min: number;
  max: number;
  /** Positions as a percentage of the axis (0-100); null when the mark is not defined. */
  lslPct: number | null;
  nominalPct: number | null;
  uslPct: number | null;
  valuePct: number | null;
  /** The band between LSL and USL, as percentages. */
  bandStartPct: number;
  bandEndPct: number;
  state: ToleranceState;
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/**
 * The geometry of the LSL / nominal / USL gauge: the axis reaches a quarter of the band beyond each limit and widens
 * to show a value that is outside it.
 */
export function gaugeModel(
  lsl: number | null,
  nominal: number | null,
  usl: number | null,
  value: number | null,
): GaugeModel {
  const marks = [lsl, nominal, usl, value].filter((mark): mark is number => mark !== null);
  const low = lsl ?? (marks.length > 0 ? Math.min(...marks) : 0);
  const high = usl ?? (marks.length > 0 ? Math.max(...marks) : 1);
  const span = high - low > 0 ? high - low : Math.max(Math.abs(high), 1);
  let min = low - span * 0.25;
  let max = high + span * 0.25;
  if (value !== null) {
    const margin = span * 0.05;
    min = Math.min(min, value - margin);
    max = Math.max(max, value + margin);
  }
  const width = max - min || 1;
  const pct = (mark: number | null): number | null =>
    mark === null ? null : clampPct(((mark - min) / width) * 100);

  return {
    min,
    max,
    lslPct: pct(lsl),
    nominalPct: pct(nominal),
    uslPct: pct(usl),
    valuePct: pct(value),
    bandStartPct: pct(lsl) ?? 0,
    bandEndPct: pct(usl) ?? 100,
    state: evaluateTolerance(value, lsl, usl),
  };
}

// --- Control plan designer ---

export interface ParameterDraft {
  /** Stable identity of the row while it is edited and reordered. */
  uid: number;
  name: string;
  check_type: QiCheckType;
  nominal: number | null;
  lower: number | null;
  upper: number | null;
  unit: string;
  critical: boolean;
  instrument_type: string;
}

export function newParameterDraft(
  uid: number,
  type: QiCheckType = 'pass_fail_visual',
): ParameterDraft {
  return {
    uid,
    name: '',
    check_type: type,
    nominal: null,
    lower: null,
    upper: null,
    unit: '',
    critical: false,
    instrument_type: '',
  };
}

export function draftsFromPlan(plan: QiControlPlan, firstUid = 1): ParameterDraft[] {
  return [...(plan.parameters ?? [])]
    .sort((a, b) => a.sequence - b.sequence)
    .map((parameter, index) => ({
      uid: firstUid + index,
      name: parameter.name,
      check_type: parameter.check_type,
      nominal: parameter.nominal_value,
      lower: parameter.lower_limit,
      upper: parameter.upper_limit,
      unit: parameter.unit ?? '',
      critical: parameter.is_critical,
      instrument_type: parameter.instrument_type ?? '',
    }));
}

/** The payload rows: the sequence follows the order of the list and only quantitative rows keep tolerance fields. */
export function draftsToPayload(drafts: readonly ParameterDraft[]): QiParameterPayload[] {
  return drafts.map((draft, index) => {
    const quantitative = draft.check_type === 'quantitative_measurement';

    return {
      name: draft.name.trim(),
      check_type: draft.check_type,
      nominal_value: quantitative ? draft.nominal : null,
      lower_limit: quantitative ? draft.lower : null,
      upper_limit: quantitative ? draft.upper : null,
      unit: quantitative && draft.unit.trim() !== '' ? draft.unit.trim() : null,
      is_critical: draft.critical,
      instrument_type: draft.instrument_type.trim() === '' ? null : draft.instrument_type.trim(),
      sequence: index + 1,
    };
  });
}

/** Moves a row of the list from one position to another (a copy; out of range positions leave it unchanged). */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length || from === to) {
    return copy;
  }
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);

  return copy;
}

/** Client side checks of the parameter builder: the keys of the errors the API would answer with. */
export function parameterErrors(draft: ParameterDraft): string[] {
  const errors: string[] = [];
  if (draft.name.trim() === '') {
    errors.push('QI.M.parameter_name_required');
  }
  if (draft.check_type === 'quantitative_measurement') {
    if (draft.lower === null && draft.upper === null) {
      errors.push('QI.M.parameter_limit_required');
    }
    if (draft.lower !== null && draft.upper !== null && draft.lower > draft.upper) {
      errors.push('QI.ERR.tolerance_limits_inverted');
    }
  }

  return errors;
}

export function planErrors(
  drafts: readonly ParameterDraft[],
  scopeId: string | null,
  categoryId: string | null,
  samplingMethod: string,
  everyN: number | null,
  aql: number | null,
): string[] {
  const errors = new Set<string>();
  if (scopeId === null && categoryId === null) {
    errors.add('QI.ERR.plan_scope_required');
  }
  if (samplingMethod === 'periodic_every_n' && (everyN === null || everyN < 1)) {
    errors.add('QI.ERR.sampling_every_n_required');
  }
  if (samplingMethod === 'iso2859_aql' && aql === null) {
    errors.add('QI.ERR.aql_invalid');
  }
  for (const draft of drafts) {
    for (const error of parameterErrors(draft)) {
      errors.add(error);
    }
  }

  return [...errors];
}

// --- Inspection entry ---

export interface CellDraft {
  /** What was typed for a quantitative parameter. */
  value: string;
  /** The verdict of a pass / fail parameter. */
  passed: boolean | null;
  note: string;
}

export const EMPTY_CELL: CellDraft = { value: '', passed: null, note: '' };

export function cellKey(parameterId: string, sampleIndex: number): string {
  return `${parameterId}:${sampleIndex}`;
}

/** The number of sampled units to measure (at least one). */
export function sampleCountOf(inspection: Pick<QiInspection, 'sample_size'>): number {
  return Math.max(1, inspection.sample_size ?? 1);
}

/** The grid state of the measurements the inspection already holds. */
export function draftFromMeasurements(
  measurements: readonly QiMeasurement[],
): Record<string, CellDraft> {
  const draft: Record<string, CellDraft> = {};
  for (const measurement of measurements) {
    draft[cellKey(measurement.parameter_id, measurement.sample_index)] = {
      value: measurement.measured_value === null ? '' : String(measurement.measured_value),
      passed: measurement.passed,
      note: measurement.note ?? '',
    };
  }

  return draft;
}

/** The measurements to send: only the cells the user filled, for the parameters that take a typed value or a verdict. */
export function measurementInputs(
  parameters: readonly QiPlanParameter[],
  sampleCount: number,
  draft: Readonly<Record<string, CellDraft>>,
): QiMeasurementInput[] {
  const inputs: QiMeasurementInput[] = [];
  for (const parameter of parameters) {
    if (
      parameter.check_type !== 'quantitative_measurement' &&
      parameter.check_type !== 'pass_fail_visual'
    ) {
      continue;
    }
    for (let sample = 1; sample <= sampleCount; sample++) {
      const cell = draft[cellKey(parameter.id, sample)];
      if (cell === undefined) {
        continue;
      }
      const note = cell.note.trim() === '' ? null : cell.note.trim();
      if (parameter.check_type === 'quantitative_measurement') {
        const value = parseNumber(cell.value);
        if (value !== null) {
          inputs.push({
            parameter_id: parameter.id,
            sample_index: sample,
            measured_value: value,
            note,
          });
        }
      } else if (cell.passed !== null) {
        inputs.push({
          parameter_id: parameter.id,
          sample_index: sample,
          passed: cell.passed,
          note,
        });
      }
    }
  }

  return inputs;
}

/** The verdict of a cell: a typed value against the tolerance of its parameter, or the pass / fail choice. */
export function cellState(parameter: QiPlanParameter, cell: CellDraft | undefined): ToleranceState {
  if (cell === undefined) {
    return 'empty';
  }
  if (parameter.check_type === 'quantitative_measurement') {
    return evaluateTolerance(parseNumber(cell.value), parameter.lower_limit, parameter.upper_limit);
  }
  if (parameter.check_type === 'pass_fail_visual') {
    return cell.passed === null ? 'empty' : cell.passed ? 'pass' : 'fail';
  }

  return 'empty';
}

export interface InspectionProgress {
  /** Cells a user has to fill (quantitative and pass / fail parameters times the samples). */
  expected: number;
  filled: number;
  failing: number;
}

export function inspectionProgress(
  parameters: readonly QiPlanParameter[],
  sampleCount: number,
  draft: Readonly<Record<string, CellDraft>>,
): InspectionProgress {
  let expected = 0;
  let filled = 0;
  let failing = 0;
  for (const parameter of parameters) {
    if (
      parameter.check_type !== 'quantitative_measurement' &&
      parameter.check_type !== 'pass_fail_visual'
    ) {
      continue;
    }
    for (let sample = 1; sample <= sampleCount; sample++) {
      expected++;
      const state = cellState(parameter, draft[cellKey(parameter.id, sample)]);
      if (state !== 'empty') {
        filled++;
      }
      if (state === 'fail') {
        failing++;
      }
    }
  }

  return { expected, filled, failing };
}

/** Whether the measurements of an inspection can still be entered. */
export function isEditable(inspection: Pick<QiInspection, 'status'>): boolean {
  return inspection.status === 'pending' || inspection.status === 'in_progress';
}

/** A failed inspection that blocks the release can be conceded (a recorded concession lets it through). */
export function canConcede(
  inspection: Pick<QiInspection, 'status' | 'result' | 'blocks_release'>,
): boolean {
  return (
    inspection.status === 'completed' && inspection.result === 'fail' && inspection.blocks_release
  );
}

export function resultColor(result: QiInspectionResult): string {
  switch (result) {
    case 'pass':
      return 'green';
    case 'conditional_pass':
      return 'gold';
    case 'fail':
      return 'red';
    default:
      return 'default';
  }
}

export function inspectionStatusColor(status: QiInspection['status']): string {
  switch (status) {
    case 'in_progress':
      return 'blue';
    case 'completed':
      return 'green';
    case 'cancelled':
      return 'default';
    default:
      return 'gold';
  }
}

export function severityColor(severity: QiNcrSeverity): string {
  return severity === 'critical' ? 'red' : severity === 'major' ? 'orange' : 'gold';
}

export function stageIcon(stage: QiTriggerStage): string {
  switch (stage) {
    case 'inbound_goods_receipt':
      return 'fa-solid fa-truck-ramp-box';
    case 'in_process_routing_operation':
      return 'fa-solid fa-gears';
    case 'final_production_output':
      return 'fa-solid fa-box-open';
    default:
      return 'fa-solid fa-truck-fast';
  }
}

/** Whether a measurement of a file parameter exists for a sample (the attachment is stored with it). */
export function attachmentOf(
  measurements: readonly QiMeasurement[],
  parameterId: string,
  sampleIndex: number,
): QiMeasurement | null {
  return (
    measurements.find(
      (measurement) =>
        measurement.parameter_id === parameterId &&
        measurement.sample_index === sampleIndex &&
        measurement.has_attachment,
    ) ?? null
  );
}

// --- SPC ---

export type CpkColor = 'red' | 'orange' | 'green' | 'default';

/** Cpk below 1.00 is not capable (red), 1.00 to 1.33 marginal (amber), 1.33 and above capable (green). */
export function cpkColor(cpk: number | null): CpkColor {
  if (cpk === null || !Number.isFinite(cpk)) {
    return 'default';
  }
  if (cpk < 1) {
    return 'red';
  }

  return cpk < 1.33 ? 'orange' : 'green';
}

export interface ChartBox {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
}

export interface ChartPoint {
  x: number;
  y: number;
}

export interface ChartScale {
  min: number;
  max: number;
  x: (index: number, count: number) => number;
  y: (value: number) => number;
}

/** A linear scale: the series index spreads over the width, the value over the height (high values on top). */
export function chartScale(values: readonly (number | null)[], box: ChartBox): ChartScale {
  const real = values.filter((value): value is number => value !== null && Number.isFinite(value));
  let min = real.length > 0 ? Math.min(...real) : 0;
  let max = real.length > 0 ? Math.max(...real) : 1;
  if (max - min < 1e-9) {
    min -= 1;
    max += 1;
  }
  const margin = (max - min) * 0.08;
  min -= margin;
  max += margin;
  const innerWidth = box.width - box.padLeft - box.padRight;
  const innerHeight = box.height - box.padTop - box.padBottom;

  return {
    min,
    max,
    x: (index, count) =>
      box.padLeft + (count > 1 ? (index / (count - 1)) * innerWidth : innerWidth / 2),
    y: (value) => box.padTop + ((max - value) / (max - min)) * innerHeight,
  };
}

export function polylinePoints(points: readonly ChartPoint[]): string {
  return points.map((point) => `${round(point.x)},${round(point.y)}`).join(' ');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// --- NCR and 8D boards ---

export type NcrColumn = 'open' | 'dispositioned' | 'closed';

export const NCR_COLUMNS: readonly NcrColumn[] = ['open', 'dispositioned', 'closed'];

export function groupNcrsByStatus(ncrs: readonly QiNcr[]): Record<NcrColumn, QiNcr[]> {
  const groups: Record<NcrColumn, QiNcr[]> = {
    open: [],
    dispositioned: [],
    closed: [],
  };
  for (const ncr of ncrs) {
    if (ncr.status === 'open' || ncr.status === 'dispositioned' || ncr.status === 'closed') {
      groups[ncr.status].push(ncr);
    }
  }

  return groups;
}

export function groupEightDByDiscipline(
  items: readonly QiEightD[],
): Record<QiDiscipline, QiEightD[]> {
  const groups = Object.fromEntries(
    QI_DISCIPLINES.map((discipline) => [discipline, [] as QiEightD[]]),
  ) as Record<QiDiscipline, QiEightD[]>;
  for (const item of items) {
    if (item.status === 'cancelled') {
      continue;
    }
    groups[item.current_discipline].push(item);
  }

  return groups;
}

export function disciplineIndex(discipline: QiDiscipline): number {
  return QI_DISCIPLINES.indexOf(discipline);
}

export function nextDiscipline(discipline: QiDiscipline): QiDiscipline | null {
  return QI_DISCIPLINES[disciplineIndex(discipline) + 1] ?? null;
}

/** Whether a discipline of the investigation is done (before the current one), current or still to come. */
export function disciplinePhase(
  discipline: QiDiscipline,
  current: QiDiscipline,
  status: QiEightD['status'],
): 'done' | 'current' | 'todo' {
  if (status === 'closed') {
    return 'done';
  }
  const target = disciplineIndex(discipline);
  const now = disciplineIndex(current);

  return target < now ? 'done' : target === now ? 'current' : 'todo';
}

/** The kind of tasks a discipline holds: D3 containment, D5 corrective, D7 preventive. */
export function actionKindOf(discipline: QiDiscipline): QiActionKind | null {
  switch (discipline) {
    case 'd3':
      return 'containment';
    case 'd5':
      return 'corrective';
    case 'd7':
      return 'preventive';
    default:
      return null;
  }
}

export function actionsOfKind(
  eightD: Pick<QiEightD, 'actions'>,
  kind: QiActionKind,
): QiEightDAction[] {
  return (eightD.actions ?? []).filter((action) => action.kind === kind);
}

/** A task that is still to do and past its due date. */
export function isActionOverdue(
  action: Pick<QiEightDAction, 'due_date' | 'status'>,
  now: Date,
): boolean {
  if (action.due_date === null || (action.status !== 'open' && action.status !== 'in_progress')) {
    return false;
  }
  const due = new Date(`${action.due_date.slice(0, 10)}T23:59:59`);

  return due.getTime() < now.getTime();
}

export function actionStatusColor(status: QiActionStatus): string {
  switch (status) {
    case 'completed':
      return 'green';
    case 'in_progress':
      return 'blue';
    case 'cancelled':
      return 'default';
    default:
      return 'gold';
  }
}

export function ncrStatusColor(status: QiNcrStatus): string {
  switch (status) {
    case 'closed':
      return 'green';
    case 'dispositioned':
      return 'blue';
    case 'cancelled':
      return 'default';
    default:
      return 'red';
  }
}

// --- 5 Whys and Ishikawa ---

/** The chain as the editor holds it: rows are kept as typed, only the length is capped. */
export function addWhy(whys: readonly QiWhy[]): QiWhy[] {
  return whys.length >= MAX_WHYS ? [...whys] : [...whys, { why: '', answer: '' }];
}

export function removeWhy(whys: readonly QiWhy[], index: number): QiWhy[] {
  return whys.filter((_, position) => position !== index);
}

/** The chain to send: trimmed, rows with neither a question nor an answer dropped, capped at seven. */
export function normaliseWhys(whys: readonly QiWhy[] | null | undefined): QiWhy[] {
  return (whys ?? [])
    .map((row) => ({
      why: (row.why ?? '').trim().slice(0, 500),
      answer: (row.answer ?? '').trim().slice(0, 1000),
    }))
    .filter((row) => row.why !== '' || row.answer !== '')
    .slice(0, MAX_WHYS);
}

/** The root cause the chain leads to: the answer of its last row that has one. */
export function rootCauseOf(whys: readonly QiWhy[]): string | null {
  const answered = normaliseWhys(whys).filter((row) => row.answer !== '');

  return answered.length > 0 ? answered[answered.length - 1].answer : null;
}

/** Every category as a list, whatever the API holds. */
export function emptyIshikawa(): Record<QiFishboneCategory, string[]> {
  return Object.fromEntries(
    QI_FISHBONE_CATEGORIES.map((category) => [category, [] as string[]]),
  ) as Record<QiFishboneCategory, string[]>;
}

export function ishikawaOf(
  source: QiIshikawa | null | undefined,
): Record<QiFishboneCategory, string[]> {
  const result = emptyIshikawa();
  for (const category of QI_FISHBONE_CATEGORIES) {
    const causes = source?.[category];
    result[category] = Array.isArray(causes) ? [...causes] : [];
  }

  return result;
}

export function addCause(
  ishikawa: Record<QiFishboneCategory, string[]>,
  category: QiFishboneCategory,
  cause: string,
): Record<QiFishboneCategory, string[]> {
  const text = cause.trim().slice(0, 300);
  const current = ishikawa[category];
  if (text === '' || current.length >= MAX_CAUSES || current.includes(text)) {
    return { ...ishikawa };
  }

  return { ...ishikawa, [category]: [...current, text] };
}

export function removeCause(
  ishikawa: Record<QiFishboneCategory, string[]>,
  category: QiFishboneCategory,
  index: number,
): Record<QiFishboneCategory, string[]> {
  return {
    ...ishikawa,
    [category]: ishikawa[category].filter((_, position) => position !== index),
  };
}

/** The Ishikawa to send: every category, causes trimmed and without blanks or duplicates. */
export function normaliseIshikawa(
  source: QiIshikawa | null | undefined,
): Record<QiFishboneCategory, string[]> {
  const result = emptyIshikawa();
  for (const category of QI_FISHBONE_CATEGORIES) {
    const seen = new Set<string>();
    for (const cause of source?.[category] ?? []) {
      const text = (cause ?? '').trim().slice(0, 300);
      if (text !== '' && !seen.has(text) && seen.size < MAX_CAUSES) {
        seen.add(text);
      }
    }
    result[category] = [...seen];
  }

  return result;
}

export function causeCount(source: QiIshikawa | null | undefined): number {
  return QI_FISHBONE_CATEGORIES.reduce(
    (sum, category) => sum + (source?.[category]?.length ?? 0),
    0,
  );
}

export interface FishboneBone {
  category: QiFishboneCategory;
  /** The end of the bone on the spine and its outer end. */
  spineX: number;
  spineY: number;
  outerX: number;
  outerY: number;
  labelX: number;
  labelY: number;
  causes: { text: string; x: number; y: number; anchorX: number; anchorY: number }[];
}

export interface FishboneLayout {
  width: number;
  height: number;
  spineY: number;
  spineStartX: number;
  spineEndX: number;
  bones: FishboneBone[];
}

/** The geometry of the SVG fishbone: three categories above the spine, three below, causes hanging off each bone. */
export function fishboneLayout(
  ishikawa: Record<QiFishboneCategory, string[]>,
  width = 760,
  height = 360,
): FishboneLayout {
  const spineY = height / 2;
  const spineStartX = 20;
  const spineEndX = width - 150;
  const columns = [0.3, 0.55, 0.8];
  const bones: FishboneBone[] = QI_FISHBONE_CATEGORIES.map((category, index) => {
    const top = index < 3;
    const column = columns[index % 3];
    const spineX = spineStartX + (spineEndX - spineStartX) * column;
    const outerX = spineX - 70;
    const outerY = top ? 30 : height - 30;
    const causes = ishikawa[category].slice(0, 6).map((text, position, list) => {
      const fraction = (position + 1) / (list.length + 1);
      const x = outerX + (spineX - outerX) * fraction;
      const y = outerY + (spineY - outerY) * fraction;

      return { text, x: x - 6, y, anchorX: x, anchorY: y };
    });

    return {
      category,
      spineX,
      spineY,
      outerX,
      outerY,
      labelX: outerX,
      labelY: top ? outerY - 8 : outerY + 18,
      causes,
    };
  });

  return { width, height, spineY, spineStartX, spineEndX, bones };
}

/** The 5W2H fields of D2 in display order. */
export const PROBLEM_FIELDS: readonly (keyof QiProblemDescription)[] = [
  'who',
  'what',
  'where',
  'when',
  'why',
  'how',
  'how_many',
];

/** The problem description to send: every 5W2H field, trimmed. */
export function normaliseProblem(
  source: QiProblemDescription | null | undefined,
): QiProblemDescription {
  const result: QiProblemDescription = {};
  for (const field of PROBLEM_FIELDS) {
    result[field] = (source?.[field] ?? '').trim();
  }

  return result;
}

// --- COPQ ---

/** The width of a bar as a percentage of the largest value of the series (a minimum of 2% keeps a non-zero bar visible). */
export function barPercent(value: number, series: readonly number[]): number {
  const max = Math.max(0, ...series);
  if (max <= 0 || value <= 0) {
    return 0;
  }

  return Math.max(2, Math.round((value / max) * 100));
}

export function copqTotal(costs: {
  scrap_cost: number;
  rework_labor_cost: number;
  rework_material_cost: number;
  admin_cost: number;
  return_cost: number;
}): number {
  return (
    Math.round(
      (costs.scrap_cost +
        costs.rework_labor_cost +
        costs.rework_material_cost +
        costs.admin_cost +
        costs.return_cost) *
        100,
    ) / 100
  );
}

/** The ISO date (yyyy-mm-dd) a number of days before today, for the default period filters. */
export function isoDaysAgo(days: number, now: Date = new Date()): string {
  const date = new Date(now.getTime() - days * 86_400_000);

  return date.toISOString().slice(0, 10);
}

/** The label of a contact (company or person name) and of a product (SKU and name) for the pickers. */
export function contactLabel(contact: {
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  const person = [contact.first_name, contact.last_name].filter((part) => !!part).join(' ');

  return contact.company_name?.trim() || person;
}

/** One choice of a picker (a product, a supplier, a member or a category). */
export interface QiPickerOption {
  id: string;
  label: string;
}

/** The search results of a picker plus the options already selected, so a chosen value keeps its label after a new search. */
export function mergeOptions(
  options: readonly QiPickerOption[],
  labels: Readonly<Record<string, string>>,
  selected: readonly (string | null | undefined)[],
): QiPickerOption[] {
  const merged = [...options];
  for (const id of selected) {
    if (id && !merged.some((option) => option.id === id)) {
      merged.push({ id, label: labels[id] ?? id });
    }
  }

  return merged;
}

/** Chooses the certificate language that matches the UI language, English for any other. */
export function certificateLocaleFor(language: string): 'it' | 'de' | 'fr' | 'en' {
  const base = language.slice(0, 2).toLowerCase();

  return base === 'it' || base === 'de' || base === 'fr' ? base : 'en';
}
