import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { EamWorkOrderStatus } from './eam.models';
import { asset, calendarItem, FAILURE_CODES, node, order, spare } from './eam.testing';
import {
  activeFilters,
  addChecklistTask,
  addDays,
  addLotoStep,
  allowedChildLevels,
  allStepsDone,
  assetStatusColor,
  attempt,
  availabilityColor,
  blankToNull,
  buildCalendarRows,
  calendarKindColor,
  canAssign,
  canCancel,
  canComplete,
  canConsumeParts,
  canMarkPendingParts,
  canSignLoto,
  canStart,
  canVerifyClose,
  checklistResults,
  cleanSteps,
  cleanTasks,
  CompletionDraft,
  completePayload,
  consumePayload,
  criticalityColor,
  criticalityLetter,
  daysBetween,
  descendantIds,
  downtimeSeconds,
  elapsedSeconds,
  failureCauses,
  failureLabel,
  failureModes,
  familyOf,
  filenameFromDisposition,
  filterTree,
  findNode,
  flattenTree,
  formatClock,
  formatMinutes,
  groupByStatus,
  isCompletionValid,
  isMachineStopped,
  isoDate,
  isTerminal,
  lotoSignPayload,
  mechanismFamilies,
  mechanismsOf,
  moveStep,
  normalizeQrInput,
  openBreakdownOf,
  outcomeColor,
  parseDay,
  pathTo,
  priorityColor,
  problemOf,
  qrPayload,
  rangeDays,
  removeStep,
  renumberSteps,
  rootCauseText,
  scheduleStatusColor,
  shortHash,
  spareHealthColor,
  startBlockedByLoto,
  stockBar,
  toggleStep,
  toTreeOptions,
  triggerFields,
  upsert,
  workOrderStatusColor,
} from './eam.util';

const tree = [
  node(
    'plant',
    [
      node('line1', [node('m1', [node('sub1')], { hierarchy_level: 'machine' })], {
        hierarchy_level: 'line',
      }),
      node('line2', [], { hierarchy_level: 'line', asset_code: 'LN-2', name: 'Packaging' }),
    ],
    { hierarchy_level: 'plant', asset_code: 'PL-1', name: 'Plant' },
  ),
];

describe('problem details', () => {
  it('reads the code from the title and the localised text from the detail', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { title: 'loto_permit_required', detail: 'Sign the LOTO first' },
    });

    expect(problemOf(error)).toEqual({
      code: 'loto_permit_required',
      detail: 'Sign the LOTO first',
      fields: [],
      context: null,
    });
  });

  it('falls back to the first validation message and lists the fields', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { message: ' ', errors: { asset_code: ['Required'], name: ['Too short'] } },
    });

    expect(problemOf(error)).toEqual({
      code: null,
      detail: 'Required',
      fields: ['asset_code', 'name'],
      context: null,
    });
  });

  it('is empty for anything else', () => {
    expect(problemOf(new Error('boom'))).toEqual({
      code: null,
      detail: null,
      fields: [],
      context: null,
    });
  });

  it('wraps a write in an outcome', async () => {
    expect(await attempt(async () => 5)).toEqual({ ok: true, problem: null, value: 5 });

    const failed = await attempt(async () => {
      throw new HttpErrorResponse({ status: 409, error: { detail: 'Conflict' } });
    });

    expect(failed.ok).toBe(false);
    expect(failed.problem?.detail).toBe('Conflict');
  });
});

describe('collections and filters', () => {
  it('upserts by id, new items first', () => {
    const items = [
      { id: 'a', n: 1 },
      { id: 'b', n: 2 },
    ];

    expect(upsert(items, { id: 'b', n: 9 })).toEqual([
      { id: 'a', n: 1 },
      { id: 'b', n: 9 },
    ]);
    expect(upsert(items, { id: 'c', n: 3 })[0]).toEqual({ id: 'c', n: 3 });
  });

  it('drops empty filters', () => {
    expect(activeFilters({ a: 'x', b: '', c: null, d: undefined, e: 0 })).toEqual({ a: 'x', e: 0 });
  });

  it('blanks text to null', () => {
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(null)).toBeNull();
    expect(blankToNull(' x ')).toBe('x');
  });
});

