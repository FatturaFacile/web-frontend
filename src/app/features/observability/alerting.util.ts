import {
  OpsAlertMetric,
  OpsAlertRule,
  OpsAlertRuleInput,
  OpsComponentKey,
  OpsOncall,
  OpsRunbook,
  OpsRunbookDiagnostic,
  OpsRunbookEscalation,
  OpsRunbookInput,
  OpsRunbookStep,
  OpsSeverity,
  OPS_TENANT_SCOPABLE_METRICS,
} from '../../core/models/observability-ops.model';

const SEVERITY_COLORS: Record<OpsSeverity, string> = { info: 'blue', warning: 'gold', critical: 'red' };

export function severityColor(severity: OpsSeverity): string {
  return SEVERITY_COLORS[severity] ?? 'default';
}

/** Unit suffix shown next to the threshold of a metric. */
export function metricUnit(metric: OpsAlertMetric): string {
  switch (metric) {
    case 'http_p95_ms':
    case 'http_p99_ms':
      return 'ms';
    case 'http_error_rate':
    case 'queue_failure_rate':
    case 'db_connection_saturation':
      return '%';
    default:
      return '';
  }
}

export function isTenantScopable(metric: OpsAlertMetric): boolean {
  return OPS_TENANT_SCOPABLE_METRICS.includes(metric);
}

const splitLines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

const splitParts = (line: string): string[] => line.split('|').map((part) => part.trim());

/** "title | detail" per line. */
export function parseSteps(text: string): OpsRunbookStep[] {
  return splitLines(text).map((line) => {
    const [title, ...rest] = splitParts(line);
    return { title: title ?? '', detail: rest.join(' | ') || null };
  });
}

export function stepsToText(steps: OpsRunbookStep[]): string {
  return steps.map((step) => (step.detail ? `${step.title} | ${step.detail}` : step.title)).join('\n');
}

/** "label | command" per line. */
export function parseDiagnostics(text: string): OpsRunbookDiagnostic[] {
  return splitLines(text).map((line) => {
    const [label, ...rest] = splitParts(line);
    return { label: label ?? '', command: rest.join(' | ') || null };
  });
}

export function diagnosticsToText(items: OpsRunbookDiagnostic[]): string {
  return items.map((item) => (item.command ? `${item.label} | ${item.command}` : item.label)).join('\n');
}

/** "level | contact | after minutes" per line; malformed lines are dropped. */
export function parseEscalation(text: string): OpsRunbookEscalation[] {
  return splitLines(text).flatMap((line) => {
    const [level, contact, after] = splitParts(line);
    const parsedLevel = Number.parseInt(level ?? '', 10);
    const parsedAfter = Number.parseInt(after ?? '0', 10);
    if (Number.isNaN(parsedLevel) || !contact) {
      return [];
    }
    return [{ level: parsedLevel, contact, after_minutes: Number.isNaN(parsedAfter) ? 0 : parsedAfter }];
  });
}

export function escalationToText(items: OpsRunbookEscalation[]): string {
  return items.map((item) => `${item.level} | ${item.contact} | ${item.after_minutes}`).join('\n');
}

/** "name | contact" per line. */
export function parseMembers(text: string): { name: string; contact: string | null }[] {
  return splitLines(text).map((line) => {
    const [name, contact] = splitParts(line);
    return { name: name ?? '', contact: contact || null };
  });
}

export function membersToText(oncall: OpsRunbook['oncall']): string {
  const members = (oncall as OpsOncall).members ?? [];
  return members.map((member) => (member.contact ? `${member.name} | ${member.contact}` : member.name)).join('\n');
}

export interface RunbookDraft {
  title: string;
  summary: string;
  steps: string;
  diagnostics: string;
  escalation: string;
  rotation: string;
  timezone: string;
  handoff: string;
  members: string;
}

export function emptyRunbookDraft(): RunbookDraft {
  return { title: '', summary: '', steps: '', diagnostics: '', escalation: '', rotation: '', timezone: '', handoff: '', members: '' };
}

export function runbookToDraft(runbook: OpsRunbook): RunbookDraft {
  const oncall = Array.isArray(runbook.oncall) ? {} : (runbook.oncall as OpsOncall);
  return {
    title: runbook.title,
    summary: runbook.summary ?? '',
    steps: stepsToText(runbook.steps),
    diagnostics: diagnosticsToText(runbook.diagnostics),
    escalation: escalationToText(runbook.escalation),
    rotation: oncall.rotation ?? '',
    timezone: oncall.timezone ?? '',
    handoff: oncall.handoff ?? '',
    members: membersToText(runbook.oncall),
  };
}

export function draftToRunbook(draft: RunbookDraft): OpsRunbookInput {
  return {
    title: draft.title.trim(),
    summary: draft.summary.trim() || null,
    steps: parseSteps(draft.steps),
    diagnostics: parseDiagnostics(draft.diagnostics),
    escalation: parseEscalation(draft.escalation),
    oncall: {
      rotation: draft.rotation.trim() || null,
      timezone: draft.timezone.trim() || null,
      handoff: draft.handoff.trim() || null,
      members: parseMembers(draft.members),
    },
  };
}

export function emptyRuleInput(): OpsAlertRuleInput {
  return {
    tenant_id: null,
    runbook_id: null,
    name: '',
    metric: 'http_p95_ms',
    component: null,
    operator: '>',
    threshold: 1000,
    window_minutes: 5,
    severity: 'warning',
    cooldown_minutes: 15,
    consecutive_breaches: 1,
    channels: [],
    enabled: true,
  };
}

export function ruleToInput(rule: OpsAlertRule): OpsAlertRuleInput {
  return {
    tenant_id: rule.tenant_id,
    runbook_id: rule.runbook_id,
    name: rule.name,
    metric: rule.metric,
    component: rule.component,
    operator: rule.operator,
    threshold: rule.threshold,
    window_minutes: rule.window_minutes,
    severity: rule.severity,
    cooldown_minutes: rule.cooldown_minutes,
    consecutive_breaches: rule.consecutive_breaches,
    channels: rule.channels.map((channel) => ({ ...channel })),
    enabled: rule.enabled,
  };
}

/** A rule limited to one company is only valid for the metrics computed per company; the form clears the scope otherwise. */
export function normalizeRule(input: OpsAlertRuleInput): OpsAlertRuleInput {
  return {
    ...input,
    name: input.name.trim(),
    tenant_id: input.tenant_id && isTenantScopable(input.metric) ? input.tenant_id : null,
    component: (input.component || null) as OpsComponentKey | null,
    runbook_id: input.runbook_id || null,
    channels: input.channels.filter((channel) => channel.target.trim() !== '').map((channel) => ({ ...channel, target: channel.target.trim() })),
  };
}

/** Converts a `datetime-local` value into an ISO string (the API compares instants, not wall-clock text). */
export function toIso(local: string): string {
  return new Date(local).toISOString();
}

/** ISO instant to the `datetime-local` format, in local time. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number): string => value.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
