import { HttpErrorResponse } from '@angular/common/http';
import type { EChartsCoreOption } from 'echarts/core';
import {
  SoCampaign,
  SoComplianceStatus,
  SoLiveAnomaly,
  SoModuleState,
  SoProblem,
  SoSeriesPoint,
  SoSlaStatus,
  SoSoiling,
  SoCompliance,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): read and maintain plants, telemetry, thermography, washing and compliance. */
export const SOLAR_OM_MODULE = 'solar_om';

/** Module key of the `bill` ability: generation of the FatturaPA / QR-bill documents. */
export const SOLAR_OM_BILLING_MODULE = 'solar_om_billing';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface SoOutcome {
  ok: boolean;
  /** Translation key of the refusal (`solarOm.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent, for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  context: Record<string, string | number>;
}

export const SO_OK: SoOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

export type SoResult<T> = SoOutcome & { value: T | null };

export function errorKey(code: string | null | undefined): string {
  return `solarOm.error.${code ? code : 'generic'}`;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export function failureOf(error: unknown): SoOutcome {
  const problem: SoProblem | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as SoProblem)
      : null;
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];

  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

/** Runs a call and turns its failure into an outcome the screens can show; it never throws. */
export async function attempt<T>(call: () => Promise<T>): Promise<SoResult<T>> {
  try {
    return { ...SO_OK, value: await call() };
  } catch (error) {
    return { ...failureOf(error), value: null };
  }
}

// --- Numbers and dates ---

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function dateParam(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayParam(now: Date = new Date()): string {
  return dateParam(now);
}

/** The date `days` before (negative: after) a reference day. */
export function daysAgo(days: number, now: Date = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

  return dateParam(date);
}

export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

/** A signed percentage such as `+6.4%`; null shows a dash. */
export function signedPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) {
    return '—';
  }
  const text = value.toFixed(digits);

  return `${value > 0 ? '+' : ''}${text}%`;
}

export function percent(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined ? '—' : `${value.toFixed(digits)}%`;
}

/** Saves a downloaded file through a temporary link. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// --- Colours and tags ---

/** Colour of a module on the thermographic map: healthy green, hot spot red, bypass diode orange, PID / delamination yellow, open string grey. */
export const MODULE_STATE_COLOR: Record<SoModuleState, string> = {
  healthy: '#52c41a',
  hot_spot: '#f5222d',
  bypass_diode: '#fa8c16',
  pid_delamination: '#fadb14',
  open_string: '#8c8c8c',
};

export const MODULE_STATES: SoModuleState[] = [
  'healthy',
  'hot_spot',
  'bypass_diode',
  'pid_delamination',
  'open_string',
];

export function complianceColor(status: SoComplianceStatus): string {
  switch (status) {
    case 'overdue':
      return 'red';
    case 'expiring_soon':
      return 'orange';
    case 'submitted':
      return 'blue';
    default:
      return 'green';
  }
}

export function slaColor(status: SoSlaStatus): string {
  return status === 'below' ? 'red' : status === 'ok' ? 'green' : 'default';
}

export function campaignColor(status: SoCampaign['status']): string {
  switch (status) {
    case 'proposed':
      return 'gold';
    case 'scheduled':
      return 'blue';
    case 'executed':
      return 'cyan';
    case 'certified':
      return 'green';
    default:
      return 'default';
  }
}

/** Urgency text of a countdown: negative days are overdue. */
export function countdown(daysLeft: number): { overdue: boolean; days: number } {
  return { overdue: daysLeft < 0, days: Math.abs(daysLeft) };
}

export function isAdmDeclaration(item: Pick<SoCompliance, 'compliance_type'>): boolean {
  return item.compliance_type === 'annual_customs_declaration_adm';
}

// --- Washing economics ---

/**
 * Pay-back of a washing in days: its cost over the money lost to soiling each day. Null when nothing is lost (or no cost).
 */
export function paybackDays(
  washingCost: number | null,
  dailyLossCost: number | null,
): number | null {
  if (washingCost === null || dailyLossCost === null || washingCost <= 0 || dailyLossCost <= 0) {
    return null;
  }

  return Math.ceil(washingCost / dailyLossCost);
}

