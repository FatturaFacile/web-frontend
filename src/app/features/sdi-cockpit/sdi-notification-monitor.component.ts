import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FpaDocument, FpaDocumentsApiService, FpaNotification } from '@core';
import { TranslatePipe } from '@shared';
import {
  needsAttention,
  notificationMatrix,
  SDI_NOTIFICATION_COLORS,
  SDI_NOTIFICATION_TYPES,
  SdiNotificationType,
} from './sdi-notification.util';

/** One row of the monitor: a transmission and the notifications received for it. */
export interface SdiMonitorRow {
  doc: FpaDocument;
  matrix: Record<SdiNotificationType, FpaNotification | null>;
}

/** SDI notification monitor: NS / RC / MC / NE / DT / AT / MT received for each transmission of the list. */
@Component({
  selector: 'app-sdi-notification-monitor',
  imports: [DatePipe, TranslatePipe, NzEmptyModule, NzTableModule, NzTagModule],
  template: `
    <p class="muted">{{ 'sdiCockpit.monitor.hint' | translate }}</p>
    <nz-table #table nzSize="small" [nzFrontPagination]="false" [nzData]="monitorRows()" [nzLoading]="loading()">
      <thead>
        <tr>
          <th>{{ 'sdiCockpit.document' | translate }}</th>
          @for (type of types; track type) {
            <th [title]="'sdiCockpit.notification.' + type | translate">{{ type }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.doc.id) {
          <tr [attr.data-testid]="'monitor-row-' + row.doc.id">
            <td>
              {{ row.doc.document_type }} {{ row.doc.document_number }}
              @if (attention(row)) {
                <nz-tag nzColor="red" data-testid="monitor-attention">{{ 'sdiCockpit.monitor.attention' | translate }}</nz-tag>
              }
            </td>
            @for (type of types; track type) {
              <td [attr.data-testid]="'monitor-cell-' + type">
                @if (row.matrix[type]; as n) {
                  <nz-tag [nzColor]="colors[type]" [title]="(n.received_at | date: 'short') ?? ''">{{ type }}</nz-tag>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!loading() && monitorRows().length === 0) {
      <nz-empty [nzNotFoundContent]="'sdiCockpit.empty' | translate"></nz-empty>
    }
  `,
})
export class SdiNotificationMonitorComponent {
  private readonly api = inject(FpaDocumentsApiService);

  /** The transmissions to monitor (the rows of the cockpit list). */
  readonly documents = input.required<readonly FpaDocument[]>();

  protected readonly types = SDI_NOTIFICATION_TYPES;
  protected readonly colors = SDI_NOTIFICATION_COLORS;
  protected readonly monitorRows = signal<SdiMonitorRow[]>([]);
  protected readonly loading = signal(false);

  constructor() {
    effect(() => {
      const docs = this.documents().filter((doc) => doc.direction === 'outbound');
      untracked(() => this.load(docs));
    });
  }

  protected attention(row: SdiMonitorRow): boolean {
    return needsAttention(row.matrix);
  }

  private load(docs: readonly FpaDocument[]): void {
    if (docs.length === 0) {
      this.monitorRows.set([]);
      return;
    }
    this.loading.set(true);
    let pending = docs.length;
    const rows = new Map<string, SdiMonitorRow>();
    const done = (): void => {
      pending -= 1;
      if (pending === 0) {
        this.monitorRows.set(docs.map((doc) => rows.get(doc.id) as SdiMonitorRow));
        this.loading.set(false);
      }
    };
    for (const doc of docs) {
      this.api.show(doc.id).subscribe({
        next: (res) => {
          rows.set(doc.id, { doc, matrix: notificationMatrix(res.data.notifications ?? []) });
          done();
        },
        error: () => {
          rows.set(doc.id, { doc, matrix: notificationMatrix([]) });
          done();
        },
      });
    }
  }
}
