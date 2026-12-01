import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  blankMovementForm,
  blankRow,
  carrierRole,
  containerFormOf,
  containerPayloadOf,
  declarationPayloadOf,
  enumKey,
  findRole,
  formsOf,
  isContainerValid,
  isDraftDeclaration,
  isHabitualExporter,
  isMovementValid,
  isNoMaterial,
  isProfileValid,
  isSpecValid,
  isTariffValid,
  isoDate,
  movementPayloadOf,
  optionsOf,
  packagesFor,
  periodCount,
  periodKindOf,
  periodRange,
  problemOf,
  profileFormOf,
  profilePayloadOf,
  rowIssues,
  rowsOf,
  specsOf,
  statusColor,
  tariffFormOf,
  tariffKey,
  tariffLabelKey,
  tariffPayloadOf,
  weightPreview,
} from './packaging.util';
import { OPTIONS, spec, tariff } from './packaging.testing';

describe('packaging dictionary keys', () => {
  it('builds the key of an enumeration value from the value of the API', () => {
    expect(enumKey('MATERIAL', 'STEEL')).toBe('PKG.V.MATERIAL.STEEL');
    expect(enumKey('LEVEL', 'PRIMARY')).toBe('PKG.V.LEVEL.PRIMARY');
    expect(enumKey('CONAI_STATUS', 'STANDARD_USER')).toBe('PKG.V.CONAI_STATUS.STANDARD_USER');
    expect(enumKey('DECL_STATUS', 'DRAFT')).toBe('PKG.V.DECL_STATUS.DRAFT');
  });

  it('builds the key of a tariff code and prefers the label key sent with the tariff', () => {
    expect(tariffKey('SWICO_1')).toBe('PKG.TARIFF.SWICO_1');
    expect(tariffLabelKey({ label_key: null, tariff_code: 'SWICO_1' })).toBe('PKG.TARIFF.SWICO_1');
    expect(tariffLabelKey({ label_key: 'PKG.TARIFF.CUSTOM', tariff_code: 'SWICO_1' })).toBe(
      'PKG.TARIFF.CUSTOM',
    );
  });
});

describe('options', () => {
  it('reduces the enumerations to plain values and tolerates { value } objects', () => {
    const options = optionsOf({ ...OPTIONS, materials: [{ value: 'STEEL' }, 'PAPER'] });
    expect(options.materials).toEqual(['STEEL', 'PAPER']);
    expect(options.declarationForms.CH).toEqual(['SWICO', 'SENS']);
    expect(options.tariffCodes.INOBAT).toEqual(['INOBAT_LI']);
    expect(options.containers).toHaveLength(2);
  });

  it('lists the declaration forms of the country and none for an unknown country', () => {
    const options = optionsOf(OPTIONS);
    expect(formsOf(options, 'IT')).toEqual(['CONAI_MOD_6_1', 'CONAI_MOD_6_10']);
    expect(formsOf(options, 'CH')).toEqual(['SWICO', 'SENS']);
    expect(formsOf(options, 'DE')).toEqual([]);
    expect(formsOf(null, 'IT')).toEqual([]);
  });

  it('finds a role without caring for the case', () => {
    expect(findRole(['CUSTOMER', 'CARRIER'], 'carrier')).toBe('CARRIER');
    expect(carrierRole(['CUSTOMER'])).toBeNull();
  });
});

