import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import {
  BulkFeedback,
  displayValue,
  failureFeedback,
  successFeedback,
} from '../bulk-operations.util';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import {
  BulkDuplicateReview,
  BulkFileFormat,
  BulkOperation,
  BulkReviewAction,
} from '../models/bulk-operations.models';
import { BulkFeedbackComponent, BulkStatusTagComponent } from './bulk-common.components';

/** Detail drawer of one operation: counters, summary, downloads, rollback and the duplicates flagged for review. */
@Component({
  selector: 'app-bulk-operation-detail',
  imports: [
    DatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    BulkFeedbackComponent,
    BulkStatusTagComponent,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="720"
      [nzTitle]="'BULKUI.detail.title' | translate"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-bulk-feedback
          [feedback]="feedback()"
          (closed)="feedback.set(null)"
        ></app-bulk-feedback>
        @if (operation(); as op) {
          <div class="stack">
            <div class="row-actions">
              <app-bulk-status-tag [status]="op.status"></app-bulk-status-tag>
              <nz-tag>{{ 'BULK.TYPE.' + op.type | translate }}</nz-tag>
              <nz-tag>{{ 'BULK.ENTITY.' + op.entity_type | translate }}</nz-tag>
            </div>
            <nz-progress
              [nzPercent]="op.progress_percent"
              [nzStatus]="
                op.status === 'failed'
                  ? 'exception'
                  : op.status === 'completed'
                    ? 'success'
                    : 'active'
              "
            ></nz-progress>
            @if (op.failure_reason) {
              <p class="hint">{{ op.failure_reason }}</p>
            }
            <div class="kpi-grid">
              <div>
                <strong>{{ op.total_rows }}</strong><br />{{ 'BULKUI.counter.total' | translate }}
              </div>
              <div>
                <strong>{{ op.processed_rows }}</strong><br />{{
                  'BULKUI.counter.processed' | translate
                }}
              </div>
              <div>
                <strong>{{ op.success_rows }}</strong><br />{{
                  'BULKUI.counter.success' | translate
                }}
              </div>
              <div>
                <strong>{{ op.duplicate_rows }}</strong><br />{{
                  'BULKUI.counter.duplicates' | translate
                }}
              </div>
              <div>
                <strong>{{ op.error_rows }}</strong><br />{{ 'BULKUI.counter.errors' | translate }}
              </div>
            </div>
            <dl>
              @if (op.file_name) {
                <dt>{{ 'BULKUI.detail.file' | translate }}</dt>
                <dd>{{ op.file_name }}</dd>
              }
              @if (op.user) {
                <dt>{{ 'BULKUI.history.user' | translate }}</dt>
                <dd>{{ op.user.name }}</dd>
              }
              <dt>{{ 'BULKUI.history.started' | translate }}</dt>
              <dd>{{ op.started_at ?? op.created_at | date: 'dd.MM.yyyy HH:mm' }}</dd>
              @if (op.completed_at) {
                <dt>{{ 'BULKUI.history.finished' | translate }}</dt>
                <dd>{{ op.completed_at | date: 'dd.MM.yyyy HH:mm' }}</dd>
              }
            </dl>
            @if (summaryEntries().length > 0) {
              <h4>{{ 'BULKUI.detail.summary' | translate }}</h4>
              <div class="row-actions">
                @for (entry of summaryEntries(); track entry.key) {
                  <nz-tag
                    >{{ 'BULKUI.summary.' + entry.key | translate }}: {{ entry.value }}</nz-tag
                  >
                }
              </div>
            }
            <div class="row-actions">
              @if (op.has_error_report) {
                @for (format of formats; track format) {
                  <button nz-button type="button" (click)="downloadErrors(op, format)">
                    <i class="fa-solid fa-file-circle-exclamation" aria-hidden="true"></i>
                    {{ 'BULKUI.history.errorReport' | translate }} ({{
                      'BULKUI.format.' + format | translate
                    }})
                  </button>
                }
              }
              @if (op.has_output_file) {
                <button nz-button type="button" (click)="downloadOutput(op)">
                  <i class="fa-solid fa-download" aria-hidden="true"></i>
                  {{ 'BULKUI.history.downloadFile' | translate }}
                </button>
              }
              @if (op.can_rollback) {
                <button
                  nz-button
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'BULKUI.history.rollbackConfirm' | translate"
                  [nzOkText]="'BULKUI.common.confirm' | translate"
                  [nzCancelText]="'BULKUI.common.cancel' | translate"
                  (nzOnConfirm)="rollback(op)"
                >
                  <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                  {{ 'BULKUI.history.rollback' | translate }}
                </button>
              }
            </div>

            @if (flagged()) {
              <h4>{{ 'BULKUI.review.title' | translate }}</h4>
              <p class="hint">{{ 'BULKUI.review.hint' | translate }}</p>
              <nz-table
                #reviewTable
                [nzData]="reviews()"
                nzSize="small"
                [nzLoading]="reviewsLoading()"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th>{{ 'BULKUI.review.row' | translate }}</th>
                    <th>{{ 'BULKUI.review.matchKey' | translate }}</th>
                    <th>{{ 'BULKUI.review.payload' | translate }}</th>
                    <th>{{ 'BULKUI.review.status' | translate }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (review of reviewTable.data; track review.id) {
                    <tr>
                      <td>{{ review.row_number }}</td>
                      <td class="mono">{{ review.match_key }}</td>
                      <td>
                        @for (entry of payloadEntries(review); track entry.key) {
                          <div>
                            <span class="hint">{{ entry.key }}:</span> {{ entry.value }}
                          </div>
                        }
                      </td>
                      <td>
                        <nz-tag>{{ 'BULKUI.reviewStatus.' + review.status | translate }}</nz-tag>
                      </td>
                      <td>
                        @if (review.status === 'pending') {
                          <div class="row-actions">
                            @for (action of reviewActions; track action) {
                              <button
                                nz-button
                                nzSize="small"
                                type="button"
                                [disabled]="resolvingId() === review.id"
                                (click)="resolve(op, review, action)"
                              >
                                {{ 'BULKUI.reviewAction.' + action | translate }}
                              </button>
                            }
                          </div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class BulkOperationDetailComponent {
  private readonly api = inject(BulkOperationsApi);
  private readonly actions = inject(BulkOperationActions);

  readonly visible = model<boolean>(false);
  readonly operation = input<BulkOperation | null>(null);
  /** Emitted with the fresher operation after a rollback, so the list can show it. */
  readonly changed = output<BulkOperation>();

  protected readonly formats: BulkFileFormat[] = ['csv', 'xlsx'];
  protected readonly reviewActions: BulkReviewAction[] = ['merge', 'keep_both', 'dismiss'];
  protected readonly feedback = signal<BulkFeedback | null>(null);
  protected readonly reviews = signal<BulkDuplicateReview[]>([]);
  protected readonly reviewsLoading = signal(false);
  protected readonly resolvingId = signal<string | null>(null);

  /** The import was run with the "flag for review" strategy (or rows were flagged). */
  protected readonly flagged = computed(() => {
    const operation = this.operation();
    if (operation === null || operation.type !== 'import') {
      return false;
    }
    return (
      operation.options?.['dedupe_strategy'] === 'flag_for_review' || this.reviews().length > 0
    );
  });

  protected readonly summaryEntries = computed(() => {
    const summary = this.operation()?.summary ?? null;
    if (summary === null) {
      return [];
    }
    return Object.entries(summary)
      .filter(([, value]) => typeof value === 'number' || typeof value === 'string')
      .map(([key, value]) => ({ key, value: displayValue(value) }));
  });

  constructor() {
    // Reload the flagged rows when another operation is opened (not on every refresh of the same one).
    effect(() => {
      const id = this.operation()?.id ?? null;
      const visible = this.visible();
      untracked(() => {
        this.reviews.set([]);
        this.feedback.set(null);
        const operation = this.operation();
        if (
          visible &&
          id !== null &&
          operation !== null &&
          operation.type === 'import' &&
          operation.options?.['dedupe_strategy'] === 'flag_for_review'
        ) {
          void this.loadReviews(operation);
        }
      });
    });
  }

  protected payloadEntries(review: BulkDuplicateReview): { key: string; value: string }[] {
    return Object.entries(review.payload).map(([key, value]) => ({
      key,
      value: displayValue(value),
    }));
  }

  private async loadReviews(operation: BulkOperation): Promise<void> {
    this.reviewsLoading.set(true);
    try {
      this.reviews.set(await firstValueFrom(this.api.listDuplicateReviews(operation.id)));
    } catch (error) {
      this.feedback.set(failureFeedback(error, 'BULKUI.error.reviews'));
    } finally {
      this.reviewsLoading.set(false);
    }
  }

  protected async resolve(
    operation: BulkOperation,
    review: BulkDuplicateReview,
    action: BulkReviewAction,
  ): Promise<void> {
    this.resolvingId.set(review.id);
    try {
      const updated = await firstValueFrom(
        this.api.resolveDuplicateReview(operation.id, review.id, action),
      );
      this.reviews.update((items) =>
        items.map((item) => (item.id === updated.id ? updated : item)),
      );
      this.feedback.set(successFeedback('BULKUI.review.resolved'));
    } catch (error) {
      this.feedback.set(failureFeedback(error, 'BULKUI.error.review'));
    } finally {
      this.resolvingId.set(null);
    }
  }

  protected async downloadErrors(operation: BulkOperation, format: BulkFileFormat): Promise<void> {
    try {
      await this.actions.downloadErrorReport(operation, format);
    } catch (error) {
      this.feedback.set(failureFeedback(error, 'BULKUI.error.download'));
    }
  }

  protected async downloadOutput(operation: BulkOperation): Promise<void> {
    try {
      await this.actions.downloadOutput(operation);
    } catch (error) {
      this.feedback.set(failureFeedback(error, 'BULKUI.error.download'));
    }
  }

  protected async rollback(operation: BulkOperation): Promise<void> {
    try {
      const updated = await this.actions.rollback(operation);
      this.feedback.set(successFeedback('BULKUI.feedback.rolledBack'));
      this.changed.emit(updated);
    } catch (error) {
      this.feedback.set(failureFeedback(error, 'BULKUI.error.rollback'));
    }
  }
}
