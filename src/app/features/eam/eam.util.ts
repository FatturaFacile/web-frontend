import { HttpErrorResponse } from '@angular/common/http';
import {
  EAM_HIERARCHY_LEVELS,
  EamAsset,
  EamAssetNode,
  EamCompletePayload,
  EamConsumePartsPayload,
  EamLotoSignPayload,
  EamAssetStatus,
  EamCalendarItem,
  EamCalendarKind,
  EamChecklistStep,
  EamCriticalSpare,
  EamCriticality,
  EamFailureCode,
  EamHierarchyLevel,
  EamOutcome,
  EamPlanTask,
  EamPriority,
  EamScheduleStatus,
  EamSpareHealth,
  EamTriggerType,
  EamWorkOrder,
  EamWorkOrderStatus,
} from './eam.models';

// --- Problem details ---

export interface EamProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
  /** The `context` member of the problem (for example the `work_order_id` of an already open breakdown). */
  context: Record<string, unknown> | null;
}

interface ProblemBody {
  title?: string;
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

/** Reads the RFC 7807 / validation body of a failed request: `title` is the code, `detail` is the text the API already localised. */
export function problemOf(error: unknown): EamProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    code: body?.code ?? body?.title ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
    context:
      body?.context !== undefined && body.context !== null && typeof body.context === 'object'
        ? body.context
        : null,
  };
}

/** The work order of a refused second breakdown (`breakdown_already_open`): the screens offer to open it instead. */
export function openBreakdownOf(problem: EamProblem | null): string | null {
  const id = problem?.code === 'breakdown_already_open' ? problem.context?.['work_order_id'] : null;
  return typeof id === 'string' && id !== '' ? id : null;
}

/** Outcome of a write: the screens show the refusal of the API instead of throwing into the template. */
export interface EamResult<T = null> {
  ok: boolean;
  problem: EamProblem | null;
  value: T | null;
}

export async function attempt<T>(work: () => Promise<T>): Promise<EamResult<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

/** Removes undefined, null and empty values from a filter object. */
export function activeFilters<T extends object>(filters: T): T {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  ) as T;
}

/** Trimmed text, or `null` when it is blank. */
export function blankToNull(text: string | null | undefined): string | null {
  const trimmed = (text ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isoDateOrNull(date: Date | null | undefined): string | null {
  return date === null || date === undefined ? null : isoDate(date);
}

export function isoDateTimeOrNull(date: Date | null | undefined): string | null {
  return date === null || date === undefined ? null : date.toISOString();
}

/** A `YYYY-MM-DD` day as a local date (no time zone shift). */
export function parseDay(day: string): Date {
  const [year, month, date] = day.slice(0, 10).split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1);
}

export function addDays(day: string, amount: number): string {
  const date = parseDay(day);
  date.setDate(date.getDate() + amount);
  return isoDate(date);
}

/** Whole days between two `YYYY-MM-DD` days (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

// --- Colours ---

export function assetStatusColor(status: EamAssetStatus): string {
  switch (status) {
    case 'operational':
      return 'green';
    case 'under_maintenance':
      return 'orange';
    case 'breakdown_stopped':
      return 'red';
    default:
      return 'default';
  }
}

/** The letter of a criticality class (`A_CriticalBottleneck` is "A"). */
export function criticalityLetter(criticality: EamCriticality): string {
  return criticality.charAt(0);
}

export function criticalityColor(criticality: EamCriticality): string {
  switch (criticality) {
    case 'A_CriticalBottleneck':
      return 'red';
    case 'B_Important':
      return 'orange';
    default:
      return 'default';
  }
}

export function priorityColor(priority: EamPriority): string {
  switch (priority) {
    case 'CriticalLineStop':
      return 'red';
    case 'High':
      return 'orange';
    case 'Medium':
      return 'blue';
    default:
      return 'default';
  }
}

export function workOrderStatusColor(status: EamWorkOrderStatus): string {
  switch (status) {
    case 'Open':
      return 'blue';
    case 'Assigned':
      return 'cyan';
    case 'LotoLocked':
      return 'purple';
    case 'InProgress':
      return 'orange';
    case 'PendingParts':
      return 'gold';
    case 'Completed':
      return 'green';
    case 'VerifiedClosed':
      return 'success';
    default:
      return 'default';
  }
}

export function spareHealthColor(health: EamSpareHealth): string {
  return health === 'ok' ? 'green' : health === 'low' ? 'orange' : 'red';
}

export function scheduleStatusColor(status: EamScheduleStatus): string {
  return status === 'overdue' ? 'red' : status === 'due_soon' ? 'orange' : 'green';
}

export function outcomeColor(outcome: EamOutcome): string {
  return outcome === 'Compliant' ? 'green' : outcome === 'CompliantWithNotes' ? 'gold' : 'red';
}

export function availabilityColor(percentage: number | null): string {
  if (percentage === null) {
    return 'default';
  }
  return percentage >= 95 ? 'green' : percentage >= 85 ? 'orange' : 'red';
}

/** CSS colour of a bar of the maintenance / production calendar. */
export function calendarKindColor(kind: EamCalendarKind): string {
  switch (kind) {
    case 'production':
      return '#1677ff';
    case 'preventive':
      return '#52c41a';
    case 'breakdown':
      return '#f5222d';
    case 'safety_inspection':
      return '#722ed1';
    default:
      return '#8c8c8c';
  }
}

// --- Asset hierarchy ---

export function levelRank(level: EamHierarchyLevel): number {
  return EAM_HIERARCHY_LEVELS.indexOf(level);
}

/** Levels an asset may take below a parent of `parentLevel` (every level when it is a root); levels may be skipped. */
export function allowedChildLevels(parentLevel: EamHierarchyLevel | null): EamHierarchyLevel[] {
  const rank = parentLevel === null ? -1 : levelRank(parentLevel);
  return EAM_HIERARCHY_LEVELS.filter((level) => levelRank(level) > rank);
}

export function flattenTree(nodes: readonly EamAssetNode[]): EamAssetNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children ?? [])]);
}