describe('dates', () => {
  it('formats and parses days without a time zone shift', () => {
    expect(isoDate(new Date(2026, 2, 5))).toBe('2026-03-05');
    expect(isoDate(parseDay('2026-12-31'))).toBe('2026-12-31');
  });

  it('adds days across months and counts the days between', () => {
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02');
    expect(addDays('2026-03-02', -2)).toBe('2026-02-28');
    expect(daysBetween('2026-03-01', '2026-03-11')).toBe(10);
    expect(daysBetween('2026-03-11', '2026-03-01')).toBe(-10);
  });

  it('lists the days of a range', () => {
    expect(rangeDays('2026-03-30', 3)).toEqual(['2026-03-30', '2026-03-31', '2026-04-01']);
    expect(rangeDays('2026-03-30', 0)).toEqual([]);
  });
});

describe('colours and badges', () => {
  it('maps the asset status', () => {
    expect(assetStatusColor('operational')).toBe('green');
    expect(assetStatusColor('under_maintenance')).toBe('orange');
    expect(assetStatusColor('breakdown_stopped')).toBe('red');
    expect(assetStatusColor('decommissioned')).toBe('default');
  });

  it('shows the letter and colour of the criticality class', () => {
    expect(criticalityLetter('A_CriticalBottleneck')).toBe('A');
    expect(criticalityLetter('B_Important')).toBe('B');
    expect(criticalityLetter('C_Standard')).toBe('C');
    expect(criticalityColor('A_CriticalBottleneck')).toBe('red');
    expect(criticalityColor('B_Important')).toBe('orange');
    expect(criticalityColor('C_Standard')).toBe('default');
  });

  it('maps priorities, work order statuses, health, schedule and outcome', () => {
    expect(priorityColor('CriticalLineStop')).toBe('red');
    expect(priorityColor('Low')).toBe('default');
    expect(workOrderStatusColor('LotoLocked')).toBe('purple');
    expect(workOrderStatusColor('VerifiedClosed')).toBe('success');
    expect(workOrderStatusColor('Cancelled')).toBe('default');
    expect(spareHealthColor('ok')).toBe('green');
    expect(spareHealthColor('low')).toBe('orange');
    expect(spareHealthColor('out')).toBe('red');
    expect(scheduleStatusColor('overdue')).toBe('red');
    expect(scheduleStatusColor('due_soon')).toBe('orange');
    expect(scheduleStatusColor('ok')).toBe('green');
    expect(outcomeColor('Compliant')).toBe('green');
    expect(outcomeColor('CompliantWithNotes')).toBe('gold');
    expect(outcomeColor('NonCompliantBlocked')).toBe('red');
  });

  it('grades the availability', () => {
    expect(availabilityColor(null)).toBe('default');
    expect(availabilityColor(97)).toBe('green');
    expect(availabilityColor(90)).toBe('orange');
    expect(availabilityColor(70)).toBe('red');
  });

  it('gives every calendar kind its own colour', () => {
    const colours = (
      ['production', 'preventive', 'breakdown', 'safety_inspection', 'capacity_block'] as const
    ).map(calendarKindColor);

    expect(new Set(colours).size).toBe(5);
  });
});

