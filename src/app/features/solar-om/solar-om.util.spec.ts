import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  attempt,
  availabilityChart,
  campaignColor,
  ChartLabels,
  complianceColor,
  countdown,
  daysAgo,
  dateParam,
  energyChart,
  errorKey,
  failureOf,
  isAdmDeclaration,
  MODULE_STATE_COLOR,
  MODULE_STATES,
  paybackDays,
  percent,
  prChart,
  signedPercent,
  slaColor,
  soilingChart,
  toNumber,
} from './solar-om.util';
import { soiling } from './solar-om.testing';

const labels: ChartLabels = {
  hPoa: 'hPoa',
  expected: 'expected',
  actual: 'actual',
  pr: 'pr',
  prCorrected: 'prCorrected',
  soiling: 'soiling',
  availability: 'availability',
  curtailment: 'curtailment',
  guarantee: 'guarantee',
};

const series = [
  {
    date: '2026-11-01',
    h_poa_kwh_m2: 4.2,
    expected_energy_kwh: 4000,
    temperature_corrected_expected_energy_kwh: 3900,
    actual_ac_energy_kwh: 3950,
    performance_ratio_pr: 82,
    temperature_corrected_pr: 84,
    soiling_loss_index_percent: 0,
    contractual_availability_percent: 99.5,
    dso_curtailment_hours: 1,
    force_majeure_hours: 0.5,
    lost_production_kwh: 0,
    bess_soh_percent: null,
  },
  {
    date: '2026-11-02',
    h_poa_kwh_m2: 4.0,
    expected_energy_kwh: 3800,
    temperature_corrected_expected_energy_kwh: 3700,
    actual_ac_energy_kwh: 3600,
    performance_ratio_pr: 80,
    temperature_corrected_pr: 82,
    soiling_loss_index_percent: 2,
    contractual_availability_percent: 98,
    dso_curtailment_hours: 0,
    force_majeure_hours: 0,
    lost_production_kwh: 100,
    bess_soh_percent: null,
  },
];

