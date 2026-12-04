import { describe, expect, it } from 'vitest';
import {
  diagnosticsToText,
  draftToRunbook,
  emptyRuleInput,
  emptyRunbookDraft,
  escalationToText,
  isTenantScopable,
  metricUnit,
  normalizeRule,
  parseDiagnostics,
  parseEscalation,
  parseMembers,
  parseSteps,
  ruleToInput,
  runbookToDraft,
  severityColor,
  stepsToText,
  toIso,
  toLocalInput,
} from './alerting.util';
import { chartSegments, LineChartComponent } from './line-chart.component';
import { statusTagColor } from './explorer-page.component';
import { uptimeBarColor } from './public-status-page.component';
import { opsRule, opsRunbook } from '../../../testing/observability-ops-fixtures';
import { TestBed } from '@angular/core/testing';

describe('runbook text helpers', () => {
  it('parses one step per line with an optional detail and keeps pipes of the detail', () => {
    expect(parseSteps('Check deploy | Was it released?\n\n  Roll back  \nRestart | a | b')).toEqual([
      { title: 'Check deploy', detail: 'Was it released?' },
      { title: 'Roll back', detail: null },
      { title: 'Restart', detail: 'a | b' },
    ]);
  });

  it('round-trips steps and diagnostics through text', () => {
    const steps = [{ title: 'One', detail: 'first' }, { title: 'Two', detail: null }];
    expect(parseSteps(stepsToText(steps))).toEqual(steps);

    const diagnostics = [{ label: 'Tail', command: 'php artisan pail' }, { label: 'Look', command: null }];
    expect(parseDiagnostics(diagnosticsToText(diagnostics))).toEqual(diagnostics);
  });

  it('parses escalation levels and drops malformed lines', () => {
    expect(parseEscalation('1 | oncall@example.com | 0\n2 | cto@example.com | 30\nbad line\nx | nobody | 5\n3 | missing minutes')).toEqual([
      { level: 1, contact: 'oncall@example.com', after_minutes: 0 },
      { level: 2, contact: 'cto@example.com', after_minutes: 30 },
      { level: 3, contact: 'missing minutes', after_minutes: 0 },
    ]);
    expect(parseEscalation(escalationToText([{ level: 1, contact: 'a', after_minutes: 5 }]))).toEqual([{ level: 1, contact: 'a', after_minutes: 5 }]);
  });

  it('parses on-call members', () => {
    expect(parseMembers('Anna | anna@example.com\nBruno')).toEqual([
      { name: 'Anna', contact: 'anna@example.com' },
      { name: 'Bruno', contact: null },
    ]);
  });

  it('turns a runbook into a draft and back without losing the on-call data', () => {
    const runbook = opsRunbook();
    const input = draftToRunbook(runbookToDraft(runbook));

    expect(input.title).toBe(runbook.title);
    expect(input.steps).toEqual(runbook.steps);
    expect(input.escalation).toEqual(runbook.escalation);
    expect(input.oncall).toMatchObject({ rotation: 'weekly', timezone: 'Europe/Rome', handoff: 'Monday 09:00' });
    expect(input.oncall?.members).toEqual([{ name: 'Anna', contact: 'anna@example.com' }]);
  });

  it('copes with a runbook that has no on-call data (the API returns an empty list)', () => {
    const draft = runbookToDraft(opsRunbook({ oncall: [] }));

    expect(draft.rotation).toBe('');
    expect(draft.members).toBe('');
    expect(draftToRunbook(emptyRunbookDraft()).summary).toBeNull();
  });
});

describe('alert rule helpers', () => {
  it('starts from a sane default rule', () => {
    expect(emptyRuleInput()).toMatchObject({ metric: 'http_p95_ms', operator: '>', severity: 'warning', enabled: true, channels: [] });
  });

  it('copies a rule into an input without the read-only fields and without sharing the channels', () => {
    const rule = opsRule();
    const input = ruleToInput(rule);

    expect(input).not.toHaveProperty('id');
    expect(input).not.toHaveProperty('open_incidents');
    expect(input.channels).toEqual(rule.channels);
    expect(input.channels).not.toBe(rule.channels);
  });

  it('clears the tenant scope of a metric that is platform-wide, trims text and drops empty channels', () => {
    const base = ruleToInput(opsRule());

    expect(normalizeRule({ ...base, metric: 'queue_depth', tenant_id: 'tenant-1' }).tenant_id).toBeNull();
    expect(normalizeRule({ ...base, metric: 'http_error_rate', tenant_id: 'tenant-1' }).tenant_id).toBe('tenant-1');

    const normalized = normalizeRule({ ...base, name: '  Spaces  ', runbook_id: '', component: null, channels: [{ type: 'email', target: '  a@b.it ' }, { type: 'slack', target: '   ' }] });
    expect(normalized.name).toBe('Spaces');
    expect(normalized.runbook_id).toBeNull();
    expect(normalized.channels).toEqual([{ type: 'email', target: 'a@b.it' }]);
  });

  it('knows which metrics can be limited to one company and their unit', () => {
    expect(isTenantScopable('http_error_rate')).toBe(true);
    expect(isTenantScopable('queue_depth')).toBe(false);
    expect(metricUnit('http_p95_ms')).toBe('ms');
    expect(metricUnit('db_connection_saturation')).toBe('%');
    expect(metricUnit('queue_depth')).toBe('');
  });

  it('colours the severities', () => {
    expect([severityColor('info'), severityColor('warning'), severityColor('critical')]).toEqual(['blue', 'gold', 'red']);
  });

  it('converts between datetime-local values and ISO instants', () => {
    const local = '2027-07-10T14:30';
    expect(toLocalInput(toIso(local))).toBe(local);
    expect(toIso(local)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('colour helpers', () => {
  it('colours a day of the uptime history', () => {
    expect(uptimeBarColor(null)).toBe('#d9d9d9');
    expect(uptimeBarColor(100)).toBe('#52c41a');
    expect(uptimeBarColor(99.9)).toBe('#52c41a');
    expect(uptimeBarColor(99.5)).toBe('#faad14');
    expect(uptimeBarColor(90)).toBe('#f5222d');
  });

  it('colours the HTTP status of a request', () => {
    expect([statusTagColor(200), statusTagColor(404), statusTagColor(503)]).toEqual(['green', 'gold', 'red']);
  });
});

describe('line chart', () => {
  it('scales the points to the maximum and splits the line where data is missing', () => {
    const segments = chartSegments([0, 10, null, 5, 10], 10);

    expect(segments).toHaveLength(2);
    expect(segments[0].split(' ')).toHaveLength(2);
    expect(segments[1].split(' ')).toHaveLength(2);
    // The maximum sits at the top padding, zero on the baseline.
    expect(segments[0].split(' ')[0]).toMatch(/,94\.0$/);
    expect(segments[0].split(' ')[1]).toMatch(/,6\.0$/);
  });

  it('draws nothing without values and does not divide by zero', () => {
    expect(chartSegments([], 0)).toEqual([]);
    expect(chartSegments([0, 0], 0)).toHaveLength(1);
    expect(chartSegments([null, null], 5)).toEqual([]);
  });

  it('exposes the maximum of all the series', () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(LineChartComponent);
    fixture.componentRef.setInput('series', [
      { label: 'a', color: '#000', values: [1, 4, null] },
      { label: 'b', color: '#111', values: [2.5, 9.123, 3] },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.max()).toBe(9.12);
    expect(fixture.nativeElement.querySelectorAll('polyline').length).toBeGreaterThanOrEqual(2);
    expect(fixture.nativeElement.textContent).toContain('max 9.12');
  });
});
