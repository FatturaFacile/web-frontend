import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MultiBranchApiService } from '../api/multi-branch-api.service';
import type { BranchContext } from '../models/multi-branch.models';
import {
  ACTIVE_BRANCH_STORAGE_KEY,
  ActiveBranchStore,
  ALL_BRANCHES,
  resolveActiveBranch,
} from './active-branch.store';

const branch = (id: string, code: string) => ({
  id,
  branch_code: code,
  name: code,
  branch_type: 'RetailStore' as const,
  is_headquarters: false,
  address_country: 'IT',
});

const context = (over: Partial<BranchContext> = {}): BranchContext => ({
  branches: [branch('b1', 'IT-MIL'), branch('b2', 'IT-ROM')],
  default_branch_id: 'b1',
  can_view_all_branches: false,
  active_branch_id: null,
  scoping_in_use: true,
  ...over,
});

describe('resolveActiveBranch', () => {
  it('keeps a valid stored branch', () => {
    expect(resolveActiveBranch(context(), 'b2')).toBe('b2');
  });

  it('falls back to the default branch when the stored one is not allowed', () => {
    expect(resolveActiveBranch(context(), 'b9')).toBe('b1');
  });

  it('accepts the consolidated view only for users that may see every branch', () => {
    expect(resolveActiveBranch(context(), ALL_BRANCHES)).toBe('b1');
    expect(resolveActiveBranch(context({ can_view_all_branches: true }), ALL_BRANCHES)).toBe(
      ALL_BRANCHES,
    );
  });

  it('starts consolidated when there is no default and the user sees all', () => {
    expect(
      resolveActiveBranch(context({ default_branch_id: null, can_view_all_branches: true }), null),
    ).toBe(ALL_BRANCHES);
  });

  it('takes the first branch of a restricted user without default', () => {
    expect(resolveActiveBranch(context({ default_branch_id: null }), null)).toBe('b1');
  });
});

describe('ActiveBranchStore', () => {
  const getContext = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    getContext.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: MultiBranchApiService, useValue: { getContext } }],
    });
  });

  afterEach(() => localStorage.clear());

  it('loads the context, stores the choice and shows the selector for several branches', async () => {
    getContext.mockReturnValue(
      of({ success: true, message: '', data: context({ can_view_all_branches: true }) }),
    );
    const store = TestBed.inject(ActiveBranchStore);

    await store.load();

    expect(store.available()).toBe(true);
    expect(store.activeBranchId()).toBe('b1');
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBe('b1');
  });

  it('switches branch, persists it and bumps the revision so the open views reload', async () => {
    getContext.mockReturnValue(
      of({ success: true, message: '', data: context({ can_view_all_branches: true }) }),
    );
    const store = TestBed.inject(ActiveBranchStore);
    await store.load();
    const before = store.revision();

    store.select('b2');
    store.select(ALL_BRANCHES);

    expect(store.revision()).toBe(before + 2);
    expect(store.consolidated()).toBe(true);
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBe(ALL_BRANCHES);
  });

  it('refuses the consolidated view and unknown branches of a restricted user', async () => {
    getContext.mockReturnValue(of({ success: true, message: '', data: context() }));
    const store = TestBed.inject(ActiveBranchStore);
    await store.load();

    store.select(ALL_BRANCHES);
    store.select('b9');

    expect(store.activeBranchId()).toBe('b1');
    expect(store.revision()).toBe(0);
  });

  it('hides the selector when the company has a single branch or the context cannot be read', async () => {
    getContext.mockReturnValue(
      of({ success: true, message: '', data: context({ branches: [branch('b1', 'IT-MIL')] }) }),
    );
    const store = TestBed.inject(ActiveBranchStore);
    await store.load();
    expect(store.available()).toBe(false);

    getContext.mockReturnValue(throwError(() => new Error('forbidden')));
    await store.load();
    expect(store.available()).toBe(false);
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBeNull();
  });
});