describe('solar O&M util', () => {
  it('formats the gain as a signed percentage and a dash for nothing', () => {
    expect(signedPercent(6.4)).toBe('+6.4%');
    expect(signedPercent(-1.25, 2)).toBe('-1.25%');
    expect(signedPercent(0)).toBe('0.0%');
    expect(signedPercent(null)).toBe('—');
    expect(percent(98.5, 2)).toBe('98.50%');
    expect(percent(undefined)).toBe('—');
  });

  it('turns the values of a form into numbers', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber('x')).toBeNull();
  });

  it('computes the dates the screens send', () => {
    const now = new Date(2026, 10, 28);

    expect(dateParam(now)).toBe('2026-11-28');
    expect(daysAgo(59, now)).toBe('2026-09-30');
    expect(daysAgo(-14, now)).toBe('2026-12-12');
  });

  it('computes the pay-back of a washing in days', () => {
    expect(paybackDays(3500, 208)).toBe(17);
    expect(paybackDays(100, 25)).toBe(4);
    expect(paybackDays(3500, 0)).toBeNull();
    expect(paybackDays(null, 10)).toBeNull();
  });

  it('colours the statuses', () => {
    expect(complianceColor('overdue')).toBe('red');
    expect(complianceColor('expiring_soon')).toBe('orange');
    expect(complianceColor('submitted')).toBe('blue');
    expect(complianceColor('compliant')).toBe('green');
    expect(slaColor('below')).toBe('red');
    expect(slaColor('ok')).toBe('green');
    expect(slaColor('no_data')).toBe('default');
    expect(campaignColor('proposed')).toBe('gold');
    expect(campaignColor('certified')).toBe('green');
    expect(campaignColor('cancelled')).toBe('default');
  });

  it('colours every thermal state of the module matrix', () => {
    expect(MODULE_STATES).toEqual([
      'healthy',
      'hot_spot',
      'bypass_diode',
      'pid_delamination',
      'open_string',
    ]);
    expect(new Set(Object.values(MODULE_STATE_COLOR)).size).toBe(5);
    expect(MODULE_STATE_COLOR.healthy).toBe('#52c41a');
    expect(MODULE_STATE_COLOR.hot_spot).toBe('#f5222d');
  });

  it('counts the days of a countdown and spots the ADM declaration', () => {
    expect(countdown(-5)).toEqual({ overdue: true, days: 5 });
    expect(countdown(18)).toEqual({ overdue: false, days: 18 });
    expect(isAdmDeclaration({ compliance_type: 'annual_customs_declaration_adm' })).toBe(true);
    expect(isAdmDeclaration({ compliance_type: 'customs_license_fee_adm' })).toBe(false);
  });

  it('keys the refusals of the API by their code', () => {
    expect(errorKey('campaign_not_executed')).toBe('solarOm.error.campaign_not_executed');
    expect(errorKey(null)).toBe('solarOm.error.generic');
  });

  it('reads the problem details of a failed call, with the field errors of a 422', () => {
    const problem = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'thermography_defect_type_invalid',
          detail: 'Row 2',
          context: { row: 2 },
          errors: { csv: ['Bad'] },
        },
      }),
    );

    expect(problem.ok).toBe(false);
    expect(problem.errorKey).toBe('solarOm.error.thermography_defect_type_invalid');
    expect(problem.detail).toBe('Bad');
    expect(problem.context).toEqual({ row: 2 });
    expect(failureOf(new Error('boom')).errorKey).toBe('solarOm.error.generic');
  });

  it('answers the value of a successful call and the failure of a refused one', async () => {
    const ok = await attempt(() => Promise.resolve(42));
    const refused = await attempt(() =>
      Promise.reject(
        new HttpErrorResponse({ status: 409, error: { code: 'defect_work_order_exists' } }),
      ),
    );

    expect(ok).toMatchObject({ ok: true, value: 42, errorKey: null });
    expect(refused).toMatchObject({
      ok: false,
      value: null,
      errorKey: 'solarOm.error.defect_work_order_exists',
    });
  });

  it('builds the energy chart with the expected and the actual energy and the irradiation', () => {
    const option = energyChart(series, labels) as {
      xAxis: { data: string[] };
      series: { name: string; data: unknown[] }[];
    };

    expect(option.xAxis.data).toEqual(['2026-11-01', '2026-11-02']);
    expect(option.series.map((item) => item.name)).toEqual(['expected', 'actual', 'hPoa']);
    expect(option.series[0].data).toEqual([3900, 3700]);
    expect(option.series[1].data).toEqual([3950, 3600]);
  });

  it('builds the performance ratio chart with the corrected ratio and the soiling index', () => {
    const option = prChart(series, labels) as { series: { name: string; data: unknown[] }[] };

    expect(option.series.map((item) => item.name)).toEqual(['pr', 'prCorrected', 'soiling']);
    expect(option.series[1].data).toEqual([84, 82]);
    expect(option.series[2].data).toEqual([0, 2]);
  });

  it('marks the guaranteed availability and stacks the curtailment hours on the availability chart', () => {
    const option = availabilityChart(series, 98.5, labels) as {
      series: { name: string; data: unknown[]; markLine?: { data: { yAxis: number }[] } }[];
    };

    expect(option.series[0].markLine?.data[0].yAxis).toBe(98.5);
    expect(option.series[1].data).toEqual([1.5, 0]);
  });

  it('draws the soiling curve against the clean panel baseline', () => {
    const option = soilingChart(soiling, labels) as {
      xAxis: { data: string[] };
      series: { markLine?: { data: { yAxis: number }[] } }[];
    };

    expect(option.xAxis.data).toHaveLength(3);
    expect(option.series[0].markLine?.data[0].yAxis).toBe(84);
    expect(
      (
        soilingChart({ ...soiling, baseline_pr: null }, labels) as {
          series: { markLine?: unknown }[];
        }
      ).series[0].markLine,
    ).toBeUndefined();
  });
});
