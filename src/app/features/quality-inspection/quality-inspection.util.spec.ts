import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { QiControlPlan, QiEightD, QiEightDAction, QiMeasurement, QiNcr, QiPlanParameter } from '@core';
import {
  actionKindOf,
  actionsOfKind,
  actionStatusColor,
  addCause,
  addWhy,
  attachmentOf,
  barPercent,
  canConcede,
  causeCount,
  cellKey,
  cellState,
  certificateLocaleFor,
  chartScale,
  contactLabel,
  copqTotal,
  cpkColor,
  disciplinePhase,
  draftFromMeasurements,
  draftsFromPlan,
  draftsToPayload,
  evaluateTolerance,
  failureOf,
  fishboneLayout,
  gaugeModel,
  groupEightDByDiscipline,
  groupNcrsByStatus,
  inspectionProgress,
  inspectionStatusColor,
  isActionOverdue,
  isEditable,
  ishikawaOf,
  isoDaysAgo,
  MAX_CAUSES,
  MAX_WHYS,
  measurementInputs,
  mergeOptions,
  moveItem,
  ncrStatusColor,
  newParameterDraft,
  nextDiscipline,
  normaliseIshikawa,
  normaliseProblem,
  normaliseWhys,
  parameterErrors,
  parseNumber,
  planErrors,
  polylinePoints,
  problemOf,
  removeCause,
  removeWhy,
  resultColor,
  rootCauseOf,
  sampleCountOf,
  severityColor,
  stageIcon,
} from './quality-inspection.util';

const quantitative = (overrides: Partial<QiPlanParameter> = {}): QiPlanParameter => ({
  id: 'p1',
  sequence: 1,
  name: 'Diameter',
  check_type: 'quantitative_measurement',
  nominal_value: 10,
  lower_limit: 9.9,
  upper_limit: 10.1,
  unit: 'mm',
  is_critical: false,
  ...overrides,
});

describe('tolerance evaluation', () => {
  it('passes a value between LSL and USL, limits included, and fails one outside', () => {
    expect(evaluateTolerance(10, 9.9, 10.1)).toBe('pass');
    expect(evaluateTolerance(9.9, 9.9, 10.1)).toBe('pass');
    expect(evaluateTolerance(10.1, 9.9, 10.1)).toBe('pass');
    expect(evaluateTolerance(9.89, 9.9, 10.1)).toBe('fail');
    expect(evaluateTolerance(10.11, 9.9, 10.1)).toBe('fail');
  });

  it('treats a missing limit as open and an empty value as not entered', () => {
    expect(evaluateTolerance(1000, 9.9, null)).toBe('pass');
    expect(evaluateTolerance(-1000, null, 10.1)).toBe('pass');
    expect(evaluateTolerance(5, 9.9, null)).toBe('fail');
    expect(evaluateTolerance(null, 9.9, 10.1)).toBe('empty');
  });

  it('parses a typed number with a comma or a point and refuses text', () => {
    expect(parseNumber('10,25')).toBe(10.25);
    expect(parseNumber(' 3.5 ')).toBe(3.5);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber(null)).toBeNull();
    expect(parseNumber(7)).toBe(7);
  });

  it('places the marks of the gauge and widens the axis to a value outside the band', () => {
    const inside = gaugeModel(9, 10, 11, 10);
    expect(inside.state).toBe('pass');
    expect(inside.lslPct).toBeLessThan(inside.nominalPct ?? 0);
    expect(inside.nominalPct).toBeLessThan(inside.uslPct ?? 0);
    expect(inside.valuePct).toBeCloseTo(inside.nominalPct ?? -1, 5);

    const outside = gaugeModel(9, 10, 11, 14);
    expect(outside.state).toBe('fail');
    expect(outside.max).toBeGreaterThan(14);
    expect(outside.valuePct).toBeGreaterThan(outside.uslPct ?? 100);

    expect(gaugeModel(null, null, null, null).state).toBe('empty');
  });
});

