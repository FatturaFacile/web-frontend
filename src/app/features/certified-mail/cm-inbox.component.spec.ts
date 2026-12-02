import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CertifiedMailApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { detail, escalatedMessage, message, stats } from './certified-mail.fixtures';
import { CertifiedMailStore } from './certified-mail.store';
import { CmInboxComponent } from './cm-inbox.component';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};
const messageSpy = { success: vi.fn(), error: vi.fn() };

describe('CmInboxComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite = true;
    api = {
      listMessages: vi.fn(() =>
        of({
          data: [message, escalatedMessage],
          meta: { current_page: 1, per_page: 25, total: 2, last_page: 1 },
        }),
      ),
      getDashboardStats: vi.fn(() => of({ data: stats })),
      getMessage: vi.fn(() => of({ data: detail })),
      syncAccount: vi.fn(() => of({ data: { fetched: 1, new_messages: 1, errors: [] } })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: CmInboxComponent }]),
        CertifiedMailStore,
        { provide: CertifiedMailApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        provideNzIcons(icons),
      ],
    });
  });

  async function open() {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    return harness;
  }

  it('shows the traffic-light counters and one row per act', async () => {
    const harness = await open();
    const root = harness.routeNativeElement as HTMLElement;

    expect(
      root.querySelector('[data-testid="cmx-kpi-critical_red"] .cmx-kpi-count')?.textContent,
    ).toContain('1');
    expect(
      root.querySelector('[data-testid="cmx-kpi-escalated"] .cmx-kpi-count')?.textContent,
    ).toContain('1');
    expect(root.querySelector('[data-testid="cmx-row-msg-1"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="cmx-row-msg-2"]')).not.toBeNull();
  });

  it('filters on the escalated acts from the KPI bar', async () => {
    const harness = await open();
    const root = harness.routeNativeElement as HTMLElement;

    (root.querySelector('[data-testid="cmx-kpi-escalated"]') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(root.querySelector('[data-testid="cmx-row-msg-1"]')).toBeNull();
    expect(root.querySelector('[data-testid="cmx-row-msg-2"]')).not.toBeNull();
    expect(
      (root.querySelector('[data-testid="cmx-kpi-escalated"]') as HTMLElement).getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');
  });

  it('opens the envelope of the clicked act', async () => {
    const harness = await open();
    const root = harness.routeNativeElement as HTMLElement;

    (root.querySelector('[data-testid="cmx-row-msg-1"]') as HTMLButtonElement).click();
    await harness.fixture.whenStable();

    expect(api['getMessage']).toHaveBeenCalledWith('msg-1');
  });

  it('syncs the mailboxes on demand and hides the button without write access', async () => {
    const harness = await open();
    const root = harness.routeNativeElement as HTMLElement;

    (root.querySelector('[data-testid="cmx-sync"]') as HTMLButtonElement).click();
    await harness.fixture.whenStable();

    expect(api['syncAccount']).toHaveBeenCalledTimes(2);
    expect(messageSpy.success).toHaveBeenCalled();
  });

  it('hides the sync button for a read-only user', async () => {
    canWrite = false;
    const harness = await open();

    expect(
      (harness.routeNativeElement as HTMLElement).querySelector('[data-testid="cmx-sync"]'),
    ).toBeNull();
  });
});