export function findNode(nodes: readonly EamAssetNode[], id: string): EamAssetNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    const inner = findNode(node.children ?? [], id);
    if (inner !== null) {
      return inner;
    }
  }
  return null;
}

/** The node and all its descendants (an asset must not be moved below itself). */
export function descendantIds(nodes: readonly EamAssetNode[], id: string): Set<string> {
  const start = findNode(nodes, id);
  return new Set(start === null ? [] : flattenTree([start]).map((node) => node.id));
}

/** The nodes from the root to the asset (inclusive), empty when the asset is not in the tree. */
export function pathTo(nodes: readonly EamAssetNode[], id: string): EamAssetNode[] {
  for (const node of nodes) {
    if (node.id === id) {
      return [node];
    }
    const inner = pathTo(node.children ?? [], id);
    if (inner.length > 0) {
      return [node, ...inner];
    }
  }
  return [];
}

/** Keeps the nodes that match the term (code, name, QR tag) and their ancestors. */
export function filterTree(nodes: readonly EamAssetNode[], term: string): EamAssetNode[] {
  const needle = term.trim().toLowerCase();
  if (needle === '') {
    return [...nodes];
  }
  const result: EamAssetNode[] = [];
  for (const node of nodes) {
    const children = filterTree(node.children ?? [], needle);
    const own = [node.asset_code, node.name, node.asset_tag_qr ?? '']
      .join(' ')
      .toLowerCase()
      .includes(needle);
    if (own || children.length > 0) {
      result.push({ ...node, children: own && children.length === 0 ? node.children : children });
    }
  }
  return result;
}

/** Node shape of `nz-tree`. */
export interface EamTreeNodeOption {
  key: string;
  title: string;
  isLeaf: boolean;
  expanded: boolean;
  status: EamAssetStatus;
  criticality: EamCriticality;
  level: EamHierarchyLevel;
  openWorkOrders: number;
  children: EamTreeNodeOption[];
}

export function toTreeOptions(
  nodes: readonly EamAssetNode[],
  expandDepth = 2,
  depth = 0,
): EamTreeNodeOption[] {
  return nodes.map((node) => ({
    key: node.id,
    title: `${node.asset_code} — ${node.name}`,
    isLeaf: (node.children ?? []).length === 0,
    expanded: depth < expandDepth,
    status: node.status,
    criticality: node.criticality_class,
    level: node.hierarchy_level,
    openWorkOrders: node.open_work_orders,
    children: toTreeOptions(node.children ?? [], expandDepth, depth + 1),
  }));
}

/** The text a QR label of an asset encodes: the tag of the asset, or the `EAM:<code>` the server would generate. */
export function qrPayload(asset: Pick<EamAsset, 'asset_code' | 'asset_tag_qr'>): string {
  return asset.asset_tag_qr?.trim() || `EAM:${asset.asset_code}`;
}

