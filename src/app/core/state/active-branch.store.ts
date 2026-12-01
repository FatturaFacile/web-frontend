import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { MultiBranchApiService } from '../api/multi-branch-api.service';
import type { BranchContext, BranchContextBranch } from '../models/multi-branch.models';

/** Local storage key read by the active-branch interceptor (a plain key, like the tenant id, so the interceptor needs no store). */
export const ACTIVE_BRANCH_STORAGE_KEY = 'ff_active_branch_id';

/** Value that means "every branch the user may see" (consolidated view). */
export const ALL_BRANCHES = 'all';

export interface ActiveBranchState {
  readonly branches: readonly BranchContextBranch[];
  readonly canViewAll: boolean;
  readonly scopingInUse: boolean;
  readonly defaultBranchId: string | null;
  /** Branch id, `all` (consolidated) or null while the context is not resolved yet. */
  readonly activeBranchId: string | null;
  readonly loaded: boolean;
  readonly loading: boolean;
  /** Incremented on every switch: open views reload when it changes. */
  readonly revision: number;
}

const initialState: ActiveBranchState = {
  branches: [],
  canViewAll: false,
  scopingInUse: false,
  defaultBranchId: null,
  activeBranchId: null,
  loaded: false,
  loading: false,
  revision: 0,
};

function readStored(): string | null {
  try {
    return typeof localStorage === 'undefined'
      ? null
      : localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(value: string | null): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    if (value === null) {
      localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, value);
    }
  } catch {
    // Storage may be unavailable (private mode, headless): the selection then lives only in memory.
  }
}

/** The stored choice when it is still valid for the user, else the default branch, else the consolidated view when allowed, else the first branch. */
export function resolveActiveBranch(context: BranchContext, stored: string | null): string | null {
  const ids = new Set(context.branches.map((branch) => branch.id));

  if (stored === ALL_BRANCHES && context.can_view_all_branches) {
    return ALL_BRANCHES;
  }
  if (stored !== null && ids.has(stored)) {
    return stored;
  }
  if (context.default_branch_id !== null && ids.has(context.default_branch_id)) {
    return context.default_branch_id;
  }
  if (context.can_view_all_branches) {
    return ALL_BRANCHES;
  }

  return context.branches[0]?.id ?? null;
}

/** Active branch of the user: fed by `GET /multi-branch/context`, persisted, read by the interceptor and by the open views through `revision`. */
export const ActiveBranchStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    /** The selector is useful only when the company has more than one branch. */
    available: computed(() => store.loaded() && store.branches().length > 1),
    consolidated: computed(() => store.activeBranchId() === ALL_BRANCHES),
    activeBranch: computed(
      () => store.branches().find((branch) => branch.id === store.activeBranchId()) ?? null,
    ),
  })),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const context = (await firstValueFrom(api.getContext())).data;
        const active = resolveActiveBranch(context, readStored());
        writeStored(active);
        patchState(store, {
          branches: context.branches,
          canViewAll: context.can_view_all_branches,
          scopingInUse: context.scoping_in_use,
          defaultBranchId: context.default_branch_id,
          activeBranchId: active,
          loaded: true,
          loading: false,
        });
      } catch {
        // The module may be disabled or not readable for the user: no selector, no header.
        writeStored(null);
        patchState(store, { ...initialState, loaded: true });
      }
    },
    select: (branchId: string): void => {
      if (branchId === store.activeBranchId()) {
        return;
      }
      if (branchId !== ALL_BRANCHES && !store.branches().some((branch) => branch.id === branchId)) {
        return;
      }
      if (branchId === ALL_BRANCHES && !store.canViewAll()) {
        return;
      }
      writeStored(branchId);
      patchState(store, { activeBranchId: branchId, revision: store.revision() + 1 });
    },
    reset: (): void => {
      writeStored(null);
      patchState(store, initialState);
    },
  })),
);
