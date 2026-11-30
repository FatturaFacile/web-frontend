import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SC_BLOCK_KINDS,
  SC_CARE_SETTINGS,
  SC_CHECKLIST_PHASES,
  SC_CHECKLIST_STATUSES,
  SC_CLAIM_STATUSES,
  SC_DRUG_ROUTES,
  SC_FEE_ROLES,
  SC_FEE_RULE_TYPES,
  SC_FEE_STATUSES,
  SC_FLOW_TYPES,
  SC_JURISDICTIONS,
  SC_KIT_STATUSES,
  SC_MASTER_ENTITIES,
  SC_PAYER_TYPES,
  SC_PROCEDURE_STATUSES,
  SC_ROOM_TYPES,
  SC_STAFF_ROLES,
  SC_TARIFF_SYSTEMS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { SC_MASTER_FIELDS } from './surgery-master.fields';

const SEEDER = join(
  'database',
  'seeders',
  'Translations',
  'SurgeryClinicUiFrontendTranslations.php',
);

/** Families the backend catalog seeder owns (`SurgeryClinicCatalogTranslations`): the screens use them, the UI seeder must not define them. */
const CATALOG_FAMILIES = /^SURGERY\.(V|CHECKLIST|BLOCK|TARIFF|MSG|ERR)\./;

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = [
  'SURGERY.UI.checklist.blocked',
  'SURGERY.UI.master.tab',
  'SURGERY.UI.resource',
  'SURGERY.UI.field',
  'SURGERY.UI.billing',
];

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/SURGERY\.UI(?:\.[A-Za-z0-9_-]+){2,}/g)) {
      if (!FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.SURGERY_[A-Z_]+/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (fields of the master data, resources of a conflict, gates, tabs). */
function derivedKeys(): string[] {
  return [
    ...Object.values(SC_MASTER_FIELDS).flatMap((fields) => fields.map((field) => field.label)),
    ...[
      'operating_room',
      'recovery_bed',
      'lead_surgeon_id',
      'assistant_surgeon_id',
      'anesthesiologist_id',
      'scrub_nurse_id',
      'kit',
    ].map((resource) => `SURGERY.UI.resource.${resource}`),
    ...['status', 'mandatory', 'counts', 'completed'].map(
      (gate) => `SURGERY.UI.checklist.blocked.${gate}`,
    ),
    ...SC_MASTER_ENTITIES.filter((entity) => entity !== 'fee-rules').map(
      (entity) => `SURGERY.UI.master.tab.${entity}`,
    ),
  ];
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

/** API error codes the screens show through `SURGERY.ERR.<code>` (the ones of lang/en/outpatient_surgery_clinic.php). */
const ERROR_CODES = [
  'procedure_not_found',
  'staff_not_found',
  'kit_not_found',
  'master_not_found',
  'entity_unknown',
  'master_global_readonly',
  'master_in_use',
  'invalid_transition',
  'sign_in_required',
  'time_out_required',
  'sign_out_required',
  'counts_not_reconciled',
  'initial_counts_required',
  'counts_stage_invalid',
  'target_unsupported',
  'procedure_locked',
  'procedure_not_in_surgery',
  'procedure_not_completed',
  'checklist_phase_out_of_order',
  'checklist_already_completed',
  'checklist_mandatory_items',
  'checklist_item_unknown',
  'room_type_mismatch',
  'room_not_available',
  'recovery_not_available',
  'staff_role_mismatch',
  'staff_not_available',
  'kit_not_sterile',
  'kit_not_available',
  'kit_busy',
  'udi_invalid',
  'udi_gtin_checksum',
  'udi_expired',
  'udi_already_implanted',
  'udi_stock_unavailable',
  'udi_quantity_invalid',
  'drug_not_allowed_now',
  'narcotic_witness_required',
  'witness_must_differ',
  'no_billable_amount',
  'payer_convention_unknown',
  'claims_already_invoiced',
  'claims_not_split',
  'payer_contact_required',
  'customer_required',
  'export_not_supported',
  'billing_profile_incomplete',
  'no_fee_rules',
  'fee_split_exceeds_total',
  'fee_split_locked',
  'nothing_to_settle',
];

/** Messages of the API the screens show after a write (`SURGERY.MSG.<code>`). */
const MESSAGE_CODES = [
  'procedure_scheduled',
  'procedure_rescheduled',
  'procedure_cancelled',
  'procedure_advanced',
  'checklist_completed',
  'counts_recorded',
  'anesthesia_saved',
  'implant_logged',
  'drug_logged',
  'claims_split',
  'claims_invoiced',
  'export_generated',
  'fees_calculated',
  'fees_reconciled',
  'fees_settled',
  'master_saved',
  'master_deleted',
  'kit_sterilized',
  'profile_saved',
];

/** Checklist items and labels the screens show through the catalog (`SURGERY.V.*`, `SURGERY.BLOCK.*`). */
function catalogKeys(): string[] {
  const enums: Record<string, readonly string[]> = {
    ROOM_TYPE: SC_ROOM_TYPES,
    STAFF_ROLE: SC_STAFF_ROLES,
    KIT_STATUS: SC_KIT_STATUSES,
    PROCEDURE_STATUS: SC_PROCEDURE_STATUSES,
    CHECKLIST_PHASE: SC_CHECKLIST_PHASES,
    CHECKLIST_STATUS: SC_CHECKLIST_STATUSES,
    TARIFF_SYSTEM: SC_TARIFF_SYSTEMS,
    CARE_SETTING: SC_CARE_SETTINGS,
    PAYER_TYPE: SC_PAYER_TYPES,
    CLAIM_STATUS: SC_CLAIM_STATUSES,
    FLOW_TYPE: SC_FLOW_TYPES,
    JURISDICTION: SC_JURISDICTIONS,
    FEE_ROLE: SC_FEE_ROLES,
    FEE_RULE_TYPE: SC_FEE_RULE_TYPES,
    FEE_STATUS: SC_FEE_STATUSES,
    DRUG_ROUTE: SC_DRUG_ROUTES,
  };

  return [
    ...Object.entries(enums).flatMap(([name, values]) =>
      values.map((value) => `SURGERY.V.${name}.${value}`),
    ),
    ...SC_BLOCK_KINDS.map((kind) => `SURGERY.BLOCK.${kind}`),
    ...ERROR_CODES.map((code) => `SURGERY.ERR.${code}`),
    ...MESSAGE_CODES.map((code) => `SURGERY.MSG.${code}`),
  ];
}

describe('surgery clinic translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(200);
    expect(interfaceKeys()).toContain('NAV.SURGERY_CLINIC');
    expect(interfaceKeys()).toContain('PAGE_TITLE.SURGERY_DOCTOR_PORTAL');
    expect(interfaceKeys()).toContain('SURGERY.UI.checklist.blocked.counts');
    expect(interfaceKeys()).toContain('SURGERY.UI.field.roomType');
    expect(catalogKeys()).toContain('SURGERY.V.PROCEDURE_STATUS.in_surgery');
    expect(catalogKeys()).toContain('SURGERY.BLOCK.sanitization');
    expect(new Set(catalogKeys()).size).toBe(catalogKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('uses the error codes of the API only through the dictionary', () => {
    const used = new Set<string>();
    for (const { text } of sources()) {
      for (const match of text.matchAll(/SURGERY\.ERR\.([a-z_0-9]+)/g)) {
        used.add(match[1]);
      }
    }

    expect([...used].filter((code) => !ERROR_CODES.includes(code))).toEqual([]);
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...interfaceKeys(), ...catalogKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the surgery clinic seeder file',
    () => {
      const entries = new Map<string, string[]>();
      for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
        const match = /^\s*'([A-Za-z0-9_.-]+)' => \[(.*)\],\s*$/.exec(line);
        if (match) {
          entries.set(
            match[1],
            match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
          );
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = interfaceKeys().filter((key) => !entries.has(key));
      const foreign = [...entries.keys()].filter((key) => CATALOG_FAMILIES.test(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
      expect(foreign).toEqual([]);
    },
  );
});