/** Normalises what a scanner typed or what was pasted: trims and removes line breaks; `null` when nothing is left. */
export function normalizeQrInput(raw: string): string | null {
  const text = raw.replace(/[\r\n\t]+/g, '').trim();
  return text === '' ? null : text;
}

// --- Downtime ---

/** Minutes as `h:mm`. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return '—';
  }
  const total = Math.max(0, Math.round(minutes));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Seconds as `HH:MM:SS` (days are folded into the hours: a stopped line may run for days). */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return [hours, minutes, rest].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Seconds elapsed since an ISO instant (0 for a missing or future instant). */
export function elapsedSeconds(since: string | null | undefined, now: Date = new Date()): number {
  if (since === null || since === undefined) {
    return 0;
  }
  return Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 1000));
}

/** Downtime of a work order: the running timer while the machine is stopped, the final value afterwards. */
export function downtimeSeconds(
  order: Pick<
    EamWorkOrder,
    'machine_stopped_at' | 'machine_restarted_at' | 'actual_downtime_minutes'
  >,
  now: Date = new Date(),
): number {
  if (order.machine_stopped_at === null) {
    return 0;
  }
  if (order.machine_restarted_at !== null) {
    return order.actual_downtime_minutes !== null
      ? order.actual_downtime_minutes * 60
      : elapsedSeconds(order.machine_stopped_at, new Date(order.machine_restarted_at));
  }
  return elapsedSeconds(order.machine_stopped_at, now);
}

export function isMachineStopped(
  order: Pick<EamWorkOrder, 'machine_stopped_at' | 'machine_restarted_at'>,
): boolean {
  return order.machine_stopped_at !== null && order.machine_restarted_at === null;
}

// --- Work order state machine ---

const TERMINAL: readonly EamWorkOrderStatus[] = ['VerifiedClosed', 'Cancelled'];

export function isTerminal(status: EamWorkOrderStatus): boolean {
  return TERMINAL.includes(status);
}

export function canAssign(order: Pick<EamWorkOrder, 'status'>): boolean {
  return order.status === 'Open' || order.status === 'Assigned';
}

/** The LOTO sign-off is asked while the permit is not signed and the work order is not yet running. */
export function canSignLoto(
  order: Pick<EamWorkOrder, 'status' | 'requires_loto' | 'safety_permit_signed'>,
): boolean {
  return (
    order.requires_loto &&
    !order.safety_permit_signed &&
    (order.status === 'Open' || order.status === 'Assigned')
  );
}

/** True when the lockout / tagout permit is required and not yet signed: the API refuses the start with `loto_permit_required`. */
export function startBlockedByLoto(
  order: Pick<EamWorkOrder, 'requires_loto' | 'safety_permit_signed'>,
): boolean {
  return order.requires_loto && !order.safety_permit_signed;
}

export function canStart(
  order: Pick<EamWorkOrder, 'status' | 'requires_loto' | 'safety_permit_signed'>,
): boolean {
  return (
    ['Open', 'Assigned', 'LotoLocked', 'PendingParts'].includes(order.status) &&
    !startBlockedByLoto(order)
  );
}

export function canMarkPendingParts(order: Pick<EamWorkOrder, 'status'>): boolean {
  return order.status === 'InProgress';
}

export function canConsumeParts(order: Pick<EamWorkOrder, 'status'>): boolean {
  return order.status === 'InProgress' || order.status === 'PendingParts';
}

export function canComplete(order: Pick<EamWorkOrder, 'status'>): boolean {
  return order.status === 'InProgress';
}

export function canVerifyClose(order: Pick<EamWorkOrder, 'status'>): boolean {
  return order.status === 'Completed';
}

export function canCancel(order: Pick<EamWorkOrder, 'status'>): boolean {
  return !isTerminal(order.status);
}

/** Work orders grouped by status for the Kanban board. */
export function groupByStatus(
  orders: readonly EamWorkOrder[],
): Record<EamWorkOrderStatus, EamWorkOrder[]> {
  const groups: Record<EamWorkOrderStatus, EamWorkOrder[]> = {
    Open: [],
    Assigned: [],
    LotoLocked: [],
    InProgress: [],
    PendingParts: [],
    Completed: [],
    VerifiedClosed: [],
    Cancelled: [],
  };
  for (const order of orders) {
    groups[order.status].push(order);
  }
  return groups;
}

// --- Plans ---

export interface TriggerFields {
  calendar: boolean;
  hours: boolean;
  strokes: boolean;
  iot: boolean;
}