describe('weight estimate preview', () => {
  const row = (material: string | null, units: number | null, weight: number | null) => ({
    ...blankRow('PRIMARY'),
    material,
    units_per_package: units,
    packaging_unit_weight_kg: weight,
  });

  it('counts a started package as a whole one', () => {
    expect(packagesFor(12, 6)).toBe(2);
    expect(packagesFor(13, 6)).toBe(3);
    expect(packagesFor(1, 6)).toBe(1);
  });

  it('counts no package without a quantity or without units per package', () => {
    expect(packagesFor(0, 6)).toBe(0);
    expect(packagesFor(10, 0)).toBe(0);
    expect(packagesFor(10, null)).toBe(0);
  });

  it('weighs packages times unit weight per level and sums the levels', () => {
    const preview = weightPreview(
      [row('PAPER', 6, 0.25), { ...row('PLASTIC_A1', 1, 0.02), level: 'SECONDARY' }],
      13,
    );
    expect(preview.levels).toEqual([
      { level: 'PRIMARY', material: 'PAPER', packages: 3, weight_kg: 0.75 },
      { level: 'SECONDARY', material: 'PLASTIC_A1', packages: 13, weight_kg: 0.26 },
    ]);
    expect(preview.total_weight_kg).toBe(1.01);
  });

  it('skips the rows without a material and the rows with the none material', () => {
    const preview = weightPreview([row(null, 6, 1), row('NONE', 6, 1), row('none', 6, 1)], 12);
    expect(preview.levels).toEqual([]);
    expect(preview.total_weight_kg).toBe(0);
  });

  it('keeps six decimals and does not accumulate floating point noise', () => {
    const preview = weightPreview([row('GLASS', 1, 0.000001)], 3);
    expect(preview.total_weight_kg).toBe(0.000003);
  });

  it('recognises the none material', () => {
    expect(isNoMaterial(null)).toBe(true);
    expect(isNoMaterial(' None ')).toBe(true);
    expect(isNoMaterial('PAPER')).toBe(false);
  });
});

describe('product specification rows', () => {
  it('builds one row per level of the API in its order, filled with the stored specification', () => {
    const rows = rowsOf(
      ['PRIMARY', 'SECONDARY', 'TERTIARY'],
      [spec('SECONDARY', { material: 'STEEL' })],
    );
    expect(rows.map((item) => item.level)).toEqual(['PRIMARY', 'SECONDARY', 'TERTIARY']);
    expect(rows[0].material).toBeNull();
    expect(rows[1].material).toBe('STEEL');
  });

  it('keeps a stored level the API no longer lists', () => {
    const rows = rowsOf(['PRIMARY'], [spec('LEGACY')]);
    expect(rows.map((item) => item.level)).toEqual(['PRIMARY', 'LEGACY']);
  });

  it('sends only the rows with a material and turns blank Swiss codes into null', () => {
    const rows = rowsOf(
      ['PRIMARY', 'SECONDARY'],
      [spec('PRIMARY', { swico_sens_tariff_code_ch: '  ' })],
    );
    const sent = specsOf(rows);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      level: 'PRIMARY',
      material: 'PAPER',
      swico_sens_tariff_code_ch: null,
    });
  });

  it('flags the units and the weight that block the save, and the missing Swiss code only in Switzerland', () => {
    const invalid = {
      ...blankRow('PRIMARY'),
      material: 'GLASS',
      units_per_package: 0,
      packaging_unit_weight_kg: null,
    };
    expect(rowIssues(invalid, 'IT')).toEqual(['units', 'weight']);
    const noCode = { ...blankRow('PRIMARY'), material: 'GLASS', packaging_unit_weight_kg: 0.4 };
    expect(rowIssues(noCode, 'IT')).toEqual([]);
    expect(rowIssues(noCode, 'CH')).toEqual(['swiss']);
    expect(rowIssues({ ...noCode, vetroswiss_prs_code_ch: 'PRS_GLASS' }, 'CH')).toEqual([]);
    expect(rowIssues(blankRow('PRIMARY'), 'CH')).toEqual([]);
  });

  it('only blocks the save for the numbers, never for the Swiss recommendation', () => {
    const noCode = { ...blankRow('PRIMARY'), material: 'GLASS', packaging_unit_weight_kg: 0.4 };
    expect(isSpecValid([noCode], 'CH')).toBe(true);
    expect(isSpecValid([{ ...noCode, units_per_package: 0 }], 'CH')).toBe(false);
  });
});

