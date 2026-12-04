import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { CorrelationRegistry } from '@core/interceptors/correlation-id.interceptor';
import { ExplorerStore } from './explorer.store';
import { formatMs } from './observability.util';

export function statusTagColor(status: number): string {
  if (status >= 500) {
    return 'red';
  }
  return status >= 400 ? 'gold' : 'green';
}

/** Trace and log explorer: search by correlation id, trace id, tenant, status and time frame. */
@Component({
  selector: 'app-observability-explorer-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [ExplorerStore],
  styleUrl: './observability.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.OBSERVABILITY_EXPLORER' | translate" [subtitle]="'OBSERVABILITY.OPS.EXPLORER.SUBTITLE' | translate" />

    @if (correlations.lastFailure(); as failure) {
      <nz-alert class="feedback" nzType="warning" nzShowIcon data-test="last-failure" [nzMessage]="'OBSERVABILITY.OPS.EXPLORER.LAST_FAILURE' | translate"></nz-alert>
      <div class="admin-bar">
        <code>{{ failure.method }} {{ failure.path }} → {{ failure.status }} · {{ failure.correlationId }}</code>
        <button nz-button nzSize="small" type="button" data-test="use-last-failure" (click)="searchLastFailure()">
          {{ 'OBSERVABILITY.OPS.EXPLORER.SEARCH_FAILURE' | translate }}
        </button>
      </div>
    }

    <form class="filter-grid" (ngSubmit)="search()">
      <input nz-input name="correlation" data-test="correlation" [placeholder]="'OBSERVABILITY.OPS.EXPLORER.CORRELATION_ID' | translate" [(ngModel)]="correlationId" />
      <input nz-input name="trace" data-test="trace" [placeholder]="'OBSERVABILITY.OPS.EXPLORER.TRACE_ID' | translate" [(ngModel)]="traceId" />
      <input nz-input name="tenant" data-test="tenant" [placeholder]="'OBSERVABILITY.OPS.EXPLORER.TENANT_ID' | translate" [(ngModel)]="tenantId" />
      <input nz-input name="route" [placeholder]="'OBSERVABILITY.OPS.EXPLORER.ROUTE' | translate" [(ngModel)]="route" />
      <nz-select name="status" [(ngModel)]="status" nzAllowClear [nzPlaceHolder]="'OBSERVABILITY.OPS.EXPLORER.STATUS' | translate">
        @for (option of statusOptions; track option) {
          <nz-option [nzValue]="option" [nzLabel]="option"></nz-option>
        }
      </nz-select>
      <input nz-input type="datetime-local" name="from" [(ngModel)]="from" />
      <input nz-input type="datetime-local" name="to" [(ngModel)]="to" />
      <button nz-button nzType="primary" type="submit" data-test="search" [nzLoading]="store.loading()">{{ 'OBSERVABILITY.OPS.EXPLORER.SEARCH' | translate }}</button>
      <button nz-button type="button" data-test="clear" (click)="clear()">{{ 'OBSERVABILITY.OPS.ACTION.CLEAR' | translate }}</button>
    </form>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (!store.searched()) {
        <nz-empty data-test="hint" [nzNotFoundContent]="'OBSERVABILITY.OPS.EXPLORER.HINT' | translate"></nz-empty>
      } @else if (store.isEmpty()) {
        <nz-empty data-test="empty" [nzNotFoundContent]="'OBSERVABILITY.OPS.EXPLORER.EMPTY' | translate"></nz-empty>
      } @else {
        <nz-tabs>
          <nz-tab [nzTitle]="('OBSERVABILITY.OPS.EXPLORER.TAB_REQUESTS' | translate) + ' (' + store.requests().length + ')'">
            <nz-table nzSize="small" #requests [nzData]="store.requests()" [nzShowPagination]="false" [nzScroll]="{ x: '900px' }">
              <thead>
                <tr>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.TIME' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.REQUEST' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.STATUS' | translate }}</th>
                  <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.DURATION_MS' | translate }}</th>
                  <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.DB_QUERIES' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.EXPLORER.CORRELATION_ID' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.EXPLORER.TRACE_ID' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (request of requests.data; track request.id) {
                  <tr [attr.data-test]="'request-' + request.id">
                    <td>{{ request.captured_at | date: 'medium' }}</td>
                    <td><code>{{ request.method }} {{ request.route }}</code></td>
                    <td><nz-tag [nzColor]="tagColor(request.status_code)">{{ request.status_code }}</nz-tag></td>
                    <td class="num">{{ ms(request.duration_ms) }}</td>
                    <td class="num">{{ request.db_query_count }}</td>
                    <td><a role="button" tabindex="0" (click)="pivot('correlation', request.correlation_id)" (keydown.enter)="pivot('correlation', request.correlation_id)">{{ request.correlation_id ?? '—' }}</a></td>
                    <td><a role="button" tabindex="0" (click)="pivot('trace', request.trace_id)" (keydown.enter)="pivot('trace', request.trace_id)">{{ request.trace_id ?? '—' }}</a></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
          <nz-tab [nzTitle]="('OBSERVABILITY.OPS.EXPLORER.TAB_QUERIES' | translate) + ' (' + store.queries().length + ')'">
            <nz-table nzSize="small" #queries [nzData]="store.queries()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'OBSERVABILITY.COL.QUERY' | translate }}</th>
                  <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.DURATION_MS' | translate }}</th>
                  <th scope="col" class="num">{{ 'OBSERVABILITY.COL.EXECUTIONS' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.COL.ORIGIN' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (query of queries.data; track query.id) {
                  <tr>
                    <td><code class="sql" [attr.title]="query.sql">{{ query.sql }}</code></td>
                    <td class="num">{{ ms(query.duration_ms) }}</td>
                    <td class="num">{{ query.execution_count }}</td>
                    <td>{{ query.origin ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
          <nz-tab [nzTitle]="('OBSERVABILITY.OPS.EXPLORER.TAB_LOGS' | translate) + ' (' + store.logs().length + ')'">
            <nz-table nzSize="small" #logs [nzData]="store.logs()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.TIME' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.LEVEL' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.COL.MESSAGE' | translate }}</th>
                  <th scope="col">{{ 'OBSERVABILITY.OPS.EXPLORER.CORRELATION_ID' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of logs.data; track $index) {
                  <tr>
                    <td>{{ line.timestamp | date: 'medium' }}</td>
                    <td><nz-tag [nzColor]="levelColor(line.level)">{{ line.level }}</nz-tag></td>
                    <td>{{ line.message }}</td>
                    <td><code>{{ line.correlation_id ?? '—' }}</code></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class ExplorerPageComponent implements OnInit {
  protected readonly store = inject(ExplorerStore);
  protected readonly correlations = inject(CorrelationRegistry);

  protected readonly statusOptions = ['2xx', '3xx', '4xx', '5xx'];
  protected readonly correlationId = signal('');
  protected traceId = '';
  protected tenantId = '';
  protected route = '';
  protected status: string | null = null;
  protected from = '';
  protected to = '';

  ngOnInit(): void {
    this.store.reset();
  }

  protected search(): void {
    void this.store.search({
      correlation_id: this.correlationId().trim() || undefined,
      trace_id: this.traceId.trim() || undefined,
      tenant_id: this.tenantId.trim() || undefined,
      route: this.route.trim() || undefined,
      status: this.status ?? undefined,
      from: this.from ? new Date(this.from).toISOString() : undefined,
      to: this.to ? new Date(this.to).toISOString() : undefined,
    });
  }

  protected searchLastFailure(): void {
    const failure = this.correlations.lastFailure();
    if (failure) {
      this.correlationId.set(failure.correlationId);
      this.search();
    }
  }

  protected pivot(field: 'correlation' | 'trace', value: string | null): void {
    if (!value) {
      return;
    }
    if (field === 'correlation') {
      this.correlationId.set(value);
      this.traceId = '';
    } else {
      this.traceId = value;
      this.correlationId.set('');
    }
    this.search();
  }

  protected clear(): void {
    this.correlationId.set('');
    this.traceId = this.tenantId = this.route = this.from = this.to = '';
    this.status = null;
    this.store.reset();
  }

  protected ms(value: number): string {
    return formatMs(value);
  }

  protected tagColor(status: number): string {
    return statusTagColor(status);
  }

  protected levelColor(level: string): string {
    return ['error', 'critical', 'alert', 'emergency'].includes(level) ? 'red' : level === 'warning' ? 'gold' : 'default';
  }
}