/** The interval fields a plan form shows for a trigger type. */
export function triggerFields(trigger: EamTriggerType): TriggerFields {
  return {
    calendar: trigger === 'CalendarDays',
    hours: trigger === 'RunningHoursInterval',
    strokes: trigger === 'ProductionStrokesInterval',
    iot: trigger === 'IoTThreshold_Mod163',
  };
}

/** Steps renumbered 1..n in their current order. */
export function renumberSteps<T extends { step: number }>(steps: readonly T[]): T[] {
  return steps.map((entry, index) => ({ ...entry, step: index + 1 }));
}

/** Moves the step at `index` by `delta` positions (clamped) and renumbers. */
export function moveStep<T extends { step: number }>(
  steps: readonly T[],
  index: number,
  delta: number,
): T[] {
  const target = index + delta;
  if (target < 0 || target >= steps.length || index < 0 || index >= steps.length) {
    return renumberSteps(steps);
  }
  const copy = [...steps];
  const [moved] = copy.splice(index, 1);
  if (moved !== undefined) {
    copy.splice(target, 0, moved);
  }
  return renumberSteps(copy);
}

export function removeStep<T extends { step: number }>(steps: readonly T[], index: number): T[] {
  return renumberSteps(steps.filter((_entry, position) => position !== index));
}

export function addChecklistTask(tasks: readonly EamPlanTask[]): EamPlanTask[] {
  return renumberSteps([...tasks, { step: tasks.length + 1, description: '', mandatory: true }]);
}

export function addLotoStep(steps: readonly EamChecklistStep[]): EamChecklistStep[] {
  return renumberSteps([...steps, { step: steps.length + 1, text: '' }]);
}

/** Drops the blank lines of the editors before saving. */
export function cleanTasks(tasks: readonly EamPlanTask[]): EamPlanTask[] {
  return renumberSteps(
    tasks
      .map((task) => ({ ...task, description: task.description.trim() }))
      .filter((task) => task.description !== ''),
  );
}

export function cleanSteps(steps: readonly EamChecklistStep[]): EamChecklistStep[] {
  return renumberSteps(
    steps
      .map((entry) => ({ ...entry, text: entry.text.trim() }))
      .filter((entry) => entry.text !== ''),
  );
}

// --- ISO 14224 failure codes ---

/**
 * The taxonomy is served as flat lists, not one chain: equipment classes, failure modes (the code submitted as `failure_code_iso14224`),
 * mechanism families with their mechanisms below (`parent_code`) and failure causes.
 */
export function failureModes(codes: readonly EamFailureCode[]): EamFailureCode[] {
  return codes.filter((code) => code.level === 'failure_mode');
}

export function mechanismFamilies(codes: readonly EamFailureCode[]): EamFailureCode[] {
  return codes.filter((code) => code.level === 'failure_mechanism' && code.parent_code === null);
}

export function mechanismsOf(
  codes: readonly EamFailureCode[],
  family: string | null,
): EamFailureCode[] {
  return family === null
    ? []
    : codes.filter((code) => code.level === 'failure_mechanism' && code.parent_code === family);
}

export function failureCauses(codes: readonly EamFailureCode[]): EamFailureCode[] {
  return codes.filter((code) => code.level === 'failure_cause');
}

/** The family a mechanism belongs to (`null` for an unknown code or a family). */
export function familyOf(
  codes: readonly EamFailureCode[],
  mechanism: string | null,
): string | null {
  return codes.find((code) => code.code === mechanism)?.parent_code ?? null;
}

/** The label of a code (the code itself when the catalog does not know it, `null` for no code). */
export function failureLabel(codes: readonly EamFailureCode[], code: string | null): string | null {
  return code === null ? null : (codes.find((entry) => entry.code === code)?.label ?? code);
}

/** The root cause text with the labels of the chosen mechanism and cause put in front of it. */
export function rootCauseText(
  qualifiers: readonly (string | null)[],
  text: string | null | undefined,
): string | null {
  const labels = qualifiers.filter((label): label is string => !!label?.trim()).join(' / ');
  const own = blankToNull(text);

  if (labels === '') {
    return own;
  }
  return own === null ? labels : `${labels}: ${own}`;
}

// --- Spares ---

/** The stock bar: the scale runs to the larger of the stock and twice the minimum, so the minimum marker is always visible. */
export function stockBar(spare: Pick<EamCriticalSpare, 'on_hand' | 'min_stock_threshold'>): {
  fill: number;
  marker: number;
} {
  const scale = Math.max(spare.on_hand, spare.min_stock_threshold * 2, 1);
  return {
    fill: Math.round((Math.max(0, spare.on_hand) / scale) * 100),
    marker: Math.round((spare.min_stock_threshold / scale) * 100),
  };
}

