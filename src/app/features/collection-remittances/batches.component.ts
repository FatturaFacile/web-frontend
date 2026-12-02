import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CR_ACCOUNTING_MODES,
  CR_BATCH_STATUSES,
  CR_BATCH_TYPES,
  CrBatch,
  CrFileKind,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { BatchesStore } from './batches.store';
import { batchStatusColor, itemStatusColor } from './collection-remittances.util';

/**
 * Remittance batches (Mod 146): the list with the status tags, the accounting mode badges and the one-click download of the generated bank files (CBI,
 * pain.008, LSV+, Assifact, FatturaPA cession, Swiss cession bordereau), and the detail with the items, the Prima Nota entry and the lifecycle actions.
 */
@Component({
  selector: 'app-cr-batches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [BatchesStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.COLLECTION_REMITTANCES_BATCHES' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <div class="toolbar">
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'collections.field.batchType' | translate"
        [ngModel]="store.filters().batch_type ?? null"
        (ngModelChange)="store.setFilters({ batch_type: $event ?? null })"
      >
        @for (type of types; track type) {
          <nz-option [nzValue]="type" [nzLabel]="'collections.batchType.' + type | translate"></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'collections.field.accountingMode' | translate"
        [ngModel]="store.filters().accounting_mode ?? null"
        (ngModelChange)="store.setFilters({ accounting_mode: $event ?? null })"
      >
        @for (mode of modes; track mode) {
          <nz-option [nzValue]="mode" [nzLabel]="'collections.mode.' + mode | translate"></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'collections.field.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option [nzValue]="status" [nzLabel]="'collections.batchStatus.' + status | translate"></nz-option>
        }
      </nz-select>
      <button nz-button nz-popconfirm [nzPopconfirmTitle]="'collections.confirm.settleMatured' | translate" (nzOnConfirm)="settle()">
        {{ 'collections.action.settleMatured' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'collections.batches.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'collections.field.number' | translate }}</th>
              <th scope="col">{{ 'collections.field.batchType' | translate }}</th>
              <th scope="col">{{ 'collections.field.accountingMode' | translate }}</th>
              <th scope="col">{{ 'collections.field.bank' | translate }}</th>
              <th scope="col">{{ 'collections.field.executionDate' | translate }}</th>
              <th scope="col">{{ 'collections.field.total' | translate }}</th>
              <th scope="col">{{ 'collections.field.status' | translate }}</th>
              <th scope="col">{{ 'collections.field.files' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (batch of table.data; track batch.id) {
              <tr>
                <td>
                  <a (click)="store.open(batch.id)" (keydown.enter)="store.open(batch.id)" tabindex="0">#{{ batch.batch_number }}</a>
                </td>
                <td>{{ 'collections.batchType.' + batch.batch_type | translate }}</td>
                <td>
                  <nz-tag>{{ 'collections.mode.' + batch.accounting_mode | translate }}</nz-tag>
                </td>
                <td>{{ batch.bank_name }}</td>
                <td>{{ batch.execution_date }}</td>
                <td>{{ batch.total_amount | money: batch.currency }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(batch.status)">{{ 'collections.batchStatus.' + batch.status | translate }}</nz-tag>
                </td>
                <td>
                  @for (kind of kinds(batch); track kind) {
                    <button nz-button nzSize="small" nzType="link" (click)="download(batch, kind)">
                      {{ 'collections.file.' + kind | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.detail() !== null"
      nzPlacement="right"
      [nzWidth]="860"
      [nzTitle]="'collections.batches.detail' | translate"
      (nzOnClose)="store.closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as batch) {
          <p>
            <strong>#{{ batch.batch_number }}</strong> ·
            <nz-tag>{{ 'collections.batchType.' + batch.batch_type | translate }}</nz-tag>
            <nz-tag>{{ 'collections.mode.' + batch.accounting_mode | translate }}</nz-tag>
            <nz-tag [nzColor]="statusColor(batch.status)">{{ 'collections.batchStatus.' + batch.status | translate }}</nz-tag>
          </p>
          <dl class="facts">
            <dt>{{ 'collections.field.total' | translate }}</dt>
            <dd>{{ batch.total_amount | money: batch.currency }}</dd>
            <dt>{{ 'collections.sim.advance' | translate }}</dt>
            <dd>{{ batch.advance_amount | money: batch.currency }} ({{ batch.advance_percentage }}%)</dd>
            <dt>{{ 'collections.sim.interest' | translate }}</dt>
            <dd>{{ batch.accrued_interest_estimate | money: batch.currency }}</dd>
            <dt>{{ 'collections.field.creditLineUsed' | translate }}</dt>
            <dd>{{ batch.credit_line_limit_used | money: batch.currency }}</dd>
            <dt>{{ 'collections.field.primaNota' | translate }}</dt>
            <dd>
              @if (batch.presentation_journal_entry_id; as entry) {
                <code>{{ entry }}</code>
              } @else {
                —
              }
            </dd>
          </dl>

          <div class="actions">
            @if (batch.status === 'VALIDATED') {
              <button nz-button [nzLoading]="store.busy()" (click)="store.generateFile(batch.id)">{{ 'collections.action.generateFile' | translate }}</button>
            }
            @if (batch.status === 'FILE_GENERATED') {
              <button nz-button nzType="primary" [nzLoading]="store.busy()" (click)="store.submit(batch.id)">
                {{ 'collections.action.markSubmitted' | translate }}
              </button>
            }
            @for (kind of kinds(batch); track kind) {
              <button nz-button (click)="download(batch, kind)">{{ 'collections.file.' + kind | translate }}</button>
            }
          </div>

          <nz-table #items nzSize="small" [nzData]="batch.items ?? []" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'collections.field.customer' | translate }}</th>
                <th scope="col">{{ 'collections.field.dueDate' | translate }}</th>
                <th scope="col">{{ 'collections.field.amount' | translate }}</th>
                <th scope="col">{{ 'collections.field.mandate' | translate }}</th>
                <th scope="col">{{ 'collections.field.status' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (item of items.data; track item.id) {
                <tr>
                  <td>{{ item.customer_name ?? item.customer_id }}<br /><small>{{ item.end_to_end_id }}</small></td>
                  <td>{{ item.due_date }}</td>
                  <td>{{ item.amount | money: batch.currency }}</td>
                  <td>
                    {{ item.mandate_reference ?? item.debtor_iban ?? '' }}
                    @if (item.sequence_type) {
                      <nz-tag>{{ 'collections.sequence.' + item.sequence_type | translate }}</nz-tag>
                    }
                  </td>
                  <td>
                    <nz-tag [nzColor]="itemColor(item.status)">{{ 'collections.itemStatus.' + item.status | translate }}</nz-tag>
                  </td>
                  <td>
                    @if (item.status === 'PENDING' || item.status === 'PRESENTED') {
                      <button
                        nz-button
                        nzSize="small"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'collections.confirm.recall' | translate"
                        (nzOnConfirm)="store.recall(batch.id, item.id)"
                      >
                        {{ 'collections.action.recall' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select {
      min-width: 200px;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0;
    }
  `,
})
export class BatchesComponent implements OnInit {
  protected readonly store = inject(BatchesStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);

  protected readonly types = CR_BATCH_TYPES;
  protected readonly modes = CR_ACCOUNTING_MODES;
  protected readonly statuses = CR_BATCH_STATUSES;
  protected readonly statusColor = batchStatusColor;
  protected readonly itemColor = itemStatusColor;

  ngOnInit(): void {
    void this.store.load();
    const open = this.route.snapshot.queryParamMap.get('open');
    if (open) {
      void this.store.open(open);
    }
  }

  /** The files of the batch that exist, the one for the bank first. */
  protected kinds(batch: CrBatch): CrFileKind[] {
    return (['main', 'assifact', 'fatturapa_cession', 'cession_bordereau'] as const).filter((kind) => batch.files[kind]);
  }

  protected async download(batch: CrBatch, kind: CrFileKind): Promise<void> {
    const outcome = await this.store.download(batch, kind);
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    }
  }

  protected async settle(): Promise<void> {
    const { outcome, summary } = await this.store.settleMatured();
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    } else if (summary !== null) {
      this.message.success(this.translate.instant('collections.message.settled', { items: summary.items }));
    }
  }
}
