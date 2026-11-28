import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { ApParticipant, ApPublicWaiver, ApSlot, ApStock, ApTicket } from '@core';

/** Fixtures shared by the specs of the adventure parks feature. */

export const wrap = <T>(data: T) => ({ success: true, message: 'ok', data });

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

/** A refusal of the API: HTTP 422 with the RFC 7807 problem the module answers with. */
export function refusal(code: string, context: Record<string, unknown> = {}): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 422,
    error: { code, detail: code, context, errors: { [code]: [code] } },
  });
}

export const stock = (
  values: Partial<Record<keyof ApStock, [remaining: number, total: number]>> = {},
): ApStock => {
  const cell = (key: keyof ApStock, fallback: [number, number]) => {
    const [remaining, total] = values[key] ?? fallback;
    return { total, booked: total - remaining, remaining };
  };
  return {
    BABY: cell('BABY', [10, 10]),
    JUNIOR: cell('JUNIOR', [10, 10]),
    ADULT: cell('ADULT', [10, 10]),
    XL: cell('XL', [10, 10]),
  };
};

export const slot = (id: string, overrides: Partial<ApSlot> = {}): ApSlot => ({
  id,
  start_time: '09:30',
  end_time: '11:30',
  duration_minutes: 120,
  wristband_color: 'RED',
  is_open: true,
  stock: stock(),
  active_visitors: 0,
  ...overrides,
});

export const participant = (id: string, overrides: Partial<ApParticipant> = {}): ApParticipant => ({
  id,
  full_name: `Visitor ${id}`,
  is_minor: false,
  birth_date: null,
  height_cm: 175,
  weight_kg: 70,
  size: 'ADULT',
  assignments: [],
  ...overrides,
});

export const ticket = (overrides: Partial<ApTicket> = {}): ApTicket => ({
  id: 't-1',
  booking_code: 'ADV-0001',
  public_token: 'tok',
  slot_date: '2026-06-01',
  slot: { id: 's-1', start_time: '09:30', end_time: '11:30', wristband_color: 'BLUE' },
  contact_name: 'Anna Rossi',
  contact_email: null,
  contact_phone: null,
  headcount: 2,
  lines: [{ size: 'ADULT', quantity: 2 }],
  participants: [participant('p-1'), participant('p-2')],
  wristband_color: 'BLUE',
  payment_status: 'PAID',
  status: 'WAIVER_SIGNED',
  waiver_signed: true,
  waiver_url_path: '/adventure-parks/waiver/tok',
  created_at: '2026-06-01T08:00:00Z',
  ...overrides,
});

export const publicWaiver = (overrides: Partial<ApPublicWaiver> = {}): ApPublicWaiver => ({
  ticket: {
    booking_code: 'ADV-0001',
    slot_date: '2026-06-01',
    start_time: '09:30',
    end_time: '11:30',
    headcount: 2,
  },
  signed: false,
  waiver: {
    version_id: 'v-1',
    locale: 'en',
    template: {
      title: 'Waiver of liability',
      body_html_paragraphs: ['I take part at my own risk.'],
      rules: ['Always stay clipped in.', 'Follow the instructor.'],
    },
  },
  size_table: [
    {
      size: 'JUNIOR',
      min_height_cm: 110,
      max_height_cm: 140,
      min_weight_kg: 20,
      max_weight_kg: 45,
    },
    {
      size: 'ADULT',
      min_height_cm: 140,
      max_height_cm: 190,
      min_weight_kg: 40,
      max_weight_kg: 100,
    },
  ],
  qr_payload: 'ADV-0001|tok',
  ...overrides,
});