// --- Calendar ---

export interface CalendarBar {
  item: EamCalendarItem;
  /** 1-based grid column of the first visible day. */
  column: number;
  /** Number of days covered inside the range. */
  span: number;
  lane: number;
}

export interface CalendarRow {
  workCenterId: string | null;
  bars: CalendarBar[];
  lanes: number;
}

/** The `YYYY-MM-DD` days from `from`, `count` of them. */
export function rangeDays(from: string, count: number): string[] {
  return Array.from({ length: Math.max(0, count) }, (_value, index) => addDays(from, index));
}

/**
 * Places the items on a day grid: the bars of a work centre are stacked in lanes so that overlapping items never hide each
 * other; an item without an end is still running and reaches the end of the range; items outside the range are dropped.
 */
export function buildCalendarRows(
  items: readonly EamCalendarItem[],
  workCenterIds: readonly string[],
  from: string,
  dayCount: number,
): CalendarRow[] {
  const last = dayCount - 1;
  const keys: (string | null)[] = [...workCenterIds];
  if (
    items.some(
      (item) => item.work_center_id === null || !workCenterIds.includes(item.work_center_id),
    )
  ) {
    keys.push(null);
  }

  return keys.map((key) => {
    const own = items
      .filter((item) =>
        key === null
          ? item.work_center_id === null || !workCenterIds.includes(item.work_center_id)
          : item.work_center_id === key,
      )
      .map((item) => {
        const start = daysBetween(from, item.starts_at.slice(0, 10));
        const end = item.ends_at === null ? last : daysBetween(from, item.ends_at.slice(0, 10));
        return {
          item,
          start: Math.max(0, start),
          end: Math.min(last, Math.max(start, end)),
          rawStart: start,
        };
      })
      .filter((entry) => entry.rawStart <= last && entry.end >= 0)
      .sort((a, b) => a.start - b.start || a.end - b.end);

    const laneEnds: number[] = [];
    const bars = own.map((entry) => {
      let lane = laneEnds.findIndex((end) => end < entry.start);
      if (lane === -1) {
        lane = laneEnds.length;
      }
      laneEnds[lane] = entry.end;
      return { item: entry.item, column: entry.start + 1, span: entry.end - entry.start + 1, lane };
    });

    return { workCenterId: key, bars, lanes: Math.max(1, laneEnds.length) };
  });
}

// --- Safety register ---

