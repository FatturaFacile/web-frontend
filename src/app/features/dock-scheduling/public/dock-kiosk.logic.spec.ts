import { describe, expect, it } from 'vitest';
import {
  canCheckIn,
  credentialFrom,
  emptyPpe,
  errorKeyOf,
  extractQrCode,
  idleExpired,
  KIOSK_DONE_MS,
  KIOSK_IDLE_MS,
  KIOSK_STEPS,
  PPE_ITEMS,
  ppeComplete,
  SAFETY_RULE_KEYS,
  stepIndex,
} from './dock-kiosk.logic';

const PNG = 'data:image/png;base64,AAAA';

describe('kiosk logic', () => {
  it('orders the four steps of the wizard', () => {
    expect(KIOSK_STEPS).toEqual(['scan', 'verify', 'safety', 'done']);
    expect(stepIndex('safety')).toBe(2);
  });

  it('has the six safety rules and the three protective items of the dictionary', () => {
    expect(SAFETY_RULE_KEYS).toHaveLength(6);
    expect(SAFETY_RULE_KEYS[0]).toBe('DOCK_SCHEDULING.KIOSK.SAFETY_RULE_1');
    expect(SAFETY_RULE_KEYS[5]).toBe('DOCK_SCHEDULING.KIOSK.SAFETY_RULE_6');
    expect(PPE_ITEMS.map((item) => item.field)).toEqual(['hi_vis_vest', 'safety_shoes', 'helmet']);
    expect(PPE_ITEMS.map((item) => item.key)).toEqual([
      'DOCK_SCHEDULING.KIOSK.PPE_HI_VIS',
      'DOCK_SCHEDULING.KIOSK.PPE_SHOES',
      'DOCK_SCHEDULING.KIOSK.PPE_HELMET',
    ]);
  });

  it('needs all three protective items', () => {
    expect(ppeComplete(emptyPpe())).toBe(false);
    expect(ppeComplete({ hi_vis_vest: true, safety_shoes: true, helmet: false })).toBe(false);
    expect(ppeComplete({ hi_vis_vest: true, safety_shoes: true, helmet: true })).toBe(true);
  });

  it('allows the check-in only with every item and a PNG signature', () => {
    const all = { hi_vis_vest: true, safety_shoes: true, helmet: true };

    expect(canCheckIn(all, PNG)).toBe(true);
    expect(canCheckIn(all, null)).toBe(false);
    expect(canCheckIn(all, 'data:text/plain;base64,AA')).toBe(false);
    expect(canCheckIn({ ...all, helmet: false }, PNG)).toBe(false);
  });

  it('takes the code out of a scanned URL and trims anything else', () => {
    expect(extractQrCode('  QR-123  ')).toBe('QR-123');
    expect(extractQrCode('https://erp.test/pass?code=ABC-9')).toBe('ABC-9');
    expect(extractQrCode('https://erp.test/pass?qr=XYZ')).toBe('XYZ');
    expect(extractQrCode('https://erp.test/pass')).toBe('https://erp.test/pass');
  });

  it('builds the credential from the code, or from the reference with the plate', () => {
    expect(credentialFrom({ code: ' QR-1 ', reference: 'BK-1', plate: 'AB123' })).toEqual({
      qr_code: 'QR-1',
    });
    expect(credentialFrom({ code: '', reference: ' BK-1 ', plate: 'ab-123 cd' })).toEqual({
      reference: 'BK-1',
      plate: 'AB123CD',
    });
    expect(credentialFrom({ code: '', reference: 'BK-1', plate: '' })).toBeNull();
    expect(credentialFrom({ code: '', reference: '', plate: 'AB123' })).toBeNull();
  });

  it('maps the code of a refusal to its text and everything else to the generic one', () => {
    expect(errorKeyOf('booking_not_found')).toBe('DOCK_SCHEDULING.KIOSK.ERR.booking_not_found');
    expect(errorKeyOf('ppe_incomplete')).toBe('DOCK_SCHEDULING.KIOSK.ERR.ppe_incomplete');
    expect(errorKeyOf('something_else')).toBe('DOCK_SCHEDULING.KIOSK.ERR.generic');
    expect(errorKeyOf(null)).toBe('DOCK_SCHEDULING.KIOSK.ERR.generic');
  });

  it('goes back to the scan step after the idle time and after the confirmation was shown', () => {
    expect(idleExpired('scan', KIOSK_IDLE_MS * 10)).toBe(false);
    expect(idleExpired('verify', KIOSK_IDLE_MS)).toBe(false);
    expect(idleExpired('verify', KIOSK_IDLE_MS + 1)).toBe(true);
    expect(idleExpired('safety', KIOSK_IDLE_MS + 1)).toBe(true);
    expect(idleExpired('done', KIOSK_DONE_MS)).toBe(false);
    expect(idleExpired('done', KIOSK_DONE_MS + 1)).toBe(true);
  });
});