describe('measurement grid', () => {
  const pass = { id: 'p2', name: 'Look', check_type: 'pass_fail_visual' } as QiPlanParameter;

  it('judges a cell by its parameter: tolerance for a value, the choice for pass / fail', () => {
    expect(cellState(quantitative(), { value: '10.05', passed: null, note: '' })).toBe('pass');
    expect(cellState(quantitative(), { value: '10,5', passed: null, note: '' })).toBe('fail');
    expect(cellState(quantitative(), { value: '', passed: null, note: '' })).toBe('empty');
    expect(cellState(pass, { value: '', passed: false, note: '' })).toBe('fail');
    expect(cellState(pass, undefined)).toBe('empty');
  });

  it('sends only the filled cells and counts the progress and the failing ones', () => {
    const parameters = [quantitative(), pass];
    const draft = {
      'p1:1': { value: '10.0', passed: null, note: ' ok ' },
      'p1:2': { value: '11', passed: null, note: '' },
      'p1:3': { value: '', passed: null, note: '' },
      'p2:1': { value: '', passed: true, note: '' },
    };

    expect(measurementInputs(parameters, 3, draft)).toEqual([
      { parameter_id: 'p1', sample_index: 1, measured_value: 10, note: 'ok' },
      { parameter_id: 'p1', sample_index: 2, measured_value: 11, note: null },
      { parameter_id: 'p2', sample_index: 1, passed: true, note: null },
    ]);
    expect(inspectionProgress(parameters, 3, draft)).toEqual({
      expected: 6,
      filled: 3,
      failing: 1,
    });
  });

  it('lets only a failed, blocking and completed inspection be conceded', () => {
    expect(canConcede({ status: 'completed', result: 'fail', blocks_release: true })).toBe(true);
    expect(canConcede({ status: 'completed', result: 'fail', blocks_release: false })).toBe(false);
    expect(canConcede({ status: 'in_progress', result: 'pending', blocks_release: true })).toBe(
      false,
    );
    expect(canConcede({ status: 'completed', result: 'pass', blocks_release: false })).toBe(false);
  });
});

