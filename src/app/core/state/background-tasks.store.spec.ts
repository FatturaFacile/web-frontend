import { TestBed } from '@angular/core/testing';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformScaleApiService } from '../api/platform-scale-api.service';
import { I18nService } from '../i18n/i18n.service';
import type { BackgroundTask, BackgroundTaskList } from '../models/platform-scale.model';
import { BackgroundTasksStore, upsertTask } from './background-tasks.store';

function task(overrides: Partial<BackgroundTask> = {}): BackgroundTask {
  return {
    id: 't1',
    type: 'export',
    queue: 'reports',
    status: 'pending',
    is_final: false,
    title: 'Export contacts',
    progress: 0,
    total_rows: 100,
    processed_rows: 0,
    failed_rows: 0,
    attempts: 0,
    summary: null,
    error_code: null,
    error_message: null,
    has_artifact: false,
    artifact_name: null,
    has_error_report: false,
    cancel_requested: false,
    started_at: null,
    finished_at: null,
    expires_at: null,
    created_at: '2027-01-18T09:00:00+00:00',
    ...overrides,
  };
}

function list(items: BackgroundTask[], active = 0): BackgroundTaskList {
  return {
    items,
    meta: { next_cursor: null, has_more: false, active_count: active, concurrent_heavy_jobs: 2 },
  };
}

describe('BackgroundTasksStore', () => {
  const api = {
    listTasks: vi.fn(),
    cancelTask: vi.fn(),
  };
  const notifications = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const i18n = { instant: vi.fn((key: string) => key) };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: PlatformScaleApiService, useValue: api },
        { provide: NzNotificationService, useValue: notifications },
        { provide: I18nService, useValue: i18n },
      ],
    });
  });

  it('upserts a task by id and puts a new one first', () => {
    const first = task({ id: 'a' });
    const second = task({ id: 'b' });

    expect(upsertTask([first], second).map((item) => item.id)).toEqual(['b', 'a']);
    expect(upsertTask([first, second], task({ id: 'a', progress: 50 }))[0].progress).toBe(50);
  });

  it('loads the tasks and the active count of the user', async () => {
    api.listTasks.mockReturnValue(of(list([task({ status: 'processing', progress: 40 })], 1)));
    const store = TestBed.inject(BackgroundTasksStore);

    await store.refresh();

    expect(store.tasks()).toHaveLength(1);
    expect(store.activeCount()).toBe(1);
    expect(store.hasActive()).toBe(true);
    expect(store.concurrentLimit()).toBe(2);
    expect(store.failed()).toBe(false);
  });

  it('raises exactly one notification when a task reaches a final state', async () => {
    const store = TestBed.inject(BackgroundTasksStore);
    api.listTasks.mockReturnValueOnce(of(list([task({ status: 'processing' })], 1)));
    await store.refresh();

    const done = task({ status: 'completed', is_final: true, progress: 100, has_artifact: true });
    api.listTasks.mockReturnValue(of(list([done])));
    await store.refresh();
    await store.refresh();

    expect(notifications.success).toHaveBeenCalledTimes(1);
    expect(i18n.instant).toHaveBeenCalledWith('PLATFORM_SCALE.NOTIFY.COMPLETED', {
      title: 'Export contacts',
    });
    expect(store.hasActive()).toBe(false);
  });

  it('reports a failure with the error message of the task', async () => {
    const store = TestBed.inject(BackgroundTasksStore);
    api.listTasks.mockReturnValueOnce(of(list([task({ status: 'processing' })], 1)));
    await store.refresh();

    api.listTasks.mockReturnValue(
      of(list([task({ status: 'failed', is_final: true, error_message: 'boom' })])),
    );
    await store.refresh();

    expect(notifications.error).toHaveBeenCalledWith('PLATFORM_SCALE.NOTIFY.FAILED', 'boom');
  });

  it('tracks a task the API just accepted and counts it as active', () => {
    const store = TestBed.inject(BackgroundTasksStore);

    store.track(task({ id: 'new' }));

    expect(store.tasks()[0].id).toBe('new');
    expect(store.activeCount()).toBe(1);
    expect(notifications.info).toHaveBeenCalledTimes(1);
  });

  it('keeps the tasks and flags the failure when the refresh fails', async () => {
    const store = TestBed.inject(BackgroundTasksStore);
    store.track(task(), false);
    api.listTasks.mockReturnValue(throwError(() => new Error('offline')));

    await store.refresh();

    expect(store.failed()).toBe(true);
    expect(store.loading()).toBe(false);
    expect(store.tasks()).toHaveLength(1);
  });

  it('merges the cancelled task the API returns', async () => {
    const store = TestBed.inject(BackgroundTasksStore);
    store.track(task({ status: 'pending' }), false);
    api.cancelTask.mockReturnValue(of(task({ status: 'cancelled', is_final: true })));

    await store.cancel('t1');

    expect(store.tasks()[0].status).toBe('cancelled');
    expect(notifications.info).toHaveBeenCalledTimes(1);
  });

  it('opens and closes the drawer', () => {
    const store = TestBed.inject(BackgroundTasksStore);

    store.open();
    expect(store.drawerOpen()).toBe(true);
    store.close();
    expect(store.drawerOpen()).toBe(false);
  });
});