/** A hash shortened for a table cell: the first and last characters. */
export function shortHash(hash: string | null | undefined, head = 10, tail = 6): string {
  if (!hash) {
    return '—';
  }
  return hash.length <= head + tail + 1 ? hash : `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

/** The results of an inspection checklist: every step of the template starts unchecked. */
export function checklistResults(steps: readonly EamChecklistStep[]): Record<string, boolean> {
  return Object.fromEntries(steps.map((entry) => [String(entry.step), false]));
}

// --- Files ---

/** The file name of a `Content-Disposition` header, or the fallback. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (header === null) {
    return fallback;
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return /filename="?([^";]+)"?/i.exec(header)?.[1]?.trim() || fallback;
}

/** Saves a blob through a temporary link. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// --- Charts ---

export interface ChartEntry {
  label: string;
  value: number;
}

/** A single series bar chart (assets by status, open work orders by status). */
export function barOption(
  entries: readonly ChartEntry[],
  seriesLabel: string,
): Record<string, unknown> {
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 40, right: 20, bottom: 50, top: 20 },
    xAxis: {
      type: 'category',
      data: entries.map((entry) => entry.label),
      axisLabel: { interval: 0 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: [{ name: seriesLabel, type: 'bar', data: entries.map((entry) => entry.value) }],
  };
}

// --- Work order actions (LOTO sign-off, parts consumption, completion) ---

/** Adds or removes a step of the lockout checklist from the signed set. */
export function toggleStep(done: readonly number[], step: number, checked: boolean): number[] {
  const without = done.filter((entry) => entry !== step);
  return checked ? [...without, step].sort((a, b) => a - b) : without;
}

/** True when every step of the procedure is ticked: the sign-off needs the complete lockout sequence. */
export function allStepsDone(steps: readonly EamChecklistStep[], done: readonly number[]): boolean {
  return steps.length > 0 && steps.every((entry) => done.includes(entry.step));
}

export function lotoSignPayload(
  done: readonly number[],
  padlock: string,
  photos: readonly string[],
  signature: string,
): EamLotoSignPayload {
  const padlockReference = blankToNull(padlock);
  const references = photos.map((photo) => photo.trim()).filter((photo) => photo !== '');

  return {
    completed_steps: [...done].sort((a, b) => a - b),
    ...(padlockReference !== null ? { padlock_reference: padlockReference } : {}),
    ...(references.length > 0 ? { photo_references: references } : {}),
    signature: signature.trim(),
  };
}

/** A spare part consumption row being edited. */
export interface ConsumeDraft {
  warehouse_item_id: string | null;
  warehouse_id: string | null;
  consumed_qty: number | null;
  unit_cost: number | null;
}

export function consumePayload(rows: readonly ConsumeDraft[]): EamConsumePartsPayload {
  return {
    parts: rows
      .filter((row) => row.warehouse_item_id !== null && (row.consumed_qty ?? 0) > 0)
      .map((row) => ({
        warehouse_item_id: row.warehouse_item_id as string,
        consumed_qty: row.consumed_qty as number,
        ...(row.warehouse_id !== null ? { warehouse_id: row.warehouse_id } : {}),
        ...(row.unit_cost !== null ? { unit_cost: row.unit_cost } : {}),
      })),
  };
}

export interface CompletionDraft {
  /** The ISO 14224 failure mode (`failure_code_iso14224`). */
  failureCode: string | null;
  /** A breakdown cannot be completed without its failure mode. */
  failureRequired: boolean;
  /** Optional mechanism and cause: their labels are put in front of the root cause text. */
  mechanism: string | null;
  cause: string | null;
  rootCause: string | null;
  resolutionNotes: string | null;
  laborHours: number | null;
  laborCost: number | null;
  vendorCost: number | null;
  operatorSignature: string;
  technicianSignature: string;
  restartedAt: Date | null;
  recordInspection: boolean;
  inspectionOutcome: EamOutcome | null;
  inspectorName: string | null;
  inspectorBody: string | null;
  nextInspection: Date | null;
}

/** The completion needs the labour hours and both signatures (and the failure mode of a breakdown); everything else is optional. */
export function isCompletionValid(draft: CompletionDraft): boolean {
  return (
    (!draft.failureRequired || draft.failureCode !== null) &&
    draft.laborHours !== null &&
    draft.laborHours >= 0 &&
    draft.operatorSignature.trim() !== '' &&
    draft.technicianSignature.trim() !== '' &&
    (!draft.recordInspection ||
      (draft.inspectionOutcome !== null && blankToNull(draft.inspectorName) !== null))
  );
}

/** `qualifiers` are the labels of the chosen mechanism and cause, put in front of the root cause text. */
export function completePayload(
  draft: CompletionDraft,
  qualifiers: readonly (string | null)[] = [],
): EamCompletePayload {
  const failureCode = draft.failureCode;
  const rootCause = rootCauseText(qualifiers, draft.rootCause);
  const notes = blankToNull(draft.resolutionNotes);
  const restarted = isoDateTimeOrNull(draft.restartedAt);
  const next = isoDateOrNull(draft.nextInspection);
  const body = blankToNull(draft.inspectorBody);

  return {
    internal_labor_hours: draft.laborHours ?? 0,
    operator_signature: draft.operatorSignature.trim(),
    technician_signature: draft.technicianSignature.trim(),
    ...(failureCode !== null ? { failure_code_iso14224: failureCode } : {}),
    ...(rootCause !== null ? { root_cause_analysis: rootCause } : {}),
    ...(notes !== null ? { resolution_notes: notes } : {}),
    ...(draft.laborCost !== null ? { internal_labor_cost: draft.laborCost } : {}),
    ...(draft.vendorCost !== null ? { external_vendor_cost: draft.vendorCost } : {}),
    ...(restarted !== null ? { machine_restarted_at: restarted } : {}),
    ...(draft.recordInspection && draft.inspectionOutcome !== null
      ? {
          inspection_outcome: draft.inspectionOutcome,
          ...(blankToNull(draft.inspectorName) !== null
            ? { inspector_name: blankToNull(draft.inspectorName) as string }
            : {}),
          ...(body !== null ? { inspector_license_or_body: body } : {}),
          ...(next !== null ? { next_mandatory_inspection_date: next } : {}),
        }
      : {}),
  };
}
