import {
  SC_FEE_ROLES,
  SC_FEE_RULE_TYPES,
  SC_JURISDICTIONS,
  SC_PAYER_TYPES,
  SC_ROOM_TYPES,
  SC_STAFF_ROLES,
  ScMasterEntity,
  ScMasterRecord,
} from '@core';

/** One field of a master data form and table (`label` is a dictionary key). */
export interface ScMasterField {
  name: string;
  label: string;
  kind: 'text' | 'email' | 'number' | 'select' | 'switch' | 'date' | 'tags';
  required?: boolean;
  /** Show the field as a column of the table. */
  column?: boolean;
  /** Enumeration of the dictionary (`SURGERY.V.<ENUM>.<value>`) for a select. */
  enumName?: string;
  options?: readonly string[];
  /** Shown in the table only (the API owns the value). */
  readOnly?: boolean;
}

const text = (name: string, label: string, required = false, column = true): ScMasterField => ({
  name,
  label: `SURGERY.UI.field.${label}`,
  kind: 'text',
  required,
  column,
});
const num = (name: string, label: string, column = true): ScMasterField => ({
  name,
  label: `SURGERY.UI.field.${label}`,
  kind: 'number',
  column,
});
const pick = (
  name: string,
  label: string,
  enumName: string,
  options: readonly string[],
  required = true,
): ScMasterField => ({
  name,
  label: `SURGERY.UI.field.${label}`,
  kind: 'select',
  enumName,
  options,
  required,
  column: true,
});
const flag = (name: string, label: string, column = true): ScMasterField => ({
  name,
  label: `SURGERY.UI.field.${label}`,
  kind: 'switch',
  column,
});

/** The fields of every master data entity of the clinic. */
export const SC_MASTER_FIELDS: Readonly<Record<ScMasterEntity, readonly ScMasterField[]>> = {
  rooms: [
    text('code', 'code', true),
    text('name', 'name', true),
    pick('room_type', 'roomType', 'ROOM_TYPE', SC_ROOM_TYPES),
    num('turnover_minutes', 'turnoverMinutes'),
    num('sanitization_minutes', 'sanitizationMinutes'),
    { name: 'capabilities', label: 'SURGERY.UI.field.capabilities', kind: 'tags' },
    flag('is_active', 'active'),
  ],
  staff: [
    text('name', 'name', true),
    pick('role', 'role', 'STAFF_ROLE', SC_STAFF_ROLES),
    text('license_number', 'licenseNumber'),
    { name: 'email', label: 'SURGERY.UI.field.email', kind: 'email', column: true },
    text('user_id', 'userId', false, false),
    flag('is_active', 'active'),
  ],
  kits: [
    text('code', 'code', true),
    text('name', 'name', true),
    num('instrument_count', 'instrumentCount'),
    {
      name: 'status',
      label: 'SURGERY.UI.field.status',
      kind: 'select',
      enumName: 'KIT_STATUS',
      column: true,
      options: [],
      readOnly: true,
    },
    {
      name: 'sterile_until',
      label: 'SURGERY.UI.field.sterileUntil',
      kind: 'text',
      column: true,
      readOnly: true,
    },
  ],
  'fee-rules': [
    pick(
      'role',
      'feeRole',
      'FEE_ROLE',
      SC_FEE_ROLES.filter((role) => role !== 'clinic'),
    ),
    text('tariff_code', 'tariffCode'),
    pick('rule_type', 'ruleType', 'FEE_RULE_TYPE', SC_FEE_RULE_TYPES),
    {
      name: 'rule_value',
      label: 'SURGERY.UI.field.ruleValue',
      kind: 'number',
      required: true,
      column: true,
    },
    flag('deduct_room_rental', 'deductRoomRental'),
    flag('deduct_materials', 'deductMaterials'),
    flag('is_active', 'active'),
  ],
  'payer-conventions': [
    text('code', 'code', true),
    text('name', 'name', true),
    pick('payer_type', 'payerType', 'PAYER_TYPE', SC_PAYER_TYPES),
    pick('jurisdiction', 'jurisdiction', 'JURISDICTION', SC_JURISDICTIONS),
    num('coverage_percent', 'coveragePercent'),
    num('deductible_amount', 'deductibleAmount'),
    num('copay_percent', 'copayPercent'),
    num('ceiling_amount', 'ceilingAmount'),
    flag('is_active', 'active'),
  ],
  'stock-lots': [
    { name: 'gtin', label: 'SURGERY.UI.field.gtin', kind: 'text', required: true, column: true },
    text('lot_number', 'lotNumber', true),
    text('serial_number', 'serialNumber'),
    { name: 'expiry_date', label: 'SURGERY.UI.field.expiryDate', kind: 'date', column: true },
    text('device_name', 'deviceName', true),
    text('manufacturer', 'manufacturer', true),
    text('supplier', 'supplier', false, false),
    flag('is_consignment', 'consignment'),
    num('quantity_on_hand', 'quantityOnHand'),
    num('unit_cost', 'unitCost', false),
  ],
};

/** Display value of a field of a record for the table cell (booleans as `true` / `false`). */
export function valueOf(row: ScMasterRecord, name: string): string {
  const value = (row as unknown as Record<string, unknown>)[name];
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value.join(', ');
  }

  return String(value);
}