describe('asset hierarchy and tree navigation', () => {
  it('lists the levels an asset may take below a parent', () => {
    expect(allowedChildLevels(null)).toEqual([
      'plant',
      'department',
      'line',
      'machine',
      'subassembly',
    ]);
    expect(allowedChildLevels('line')).toEqual(['machine', 'subassembly']);
    expect(allowedChildLevels('subassembly')).toEqual([]);
  });

  it('flattens the tree depth first', () => {
    expect(flattenTree(tree).map((entry) => entry.id)).toEqual([
      'plant',
      'line1',
      'm1',
      'sub1',
      'line2',
    ]);
  });

  it('finds a node at any depth', () => {
    expect(findNode(tree, 'sub1')?.id).toBe('sub1');
    expect(findNode(tree, 'missing')).toBeNull();
  });

  it('returns the path from the root to a node', () => {
    expect(pathTo(tree, 'sub1').map((entry) => entry.id)).toEqual(['plant', 'line1', 'm1', 'sub1']);
    expect(pathTo(tree, 'plant').map((entry) => entry.id)).toEqual(['plant']);
    expect(pathTo(tree, 'missing')).toEqual([]);
  });

  it('collects a node with all its descendants', () => {
    expect([...descendantIds(tree, 'line1')].sort()).toEqual(['line1', 'm1', 'sub1']);
    expect(descendantIds(tree, 'missing').size).toBe(0);
  });

  it('filters the tree by code, name or tag and keeps the ancestors', () => {
    expect(filterTree(tree, '').map((entry) => entry.id)).toEqual(['plant']);
    const byName = filterTree(tree, 'packaging');

    expect(byName).toHaveLength(1);
    expect(byName[0]?.children.map((entry) => entry.id)).toEqual(['line2']);

    const byTag = filterTree(tree, 'EAM:M-sub1');

    expect(flattenTree(byTag).map((entry) => entry.id)).toEqual(['plant', 'line1', 'm1', 'sub1']);
    expect(filterTree(tree, 'nothing-matches')).toEqual([]);
  });

  it('builds the options of nz-tree with the expansion depth', () => {
    const options = toTreeOptions(tree, 1);

    expect(options[0]).toMatchObject({
      key: 'plant',
      title: 'PL-1 — Plant',
      isLeaf: false,
      expanded: true,
      criticality: 'B_Important',
    });
    expect(options[0]?.children[0]?.expanded).toBe(false);
    expect(options[0]?.children[1]?.isLeaf).toBe(true);
  });

  it('encodes the tag of the asset, generating the server default when it is missing', () => {
    expect(qrPayload({ asset_code: 'PR-1', asset_tag_qr: 'EAM:PR-1' })).toBe('EAM:PR-1');
    expect(qrPayload({ asset_code: 'PR-1', asset_tag_qr: null })).toBe('EAM:PR-1');
    expect(qrPayload({ asset_code: 'PR-1', asset_tag_qr: '  ' })).toBe('EAM:PR-1');
    expect(qrPayload(asset('x', { asset_tag_qr: 'CUSTOM-TAG' }))).toBe('CUSTOM-TAG');
  });

  it('normalises a scanned tag', () => {
    expect(normalizeQrInput(' EAM:PR-1\r\n')).toBe('EAM:PR-1');
    expect(normalizeQrInput('  \n ')).toBeNull();
  });
});

describe('downtime', () => {
  const now = new Date('2026-03-02T10:00:00Z');

  it('formats minutes and clocks', () => {
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(125)).toBe('2:05');
    expect(formatMinutes(0)).toBe('0:00');
    expect(formatClock(0)).toBe('00:00:00');
    expect(formatClock(3661)).toBe('01:01:01');
    expect(formatClock(90_000)).toBe('25:00:00');
    expect(formatClock(-5)).toBe('00:00:00');
  });

  it('counts the seconds since an instant', () => {
    expect(elapsedSeconds('2026-03-02T09:59:30Z', now)).toBe(30);
    expect(elapsedSeconds('2026-03-02T11:00:00Z', now)).toBe(0);
    expect(elapsedSeconds(null, now)).toBe(0);
  });

  it('runs the clock while the machine is stopped', () => {
    const stopped = order('1', { machine_stopped_at: '2026-03-02T08:30:00Z' });

    expect(downtimeSeconds(stopped, now)).toBe(5400);
    expect(isMachineStopped(stopped)).toBe(true);
  });

  it('freezes the downtime once the machine restarted', () => {
    const done = order('1', {
      machine_stopped_at: '2026-03-02T08:00:00Z',
      machine_restarted_at: '2026-03-02T09:00:00Z',
      actual_downtime_minutes: 45,
    });

    expect(downtimeSeconds(done, now)).toBe(2700);
    expect(isMachineStopped(done)).toBe(false);
    expect(downtimeSeconds({ ...done, actual_downtime_minutes: null }, now)).toBe(3600);
    expect(downtimeSeconds(order('2'), now)).toBe(0);
  });
});