describe('control plan designer helpers', () => {
  it('builds the payload in list order and keeps tolerance fields only for quantitative parameters', () => {
    const rows = [
      {
        ...newParameterDraft(1, 'quantitative_measurement'),
        name: ' Length ',
        nominal: 5,
        lower: 4,
        upper: 6,
        unit: ' mm ',
      },
      {
        ...newParameterDraft(2, 'pass_fail_visual'),
        name: 'Look',
        nominal: 3,
        lower: 1,
        upper: 9,
        unit: 'x',
        critical: true,
      },
    ];
    const payload = draftsToPayload(rows);

    expect(payload[0]).toMatchObject({
      name: 'Length',
      sequence: 1,
      nominal_value: 5,
      lower_limit: 4,
      upper_limit: 6,
      unit: 'mm',
    });
    expect(payload[1]).toMatchObject({
      name: 'Look',
      sequence: 2,
      nominal_value: null,
      lower_limit: null,
      upper_limit: null,
      unit: null,
      is_critical: true,
    });
  });

  it('reorders rows without touching the original list', () => {
    const list = ['a', 'b', 'c'];

    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(list, 0, 5)).toEqual(['a', 'b', 'c']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('reports a missing name, a missing limit and inverted limits', () => {
    const row = newParameterDraft(1, 'quantitative_measurement');
    expect(parameterErrors(row)).toEqual([
      'QI.M.parameter_name_required',
      'QI.M.parameter_limit_required',
    ]);

    expect(parameterErrors({ ...row, name: 'X', lower: 5, upper: 1 })).toEqual([
      'QI.ERR.tolerance_limits_inverted',
    ]);
    expect(parameterErrors({ ...row, name: 'X', lower: 1, upper: 5 })).toEqual([]);
  });

  it('asks for a scope, the N of a periodic plan and the AQL of an ISO 2859 plan', () => {
    expect(planErrors([], null, null, 'every_unit', null, null)).toEqual([
      'QI.ERR.plan_scope_required',
    ]);
    expect(planErrors([], 'prod', null, 'periodic_every_n', null, null)).toEqual([
      'QI.ERR.sampling_every_n_required',
    ]);
    expect(planErrors([], null, 'cat', 'iso2859_aql', null, null)).toEqual(['QI.ERR.aql_invalid']);
    expect(planErrors([], 'prod', null, 'iso2859_aql', null, 1)).toEqual([]);
  });
});

describe('SPC colouring and chart scale', () => {
  it('colours Cpk red below 1.00, amber from 1.00 to below 1.33 and green from 1.33', () => {
    expect(cpkColor(0.5)).toBe('red');
    expect(cpkColor(0.999)).toBe('red');
    expect(cpkColor(1)).toBe('orange');
    expect(cpkColor(1.32)).toBe('orange');
    expect(cpkColor(1.33)).toBe('green');
    expect(cpkColor(2)).toBe('green');
    expect(cpkColor(null)).toBe('default');
  });

  it('maps higher values higher on the chart and spreads the series over the width', () => {
    const box = { width: 400, height: 200, padLeft: 20, padRight: 20, padTop: 10, padBottom: 10 };
    const scale = chartScale([1, 5, 3, null], box);

    expect(scale.y(5)).toBeLessThan(scale.y(1));
    expect(scale.x(0, 5)).toBe(20);
    expect(scale.x(4, 5)).toBe(380);
    expect(chartScale([], box).max).toBeGreaterThan(chartScale([], box).min);
  });
});

describe('5 Whys and Ishikawa', () => {
  it('caps the chain at seven rows and drops empty rows when normalising', () => {
    let chain = [] as ReturnType<typeof addWhy>;
    for (let index = 0; index < 10; index++) {
      chain = addWhy(chain);
    }
    expect(chain).toHaveLength(MAX_WHYS);

    expect(
      normaliseWhys([
        { why: ' Why 1 ', answer: ' Because ' },
        { why: '', answer: '' },
        { why: 'Why 2', answer: '' },
      ]),
    ).toEqual([
      { why: 'Why 1', answer: 'Because' },
      { why: 'Why 2', answer: '' },
    ]);
    expect(
      removeWhy(
        [
          { why: 'a', answer: '' },
          { why: 'b', answer: '' },
        ],
        0,
      ),
    ).toEqual([{ why: 'b', answer: '' }]);
  });

  it('takes the answer of the last answered row as the root cause', () => {
    expect(
      rootCauseOf([
        { why: 'a', answer: 'worn tool' },
        { why: 'b', answer: 'no maintenance plan' },
        { why: 'c', answer: '' },
      ]),
    ).toBe('no maintenance plan');
    expect(rootCauseOf([])).toBeNull();
  });

  it('keeps all six categories, adds a trimmed cause once and removes by position', () => {
    expect(Object.keys(ishikawaOf(null))).toEqual([
      'man',
      'machine',
      'material',
      'method',
      'measurement',
      'mother_nature',
    ]);

    let diagram = ishikawaOf({ man: ['tired'] });
    diagram = addCause(diagram, 'machine', '  worn spindle ');
    diagram = addCause(diagram, 'machine', 'worn spindle');
    diagram = addCause(diagram, 'machine', '   ');

    expect(diagram.machine).toEqual(['worn spindle']);
    expect(removeCause(diagram, 'man', 0).man).toEqual([]);
    expect(normaliseIshikawa({ method: [' a ', 'a', '', 'b'] }).method).toEqual(['a', 'b']);
  });

  it('lays the fishbone out with three bones above and three below the spine', () => {
    const layout = fishboneLayout(ishikawaOf({ man: ['a', 'b'], mother_nature: ['c'] }));
    const above = layout.bones.filter((bone) => bone.outerY < layout.spineY);
    const below = layout.bones.filter((bone) => bone.outerY > layout.spineY);

    expect(above.map((bone) => bone.category)).toEqual(['man', 'machine', 'material']);
    expect(below.map((bone) => bone.category)).toEqual(['method', 'measurement', 'mother_nature']);
    expect(layout.bones[0].causes).toHaveLength(2);
  });

  it('fills every 5W2H field when normalising the problem description', () => {
    const problem = normaliseProblem({ who: ' Line 3 ', what: 'Crack' });

    expect(problem.who).toBe('Line 3');
    expect(problem.how_many).toBe('');
    expect(Object.keys(problem)).toHaveLength(7);
  });
});

describe('8D helpers', () => {
  const eightD = (
    discipline: QiEightD['current_discipline'],
    status: QiEightD['status'] = 'open',
  ) => ({ id: discipline, current_discipline: discipline, status }) as QiEightD;

  it('groups the investigations by discipline and leaves out the cancelled ones', () => {
    const groups = groupEightDByDiscipline([
      eightD('d1'),
      eightD('d4'),
      eightD('d4'),
      eightD('d2', 'cancelled'),
    ]);

    expect(groups.d1).toHaveLength(1);
    expect(groups.d4).toHaveLength(2);
    expect(groups.d2).toHaveLength(0);
    expect(Object.keys(groups)).toHaveLength(8);
  });

  it('tells done, current and todo disciplines, and everything done once closed', () => {
    expect(disciplinePhase('d1', 'd3', 'open')).toBe('done');
    expect(disciplinePhase('d3', 'd3', 'in_progress')).toBe('current');
    expect(disciplinePhase('d5', 'd3', 'open')).toBe('todo');
    expect(disciplinePhase('d8', 'd8', 'closed')).toBe('done');
    expect(nextDiscipline('d7')).toBe('d8');
    expect(nextDiscipline('d8')).toBeNull();
  });

  it('maps D3, D5 and D7 to the kind of task they hold', () => {
    expect(actionKindOf('d3')).toBe('containment');
    expect(actionKindOf('d5')).toBe('corrective');
    expect(actionKindOf('d7')).toBe('preventive');
    expect(actionKindOf('d4')).toBeNull();
  });

  it('flags a task that is still to do and past its due date', () => {
    const now = new Date('2026-06-10T12:00:00');
    const task = (due: string | null, status: QiEightDAction['status']) => ({
      due_date: due,
      status,
    });

    expect(isActionOverdue(task('2026-06-09', 'open'), now)).toBe(true);
    expect(isActionOverdue(task('2026-06-10', 'in_progress'), now)).toBe(false);
    expect(isActionOverdue(task('2026-06-01', 'completed'), now)).toBe(false);
    expect(isActionOverdue(task(null, 'open'), now)).toBe(false);
  });
});

describe('boards, COPQ and misc', () => {
  it('groups the NCRs into the three board columns', () => {
    const ncr = (status: QiNcr['status']) => ({ id: status, status }) as QiNcr;
    const columns = groupNcrsByStatus([ncr('open'), ncr('open'), ncr('closed'), ncr('cancelled')]);

    expect(columns.open).toHaveLength(2);
    expect(columns.dispositioned).toHaveLength(0);
    expect(columns.closed).toHaveLength(1);
  });

  it('adds up the COPQ breakdown to the cent', () => {
    expect(
      copqTotal({
        scrap_cost: 10.1,
        rework_labor_cost: 20.2,
        rework_material_cost: 5.05,
        admin_cost: 1,
        return_cost: 0.1,
      }),
    ).toBe(36.45);
  });

  it('sizes the bars against the largest value with a visible minimum', () => {
    expect(barPercent(50, [100, 50])).toBe(50);
    expect(barPercent(100, [100, 50])).toBe(100);
    expect(barPercent(0.1, [100])).toBe(2);
    expect(barPercent(0, [100])).toBe(0);
    expect(barPercent(5, [])).toBe(0);
  });

  it('keeps the selected option of a picker when a new search no longer returns it', () => {
    const merged = mergeOptions([{ id: 'a', label: 'A' }], { b: 'B' }, ['b', 'a', null, 'c']);

    expect(merged).toEqual([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'c' },
    ]);
  });

  it('picks the certificate language from the UI language, English as the fallback', () => {
    expect(certificateLocaleFor('de-CH')).toBe('de');
    expect(certificateLocaleFor('fr')).toBe('fr');
    expect(certificateLocaleFor('it-IT')).toBe('it');
    expect(certificateLocaleFor('es')).toBe('en');
  });

  it('gives the ISO date of some days ago', () => {
    expect(isoDaysAgo(10, new Date('2026-06-20T10:00:00Z'))).toBe('2026-06-10');
  });
});

describe('API problems', () => {
  it('uses the error_key the API sends and falls back to QI.ERR.<code>', () => {
    const withKey = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'concession_notes_required', error_key: 'QI.ERR.concession_notes_required' },
      }),
    );
    expect(withKey.ok).toBe(false);
    expect(withKey.errorKey).toBe('QI.ERR.concession_notes_required');

    const withCode = failureOf(
      new HttpErrorResponse({ status: 422, error: { code: 'ncr_closed' } }),
    );
    expect(withCode.errorKey).toBe('QI.ERR.ncr_closed');
  });

  it('shows the first field error of a validation failure and a generic key for anything else', () => {
    const validation = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { message: 'x', errors: { title: ['The title is required.'] } },
      }),
    );
    expect(validation.errorKey).toBe('QI.M.error_generic');
    expect(validation.detail).toBe('The title is required.');

    expect(failureOf(new Error('boom')).errorKey).toBe('QI.M.error_generic');
    expect(problemOf(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();
    expect(
      failureOf(
        new HttpErrorResponse({
          status: 400,
          error: { detail: 'Bad req', context: { limit: 5, nested: { a: 1 } } },
        }),
      ),
    ).toMatchObject({ detail: 'Bad req', params: { limit: 5 } });
  });
});

