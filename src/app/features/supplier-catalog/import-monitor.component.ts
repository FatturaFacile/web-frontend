import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { filter, interval } from 'rxjs';
import { SUP_IMPORT_STATUSES, SupImport, SupImportStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ImportWizardComponent } from './import-wizard.component';
import { SupplierCatalogImportsStore, SupplierCatalogLookupStore } from './supplier-catalog.stores';
import { feedbackOf, formatBytes, importProgress, isImportActive, SupFeedback } from './supplier-catalog.util';

/** Tag colour of an import status. */
export function statusColor(status: SupImportStatus): string {
  switch (status) {
    case 'completed':
      return 'green';
    case 'failed':
      return 'red';
    case 'pending':
      return 'default';
    default:
      return 'processing';
  }
}

/**
 * Import job monitor: every uploaded price list with its live progress (polled while one runs), the counters, the sample of row errors and the
 * link to the price diff report it produced; the wizard starts a new import.
 */
@Component({
  selector: 'app-import-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    ImportWizardComponent,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SupplierCatalogImportsStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_IMPORTS' | translate" [subtitle]="'SUPCAT.UI.imports.subtitle' | translate">
      <button nz-button nzType="primary" type="button" header-actions data-test="new-import" (click)="wizard.set(true)">
        {{ 'SUPCAT.UI.imports.new' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="supcat-import-monitor-1">{{ 'SUPCAT.UI.imports.status' | translate }}</label>
        <nz-select nzId="supcat-import-monitor-1" style="width: 100%" nzAllowClear data-test="status-filter" [ngModel]="store.filters().status ?? null" (ngModelChange)="store.setFilters({ status: $event ?? '' })" [nzPlaceHolder]="'SUPCAT.UI.imports.all_statuses' | translate">
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'SUPCAT.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field grow">
        <label for="supcat-import-monitor-2">{{ 'SUPCAT.UI.imports.supplier' | translate }}</label>
        <nz-select nzId="supcat-import-monitor-2" style="width: 100%" nzAllowClear nzShowSearch [ngModel]="store.filters().supplier_id ?? null" (ngModelChange)="store.setFilters({ supplier_id: $event ?? undefined })" [nzPlaceHolder]="'SUPCAT.UI.imports.all_suppliers' | translate">
          @for (supplier of lookups.suppliers(); track supplier.id) {
            <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.company_name"></nz-option>
          }
        </nz-select>
      </div>
    </div>

    <nz-table nzSize="small" data-test="imports" [nzData]="store.items()" [nzLoading]="store.loading()" [nzFrontPagination]="false" [nzScroll]="{ x: '1100px' }">
      <thead>
        <tr>
          <th>{{ 'SUPCAT.UI.col.supplier' | translate }}</th>
          <th>{{ 'SUPCAT.UI.imports.file' | translate }}</th>
          <th>{{ 'SUPCAT.UI.imports.format' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.status' | translate }}</th>
          <th style="min-width: 200px">{{ 'SUPCAT.UI.imports.progress' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.imports.inserted' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.imports.updated' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.imports.errors' | translate }}</th>
          <th>{{ 'SUPCAT.UI.imports.created' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (run of store.items(); track run.id) {
          <tr>
            <td>{{ run.supplier_name }}</td>
            <td>
              {{ run.file_name }}
              <div class="hint">{{ size(run) }}</div>
            </td>
            <td>{{ 'SUPCAT.V.' + (run.detected_format ?? run.format) | translate }}</td>
            <td>
              <nz-tag [nzColor]="color(run.status)">{{ 'SUPCAT.V.' + run.status | translate }}</nz-tag>
            </td>
            <td>
              <nz-progress nzSize="small" [nzPercent]="percent(run)" [nzStatus]="run.status === 'failed' ? 'exception' : isActive(run.status) ? 'active' : 'normal'"></nz-progress>
              <span class="hint">{{ run.processed_rows | number }} / {{ run.total_rows ?? 0 | number }}</span>
            </td>
            <td class="num">{{ run.inserted_rows | number }}</td>
            <td class="num">{{ run.updated_rows | number }}</td>
            <td class="num">
              @if (run.error_rows > 0 || run.error_summary) {
                <button nz-button nzType="link" nzDanger type="button" data-test="show-errors" (click)="inspect.set(run)">{{ run.error_rows | number }}</button>
              } @else {
                0
              }
            </td>
            <td class="nowrap">{{ run.created_at | date: 'short' }}</td>
            <td class="nowrap">
              @if (run.diff_report_id) {
                <a nz-button nzType="link" [routerLink]="['/supplier-catalog/price-diffs', run.diff_report_id]">{{ 'SUPCAT.UI.imports.report' | translate }}</a>
              }
              @if (!isActive(run.status)) {
                <button nz-button nzType="link" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.imports.delete_confirm' | translate" (nzOnConfirm)="remove(run)">
                  {{ 'SUPCAT.UI.delete' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-import-wizard [visible]="wizard()" (closed)="onWizardClosed()" />

    <nz-modal [nzVisible]="inspect() !== null" [nzTitle]="'SUPCAT.UI.imports.errors_title' | translate" [nzFooter]="null" [nzWidth]="640" (nzOnCancel)="inspect.set(null)">
      <ng-container *nzModalContent>
        @if (inspect(); as run) {
          @if (run.error_summary) {
            <nz-alert nzType="error" nzShowIcon data-test="error-summary" [nzMessage]="run.error_summary"></nz-alert>
          }
          <ol class="error-log section-title">
            @for (entry of run.error_log; track $index) {
              <li>{{ 'SUPCAT.UI.imports.line' | translate: { line: entry.line } }}: {{ 'SUPCAT.ERR.' + entry.message | translate }}</li>
            }
          </ol>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ImportMonitorComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogImportsStore);
  protected readonly lookups = inject(SupplierCatalogLookupStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = SUP_IMPORT_STATUSES;
  protected readonly wizard = signal(false);
  protected readonly inspect = signal<SupImport | null>(null);
  protected readonly feedback = signal<SupFeedback | null>(null);

  constructor() {
    interval(3000)
      .pipe(
        filter(() => this.store.hasActive()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => void this.store.poll());
  }

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected readonly isActive = isImportActive;

  protected color(status: SupImportStatus): string {
    return statusColor(status);
  }

  protected percent(run: SupImport): number {
    return importProgress(run) ?? 0;
  }

  protected size(run: SupImport): string {
    const { value, unit } = formatBytes(run.file_size);
    return `${value} ${unit}`;
  }

  protected onWizardClosed(): void {
    this.wizard.set(false);
    void this.store.load();
  }

  protected async remove(run: SupImport): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(run.id), 'SUPCAT.UI.imports.deleted'));
  }
}
