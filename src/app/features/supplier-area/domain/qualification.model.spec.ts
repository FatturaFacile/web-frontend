import { describe, expect, it } from 'vitest';
import {
  actionableRows,
  checkUploadFile,
  DossierRow,
  expiryCountdown,
  expiryUrgency,
  isExpiryBeforeIssue,
} from './qualification.model';

function row(status: DossierRow['status'], isBlocking: boolean): DossierRow {
  return { status, isBlocking } as DossierRow;
}

describe('qualification model', () => {
  it('grades the expiry countdown', () => {
    expect(expiryUrgency(null)).toBe('none');
    expect(expiryUrgency(-1)).toBe('expired');
    expect(expiryUrgency(0)).toBe('critical');
    expect(expiryUrgency(7)).toBe('critical');
    expect(expiryUrgency(8)).toBe('soon');
    expect(expiryUrgency(30)).toBe('soon');
    expect(expiryUrgency(31)).toBe('ok');
  });

  it('picks the countdown text and its parameters', () => {
    expect(expiryCountdown(12)).toEqual({ key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS', params: { days: 12 } });
    expect(expiryCountdown(0).key).toBe('SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_TODAY');
    expect(expiryCountdown(-3)).toEqual({ key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRED_DAYS_AGO', params: { days: 3 } });
    expect(expiryCountdown(null).key).toBe('SUPPLIER_QUALIFICATION.DOSSIER.NO_EXPIRY');
  });

  describe('upload file checks', () => {
    it.each(['durc.pdf', 'scan.JPG', 'scan.jpeg', 'logo.png'])('accepts %s', (name) => {
      expect(checkUploadFile({ name, size: 1024 })).toBeNull();
    });

    it.each(['macro.exe', 'sheet.xlsx', 'noextension'])('refuses the type of %s', (name) => {
      expect(checkUploadFile({ name, size: 1024 })).toBe('fileType');
    });

    it('refuses a file above 10 MB and accepts exactly 10 MB', () => {
      expect(checkUploadFile({ name: 'a.pdf', size: 10 * 1024 * 1024 })).toBeNull();
      expect(checkUploadFile({ name: 'a.pdf', size: 10 * 1024 * 1024 + 1 })).toBe('fileSize');
    });
  });

  it('detects an expiry before the issue date', () => {
    expect(isExpiryBeforeIssue('2030-05-01', '2030-04-30')).toBe(true);
    expect(isExpiryBeforeIssue('2030-05-01', '2030-05-01')).toBe(false);
    expect(isExpiryBeforeIssue(null, '2030-05-01')).toBe(false);
  });

  it('lists the documents that need the supplier, blocking ones first', () => {
    const rows = [row('APPROVED', false), row('MISSING', false), row('EXPIRED', true), row('PENDING_REVIEW', false)];
    expect(actionableRows(rows).map((item) => item.status)).toEqual(['EXPIRED', 'MISSING']);
  });
});
