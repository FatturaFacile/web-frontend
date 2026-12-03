import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { AttendanceSitesComponent } from './attendance-sites.component';
import { qrPath } from './attendance-qr.component';
import { site, wrap } from './attendance.testing';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
  locale: signal('en-GB'),
};
const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

describe('AttendanceSitesComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getSites: vi.fn(() =>
        of({
          ...wrap([
            site(),
            site({ id: 'site-2', code: 'ZRH', name: 'Zurich', has_kiosk_token: true }),
          ]),
          meta: { current_page: 1, per_page: 100, total: 2, last_page: 1 },
        }),
      ),
      createSite: vi.fn(() => of(wrap(site()))),
      updateSite: vi.fn(() => of(wrap(site()))),
      deleteSite: vi.fn(() => of(wrap(null))),
      issueKioskToken: vi.fn(() =>
        of(wrap({ site: site({ has_kiosk_token: true }), kiosk_token: 'one-time-token-value' })),
      ),
      revokeKioskToken: vi.fn(() => of(wrap(site()))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function render() {
    const fixture = TestBed.createComponent(AttendanceSitesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('lists the sites with their token state', async () => {
    const fixture = await render();

    expect(fixture.nativeElement.querySelectorAll('[data-test="site-row"]')).toHaveLength(2);
    expect(fixture.nativeElement.querySelectorAll('[data-test="revoke-token"]')).toHaveLength(1);
  });

  it('creates a site from the form', async () => {
    const fixture = await render();
    fixture.componentInstance.openForm(null);
    fixture.componentInstance.form.patchValue({
      name: 'Branch',
      code: 'BR-1',
      latitude: 45.9,
      longitude: 8.9,
      wifiSsids: ['branch', ' branch '],
    });

    await fixture.componentInstance.save();

    expect(api['createSite']).toHaveBeenCalledWith({
      name: 'Branch',
      code: 'BR-1',
      address: null,
      country_code: 'CH',
      latitude: 45.9,
      longitude: 8.9,
      radius_meters: 150,
      allowed_wifi_ssids: ['branch'],
      is_active: true,
    });
    expect(fixture.componentInstance.formOpen()).toBe(false);
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_SITE_SAVED');
  });

  it('updates the site that was opened', async () => {
    const fixture = await render();
    fixture.componentInstance.openForm(site());

    await fixture.componentInstance.save();

    expect(api['updateSite']).toHaveBeenCalledWith(
      'site-1',
      expect.objectContaining({ code: 'LUG' }),
    );
  });

  it('does not save a site without a valid code', async () => {
    const fixture = await render();
    fixture.componentInstance.openForm(null);
    fixture.componentInstance.form.patchValue({
      name: 'Branch',
      code: 'no spaces',
      latitude: 1,
      longitude: 1,
    });

    await fixture.componentInstance.save();

    expect(api['createSite']).not.toHaveBeenCalled();
  });

  it('shows the token once and forgets it when the dialog is closed', async () => {
    const fixture = await render();

    await fixture.componentInstance.issueToken(site());
    fixture.detectChanges();

    expect(fixture.componentInstance.issued()?.token).toBe('one-time-token-value');
    expect(fixture.componentInstance.issued()?.site).toBe('HQ Lugano');
    expect(document.body.textContent).toContain('one-time-token-value');
    expect(document.body.querySelector('[data-test="token-qr"] svg path')).not.toBeNull();

    fixture.componentInstance.closeToken();
    fixture.detectChanges();

    expect(fixture.componentInstance.issued()).toBeNull();
  });

  it('copies the token to the clipboard', async () => {
    const fixture = await render();
    await fixture.componentInstance.issueToken(site());
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await fixture.componentInstance.copyToken();

    expect(writeText).toHaveBeenCalledWith('one-time-token-value');
    expect(messageSpy.success).toHaveBeenCalledWith('ATTENDANCE.MSG_TOKEN_COPIED');
  });

  it('revokes the token and deletes a site', async () => {
    const fixture = await render();

    await fixture.componentInstance.revokeToken(site({ id: 'site-2' }));
    await fixture.componentInstance.remove(site({ id: 'site-2' }));

    expect(api['revokeKioskToken']).toHaveBeenCalledWith('site-2');
    expect(api['deleteSite']).toHaveBeenCalledWith('site-2');
  });
});

describe('qrPath', () => {
  it('draws one unit square per dark module, inside the quiet zone', () => {
    expect(
      qrPath(
        [
          [true, false],
          [false, true],
        ],
        2,
      ),
    ).toBe('M2 2h1v1h-1zM3 3h1v1h-1z');
    expect(qrPath([[false]])).toBe('');
  });
});
