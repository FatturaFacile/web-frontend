import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PosSyncIndicatorComponent } from './pos-sync-indicator.component';
import { PosSyncService } from './pos-sync.service';
import { PosConnectionState, PosSyncIssue } from './pos-terminal.models';

interface IndicatorInternals {
  syncNow(): void;
  dismiss(id: string): void;
  fallbackKey(code: string | null): string;
}

describe('PosSyncIndicatorComponent', () => {
  const online = signal(true);
  const syncing = signal(false);
  const pendingCount = signal(0);
  const issues = signal<PosSyncIssue[]>([]);
  const checkNow = vi.fn(() => Promise.resolve());
  const dismissIssue = vi.fn(() => Promise.resolve());

  let fixture: ComponentFixture<PosSyncIndicatorComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const state = (): string | null =>
    host().querySelector('[data-testid=sync-indicator]')?.getAttribute('data-state') ?? null;

  beforeEach(() => {
    online.set(true);
    syncing.set(false);
    pendingCount.set(0);
    issues.set([]);
    checkNow.mockClear();
    dismissIssue.mockClear();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PosSyncService,
          useValue: {
            online,
            syncing,
            pendingCount,
            issues,
            lastSyncedAt: signal<string | null>(null),
            connection: computed<PosConnectionState>(() =>
              syncing() ? 'syncing' : online() ? 'online' : 'offline',
            ),
            checkNow,
            dismissIssue,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PosSyncIndicatorComponent);
    fixture.detectChanges();
  });

  it('shows online, offline and syncing', () => {
    expect(state()).toBe('online');

    online.set(false);
    fixture.detectChanges();
    expect(state()).toBe('offline');

    syncing.set(true);
    fixture.detectChanges();
    expect(state()).toBe('syncing');
  });

  it('shows the pending count only when something waits in the queue', () => {
    expect(host().querySelector('[data-testid=sync-pending]')).toBeNull();

    pendingCount.set(3);
    fixture.detectChanges();
    expect(host().querySelector('[data-testid=sync-pending]')).not.toBeNull();
  });

  it('flags unresolved sync issues in the header', () => {
    expect(host().querySelector('[data-testid=sync-warning]')).toBeNull();

    issues.set([
      {
        id: 'conflict:a',
        kind: 'conflict',
        item_kind: 'order',
        reference: 'abcdef123456',
        code: 'insufficient_stock',
        message: null,
        at: '2026-01-01T10:00:00Z',
      },
    ]);
    fixture.detectChanges();
    expect(host().querySelector('[data-testid=sync-warning]')).not.toBeNull();
  });

  it('triggers a sync, dismisses an issue and labels conflict codes', () => {
    const internals = fixture.componentInstance as unknown as IndicatorInternals;

    internals.syncNow();
    expect(checkNow).toHaveBeenCalledTimes(1);

    internals.dismiss('conflict:a');
    expect(dismissIssue).toHaveBeenCalledWith('conflict:a');

    expect(internals.fallbackKey('insufficient_stock')).toBe(
      'POSTERMINAL.V.conflict.insufficient_stock',
    );
    expect(internals.fallbackKey('something_else')).toBe('POSTERMINAL.UI.sync.noDetails');
    expect(internals.fallbackKey(null)).toBe('POSTERMINAL.UI.sync.noDetails');
  });
});
