import { computed, DestroyRef, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { firstValueFrom, timer } from 'rxjs';
import { PlatformScaleApiService } from '../api/platform-scale-api.service';
import { I18nService } from '../i18n/i18n.service';
import { ACTIVE_TASK_STATUSES, BackgroundTask } from '../models/platform-scale.model';

/** Refresh interval while a task runs, and while nothing runs (the badge still follows tasks started from another tab or device). */
export const TASK_POLL_ACTIVE_MS = 3_000;
export const TASK_POLL_IDLE_MS = 30_000;

interface BackgroundTasksState {
  tasks: BackgroundTask[];
  loading: boolean;
  failed: boolean;
  drawerOpen: boolean;
  nextCursor: string | null;
  hasMore: boolean;
  concurrentLimit: number;
  /** Server count of the tasks of the user that are pending or processing. */
  activeCount: number;
}

const initialState: BackgroundTasksState = {
  tasks: [],
  loading: false,
  failed: false,
  drawerOpen: false,
  nextCursor: null,
  hasMore: false,
  concurrentLimit: 0,
  activeCount: 0,
};

/** Replaces the task with the same id, or puts the new one first. */
export function upsertTask(
  tasks: readonly BackgroundTask[],
  task: BackgroundTask,
): BackgroundTask[] {
  return tasks.some((current) => current.id === task.id)
    ? tasks.map((current) => (current.id === task.id ? task : current))
    : [task, ...tasks];
}

/**
 * The background task center (Mod 264): the tasks of the signed in user, polled while some run so the user interface never waits for a long
 * operation. `track()` registers a task the moment its endpoint accepts it; every transition to a final state raises one notification
 * (completed, failed, cancelled) whose texts come from the translation store.
 */
export const BackgroundTasksStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    activeTasks: computed(() =>
      store.tasks().filter((task) => ACTIVE_TASK_STATUSES.includes(task.status)),
    ),
    hasActive: computed(
      () =>
        store.tasks().some((task) => ACTIVE_TASK_STATUSES.includes(task.status)) ||
        store.activeCount() > 0,
    ),
  })),
  withMethods((store) => {
    const api = inject(PlatformScaleApiService);
    const notifications = inject(NzNotificationService);
    const i18n = inject(I18nService);
    const destroyRef = inject(DestroyRef);
    let polling = false;

    const label = (task: BackgroundTask): string =>
      task.title ?? i18n.instant(`PLATFORM_SCALE.TYPE.${task.type}`);

    /** One notification for a task that just reached a final state. */
    const announce = (before: BackgroundTask | undefined, task: BackgroundTask): void => {
      if (!task.is_final || (before !== undefined && before.is_final)) {
        return;
      }
      const params = { title: label(task) };
      const key = { completed: 'COMPLETED', failed: 'FAILED', cancelled: 'CANCELLED' }[
        task.status as 'completed' | 'failed' | 'cancelled'
      ];
      if (key === undefined) {
        return;
      }
      const message = i18n.instant(`PLATFORM_SCALE.NOTIFY.${key}`, params);
      if (task.status === 'completed') {
        notifications.success(
          message,
          task.has_artifact ? i18n.instant('PLATFORM_SCALE.NOTIFY.DOWNLOAD_READY') : '',
        );
      } else if (task.status === 'failed') {
        notifications.error(message, task.error_message ?? '');
      } else {
        notifications.info(message, '');
      }
    };

    const merge = (incoming: readonly BackgroundTask[]): void => {
      const previous = new Map(store.tasks().map((task) => [task.id, task]));
      let tasks = [...store.tasks()];
      for (const task of incoming) {
        announce(previous.get(task.id), task);
        tasks = upsertTask(tasks, task);
      }
      patchState(store, {
        tasks: tasks.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')),
      });
    };

    /** Loads the newest page of tasks; announces the tasks that finished since the last refresh. */
    const refresh = async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const page = await firstValueFrom(api.listTasks({ per_page: 20 }));
        merge(page.items);
        patchState(store, {
          loading: false,
          failed: false,
          nextCursor: page.meta.next_cursor,
          hasMore: page.meta.has_more,
          activeCount: page.meta.active_count,
          concurrentLimit: page.meta.concurrent_heavy_jobs,
        });
      } catch {
        patchState(store, { loading: false, failed: true });
      }
    };

    return {
      refresh,

      async loadMore(): Promise<void> {
        const cursor = store.nextCursor();
        if (cursor === null || store.loading()) {
          return;
        }
        patchState(store, { loading: true });
        try {
          const page = await firstValueFrom(api.listTasks({ cursor, per_page: 20 }));
          const known = new Set(store.tasks().map((task) => task.id));
          patchState(store, {
            tasks: [...store.tasks(), ...page.items.filter((task) => !known.has(task.id))],
            loading: false,
            failed: false,
            nextCursor: page.meta.next_cursor,
            hasMore: page.meta.has_more,
          });
        } catch {
          patchState(store, { loading: false, failed: true });
        }
      },

      /** Registers a task the API just accepted and shows it in the drawer at once. */
      track(task: BackgroundTask, announceStart = true): void {
        patchState(store, {
          tasks: upsertTask(store.tasks(), task),
          activeCount: store.activeCount() + (task.is_final ? 0 : 1),
        });
        if (announceStart && !task.is_final) {
          notifications.info(
            i18n.instant('PLATFORM_SCALE.CENTER.TITLE'),
            i18n.instant('PLATFORM_SCALE.NOTIFY.STARTED'),
          );
        }
      },

      async cancel(id: string): Promise<void> {
        try {
          merge([await firstValueFrom(api.cancelTask(id))]);
        } catch {
          patchState(store, { failed: true });
        }
      },

      open(): void {
        patchState(store, { drawerOpen: true });
      },

      close(): void {
        patchState(store, { drawerOpen: false });
      },

      /**
       * Starts the polling loop (idempotent): fast while a task is active, slow otherwise, paused while the browser tab is hidden. It stops with the
       * injection context that started it.
       */
      startPolling(): void {
        if (polling) {
          return;
        }
        polling = true;
        let stopped = false;
        destroyRef.onDestroy(() => {
          stopped = true;
          polling = false;
        });
        const tick = async (): Promise<void> => {
          if (stopped) {
            return;
          }
          if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
            await refresh();
          }
          await firstValueFrom(timer(store.hasActive() ? TASK_POLL_ACTIVE_MS : TASK_POLL_IDLE_MS));
          void tick();
        };
        void tick();
      },
    };
  }),
);