export function lossLabel(anomaly: SoLiveAnomaly): string {
  return `solarOm.liveReason.${anomaly.reason}`;
}

// --- Charts ---

/** Labels the chart builders need, already translated by the screen. */
export interface ChartLabels {
  hPoa: string;
  expected: string;
  actual: string;
  pr: string;
  prCorrected: string;
  soiling: string;
  availability: string;
  curtailment: string;
  guarantee: string;
}

const base = (): EChartsCoreOption => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 56, right: 56, top: 40, bottom: 40 },
  legend: { top: 0 },
  xAxis: { type: 'category', boundaryGap: false },
});

export function energyChart(series: SoSeriesPoint[], labels: ChartLabels): EChartsCoreOption {
  return {
    ...base(),
    xAxis: { type: 'category', data: series.map((point) => point.date), boundaryGap: false },
    yAxis: [
      { type: 'value', name: 'kWh' },
      { type: 'value', name: 'kWh/m²', splitLine: { show: false } },
    ],
    series: [
      {
        name: labels.expected,
        type: 'line',
        data: series.map((p) => p.temperature_corrected_expected_energy_kwh),
        smooth: true,
      },
      {
        name: labels.actual,
        type: 'line',
        data: series.map((p) => p.actual_ac_energy_kwh),
        smooth: true,
      },
      {
        name: labels.hPoa,
        type: 'bar',
        yAxisIndex: 1,
        data: series.map((p) => p.h_poa_kwh_m2),
        itemStyle: { opacity: 0.35 },
      },
    ],
  };
}

export function prChart(series: SoSeriesPoint[], labels: ChartLabels): EChartsCoreOption {
  return {
    ...base(),
    xAxis: { type: 'category', data: series.map((point) => point.date), boundaryGap: false },
    yAxis: [
      { type: 'value', name: '%', min: 60, max: 100 },
      { type: 'value', name: '%', splitLine: { show: false } },
    ],
    series: [
      {
        name: labels.pr,
        type: 'line',
        data: series.map((p) => p.performance_ratio_pr),
        smooth: true,
      },
      {
        name: labels.prCorrected,
        type: 'line',
        data: series.map((p) => p.temperature_corrected_pr),
        smooth: true,
      },
      {
        name: labels.soiling,
        type: 'bar',
        yAxisIndex: 1,
        data: series.map((p) => p.soiling_loss_index_percent),
        itemStyle: { opacity: 0.4 },
      },
    ],
  };
}

export function availabilityChart(
  series: SoSeriesPoint[],
  guaranteed: number,
  labels: ChartLabels,
): EChartsCoreOption {
  return {
    ...base(),
    xAxis: { type: 'category', data: series.map((point) => point.date), boundaryGap: false },
    yAxis: [
      { type: 'value', name: '%', min: 90, max: 100 },
      { type: 'value', name: 'h', splitLine: { show: false } },
    ],
    series: [
      {
        name: labels.availability,
        type: 'line',
        data: series.map((p) => p.contractual_availability_percent),
        markLine: { symbol: 'none', data: [{ yAxis: guaranteed, name: labels.guarantee }] },
      },
      {
        name: labels.curtailment,
        type: 'bar',
        yAxisIndex: 1,
        data: series.map((p) => p.dso_curtailment_hours + p.force_majeure_hours),
        itemStyle: { opacity: 0.4 },
      },
    ],
  };
}

export function soilingChart(soiling: SoSoiling, labels: ChartLabels): EChartsCoreOption {
  return {
    ...base(),
    xAxis: { type: 'category', data: soiling.curve.map((point) => point.date), boundaryGap: false },
    yAxis: { type: 'value', name: '%', scale: true },
    series: [
      {
        name: labels.prCorrected,
        type: 'line',
        data: soiling.curve.map((point) => point.pr_corr),
        markLine:
          soiling.baseline_pr === null
            ? undefined
            : { symbol: 'none', data: [{ yAxis: soiling.baseline_pr, name: labels.pr }] },
      },
    ],
  };
}
