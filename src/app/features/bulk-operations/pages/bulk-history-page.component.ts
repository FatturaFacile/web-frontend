import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  BulkFeedbackComponent,
  BulkStatusTagComponent,
} from '../components/bulk-common.components';
import { BulkExportDrawerComponent } from '../components/bulk-export-drawer.component';
import { BulkOperationDetailComponent } from '../components/bulk-operation-detail.component';
import {
  BULK_OPERATION_STATUSES,
  BULK_OPERATION_TYPES,
  BulkFileFormat,
  BulkOperation,
} from '../models/bulk-operations.models';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkHistoryStore } from '../store/bulk-history.store';

/** `/bulk-operations`: the history of imports, exports, bulk updates and merges, and the entry to every bulk tool. */
@Component({
  selector: 'app-bulk-history-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    BulkExportDrawerComponent,
    BulkFeedbackComponent,
    BulkOperationDetailComponent,
    BulkStatusTagComponent,
  ],
  providers: [BulkHistoryStore],
  styleUrl: '../bulk-operations.scss',
  template: `
    <app-page-header
      [title]="'BULKUI.history.title' | translate"
      [subtitle]="'BULKUI.history.subtitle' | translate"
    ></app-page-header>

    <app-bulk-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-bulk-feedback>

    <div class="toolbar">
      <a nz-button nzType="primary" routerLink="/bulk-operations/import">
        <i class="fa-solid fa-file-import" aria-hidden="true"></i>
        {{ 'BULKUI.history.openImport' | translate }}
      </a>
      <button nz-button type="button" (click)="exportVisible.set(true)">
        <i class="fa-solid fa-file-export" aria-hidden="true"></i>
        {{ 'BULKUI.history.openExport' | translate }}
      </button>
      <a nz-button routerLink="/bulk-operations/bulk-update">
        <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
        {{ 'BULKUI.history.openUpdate' | translate }}
      </a>
      <a nz-button routerLink="/bulk-operations/data-quality">
        <i class="fa-solid fa-broom" aria-hidden="true"></i>
        {{ 'BULKUI.history.openQuality' | translate }}
      </a>
    </div>

    <div class="toolbar">
      <div class="field">
        <label for="bulk-history-type">{{ 'BULKUI.history.type' | translate }}</label>
        <nz-select
          id="bulk-history-type"
          nzAllowClear
          [ngModel]="store.filters().type"
          (ngModelChange)="store.setFilter('type', $event ?? null)"
          [nzPlaceHolder]="'BULKUI.common.all' | translate"
        >
          @for (type of types; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'BULK.TYPE.' + type | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="bulk-history-status">{{ 'BULKUI.history.status' | translate }}</label>
        <nz-select
          id="bulk-history-status"
          nzAllowClear
          [ngModel]="store.filters().status"
          (ngModelChange)="store.setFilter('status', $event ?? null)"
          [nzPlaceHolder]="'BULKUI.common.all' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'BULK.STATUS.' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="bulk-history-entity">{{ 'BULKUI.history.entity' | translate }}</label>
        <nz-select
          id="bulk-history-entity"
          nzAllowClear
          [ngModel]="store.filters().entity_type"
          (ngModelChange)="store.setFilter('entity_type', $event ?? null)"
          [nzPlaceHolder]="'BULKUI.common.all' | translate"
        >
          @for (entity of catalog.entities(); track entity.key) {
            <nz-option [nzValue]="entity.key" [nzLabel]="entity.label_key | translate"></nz-option>
          }
        </nz-select>
      </div>
      <button nz-button type="button" (click)="store.resetFilters()">
        {{ 'BULKUI.common.resetFilters' | translate }}
      </button>
      <div class="spacer"></div>
      <button nz-button type="button" (click)="store.load()">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'BULKUI.common.refresh' | translate }}
      </button>
    </div>

    <nz-table
      #historyTable
      nzSize="middle"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta().total"
      [nzPageIndex]="store.meta().current_page"
      [nzPageSize]="store.meta().per_page"
      [nzShowSizeChanger]="true"
      [nzNoResult]="'BULKUI.history.empty' | translate"
      (nzPageIndexChange)="store.setPage($event)"
      (nzPageSizeChange)="store.setPageSize($event)"
    >
      <thead>
        <tr>
          <th>{{ 'BULKUI.history.type' | translate }}</th>
          <th>{{ 'BULKUI.history.entity' | translate }}</th>
          <th>{{ 'BULKUI.history.status' | translate }}</th>
          <th>{{ 'BULKUI.history.counters' | translate }}</th>
          <th>{{ 'BULKUI.history.started' | translate }}</th>
          <th>{{ 'BULKUI.history.finished' | translate }}</th>
          <th>{{ 'BULKUI.history.user' | translate }}</th>
          <th>{{ 'BULKUI.common.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (operation of historyTable.data; track operation.id) {
          <tr>
            <td>{{ 'BULK.TYPE.' + operation.type | translate }}</td>
            <td>{{ 'BULK.ENTITY.' + operation.entity_type | translate }}</td>
            <td>
              <app-bulk-status-tag [status]="operation.status"></app-bulk-status-tag>
              @if (isActive(operation)) {
                <nz-progress [nzPercent]="operation.progress_percent" nzSize="small"></nz-progress>
              }
            </td>
            <td>
              <span class="counter-tag" [attr.title]="'BULKUI.counter.processed' | translate">
                {{ operation.processed_rows }} / {{ operation.total_rows }}
              </span>
              <br />
              <span class="hint">
                {{ 'BULKUI.counter.success' | translate }} {{ operation.success_rows }} ·
                {{ 'BULKUI.counter.duplicates' | translate }} {{ operation.duplicate_rows }} ·
                {{ 'BULKUI.counter.errors' | translate }} {{ operation.error_rows }}
              </span>
            </td>
            <td>{{ operation.started_at ?? operation.created_at | date: 'dd.MM.yyyy HH:mm' }}</td>
            <td>{{ operation.completed_at | date: 'dd.MM.yyyy HH:mm' }}</td>
            <td>{{ operation.user?.name }}</td>
            <td>
              <div class="row-actions">
                <button nz-button nzSize="small" type="button" (click)="openDetail(operation)">
                  <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                  {{ 'BULKUI.history.details' | translate }}
                </button>
                @if (operation.has_error_report) {
                  @for (format of formats; track format) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="store.downloadErrorReport(operation, format)"
                    >
                      <i class="fa-solid fa-file-circle-exclamation" aria-hidden="true"></i>
                      {{ 'BULKUI.history.errorReport' | translate }} ({{
                        'BULKUI.format.' + format | translate
                      }})
                    </button>
                  }
                }
                @if (operation.has_output_file) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    (click)="store.downloadOutput(operation)"
                  >
                    <i class="fa-solid fa-download" aria-hidden="true"></i>
                    {{ 'BULKUI.history.downloadFile' | translate }}
                  </button>
                }
                @if (operation.can_rollback) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'BULKUI.history.rollbackConfirm' | translate"
                    [nzOkText]="'BULKUI.common.confirm' | translate"
                    [nzCancelText]="'BULKUI.common.cancel' | translate"
                    [nzLoading]="store.busyId() === operation.id"
                    (nzOnConfirm)="store.rollback(operation)"
                  >
                    <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                    {{ 'BULKUI.history.rollback' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-bulk-export-drawer [(visible)]="exportVisible"></app-bulk-export-drawer>
    <app-bulk-operation-detail
      [(visible)]="detailVisible"
      [operation]="detail()"
      (changed)="onDetailChanged($event)"
    ></app-bulk-operation-detail>
  `,
})
export class BulkHistoryPageComponent implements OnInit {
  protected readonly store = inject(BulkHistoryStore);
  protected readonly catalog = inject(BulkCatalogStore);

  protected readonly types = BULK_OPERATION_TYPES;
  protected readonly statuses = BULK_OPERATION_STATUSES;
  protected readonly formats: BulkFileFormat[] = ['csv', 'xlsx'];

  protected readonly exportVisible = signal(false);
  protected readonly detailVisible = signal(false);
  private readonly snapshot = signal<BulkOperation | null>(null);
  /** The operation of the drawer, kept fresh by the auto-refresh of the table. */
  protected readonly detail = computed(() => {
    const open = this.snapshot();
    return open === null ? null : (this.store.items().find((item) => item.id === open.id) ?? open);
  });

  ngOnInit(): void {
    void this.catalog.load();
    void this.store.load();
    this.store.startAutoRefresh();
  }

  protected isActive(operation: BulkOperation): boolean {
    return (
      operation.status === 'pending' ||
      operation.status === 'validating' ||
      operation.status === 'processing'
    );
  }

  protected openDetail(operation: BulkOperation): void {
    this.snapshot.set(operation);
    this.detailVisible.set(true);
  }

  protected onDetailChanged(updated: BulkOperation): void {
    this.snapshot.set(updated);
    this.store.replace(updated);
  }
}