describe('work order state machine', () => {
  const statuses: EamWorkOrderStatus[] = [
    'Open',
    'Assigned',
    'LotoLocked',
    'InProgress',
    'PendingParts',
    'Completed',
    'VerifiedClosed',
    'Cancelled',
  ];

  it('knows the terminal states', () => {
    expect(statuses.filter(isTerminal)).toEqual(['VerifiedClosed', 'Cancelled']);
  });

  it('allows the assignment while the work has not started', () => {
    expect(statuses.filter((status) => canAssign({ status }))).toEqual(['Open', 'Assigned']);
  });

  it('asks the LOTO sign-off only for an unsigned permit on a work order that has not started', () => {
    const base = { requires_loto: true, safety_permit_signed: false };

    expect(statuses.filter((status) => canSignLoto({ ...base, status }))).toEqual([
      'Open',
      'Assigned',
    ]);
    expect(canSignLoto({ status: 'Open', requires_loto: false, safety_permit_signed: false })).toBe(
      false,
    );
    expect(canSignLoto({ status: 'Open', requires_loto: true, safety_permit_signed: true })).toBe(
      false,
    );
  });

  it('blocks the start until the permit is signed', () => {
    const open = { status: 'Open' as const, requires_loto: true, safety_permit_signed: false };

    expect(startBlockedByLoto(open)).toBe(true);
    expect(canStart(open)).toBe(false);
    expect(canStart({ ...open, safety_permit_signed: true })).toBe(true);
    expect(canStart({ ...open, status: 'LotoLocked', safety_permit_signed: true })).toBe(true);
    expect(startBlockedByLoto({ requires_loto: false, safety_permit_signed: false })).toBe(false);
  });

  it('starts from open, assigned, loto locked and pending parts only', () => {
    const free = { requires_loto: false, safety_permit_signed: false };

    expect(statuses.filter((status) => canStart({ ...free, status }))).toEqual([
      'Open',
      'Assigned',
      'LotoLocked',
      'PendingParts',
    ]);
  });

  it('gates the other actions on the status', () => {
    expect(statuses.filter((status) => canMarkPendingParts({ status }))).toEqual(['InProgress']);
    expect(statuses.filter((status) => canComplete({ status }))).toEqual(['InProgress']);
    expect(statuses.filter((status) => canVerifyClose({ status }))).toEqual(['Completed']);
    expect(statuses.filter((status) => canConsumeParts({ status }))).toEqual([
      'InProgress',
      'PendingParts',
    ]);
    expect(statuses.filter((status) => canCancel({ status }))).toEqual(statuses.slice(0, 6));
  });

  it('groups the Kanban columns by status', () => {
    const groups = groupByStatus([
      order('1', { status: 'Open' }),
      order('2', { status: 'InProgress' }),
      order('3', { status: 'Open' }),
    ]);

    expect(groups.Open.map((entry) => entry.id)).toEqual(['1', '3']);
    expect(groups.InProgress).toHaveLength(1);
    expect(groups.Cancelled).toEqual([]);
    expect(Object.keys(groups)).toHaveLength(8);
  });
});