describe('partner profile', () => {
  it('recognises the habitual exporter status', () => {
    expect(isHabitualExporter('HABITUAL_EXPORTER_6_5')).toBe(true);
    expect(isHabitualExporter('STANDARD_USER')).toBe(false);
    expect(isHabitualExporter(null)).toBe(false);
  });

  it('requires a status and, for the exporter, a plafond between 0 and 100', () => {
    const form = profileFormOf(null);
    expect(isProfileValid(form)).toBe(false);
    expect(isProfileValid({ ...form, conai_status: 'STANDARD_USER' })).toBe(true);
    expect(isProfileValid({ ...form, conai_status: 'HABITUAL_EXPORTER_6_5' })).toBe(false);
    expect(
      isProfileValid({
        ...form,
        conai_status: 'HABITUAL_EXPORTER_6_5',
        exemption_plafond_percentage: 101,
      }),
    ).toBe(false);
    expect(
      isProfileValid({
        ...form,
        conai_status: 'HABITUAL_EXPORTER_6_5',
        exemption_plafond_percentage: 80,
      }),
    ).toBe(true);
  });

  it('drops the exemption data of a status that has none', () => {
    const payload = profilePayloadOf({
      conai_status: 'STANDARD_USER',
      exemption_plafond_percentage: 50,
      exemption_protocol_reference: 'P-1',
      exemption_valid_until: new Date(2026, 11, 31),
      display_mode: 'LEGEND',
    });
    expect(payload).toEqual({
      conai_status: 'STANDARD_USER',
      exemption_plafond_percentage: 0,
      exemption_protocol_reference: null,
      exemption_valid_until: null,
      display_mode: 'LEGEND',
    });
  });

  it('sends the plafond, the protocol and the validity of an exporter', () => {
    const payload = profilePayloadOf({
      conai_status: 'HABITUAL_EXPORTER_6_5',
      exemption_plafond_percentage: 80,
      exemption_protocol_reference: ' P-1 ',
      exemption_valid_until: new Date(2026, 11, 31),
      display_mode: null,
    });
    expect(payload).toMatchObject({
      exemption_plafond_percentage: 80,
      exemption_protocol_reference: 'P-1',
      exemption_valid_until: '2026-12-31',
    });
  });
});

describe('movements', () => {
  const filled = blankMovementForm({
    partner_id: 'p1',
    partner_role: 'CUSTOMER',
    container_type_id: 'c1',
    movement_type: 'DELIVERY_OUT',
    quantity: 4,
    document_date: new Date(2026, 11, 1),
  });

  it('needs partner, role, container, type and a quantity', () => {
    expect(isMovementValid(blankMovementForm())).toBe(false);
    expect(isMovementValid(filled)).toBe(true);
    expect(isMovementValid({ ...filled, quantity: 0 })).toBe(false);
  });

  it('accepts a negative quantity only for an adjustment', () => {
    expect(isMovementValid({ ...filled, quantity: -2 })).toBe(false);
    expect(isMovementValid({ ...filled, quantity: -2, movement_type: 'ADJUSTMENT' })).toBe(true);
  });

  it('maps the form and the document to the payload of the API', () => {
    expect(
      movementPayloadOf({ ...filled, notes: ' pallets ' }, { type: 'delivery_note', id: 'ddt1' }),
    ).toEqual({
      partner_id: 'p1',
      partner_role: 'CUSTOMER',
      container_type_id: 'c1',
      movement_type: 'DELIVERY_OUT',
      quantity: 4,
      document_type: 'delivery_note',
      document_id: 'ddt1',
      document_date: '2026-12-01',
      notes: 'pallets',
    });
    expect(movementPayloadOf(filled, null)).toMatchObject({
      document_type: null,
      document_id: null,
      notes: null,
    });
  });
});

