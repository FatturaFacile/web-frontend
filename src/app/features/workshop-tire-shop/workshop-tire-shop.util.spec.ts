import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { WtsDamageMark, WtsLabel, WtsTimeLog } from '@core';
import {
  label,
  lookupResult,
  plannerBooking,
  readiness,
  warehouseMap,
} from './workshop-tire-shop.testing';
import {
  addDays,
  alertColor,
  alertKey,
  allBins,
  attempt,
  binState,
  binUtilisation,
  blankToNull,
  bookingsOn,
  canMove,
  canTransition,
  CODE_BY_WHEEL,
  countdownOf,
  dateOf,
  dayWindow,
  daysUntil,
  DEFAULT_TREAD,
  defaultEnd,
  depthField,
  depthsOf,
  failureOf,
  feedbackOf,
  firstValidationMessage,
  formatMinutes,
  hourMarks,
  inspectionColor,
  inspectionStatusFor,
  inspectionYears,
  isMonthDay,
  logMinutes,
  markerFromPointer,
  markerToSvg,
  marksPerZone,
  moveBooking,
  normalizePlate,
  offsetPercent,
  openTimeLog,
  parseWindows,
  pickingTiming,
  placementOf,
  regulatoryKind,
  regulatoryNoteKey,
  rowIndexAt,
  ruleKeyOf,
  shelvesOf,
  splitInvoiceLines,
  startOfWeek,
  startTimeLog,
  stopTimeLogs,
  tireLineComplete,
  tiresReady,
  timeAtOffset,
  toNumber,
  totalMinutes,
  treadAlerts,
  vehicleLabel,
  vehiclePayloadFromSpec,
  WHEEL_BY_CODE,
  WHEEL_ORDER,
  wheelSeverity,
  WTS_OK,
  ymd,
  zoneAt,
  zplFields,
  zplFileContent,
  zplFileName,
} from './workshop-tire-shop.util';

describe('workshop tire shop util: outcomes', () => {
  it('turns a problem into the text the API translated and its code', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { code: 'bay_overlap', detail: 'The bay MECH is taken.', context: { bay: 'MECH' } },
    });

    expect(failureOf(error)).toEqual({
      ok: false,
      message: 'The bay MECH is taken.',
      code: 'bay_overlap',
      context: { bay: 'MECH' },
    });
  });

  it('falls back to the first validation message and to nothing for a network error', () => {
    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { plate: ['Required'], vin: ['Bad'] } },
    });

    expect(failureOf(validation).message).toBe('Required');
    expect(firstValidationMessage({ errors: {} })).toBeNull();
    expect(firstValidationMessage(null)).toBeNull();
    expect(failureOf(new Error('offline'))).toMatchObject({ ok: false, message: null, code: null });
  });

  it('runs a write and reports success or the refusal', async () => {
    expect(await attempt(() => Promise.resolve(1))).toBe(WTS_OK);
    const refused = await attempt(() =>
      Promise.reject(
        new HttpErrorResponse({
          status: 403,
          error: { code: 'booking_link_invalid', detail: 'Link' },
        }),
      ),
    );

    expect(refused.code).toBe('booking_link_invalid');
  });

  it('builds the feedback of a screen: a success key, the API text, or the generic error key', () => {
    expect(feedbackOf(WTS_OK, 'workshopTireShop.message.vehicle_saved')).toEqual({
      type: 'success',
      key: 'workshopTireShop.message.vehicle_saved',
      text: null,
    });
    expect(feedbackOf({ ok: false, message: 'Refused', code: null, context: {} }, 'x')).toEqual({
      type: 'error',
      key: null,
      text: 'Refused',
    });
    expect(feedbackOf({ ok: false, message: null, code: null, context: {} }, 'x').key).toBe(
      'workshopTireShop.general.error',
    );
  });

  it('normalises numbers, blanks and plates', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' x ')).toBe('x');
    expect(normalizePlate('zh 123-456')).toBe('ZH123456');
  });
});