describe('plan editors', () => {
  it('shows the interval fields of each trigger type', () => {
    expect(triggerFields('CalendarDays')).toEqual({
      calendar: true,
      hours: false,
      strokes: false,
      iot: false,
    });
    expect(triggerFields('RunningHoursInterval').hours).toBe(true);
    expect(triggerFields('ProductionStrokesInterval').strokes).toBe(true);
    expect(triggerFields('IoTThreshold_Mod163').iot).toBe(true);
    expect(triggerFields('IoTThreshold_Mod163').calendar).toBe(false);
  });

  it('renumbers, moves and removes the steps of a checklist', () => {
    const steps = [
      { step: 1, description: 'a', mandatory: true },
      { step: 2, description: 'b', mandatory: false },
      { step: 3, description: 'c', mandatory: true },
    ];

    expect(moveStep(steps, 2, -1).map((entry) => entry.description)).toEqual(['a', 'c', 'b']);
    expect(moveStep(steps, 2, -1).map((entry) => entry.step)).toEqual([1, 2, 3]);
    expect(moveStep(steps, 0, -1).map((entry) => entry.description)).toEqual(['a', 'b', 'c']);
    expect(moveStep(steps, 2, 1).map((entry) => entry.description)).toEqual(['a', 'b', 'c']);
    expect(removeStep(steps, 0).map((entry) => entry.step)).toEqual([1, 2]);
    expect(renumberSteps([{ step: 7 }, { step: 3 }]).map((entry) => entry.step)).toEqual([1, 2]);
  });

  it('adds blank steps and drops them before saving', () => {
    const tasks = addChecklistTask(addChecklistTask([]));

    expect(tasks).toEqual([
      { step: 1, description: '', mandatory: true },
      { step: 2, description: '', mandatory: true },
    ]);
    expect(
      cleanTasks([...tasks, { step: 3, description: ' Check oil ', mandatory: false }]),
    ).toEqual([{ step: 1, description: 'Check oil', mandatory: false }]);
    expect(addLotoStep([{ step: 1, text: 'Isolate' }])).toEqual([
      { step: 1, text: 'Isolate' },
      { step: 2, text: '' },
    ]);
    expect(
      cleanSteps([
        { step: 1, text: ' ' },
        { step: 2, text: ' Lock ' },
      ]),
    ).toEqual([{ step: 1, text: 'Lock' }]);
  });
});

describe('ISO 14224 taxonomy', () => {
  it('lists the failure modes, the mechanism families, the causes and the equipment classes apart', () => {
    expect(failureModes(FAILURE_CODES).map((code) => code.code)).toEqual(['FM-BRD', 'FM-LOO']);
    expect(mechanismFamilies(FAILURE_CODES).map((code) => code.code)).toEqual([
      'FMC-MECHANICAL',
      'FMC-MATERIAL',
    ]);
    expect(failureCauses(FAILURE_CODES).map((code) => code.code)).toEqual([
      'FCS-LUBRICATION',
      'FCS-AGEING',
    ]);
  });

  it('lists the mechanisms below a family only', () => {
    expect(mechanismsOf(FAILURE_CODES, 'FMC-MECHANICAL').map((code) => code.code)).toEqual([
      'FMC-LEAKAGE',
      'FMC-VIBRATION',
    ]);
    expect(mechanismsOf(FAILURE_CODES, 'FMC-MATERIAL').map((code) => code.code)).toEqual([
      'FMC-WEAR',
    ]);
    expect(mechanismsOf(FAILURE_CODES, null)).toEqual([]);
    expect(mechanismsOf(FAILURE_CODES, 'FM-BRD')).toEqual([]);
  });

  it('finds the family of a mechanism', () => {
    expect(familyOf(FAILURE_CODES, 'FMC-WEAR')).toBe('FMC-MATERIAL');
    expect(familyOf(FAILURE_CODES, 'FMC-MATERIAL')).toBeNull();
    expect(familyOf(FAILURE_CODES, null)).toBeNull();
  });

  it('labels a code, falling back to the code itself', () => {
    expect(failureLabel(FAILURE_CODES, 'FMC-WEAR')).toBe('Wear');
    expect(failureLabel(FAILURE_CODES, 'FM-NEW')).toBe('FM-NEW');
    expect(failureLabel(FAILURE_CODES, null)).toBeNull();
  });

  it('puts the labels of the mechanism and the cause in front of the root cause text', () => {
    expect(rootCauseText(['Wear', 'Lubrication'], 'Seal worn out')).toBe(
      'Wear / Lubrication: Seal worn out',
    );
    expect(rootCauseText(['Wear', null], ' ')).toBe('Wear');
    expect(rootCauseText([null, null], ' Seal worn out ')).toBe('Seal worn out');
    expect(rootCauseText([], null)).toBeNull();
  });
});

