import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
// Deep imports keep the `@core` and `@shared` barrels out of the initial bundle (the header is part of it).
import { PlatformScaleApiService } from '@core/api/platform-scale-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import type { BackgroundTask, BackgroundTaskStatus } from '@core/models/platform-scale.model';
import { StreamDownloadService } from '@core/services/stream-download.service';
import { BackgroundTasksStore } from '@core/state/background-tasks.store';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

const STATUS_COLORS: Record<BackgroundTaskStatus, string> = {
  pending: 'default',
  processing: 'processing',
  completed: 'success',
  failed: 'error',
  cancelled: 'warning',
};

/**
 * Header button and drawer of the background tasks (Mod 264): long exports and imports run on the server queues, and this is where the user
 * watches their progress, downloads the result or the error report, and cancels a task, without ever blocking the page they work on.
 * Every text comes from the translation store (PLATFORM_SCALE.*).
 */
@Component({
  selector: 'app-task-center',
  imports: [
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzDrawerModule,
    NzProgressModule,
    NzTagModule,
    TranslatePipe,
  ],
  styles: `
    .task-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .task {
      border-bottom: 1px solid var(--ant-color-split, #f0f0f0);
      padding: 12px 0;
    }
    .task-head {
      align-items: center;
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
    .task-title {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .task-meta {
      color: var(--ant-color-text-secondary, #595959);
      font-size: 12px;
      margin: 4px 0;
    }
    .task-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #595959);
      margin: 0 0 12px;
    }
  `,
  template: `
    <button
      type="button"
      class="action-btn task-center-trigger"
      data-test="task-center-trigger"
      [title]="'PLATFORM_SCALE.CENTER.OPEN' | translate"
      [attr.aria-label]="'PLATFORM_SCALE.CENTER.OPEN' | translate"
      (click)="openDrawer()"
    >
      <nz-badge [nzCount]="store.activeCount()" [nzOverflowCount]="99" nzSize="small">
        <i class="fa-solid fa-bars-progress" aria-hidden="true"></i>
      </nz-badge>
    </button>

    <nz-drawer
      [nzVisible]="store.drawerOpen()"
      nzPlacement="right"
      [nzWidth]="440"
      [nzTitle]="'PLATFORM_SCALE.CENTER.TITLE' | translate"
      (nzOnClose)="store.close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.concurrentLimit() > 0) {
          <p class="hint">
            {{ 'PLATFORM_SCALE.CENTER.PARALLEL' | translate: { limit: store.concurrentLimit() } }}
          </p>
        }
        @if (store.failed()) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="'PLATFORM_SCALE.CENTER.LOAD_ERROR' | translate"
          />
        }
        @if (downloadFailed()) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="'PLATFORM_SCALE.TABLE.DOWNLOAD_ERROR' | translate"
          />
        }
        <ul class="task-list" data-test="task-list">
          @for (task of store.tasks(); track task.id) {
            <li class="task" [attr.data-status]="task.status">
              <div class="task-head">
                <span class="task-title">{{
                  task.title ?? ('PLATFORM_SCALE.TYPE.' + task.type | translate)
                }}</span>
                <nz-tag [nzColor]="color(task.status)">{{
                  'PLATFORM_SCALE.STATUS.' + task.status | translate
                }}</nz-tag>
              </div>
              @if (!task.is_final) {
                <nz-progress
                  [nzPercent]="task.progress"
                  nzSize="small"
                  [nzStatus]="task.status === 'processing' ? 'active' : 'normal'"
                />
              }
              <div class="task-meta">{{ detail(task) }}</div>
              @if (task.status === 'failed' && task.error_message) {
                <div class="task-meta" role="alert">{{ task.error_message }}</div>
              }
              <div class="task-actions">
                @if (task.has_artifact && task.status === 'completed') {
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="small"
                    type="button"
                    [nzLoading]="downloading() === task.id"
                    (click)="download(task, 'artifact')"
                  >
                    {{ 'PLATFORM_SCALE.ACTION.DOWNLOAD' | translate }}
                  </button>
                }
                @if (task.has_error_report) {
                  <button nz-button nzSize="small" type="button" (click)="download(task, 'errors')">
                    {{ 'PLATFORM_SCALE.ACTION.ERRORS' | translate }}
                  </button>
                }
                @if (!task.is_final && !task.cancel_requested) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="store.cancel(task.id)"
                  >
                    {{ 'PLATFORM_SCALE.ACTION.CANCEL' | translate }}
                  </button>
                }
              </div>
            </li>
          } @empty {
            @if (!store.loading() && !store.failed()) {
              <li class="task">{{ 'PLATFORM_SCALE.CENTER.EMPTY' | translate }}</li>
            }
          }
        </ul>
        @if (store.hasMore()) {
          <button
            nz-button
            nzBlock
            type="button"
            [nzLoading]="store.loading()"
            (click)="store.loadMore()"
          >
            {{ 'PLATFORM_SCALE.CENTER.LOAD_MORE' | translate }}
          </button>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class TaskCenterComponent implements OnInit {
  protected readonly store = inject(BackgroundTasksStore);
  private readonly api = inject(PlatformScaleApiService);
  private readonly downloads = inject(StreamDownloadService);
  private readonly i18n = inject(I18nService);

  /** Id of the task whose file is being downloaded. */
  protected readonly downloading = signal<string | null>(null);
  protected readonly downloadFailed = signal(false);

  constructor() {
    // Opening the drawer shows fresh data at once instead of waiting for the next poll.
    effect(() => {
      if (this.store.drawerOpen()) {
        untracked(() => void this.store.refresh());
      }
    });
  }

  ngOnInit(): void {
    this.store.startPolling();
  }

  protected openDrawer(): void {
    this.store.open();
  }

  protected color(status: BackgroundTaskStatus): string {
    return STATUS_COLORS[status];
  }

  /** The line under the title: rows processed, imported or exported, rejected rows, and until when the result is kept. */
  protected detail(task: BackgroundTask): string {
    const parts: string[] = [];
    if (task.status === 'completed' && task.summary?.imported !== undefined) {
      parts.push(
        this.i18n.instant('PLATFORM_SCALE.CENTER.IMPORTED', { imported: task.summary.imported }),
      );
    } else if (task.status === 'completed' && task.summary?.rows !== undefined) {
      parts.push(this.i18n.instant('PLATFORM_SCALE.CENTER.EXPORTED', { rows: task.summary.rows }));
    } else if (task.total_rows !== null && task.total_rows > 0) {
      parts.push(
        this.i18n.instant('PLATFORM_SCALE.CENTER.ROWS', {
          processed: task.processed_rows,
          total: task.total_rows,
        }),
      );
    } else if (task.processed_rows > 0) {
      parts.push(
        this.i18n.instant('PLATFORM_SCALE.CENTER.ROWS_UNKNOWN', { processed: task.processed_rows }),
      );
    }
    if (task.failed_rows > 0) {
      parts.push(this.i18n.instant('PLATFORM_SCALE.CENTER.REJECTED', { count: task.failed_rows }));
    }
    if (task.status === 'completed' && task.expires_at !== null) {
      parts.push(
        this.i18n.instant('PLATFORM_SCALE.CENTER.EXPIRES', {
          date: new Date(task.expires_at).toLocaleDateString(this.i18n.locale()),
        }),
      );
    }

    return parts.join(' · ');
  }

  protected download(task: BackgroundTask, kind: 'artifact' | 'errors'): void {
    const path =
      kind === 'artifact' ? this.api.artifactPath(task.id) : this.api.errorReportPath(task.id);
    this.downloadFailed.set(false);
    this.downloading.set(task.id);
    this.downloads
      .download(
        path,
        {},
        kind === 'artifact' ? (task.artifact_name ?? 'download') : `errors-${task.id}.csv`,
      )
      .subscribe({
        error: () => {
          this.downloading.set(null);
          this.downloadFailed.set(true);
        },
        complete: () => this.downloading.set(null),
      });
  }
}
