import { signal } from '@angular/core';
import { AdrEnvelope, AdrEvaluation, AdrUnEntry } from '@core';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function i18nSpy() {
  return {
    translate: vi.fn((key: string) => key),
    instant: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
}

export function envelope<T>(data: T, meta?: AdrEnvelope<T>['meta']): Observable<AdrEnvelope<T>> {
  return of({ success: true, message: 'ok', data, ...(meta ? { meta } : {}) });
}

export function unEntry(id: string, overrides: Partial<AdrUnEntry> = {}): AdrUnEntry {
  return {
    id,
    catalog_key: `1263-${id}`,
    un_number: '1263',
    proper_shipping_name_it: 'VERNICE',
    proper_shipping_name_de: 'FARBE',
    proper_shipping_name_fr: 'PEINTURE',
    proper_shipping_name_en: `PAINT ${id}`,
    hazard_class: '3',
    classification_code: 'F1',
    packing_group: 'II',
    labels: ['3'],
    tunnel_restriction_code: '(D/E)',
    transport_category: 2,
    quantity_basis: 'l',
    lq_max_quantity: 5,
    lq_unit: 'L',
    eq_code: 'E2',
    special_provisions: [],
    environmental_hazard: false,
    requires_technical_name: false,
    is_global: false,
    ...overrides,
  };
}

/** An evaluation of the 1,000 point rule with one paint line (category 2, 600 points) and nothing else to report. */
export function evaluation(total = 600, overrides: Partial<AdrEvaluation> = {}): AdrEvaluation {
  return {
    language: 'it',
    points: {
      total_points: total,
      threshold: 1000,
      requires_full_adr: total > 1000,
      is_1000_points_exempt: total <= 1000,
      has_category_zero: false,
      category_breakdown: [
        { category: 2, multiplier: 3, net_quantity: total / 3, points: total, lines: 1 },
      ],
      restrictive_tunnel_code: '(D/E)',
      limited_quantity_gross_kg: 0,
      limited_quantity_limit_exceeded: false,
    },
    mixed_loading: { has_prohibited: false, has_conditional: false, violations: [] },
    driver: { checked: false, valid: null },
    vehicle: { checked: false, valid: null },
    lines: [
      {
        key: 'l1',
        product_id: 'p1',
        un_number: '1263',
        hazard_class: '3',
        labels: ['3'],
        packing_group: 'II',
        transport_category: 2,
        tunnel_code: '(D/E)',
        net_quantity: total / 3,
        quantity_basis: 'l',
        is_limited_quantity: false,
        is_excepted_quantity: false,
        official_description: 'UN 1263 PAINT, 3, II, (D/E)',
      },
    ],
    statements: [],
    requirements: [],
    warnings: [],
    blocked: false,
    has_dangerous_goods: true,
    ...overrides,
  };
}