describe('refused second breakdown', () => {
  it('offers the work order that is already open', () => {
    const refusal = new HttpErrorResponse({
      status: 409,
      error: {
        title: 'breakdown_already_open',
        detail: 'A breakdown is already open',
        context: { work_order_id: 'w7' },
      },
    });

    expect(problemOf(refusal).context).toEqual({ work_order_id: 'w7' });
    expect(openBreakdownOf(problemOf(refusal))).toBe('w7');
  });

  it('offers nothing for another refusal or without the id', () => {
    const other = new HttpErrorResponse({
      status: 422,
      error: { title: 'asset_decommissioned', context: { work_order_id: 'w7' } },
    });
    const noId = new HttpErrorResponse({ status: 409, error: { title: 'breakdown_already_open' } });

    expect(openBreakdownOf(problemOf(other))).toBeNull();
    expect(openBreakdownOf(problemOf(noId))).toBeNull();
    expect(openBreakdownOf(null)).toBeNull();
  });
});

describe('spares', () => {
  it('draws the stock bar against the minimum marker', () => {
    expect(stockBar(spare('1', { on_hand: 2, min_stock_threshold: 4 }))).toEqual({
      fill: 25,
      marker: 50,
    });
    expect(stockBar(spare('1', { on_hand: 20, min_stock_threshold: 4 }))).toEqual({
      fill: 100,
      marker: 20,
    });
    expect(stockBar(spare('1', { on_hand: 0, min_stock_threshold: 0 }))).toEqual({
      fill: 0,
      marker: 0,
    });
  });
});

describe('calendar rows', () => {
  const from = '2026-03-02';

  it('places the bars on the day grid and clamps them to the range', () => {
    const rows = buildCalendarRows(
      [
        calendarItem('a', { starts_at: '2026-03-03T08:00:00Z', ends_at: '2026-03-04T17:00:00Z' }),
        calendarItem('early', {
          starts_at: '2026-02-27T08:00:00Z',
          ends_at: '2026-03-03T08:00:00Z',
        }),
        calendarItem('outside', {
          starts_at: '2026-04-01T08:00:00Z',
          ends_at: '2026-04-02T08:00:00Z',
        }),
      ],
      ['wc1'],
      from,
      7,
    );

    expect(rows).toHaveLength(1);
    const bars = rows[0]?.bars ?? [];

    expect(bars.map((bar) => bar.item.id).sort()).toEqual(['a', 'early']);
    expect(bars.find((bar) => bar.item.id === 'a')).toMatchObject({ column: 2, span: 2 });
    expect(bars.find((bar) => bar.item.id === 'early')).toMatchObject({ column: 1, span: 2 });
  });

  it('stacks overlapping bars in lanes', () => {
    const rows = buildCalendarRows(
      [
        calendarItem('a', { starts_at: '2026-03-02T08:00:00Z', ends_at: '2026-03-04T08:00:00Z' }),
        calendarItem('b', { starts_at: '2026-03-03T08:00:00Z', ends_at: '2026-03-03T18:00:00Z' }),
        calendarItem('c', { starts_at: '2026-03-05T08:00:00Z', ends_at: '2026-03-05T18:00:00Z' }),
      ],
      ['wc1'],
      from,
      7,
    );
    const lanes = Object.fromEntries((rows[0]?.bars ?? []).map((bar) => [bar.item.id, bar.lane]));

    expect(lanes).toEqual({ a: 0, b: 1, c: 0 });
    expect(rows[0]?.lanes).toBe(2);
  });

  it('runs an item without an end to the end of the range', () => {
    const rows = buildCalendarRows(
      [
        calendarItem('open', {
          kind: 'breakdown',
          starts_at: '2026-03-04T08:00:00Z',
          ends_at: null,
        }),
      ],
      ['wc1'],
      from,
      7,
    );

    expect(rows[0]?.bars[0]).toMatchObject({ column: 3, span: 5 });
  });

  it('keeps one row per work centre and adds a row for the items without one', () => {
    const rows = buildCalendarRows(
      [calendarItem('a', { work_center_id: 'wc2' }), calendarItem('b', { work_center_id: null })],
      ['wc1', 'wc2'],
      from,
      7,
    );

    expect(rows.map((row) => row.workCenterId)).toEqual(['wc1', 'wc2', null]);
    expect(rows[0]?.bars).toEqual([]);
    expect(rows[0]?.lanes).toBe(1);
    expect(rows[2]?.bars[0]?.item.id).toBe('b');
  });
});

