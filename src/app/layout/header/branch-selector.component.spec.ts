import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from '@core/auth/auth.store';
import { PermissionsService } from '@core/auth/permissions.service';
import { ActiveBranchStore } from '@core/state/active-branch.store';
import { BranchSelectorComponent } from './branch-selector.component';

describe('BranchSelectorComponent', () => {
  const load = vi.fn().mockResolvedValue(undefined);
  const reset = vi.fn();
  const select = vi.fn();
  const available = signal(true);

  beforeEach(() => {
    load.mockClear();
    reset.mockClear();
    select.mockClear();
    available.set(true);
    TestBed.configureTestingModule({
      imports: [BranchSelectorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthStore,
          useValue: { isAuthenticated: signal(true), activeTenantId: signal('t1') },
        },
        { provide: PermissionsService, useValue: { canRead: () => true } },
        {
          provide: ActiveBranchStore,
          useValue: {
            available,
            canViewAll: signal(true),
            branches: signal([{ id: 'b1', branch_code: 'TI-LUG', name: 'Lugano' }]),
            activeBranchId: signal('b1'),
            load,
            reset,
            select,
          },
        },
      ],
    });
  });

  it('loads the branch context once the user is signed in', () => {
    const fixture = TestBed.createComponent(BranchSelectorComponent);
    fixture.detectChanges();

    expect(reset).toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('renders the selector only when the company has several branches', () => {
    const fixture = TestBed.createComponent(BranchSelectorComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="branch-selector"]')).not.toBeNull();

    available.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="branch-selector"]')).toBeNull();
  });

  it('forwards the choice to the store', () => {
    const fixture = TestBed.createComponent(BranchSelectorComponent);
    fixture.detectChanges();

    (fixture.componentInstance as unknown as { onChange(id: string | null): void }).onChange('b1');
    (fixture.componentInstance as unknown as { onChange(id: string | null): void }).onChange(null);

    expect(select).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith('b1');
  });
});
