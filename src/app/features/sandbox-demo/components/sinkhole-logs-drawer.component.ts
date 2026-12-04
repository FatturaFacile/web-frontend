import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable } from 'rxjs';
import {
  EMPTY_SINKHOLE_META,
  SinkholeLogEntry,
  SinkholePage,
  SinkholePageMeta,
  SinkholeQuery,
} from '../models/sandbox-demo.models';
import { prettyPayload } from '../sandbox-demo.util';
import { SandboxDemoStore } from '../store/sandbox-demo.store';

/** Technical codes of the intercepted channels; their names come from the API texts (`sinkhole.channel.<code>`). */
export const SINKHOLE_CHANNELS: readonly string[] = [
  'email',
  'sms',
  'notification',
  'sdi',
  'ebill',
  'qr_bill',
  'banking',
  'webhook',
  'http',
];

const PAGE_SIZE = 25;

/** Drawer listing what the sandbox intercepted instead of sending (e-mail, SMS, SDI, banking ...). */
@Component({
  selector: 'app-sinkhole-logs-drawer',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="880"
      [nzTitle]="demo.t('sinkhole.title')"
      [nzClosable]="true"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        <p class="sinkhole-description" data-testid="sinkhole-description">{{ demo.t('sinkhole.description') }}</p>

        <div class="sinkhole-toolbar">
          <nz-select
            class="sinkhole-channel"
            nzAllowClear
            [nzPlaceHolder]="demo.t('sinkhole.filter_all')"
            [ngModel]="channel()"
            (ngModelChange)="setChannel($event)"
            [attr.aria-label]="demo.t('sinkhole.filter_all')"
            data-testid="sinkhole-channel-filter"
          >
            @for (code of channels; track code) {
              <nz-option [nzValue]="code" [nzLabel]="demo.t('sinkhole.channel.' + code)"></nz-option>
            }
          </nz-select>
          <button
            nz-button
            nzType="default"
            type="button"
            [nzLoading]="loading()"
            (click)="refresh()"
            data-testid="sinkhole-refresh"
          >
            <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            {{ demo.t('sinkhole.refresh') }}
          </button>
        </div>

        <nz-table
          #logTable
          nzSize="small"
          [nzData]="rows()"
          [nzLoading]="loading()"
          [nzFrontPagination]="false"
          [nzTotal]="meta().total"
          [nzPageSize]="meta().per_page"
          [nzPageIndex]="meta().current_page"
          (nzPageIndexChange)="goToPage($event)"
          [nzNoResult]="emptyTpl"
        >
          <thead>
            <tr>
              <th nzWidth="40px" [attr.aria-label]="demo.t('sinkhole.payload')"></th>
              <th nzWidth="170px">{{ demo.t('sinkhole.col.time') }}</th>
              <th nzWidth="130px">{{ demo.t('sinkhole.col.channel') }}</th>
              <th>{{ demo.t('sinkhole.col.destination') }}</th>
              <th>{{ demo.t('sinkhole.col.subject') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of logTable.data; track row.id) {
              <tr data-testid="sinkhole-row">
                <td [nzExpand]="isExpanded(row.id)" (nzExpandChange)="setExpanded(row.id, $event)"></td>
                <td>{{ row.occurred_at | date: 'short' }}</td>
                <td>
                  <nz-tag>{{ demo.t('sinkhole.channel.' + row.channel) }}</nz-tag>
                </td>
                <td>{{ row.destination }}</td>
                <td>{{ row.subject }}</td>
              </tr>
              <tr [nzExpand]="isExpanded(row.id)">
                <td></td>
                <td colspan="4">
                  <strong class="sinkhole-payload-title">{{ demo.t('sinkhole.payload') }}</strong>
                  <pre class="sinkhole-payload" data-testid="sinkhole-payload">{{ payloadOf(row) }}</pre>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <ng-template #emptyTpl>
          <nz-empty [nzNotFoundContent]="demo.t('sinkhole.empty')" />
        </ng-template>
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    `
      .sinkhole-description {
        margin-bottom: 12px;
      }
      .sinkhole-toolbar {
        display: flex;
        gap: 8px;
        margin-bottom: 12px;
      }
      .sinkhole-channel {
        min-width: 220px;
      }
      .sinkhole-payload {
        margin: 4px 0 0;
        max-height: 320px;
        overflow: auto;
        white-space: pre-wrap;
        word-break: break-word;
        font-size: 12px;
      }
    `,
  ],
})
export class SinkholeLogsDrawerComponent {
  protected readonly demo = inject(SandboxDemoStore);

  /** Two-way open state. */
  readonly visible = model(false);
  /** Fetches a page of the logs of the sandbox the drawer shows (current sandbox or one of the tenant list). */
  readonly loader = input.required<(query: SinkholeQuery) => Observable<SinkholePage>>();

  protected readonly channels = SINKHOLE_CHANNELS;
  protected readonly channel = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly rows = signal<readonly SinkholeLogEntry[]>([]);
  protected readonly meta = signal<SinkholePageMeta>({ ...EMPTY_SINKHOLE_META, per_page: PAGE_SIZE });
  private readonly expanded = signal<ReadonlySet<string>>(new Set());

  private readonly loadOnOpen = effect(() => {
    if (this.visible()) {
      untracked(() => this.fetch(1));
    }
  });

  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  protected setExpanded(id: string, open: boolean): void {
    const next = new Set(this.expanded());
    if (open) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.expanded.set(next);
  }

  protected payloadOf(row: SinkholeLogEntry): string {
    return prettyPayload(row.payload);
  }

  protected setChannel(value: string | null): void {
    this.channel.set(value ?? null);
    this.fetch(1);
  }

  protected goToPage(page: number): void {
    this.fetch(page);
  }

  /** Reloads the current page. */
  refresh(): void {
    this.fetch(this.meta().current_page);
  }

  private fetch(page: number): void {
    this.loading.set(true);
    this.loader()({ channel: this.channel(), page, perPage: PAGE_SIZE }).subscribe({
      next: (result) => {
        this.rows.set(result.data);
        this.meta.set(result.meta);
        this.loading.set(false);
      },
      error: () => {
        this.rows.set([]);
        this.loading.set(false);
      },
    });
  }
}