describe('LOTO sign-off, parts and completion payloads', () => {
  const steps = [
    { step: 1, text: 'Isolate' },
    { step: 2, text: 'Lock' },
  ];

  it('toggles the steps keeping them sorted', () => {
    expect(toggleStep([], 2, true)).toEqual([2]);
    expect(toggleStep([2], 1, true)).toEqual([1, 2]);
    expect(toggleStep([1, 2], 1, false)).toEqual([2]);
    expect(toggleStep([1], 1, true)).toEqual([1]);
  });

  it('needs every step of the procedure for the sign-off', () => {
    expect(allStepsDone(steps, [1])).toBe(false);
    expect(allStepsDone(steps, [2, 1])).toBe(true);
    expect(allStepsDone([], [])).toBe(false);
  });

  it('builds the sign-off payload', () => {
    expect(lotoSignPayload([2, 1], ' PAD-9 ', [' IMG-1 ', ' '], ' J. Doe ')).toEqual({
      completed_steps: [1, 2],
      padlock_reference: 'PAD-9',
      photo_references: ['IMG-1'],
      signature: 'J. Doe',
    });
    expect(lotoSignPayload([1], '', [], 'x')).toEqual({ completed_steps: [1], signature: 'x' });
  });

  it('builds the consumption payload without the incomplete rows', () => {
    expect(
      consumePayload([
        { warehouse_item_id: 'i1', warehouse_id: 'w1', consumed_qty: 2, unit_cost: 3.5 },
        { warehouse_item_id: 'i2', warehouse_id: null, consumed_qty: 1, unit_cost: null },
        { warehouse_item_id: null, warehouse_id: null, consumed_qty: 1, unit_cost: null },
        { warehouse_item_id: 'i3', warehouse_id: null, consumed_qty: 0, unit_cost: null },
      ]),
    ).toEqual({
      parts: [
        { warehouse_item_id: 'i1', warehouse_id: 'w1', consumed_qty: 2, unit_cost: 3.5 },
        { warehouse_item_id: 'i2', consumed_qty: 1 },
      ],
    });
  });

  const draft = (overrides: Partial<CompletionDraft> = {}): CompletionDraft => ({
    failureCode: null,
    failureRequired: false,
    mechanism: null,
    cause: null,
    rootCause: null,
    resolutionNotes: null,
    laborHours: 2,
    laborCost: null,
    vendorCost: null,
    operatorSignature: 'Op',
    technicianSignature: 'Tech',
    restartedAt: null,
    recordInspection: false,
    inspectionOutcome: null,
    inspectorName: null,
    inspectorBody: null,
    nextInspection: null,
    ...overrides,
  });

  it('needs labour hours and both signatures to complete', () => {
    expect(isCompletionValid(draft())).toBe(true);
    expect(isCompletionValid(draft({ laborHours: null }))).toBe(false);
    expect(isCompletionValid(draft({ operatorSignature: ' ' }))).toBe(false);
    expect(isCompletionValid(draft({ technicianSignature: '' }))).toBe(false);
  });

  it('needs the failure mode to complete a breakdown', () => {
    expect(isCompletionValid(draft({ failureRequired: true }))).toBe(false);
    expect(isCompletionValid(draft({ failureRequired: true, failureCode: 'FM-BRD' }))).toBe(true);
    expect(isCompletionValid(draft({ failureRequired: false }))).toBe(true);
  });

  it('puts the labels of the mechanism and the cause in front of the root cause', () => {
    expect(
      completePayload(draft({ failureCode: 'FM-BRD', rootCause: 'Seal worn out' }), [
        'Wear',
        'Lubrication',
      ]),
    ).toMatchObject({
      failure_code_iso14224: 'FM-BRD',
      root_cause_analysis: 'Wear / Lubrication: Seal worn out',
    });
    expect(completePayload(draft(), ['Wear', null])).toMatchObject({ root_cause_analysis: 'Wear' });
  });

  it('needs the outcome and the inspector when an inspection is recorded', () => {
    expect(isCompletionValid(draft({ recordInspection: true }))).toBe(false);
    expect(
      isCompletionValid(
        draft({ recordInspection: true, inspectionOutcome: 'Compliant', inspectorName: 'X' }),
      ),
    ).toBe(true);
  });

  it('builds the completion payload with only the filled optional fields', () => {
    expect(completePayload(draft())).toEqual({
      internal_labor_hours: 2,
      operator_signature: 'Op',
      technician_signature: 'Tech',
    });

    const full = completePayload(
      draft({
        failureCode: 'PU-LEA',
        rootCause: ' Worn seal ',
        resolutionNotes: 'Replaced',
        laborCost: 80,
        vendorCost: 120,
        restartedAt: new Date('2026-03-02T10:00:00Z'),
        recordInspection: true,
        inspectionOutcome: 'CompliantWithNotes',
        inspectorName: 'A. Rossi',
        inspectorBody: 'SUVA',
        nextInspection: new Date(2027, 2, 2),
      }),
    );

    expect(full).toMatchObject({
      failure_code_iso14224: 'PU-LEA',
      root_cause_analysis: 'Worn seal',
      resolution_notes: 'Replaced',
      internal_labor_cost: 80,
      external_vendor_cost: 120,
      machine_restarted_at: '2026-03-02T10:00:00.000Z',
      inspection_outcome: 'CompliantWithNotes',
      inspector_name: 'A. Rossi',
      inspector_license_or_body: 'SUVA',
      next_mandatory_inspection_date: '2027-03-02',
    });
  });
});

describe('safety register helpers', () => {
  it('shortens a hash for a cell', () => {
    const hash = 'abcdef0123456789abcdef0123456789';

    expect(shortHash(hash)).toBe('abcdef0123…456789');
    expect(shortHash('short')).toBe('short');
    expect(shortHash(null)).toBe('—');
  });

  it('starts every checklist step unchecked', () => {
    expect(
      checklistResults([
        { step: 1, text: 'a' },
        { step: 2, text: 'b' },
      ]),
    ).toEqual({ '1': false, '2': false });
  });
});

describe('files', () => {
  it('reads the file name of a Content-Disposition header', () => {
    expect(filenameFromDisposition('attachment; filename="register.pdf"', 'x.pdf')).toBe(
      'register.pdf',
    );
    expect(filenameFromDisposition('attachment; filename=register.pdf', 'x.pdf')).toBe(
      'register.pdf',
    );
    expect(filenameFromDisposition("attachment; filename*=UTF-8''reg%C3%A8.pdf", 'x.pdf')).toBe(
      'regè.pdf',
    );
    expect(filenameFromDisposition(null, 'x.pdf')).toBe('x.pdf');
    expect(filenameFromDisposition('inline', 'x.pdf')).toBe('x.pdf');
  });
});
