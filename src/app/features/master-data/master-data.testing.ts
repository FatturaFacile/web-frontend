import { signal } from '@angular/core';
import {
  MdmCandidate,
  MdmDuplicateMatch,
  MdmLinkedDocuments,
  MdmMergeAudit,
  MdmMergePreviewPartner,
  MdmPageMeta,
  MdmPartnerSummary,
  MdmRegistryResult,
} from '@core';

/** Translation service double: tests assert on the raw keys. */
export function translateSpy() {
  return {
    instant: (key: string) => key,
    translate: (key: string) => key,
    currentLanguage: signal('en'),
    setLanguage: () => undefined,
  };
}

export const pageMeta: MdmPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function pageOf<T>(items: T[]): { items: T[]; meta: MdmPageMeta } {
  return { items, meta: { ...pageMeta, total: items.length } };
}

export function registryResult(overrides: Partial<MdmRegistryResult> = {}): MdmRegistryResult {
  return {
    registry_source: 'ItalianBusinessRegisterCciaa',
    legal_name: 'ROSSI COSTRUZIONI S.R.L.',
    uid_che_number: null,
    italian_vat_number: '00743110157',
    eu_vat_number: null,
    tax_code_codice_fiscale: '00743110157',
    rea_number_and_province: 'MI-1234567',
    share_capital: '10000.00',
    legal_form: 'SRL',
    vat_active_status: 'Active',
    sdi_recipient_code: 'ABC1234',
    pec_address: 'rossi@pec.rossi.it',
    registered_address: {
      street: 'VIA ROMA',
      house_number: '1',
      postal_code: '20100',
      city: 'MILANO',
      region: 'MI',
      country_iso: 'IT',
    },
    relevance: 1,
    ...overrides,
  };
}

export function swissResult(overrides: Partial<MdmRegistryResult> = {}): MdmRegistryResult {
  return registryResult({
    registry_source: 'SwissZefixUidBfs',
    legal_name: 'Alpina Treuhand AG',
    uid_che_number: 'CHE-116.281.710',
    italian_vat_number: null,
    tax_code_codice_fiscale: null,
    rea_number_and_province: null,
    share_capital: null,
    legal_form: 'SA_AG',
    sdi_recipient_code: null,
    pec_address: null,
    registered_address: {
      street: 'Bahnhofstrasse',
      house_number: '10',
      postal_code: '8001',
      city: 'Zürich',
      region: 'ZH',
      country_iso: 'CH',
    },
    ...overrides,
  });
}

export function partner(id: string, overrides: Partial<MdmPartnerSummary> = {}): MdmPartnerSummary {
  return {
    id,
    type: 'customer',
    display_name: `Partner ${id}`,
    company_name: `Partner ${id}`,
    first_name: null,
    last_name: null,
    country: 'IT',
    vat_number: '00743110157',
    uid_number: null,
    fiscal_code: null,
    email: null,
    phone: null,
    registry_last_verified_at: null,
    ...overrides,
  };
}

export function match(id: string, score = 95, overrides: Partial<MdmDuplicateMatch> = {}): MdmDuplicateMatch {
  return {
    partner: partner(id),
    similarity_score_percentage: score,
    match_reasons: ['ExactVatMatch', 'FuzzyNameTrigram'],
    name_similarity: 0.9,
    candidate_id: null,
    ...overrides,
  };
}

const noLinks: MdmLinkedDocuments = { invoices: 0, orders: 0, ledger_entries: 0, other: 0, contacts: 0, addresses: 0 };

export function previewPartner(
  id: string,
  fields: Record<string, string | number | null> = {},
  links: Partial<MdmLinkedDocuments> = {},
): MdmMergePreviewPartner {
  return {
    partner: partner(id),
    fields: { company_name: `Partner ${id}`, ...fields },
    linked_documents: { ...noLinks, ...links },
    references: {},
  };
}

export function candidate(id: string, overrides: Partial<MdmCandidate> = {}): MdmCandidate {
  return {
    id,
    existing_partner_id: 'p-1',
    other_partner_id: 'p-2',
    existing_partner: partner('p-1'),
    other_partner: partner('p-2'),
    incoming_partner_payload: {},
    similarity_score_percentage: 88,
    match_reasons: ['FuzzyNameTrigram'],
    source: 'batch_scan',
    resolution_action: 'Pending',
    resolved_by_user_id: null,
    resolved_at: null,
    created_at: '2026-12-04T10:00:00Z',
    ...overrides,
  };
}

export function audit(id: string, overrides: Partial<MdmMergeAudit> = {}): MdmMergeAudit {
  return {
    id,
    survivor_partner_id: 'p-1',
    absorbed_partner_id: 'p-2',
    survivor_partner: partner('p-1'),
    absorbed_partner: partner('p-2'),
    absorbed_partner_snapshot: {},
    field_resolution_map: {
      company_name: { winner: 'absorbed', source_partner_id: 'p-2', previous_value: 'A', new_value: 'B' },
    },
    reassigned_invoices_count: 3,
    reassigned_orders_count: 2,
    reassigned_ledger_entries_count: 5,
    reassigned_relations_summary: { repointed: { 'invoices.contact_id': 3 }, retained: {}, other: 0 },
    executed_by_user_id: null,
    created_at: '2026-12-04T10:00:00Z',
    ...overrides,
  };
}