describe('remaining quality inspection helpers', () => {
  it('handles parameter drafts from plans, sample counts, and measurement grids', () => {
    const plan = {
      parameters: [
        {
          id: 'p2',
          sequence: 2,
          name: 'Look',
          check_type: 'pass_fail_visual',
          nominal_value: null,
          lower_limit: null,
          upper_limit: null,
          unit: null,
          is_critical: true,
          instrument_type: null,
        },
        quantitative({ id: 'p1', sequence: 1, instrument_type: 'Caliper' }),
      ],
    } as QiControlPlan;

    const drafts = draftsFromPlan(plan, 10);
    expect(drafts.map((d) => d.uid)).toEqual([10, 11]);
    expect(drafts[0].name).toBe('Diameter');
    expect(drafts[1].unit).toBe('');

    expect(sampleCountOf({ sample_size: null } as never)).toBe(1);
    expect(sampleCountOf({ sample_size: 4 })).toBe(4);

    const measurements: QiMeasurement[] = [
      {
        parameter_id: 'p1',
        sample_index: 1,
        measured_value: 10.05,
        passed: true,
        note: null,
        has_attachment: false,
      } as QiMeasurement,
      {
        parameter_id: 'p2',
        sample_index: 1,
        measured_value: null,
        passed: false,
        note: 'scratch',
        has_attachment: true,
      } as QiMeasurement,
    ];
    const grid = draftFromMeasurements(measurements);
    expect(grid[cellKey('p1', 1)]).toEqual({ value: '10.05', passed: true, note: '' });
    expect(grid[cellKey('p2', 1)]).toEqual({ value: '', passed: false, note: 'scratch' });
    expect(attachmentOf(measurements, 'p2', 1)?.parameter_id).toBe('p2');
    expect(attachmentOf(measurements, 'p1', 1)).toBeNull();

    const fileParam = { id: 'p3', check_type: 'file_attachment' } as unknown as QiPlanParameter;
    expect(cellState(fileParam, { value: '', passed: null, note: '' })).toBe('empty');
    expect(measurementInputs([fileParam], 2, {})).toEqual([]);
    expect(inspectionProgress([fileParam], 2, {})).toEqual({ expected: 0, filled: 0, failing: 0 });
  });

  it('maps statuses, severities, stages, actions, polylines, and contacts', () => {
    expect(isEditable({ status: 'pending' })).toBe(true);
    expect(isEditable({ status: 'in_progress' })).toBe(true);
    expect(isEditable({ status: 'completed' })).toBe(false);

    expect(resultColor('pass')).toBe('green');
    expect(resultColor('conditional_pass')).toBe('gold');
    expect(resultColor('fail')).toBe('red');
    expect(resultColor('pending')).toBe('default');

    expect(inspectionStatusColor('in_progress')).toBe('blue');
    expect(inspectionStatusColor('completed')).toBe('green');
    expect(inspectionStatusColor('cancelled')).toBe('default');
    expect(inspectionStatusColor('pending')).toBe('gold');

    expect(severityColor('critical')).toBe('red');
    expect(severityColor('major')).toBe('orange');
    expect(severityColor('minor')).toBe('gold');

    expect(stageIcon('inbound_goods_receipt')).toBe('fa-solid fa-truck-ramp-box');
    expect(stageIcon('in_process_routing_operation')).toBe('fa-solid fa-gears');
    expect(stageIcon('final_production_output')).toBe('fa-solid fa-box-open');
    expect(stageIcon('shipping_dispatch' as never)).toBe('fa-solid fa-truck-fast');

    expect(actionStatusColor('completed')).toBe('green');
    expect(actionStatusColor('in_progress')).toBe('blue');
    expect(actionStatusColor('cancelled')).toBe('default');
    expect(actionStatusColor('open')).toBe('gold');

    expect(ncrStatusColor('closed')).toBe('green');
    expect(ncrStatusColor('dispositioned')).toBe('blue');
    expect(ncrStatusColor('cancelled')).toBe('default');
    expect(ncrStatusColor('open')).toBe('red');

    expect(
      actionsOfKind(
        {
          actions: [
            { kind: 'containment' } as QiEightDAction,
            { kind: 'corrective' } as QiEightDAction,
          ],
        },
        'containment',
      ),
    ).toHaveLength(1);

    expect(polylinePoints([{ x: 1.234, y: 5.678 }, { x: 10, y: 20 }])).toBe('1.23,5.68 10,20');

    const box = { width: 200, height: 100, padLeft: 10, padRight: 10, padTop: 10, padBottom: 10 };
    const flatScale = chartScale([5, 5], box);
    expect(flatScale.x(0, 1)).toBe(100);

    expect(normaliseWhys(null)).toEqual([]);
    expect(normaliseProblem(null).who).toBe('');

    const fullCauses = ishikawaOf({
      man: Array.from({ length: MAX_CAUSES }, (_, i) => `c${i}`),
    });
    expect(addCause(fullCauses, 'man', 'extra').man).toHaveLength(MAX_CAUSES);
    expect(causeCount(fullCauses)).toBe(MAX_CAUSES);
    expect(causeCount(null)).toBe(0);

    expect(contactLabel({ company_name: ' Acme ', first_name: 'A', last_name: 'B' })).toBe('Acme');
    expect(contactLabel({ company_name: null, first_name: 'Ada', last_name: 'Lovelace' })).toBe(
      'Ada Lovelace',
    );
  });
});
