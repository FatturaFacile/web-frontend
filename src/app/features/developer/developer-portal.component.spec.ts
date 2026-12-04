import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiKeyRecord, DeveloperApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { DeveloperPortalComponent, keyStatus } from './developer-portal.component';

const meta = { current_page: 1, from: 1, last_page: 1, per_page: 200, to: 2, total: 2 };

const key = (patch: Partial<ApiKeyRecord> = {}): ApiKeyRecord => ({
  id: 'k-1',
  name: 'Power BI',
  prefix: 'ffk_AbCdEfGh',
  scopes: ['reporting.read'],
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
  created_at: '2026-12-04T10:00:00+00:00',
  ...patch,
});

const translateSpy = {
  instant: vi.fn((k: string) => k),
  translate: vi.fn((k: string) => k),
  currentLanguage: signal('en'),
};

describe('keyStatus', () => {
  const now = new Date('2026-12-04T12:00:00Z');

  it('is revoked before anything else, expired once the expiry has passed, active otherwise', () => {
    expect(keyStatus(key({ revoked_at: '2026-12-01T00:00:00Z', expires_at: '2026-11-01T00:00:00Z' }), now)).toBe('revoked');
    expect(keyStatus(key({ expires_at: '2026-12-04T11:59:59Z' }), now)).toBe('expired');
    expect(keyStatus(key({ expires_at: '2026-12-05T00:00:00Z' }), now)).toBe('active');
    expect(keyStatus(key(), now)).toBe('active');
  });
});

describe('DeveloperPortalComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const render = async (canWrite: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: DeveloperApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
    const fixture = TestBed.createComponent(DeveloperPortalComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      listKeys: vi.fn(() => of({ data: [key(), key({ id: 'k-2', name: 'Old key', revoked_at: '2026-12-01T00:00:00Z' })], meta })),
      getScopes: vi.fn(() => of({ data: { scopes: ['reporting.read'], rate_limit_per_minute: 120, tenant_rate_limit_per_minute: 600 } })),
      getOpenApiDocument: vi.fn(),
    };
  });

  it('lists the keys with their status and shows the limits, without loading the document yet', async () => {
    const element = await render(true);
    const text = element.textContent ?? '';

    expect(text).toContain('Power BI');
    expect(text).toContain('Old key');
    expect(text).toContain('DEV.STATUS_ACTIVE');
    expect(text).toContain('DEV.STATUS_REVOKED');
    expect(text).toContain('DEV.LIMITS');
    expect(api['getOpenApiDocument']).not.toHaveBeenCalled();
  });

  it('offers creation, rotation and revocation only to users who can write, and only for active keys', async () => {
    const writer = await render(true);
    expect(writer.textContent).toContain('DEV.NEW_KEY');
    expect(writer.querySelectorAll('button[nz-popconfirm]').length).toBe(2);
    TestBed.resetTestingModule();

    const reader = await render(false);
    expect(reader.textContent).not.toContain('DEV.NEW_KEY');
    expect(reader.textContent).not.toContain('DEV.ROTATE');
  });
});