describe('workshop tire shop util: dates', () => {
  it('formats and shifts calendar days', () => {
    expect(ymd(new Date(2026, 2, 5))).toBe('2026-03-05');
    expect(ymd(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
    expect(ymd(startOfWeek(new Date(2026, 2, 5)))).toBe('2026-03-02');
    expect(ymd(startOfWeek(new Date(2026, 2, 8)))).toBe('2026-03-02');
    expect(dateOf('nonsense')).toBeNull();
    expect(dateOf(null)).toBeNull();
  });

  it('counts the days to an inspection, negative once overdue', () => {
    const today = new Date(2026, 5, 10);

    expect(daysUntil('2026-06-10', today)).toBe(0);
    expect(daysUntil('2026-06-25', today)).toBe(15);
    expect(daysUntil('2026-06-01', today)).toBe(-9);
    expect(daysUntil(null, today)).toBeNull();
    expect(daysUntil('bad', today)).toBeNull();
  });
});

describe('workshop tire shop util: inspection countdown and rule indicator', () => {
  it('uses the thresholds of the API: overdue, critical to 15 days, warning to 60 days', () => {
    expect(inspectionStatusFor(null)).toBe('unknown');
    expect(inspectionStatusFor(-1)).toBe('overdue');
    expect(inspectionStatusFor(0)).toBe('critical');
    expect(inspectionStatusFor(15)).toBe('critical');
    expect(inspectionStatusFor(16)).toBe('warning');
    expect(inspectionStatusFor(60)).toBe('warning');
    expect(inspectionStatusFor(61)).toBe('ok');
  });

  it('gives each status a colour and the countdown the right text key', () => {
    expect(
      ['ok', 'warning', 'critical', 'overdue', 'unknown'].map((status) =>
        inspectionColor(status as never),
      ),
    ).toEqual(['green', 'gold', 'orange', 'red', 'default']);
    expect(countdownOf(12)).toEqual({
      key: 'workshopTireShop.vehicle.inspectionIn',
      params: { days: 12 },
    });
    expect(countdownOf(-3)).toEqual({
      key: 'workshopTireShop.vehicle.inspectionOverdue',
      params: { days: 3 },
    });
    expect(countdownOf(null)).toBeNull();
  });

  it('names the rule from the key of the API or the rule code', () => {
    expect(ruleKeyOf('ch_mfk_5_3_2', 'workshopTireShop.rule.ch_mfk_5_3_2')).toBe(
      'workshopTireShop.rule.ch_mfk_5_3_2',
    );
    expect(ruleKeyOf('it_revisione_4_2')).toBe('workshopTireShop.rule.it_revisione_4_2');
    expect(ruleKeyOf(null)).toBeNull();
  });

  it('lists the years of the next inspections: 5-3-2 gives 5, 8, 10 and 4-2 gives 4, 6, 8', () => {
    expect(inspectionYears(5, [3, 2])).toEqual([5, 8, 10]);
    expect(inspectionYears(4, [2])).toEqual([4, 6, 8]);
    expect(inspectionYears(null, [])).toEqual([]);
  });
});

describe('workshop tire shop util: four corner tire widget', () => {
  it('maps AS, AD, PS, PD to the wheel fields of the API', () => {
    expect(WHEEL_BY_CODE).toEqual({ AS: 'fl', AD: 'fr', PS: 'rl', PD: 'rr' });
    expect(CODE_BY_WHEEL).toEqual({ fl: 'AS', fr: 'AD', rl: 'PS', rr: 'PD' });
    expect(WHEEL_ORDER.map((wheel) => depthField(wheel))).toEqual([
      'tread_depth_fl_mm',
      'tread_depth_fr_mm',
      'tread_depth_rl_mm',
      'tread_depth_rr_mm',
    ]);
    expect(depthsOf({ tread_depth_fl_mm: 5, tread_depth_rr_mm: 1 })).toEqual({
      fl: 5,
      fr: null,
      rl: null,
      rr: 1,
    });
  });

  it('flags a wheel below the legal minimum as a danger on every season', () => {
    const depths = { fl: 1.5, fr: 5, rl: null, rr: 8 };

    for (const season of ['winter', 'summer', 'all_season'] as const) {
      const alerts = treadAlerts(depths, season);

      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({
        code: 'tread.below_legal_minimum',
        severity: 'danger',
        wheel: 'fl',
        positionCode: 'AS',
        depth: 1.5,
        threshold: 1.6,
      });
    }
  });

  it('does not flag a wheel that sits exactly on the legal minimum of a summer set', () => {
    expect(treadAlerts({ fl: 1.6, fr: null, rl: null, rr: null }, 'summer')).toEqual([]);
  });

  it('warns below the winter recommendation on winter and all season sets only', () => {
    const depths = { fl: 3.9, fr: 4, rl: 2, rr: 1 };

    expect(
      treadAlerts(depths, 'winter').map((alert) => [alert.positionCode, alert.severity]),
    ).toEqual([
      ['AS', 'warning'],
      ['PS', 'warning'],
      ['PD', 'danger'],
    ]);
    expect(treadAlerts(depths, 'all_season')).toHaveLength(3);
    expect(treadAlerts(depths, 'summer').map((alert) => alert.positionCode)).toEqual(['PD']);
    expect(treadAlerts(depths, null).map((alert) => alert.positionCode)).toEqual(['PD']);
  });

  it('takes the thresholds from the dictionary when it has them and keeps the documented fallback', () => {
    expect(DEFAULT_TREAD).toEqual({ legal_minimum_mm: 1.6, winter_recommended_mm: 4 });
    expect(
      treadAlerts({ fl: 3, fr: null, rl: null, rr: null }, 'winter', {
        legal_minimum_mm: 1.6,
        winter_recommended_mm: 3,
      }),
    ).toEqual([]);
    expect(
      treadAlerts({ fl: 2.4, fr: null, rl: null, rr: null }, 'summer', {
        legal_minimum_mm: 3,
        winter_recommended_mm: 4,
      })[0].severity,
    ).toBe('danger');
  });

  it('finds the severity of a corner, its text key and its colour', () => {
    const alerts = treadAlerts({ fl: 1, fr: 3, rl: 6, rr: null }, 'winter');

    expect(wheelSeverity(alerts, 'fl')).toBe('danger');
    expect(wheelSeverity(alerts, 'fr')).toBe('warning');
    expect(wheelSeverity(alerts, 'rl')).toBeNull();
    expect(alertKey('tread.below_legal_minimum')).toBe(
      'workshopTireShop.warning.tread.below_legal_minimum',
    );
    expect(alertColor('danger')).toBe('red');
    expect(alertColor('warning')).toBe('orange');
    expect(alertColor('info')).toBe('blue');
  });
});

describe('workshop tire shop util: ZPL labels', () => {
  const labels: WtsLabel[] = [label('AS'), label('AD')];

  it('reads the text fields a label prints', () => {
    expect(zplFields(label('PD').zpl)).toEqual(['ZH10000', 'PD', 'HG-2026-00001']);
    expect(zplFields('^XA^FO0,0^FD   ^FS^XZ')).toEqual([]);
  });

  it('joins the labels into one .zpl file named after the deposit', () => {
    const content = zplFileContent(labels);

    expect(content.split('^XA')).toHaveLength(3);
    expect(content.endsWith('\n')).toBe(true);
    expect(zplFileName('HG-2026/00001')).toBe('HG-2026_00001.zpl');
  });
});

describe('workshop tire shop util: warehouse map and picking', () => {
  it('derives the state and the load of a bin', () => {
    expect(binState({ is_locked: true, occupied: 0, capacity_sets: 2 })).toBe('locked');
    expect(binState({ is_locked: false, occupied: 0, capacity_sets: 2 })).toBe('free');
    expect(binState({ is_locked: false, occupied: 1, capacity_sets: 2 })).toBe('partial');
    expect(binState({ is_locked: false, occupied: 2, capacity_sets: 2 })).toBe('full');
    expect(binUtilisation({ occupied: 1, capacity_sets: 2 })).toBe(50);
    expect(binUtilisation({ occupied: 3, capacity_sets: 2 })).toBe(100);
    expect(binUtilisation({ occupied: 1, capacity_sets: 0 })).toBe(0);
  });

  it('flattens the map and groups the bins of a rack by shelf', () => {
    const map = warehouseMap();

    expect(allBins(map)).toHaveLength(4);
    expect(allBins(null)).toEqual([]);
    const shelves = shelvesOf(map.zones[0].aisles[0].racks[0]);
    expect(shelves.map((shelf) => [shelf.code, shelf.bins.length])).toEqual([
      ['1', 2],
      ['2', 2],
    ]);
  });

  it('tells how soon or how late an appointment is', () => {
    expect(pickingTiming({ minutes_until_appointment: null })).toEqual({
      kind: 'none',
      minutes: 0,
    });
    expect(pickingTiming({ minutes_until_appointment: 45 })).toEqual({
      kind: 'upcoming',
      minutes: 45,
    });
    expect(pickingTiming({ minutes_until_appointment: -10 })).toEqual({
      kind: 'late',
      minutes: 10,
    });
  });

  it('enables the actions from the allowed transitions', () => {
    expect(canMove({ allowed_transitions: ['picking_requested'] }, 'picking_requested')).toBe(true);
    expect(canMove({ allowed_transitions: [] }, 'checked_out')).toBe(false);
    expect(canTransition({ allowed_transitions: ['booked'] }, 'booked')).toBe(true);
    expect(canTransition({ allowed_transitions: ['booked'] }, 'cancelled')).toBe(false);
  });
});

describe('workshop tire shop util: planner geometry', () => {
  const day = new Date(2026, 2, 2);
  const window = dayWindow(day);
  const at = (hour: number, minute = 0) => new Date(2026, 2, 2, hour, minute).toISOString();

  it('spans the opening hours of the booking configuration', () => {
    expect(window.end - window.start).toBe(10 * 3_600_000);
    expect(
      dayWindow(day, {
        slot_minutes: 15,
        day_start: '07:30',
        day_end: '12:00',
        default_duration_minutes: { mechanic: 1, alignment: 1, tire_change: 1 },
      }),
    ).toEqual({
      start: new Date(2026, 2, 2, 7, 30).getTime(),
      end: new Date(2026, 2, 2, 12).getTime(),
    });
  });

  it('places a booking in percent of the window and clips what sticks out', () => {
    const whole = placementOf({ scheduled_start: at(8), scheduled_end: at(13) }, window);
    const inner = placementOf({ scheduled_start: at(9), scheduled_end: at(10) }, window);
    const clipped = placementOf({ scheduled_start: at(17), scheduled_end: at(19) }, window);

    expect(whole?.left).toBeCloseTo(0);
    expect(whole?.width).toBeCloseTo(50);
    expect(inner?.left).toBeCloseTo(10);
    expect(inner?.width).toBeCloseTo(10);
    expect(clipped?.left).toBeCloseTo(90);
    expect(clipped?.width).toBeCloseTo(10);
    expect(placementOf({ scheduled_start: at(6), scheduled_end: at(7) }, window)).toBeNull();
    expect(placementOf({ scheduled_start: null, scheduled_end: null }, window)).toBeNull();
  });

  it('snaps a pointer position to the slot grid', () => {
    expect(timeAtOffset(0, window, 30).getHours()).toBe(8);
    expect(timeAtOffset(50, window, 30).getHours()).toBe(13);
    const snapped = timeAtOffset(15, window, 30);

    expect([snapped.getHours(), snapped.getMinutes()]).toEqual([9, 30]);
    expect(timeAtOffset(150, window, 30).getHours()).toBe(18);
    expect(offsetPercent(150, { left: 50, width: 200 })).toBe(50);
    expect(offsetPercent(10, { left: 0, width: 0 })).toBe(0);
  });

  it('moves a booking by a drag and keeps its duration', () => {
    const moved = moveBooking(
      { scheduled_start: at(9), scheduled_end: at(10, 30) },
      10,
      window,
      30,
    );

    expect(moved?.start.getHours()).toBe(10);
    expect((moved!.end.getTime() - moved!.start.getTime()) / 60_000).toBe(90);
    expect(
      moveBooking(
        { scheduled_start: at(9), scheduled_end: at(10) },
        1,
        window,
        30,
      )?.start.getHours(),
    ).toBe(9);
    expect(moveBooking({ scheduled_start: null, scheduled_end: null }, 10, window, 30)).toBeNull();
  });

  it('finds the lane under the pointer, the hour marks and the default end of a click', () => {
    expect(rowIndexAt(120, 100, 56, 3)).toBe(0);
    expect(rowIndexAt(160, 100, 56, 3)).toBe(1);
    expect(rowIndexAt(900, 100, 56, 3)).toBe(2);
    expect(rowIndexAt(10, 100, 56, 3)).toBe(0);
    expect(rowIndexAt(10, 100, 56, 0)).toBe(-1);
    expect(hourMarks(window)).toHaveLength(11);
    expect(hourMarks(window)[0]).toEqual({ hour: 8, left: 0 });
    expect(defaultEnd(new Date(2026, 2, 2, 9), { bay_type: 'alignment' }).getHours()).toBe(10);
  });

  it('lists the bookings of a calendar day and the tire readiness of a booking', () => {
    const list = [
      plannerBooking('1'),
      plannerBooking('2', { scheduled_start: '2026-03-04T09:00:00+00:00' }),
    ];

    expect(bookingsOn(list, new Date('2026-03-02T09:00:00+00:00'))).toHaveLength(1);
    expect(tiresReady({ tire_readiness: readiness() })).toBe(true);
    expect(tiresReady({ tire_readiness: readiness({ ready: false }) })).toBe(false);
    expect(tiresReady({ tire_readiness: readiness({ has_deposit: false }) })).toBeNull();
    expect(tiresReady({ tire_readiness: null })).toBeNull();
  });
});

describe('workshop tire shop util: damage markers', () => {
  const rect = { left: 100, top: 50, width: 200, height: 400 };

  it('turns a pointer position into percent of the silhouette, clamped and rounded', () => {
    expect(markerFromPointer(200, 250, rect)).toEqual({ x: 50, y: 50 });
    expect(markerFromPointer(133, 62, rect)).toEqual({ x: 16.5, y: 3 });
    expect(markerFromPointer(0, 0, rect)).toEqual({ x: 0, y: 0 });
    expect(markerFromPointer(900, 900, rect)).toEqual({ x: 100, y: 100 });
    expect(markerFromPointer(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('maps a marker back to the SVG units of the 100 by 200 silhouette', () => {
    expect(markerToSvg({ x: 50, y: 50 })).toEqual({ cx: 50, cy: 100 });
    expect(markerToSvg({ x: 0, y: 100 })).toEqual({ cx: 0, cy: 200 });
  });

  it('finds the body zone under a point', () => {
    expect(zoneAt(50, 5)).toBe('front');
    expect(zoneAt(50, 95)).toBe('rear');
    expect(zoneAt(50, 50)).toBe('roof');
    expect(zoneAt(10, 50)).toBe('left');
    expect(zoneAt(90, 50)).toBe('right');
  });

  it('counts the marks per zone', () => {
    const marks: WtsDamageMark[] = [
      { zone: 'front', x: 1, y: 1, type: 'dent', photo_urls: [] },
      { zone: 'front', x: 2, y: 2, type: 'scratch', photo_urls: [] },
      { zone: 'roof', x: 3, y: 3, type: 'crack', photo_urls: [] },
    ];

    expect(marksPerZone(marks)).toEqual([
      { zone: 'front', count: 2 },
      { zone: 'roof', count: 1 },
    ]);
  });
});

describe('workshop tire shop util: technician time tracker', () => {
  const now = new Date('2026-03-02T10:00:00Z');

  it('starts one timer per technician and stops every running one', () => {
    const started = startTimeLog([], 'u-1', now);

    expect(started).toHaveLength(1);
    expect(openTimeLog(started)).not.toBeNull();
    expect(startTimeLog(started, 'u-1', now)).toHaveLength(1);
    expect(startTimeLog(started, 'u-2', now)).toHaveLength(2);

    const stopped = stopTimeLogs(started, new Date('2026-03-02T11:05:00Z'));
    expect(openTimeLog(stopped)).toBeNull();
    expect(stopped[0].ended_at).toBe('2026-03-02T11:05:00.000Z');
  });

  it('measures minutes, with a running log counted up to now', () => {
    const logs: WtsTimeLog[] = [
      {
        technician_user_id: 'u-1',
        started_at: '2026-03-02T08:00:00Z',
        ended_at: '2026-03-02T09:05:00Z',
      },
      { technician_user_id: 'u-1', started_at: '2026-03-02T09:30:00Z', ended_at: null },
    ];

    expect(logMinutes(logs[0], now)).toBe(65);
    expect(logMinutes(logs[1], now)).toBe(30);
    expect(totalMinutes(logs, now)).toBe(95);
    expect(logMinutes({ technician_user_id: null, started_at: 'bad', ended_at: null }, now)).toBe(
      0,
    );
    expect(formatMinutes(65)).toBe('1:05');
    expect(formatMinutes(0)).toBe('0:00');
  });
});

describe('workshop tire shop util: lines, invoice and campaigns', () => {
  it('splits the invoice lines and names the note of the statutory contribution', () => {
    const lines = [
      { kind: 'labor' as const, code: 'T-1' },
      { kind: 'part' as const, code: 'P-1' },
      { kind: 'regulatory' as const, code: 'PFU' },
      { kind: 'regulatory' as const, code: 'VRG' },
    ].map((line) => ({
      ...line,
      description: '',
      quantity: '1',
      unit_price: '1',
      vat_rate: '8',
      net: '1',
      vat: '0',
      gross: '1',
    }));
    const groups = splitInvoiceLines(lines);

    expect([groups.labor.length, groups.parts.length, groups.regulatory.length]).toEqual([1, 1, 2]);
    expect(regulatoryKind({ code: 'PFU' })).toBe('PFU');
    expect(regulatoryKind({ code: 'vrg-passenger' })).toBe('VRG');
    expect(regulatoryKind({ code: 'T-1' })).toBeNull();
    expect(regulatoryNoteKey('IT')).toBe('workshopTireShop.invoice.pfuNote');
    expect(regulatoryNoteKey('CH')).toBe('workshopTireShop.invoice.vrgNote');
  });

  it('requires weight and category on a tire line only', () => {
    expect(tireLineComplete({ is_tire: false, tire_weight_kg: null, tire_category: null })).toBe(
      true,
    );
    expect(
      tireLineComplete({ is_tire: true, tire_weight_kg: null, tire_category: 'passenger' }),
    ).toBe(false);
    expect(tireLineComplete({ is_tire: true, tire_weight_kg: 9, tire_category: null })).toBe(false);
    expect(tireLineComplete({ is_tire: true, tire_weight_kg: 9, tire_category: 'truck' })).toBe(
      true,
    );
  });

  it('checks the month and day of the season switch and the reminder windows', () => {
    expect(isMonthDay('03-15')).toBe(true);
    expect(isMonthDay('02-29')).toBe(true);
    expect(isMonthDay('02-30')).toBe(false);
    expect(isMonthDay('13-01')).toBe(false);
    expect(isMonthDay('3-15')).toBe(false);
    expect(parseWindows(['15', 60, '30', 'x', 400, -1, 30, 1.5])).toEqual([60, 30, 15]);
  });

  it('builds the vehicle of a registry lookup and its label', () => {
    const spec = lookupResult().vehicle!;
    const payload = vehiclePayloadFromSpec(spec, 'xx 1');

    expect(payload).toMatchObject({
      license_plate: 'ZH123456',
      make: 'VW',
      approved_tire_sizes: ['205/55 R16'],
      country_code: 'CH',
    });
    expect(vehiclePayloadFromSpec({ ...spec, license_plate: null }, 'zh 9').license_plate).toBe(
      'ZH9',
    );
    expect(vehicleLabel({ license_plate: 'ZH1', make: 'VW', model: null })).toBe('ZH1 VW');
  });
});