describe('tariff and container forms', () => {
  it('starts a new tariff with the country and the currency of the tenant', () => {
    const form = tariffFormOf(null, 'CH', 'CHF');
    expect(form).toMatchObject({ country_iso: 'CH', currency: 'CHF', scheme: null });
    expect(isTariffValid(form)).toBe(false);
  });

  it('validates scheme, code, basis, one rate and the validity range', () => {
    const form = tariffFormOf(tariff('t1'), 'IT', 'EUR');
    expect(isTariffValid(form)).toBe(true);
    expect(isTariffValid({ ...form, rate_per_ton: null })).toBe(false);
    expect(isTariffValid({ ...form, valid_to: new Date(2025, 0, 1) })).toBe(false);
    expect(isTariffValid({ ...form, tariff_code: ' ' })).toBe(false);
  });

  it('maps a tariff form to the payload with the dates as ISO strings', () => {
    const payload = tariffPayloadOf({
      ...tariffFormOf(tariff('t1'), 'IT', 'EUR'),
      currency: 'eur',
      custom_label: '',
    });
    expect(payload).toMatchObject({
      currency: 'EUR',
      valid_from: '2026-01-01',
      valid_to: null,
      custom_label: null,
    });
  });

  it('validates and maps the container form', () => {
    const form = containerFormOf(null, 'EUR');
    expect(isContainerValid(form)).toBe(false);
    const filled = {
      ...form,
      code: ' EPAL ',
      container_type: 'PALLET',
      name: 'EPAL',
      deposit_unit_value: 12,
    };
    expect(isContainerValid(filled)).toBe(true);
    expect(containerPayloadOf(filled)).toMatchObject({
      code: 'EPAL',
      deposit_unit_value: 12,
      max_return_days: 30,
      is_active: true,
    });
  });
});

describe('declaration periods', () => {
  it('derives the kind of selector from the period type', () => {
    expect(periodKindOf('MONTHLY')).toBe('month');
    expect(periodKindOf('QUARTERLY')).toBe('quarter');
    expect(periodKindOf('HALF_YEARLY')).toBe('half');
    expect(periodKindOf('ANNUAL')).toBe('year');
    expect(periodKindOf('CUSTOM')).toBe('custom');
    expect(periodKindOf(null)).toBe('custom');
  });

  it('counts the periods of a year', () => {
    expect(periodCount('month')).toBe(12);
    expect(periodCount('quarter')).toBe(4);
    expect(periodCount('half')).toBe(2);
    expect(periodCount('year')).toBe(1);
  });

  it('computes the first and the last day of a period', () => {
    expect(periodRange('month', 2026, 2)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(periodRange('month', 2028, 2)).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(periodRange('quarter', 2026, 3)).toEqual({ start: '2026-07-01', end: '2026-09-30' });
    expect(periodRange('half', 2026, 2)).toEqual({ start: '2026-07-01', end: '2026-12-31' });
    expect(periodRange('year', 2026, 1)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  });

  it('builds the payload with the end only when there is one', () => {
    expect(
      declarationPayloadOf('IT', 'CONAI_MOD_6_1', 'MONTHLY', '2026-10-01', '2026-10-31'),
    ).toEqual({
      country_iso: 'IT',
      consortium_or_form_code: 'CONAI_MOD_6_1',
      period_type: 'MONTHLY',
      period_start: '2026-10-01',
      period_end: '2026-10-31',
    });
    expect(declarationPayloadOf('IT', 'F', 'MONTHLY', '2026-10-01', null)).not.toHaveProperty(
      'period_end',
    );
  });

  it('knows a draft declaration', () => {
    expect(isDraftDeclaration('draft')).toBe(true);
    expect(isDraftDeclaration('FINALIZED')).toBe(false);
  });
});

describe('helpers', () => {
  it('formats a local date as an ISO day without a timezone shift', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('colours the status badges', () => {
    expect(statusColor('OVERDUE')).toBe('red');
    expect(statusColor('BILLED')).toBe('green');
    expect(statusColor('FINALIZED')).toBe('blue');
    expect(statusColor('OPEN')).toBe('orange');
    expect(statusColor('DRAFT')).toBe('default');
    expect(statusColor(null)).toBe('default');
  });

  it('reads the detail and the offending fields of a problem response', () => {
    const problem = problemOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'PKG_X', detail: 'Refused', errors: { quantity: ['Too low'] } },
      }),
    );
    expect(problem).toEqual({ code: 'PKG_X', detail: 'Refused', fields: ['quantity'] });
    expect(problemOf(new Error('x'))).toEqual({ code: null, detail: null, fields: [] });
  });
});
