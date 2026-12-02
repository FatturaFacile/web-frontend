import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  NCR_PRIORITIES,
  NCR_SEVERITIES,
  NCR_SOURCES,
  NCR_STATUSES,
  NcrKpis,
  NcrListFilters,
  NcrRecord,
  QualityNcrApiService,
  SettingsApiService,
  TranslateService,
  UserResource,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NcrFormDrawerComponent } from './ncr-form-drawer.component';
import { NCR_SEVERITY_COLORS, NCR_STATUS_COLORS } from './ncr.util';

/** Non-conformities, supplier non-conformities and customer complaints register with KPI cards, filters and server-side paging. */
@Component({
  selector: 'app-ncr-list',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NcrFormDrawerComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'QUALITY_NCR.LIST_TITLE' | translate"
      [subtitle]="'QUALITY_NCR.LIST_SUBTITLE' | translate"
    >
      <button nz-button nzType="primary" (click)="drawerOpen.set(true)">
        {{ 'QUALITY_NCR.NEW_NCR' | translate }}
      </button>
    </app-page-header>

    @if (kpis(); as data) {
      <div class="stats-grid">
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OPEN' | translate"
            [nzValue]="data.open_nonconformities.total"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OVERDUE_NCR' | translate"
            [nzValue]="data.open_nonconformities.overdue"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_CRITICAL' | translate"
            [nzValue]="data.open_nonconformities.by_severity['critical'] ?? 0"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OVERDUE_CAPA' | translate"
            [nzValue]="data.capa.overdue"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_PENDING_CHECKS' | translate"
            [nzValue]="data.effectiveness.pending"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OVERDUE_CHECKS' | translate"
            [nzValue]="data.effectiveness.overdue"
        /></nz-card>
      </div>
      <div class="header-meta">
        @for (entry of sourceBreakdown(data); track entry.key) {
          <nz-tag
            >{{ 'QUALITY_NCR.SOURCE_' + entry.key.toUpperCase() | translate }}:
            {{ entry.count }}</nz-tag
          >
        }
      </div>
    }

    <nz-card class="main-card">
      <div class="toolbar">
        <input
          nz-input
          class="search"
          [placeholder]="'QUALITY_NCR.SEARCH' | translate"
          [ngModel]="filters().q"
          (ngModelChange)="patch({ q: $event })"
        />
        <nz-select
          nzAllowClear
          [nzPlaceHolder]="'QUALITY_NCR.STATUS' | translate"
          [ngModel]="filters().status"
          (ngModelChange)="patch({ status: $event })"
          style="width: 170px"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'QUALITY_NCR.STATUS_' + status.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          nzAllowClear
          [nzPlaceHolder]="'QUALITY_NCR.SOURCE' | translate"
          [ngModel]="filters().source"
          (ngModelChange)="patch({ source: $event })"
          style="width: 170px"
        >
          @for (source of sources; track source) {
            <nz-option
              [nzValue]="source"
              [nzLabel]="'QUALITY_NCR.SOURCE_' + source.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          nzAllowClear
          [nzPlaceHolder]="'QUALITY_NCR.SEVERITY' | translate"
          [ngModel]="filters().severity"
          (ngModelChange)="patch({ severity: $event })"
          style="width: 140px"
        >
          @for (severity of severities; track severity) {
            <nz-option
              [nzValue]="severity"
              [nzLabel]="'QUALITY_NCR.SEVERITY_' + severity.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          nzAllowClear
          [nzPlaceHolder]="'QUALITY_NCR.PRIORITY' | translate"
          [ngModel]="filters().priority"
          (ngModelChange)="patch({ priority: $event })"
          style="width: 130px"
        >
          @for (priority of priorities; track priority) {
            <nz-option
              [nzValue]="priority"
              [nzLabel]="'QUALITY_NCR.PRIORITY_' + priority.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          nzAllowClear
          nzShowSearch
          [nzPlaceHolder]="'QUALITY_NCR.ASSIGNEE' | translate"
          [ngModel]="filters().owner_id"
          (ngModelChange)="patch({ owner_id: $event })"
          style="width: 180px"
        >
          @for (user of users(); track user.id) {
            <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
          }
        </nz-select>
        <input
          nz-input
          type="date"
          class="date"
          [attr.aria-label]="'QUALITY_NCR.FROM' | translate"
          [ngModel]="filters().from"
          (ngModelChange)="patch({ from: $event })"
        />
        <input
          nz-input
          type="date"
          class="date"
          [attr.aria-label]="'QUALITY_NCR.TO' | translate"
          [ngModel]="filters().to"
          (ngModelChange)="patch({ to: $event })"
        />
        <button
          nz-button
          (click)="toggleOverdue()"
          [nzType]="filters().overdue ? 'primary' : 'default'"
        >
          {{ 'QUALITY_NCR.ONLY_OVERDUE' | translate }}
        </button>
      </div>

      <nz-table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzTotal]="total()"
        [nzPageIndex]="filters().page ?? 1"
        [nzPageSize]="filters().per_page ?? 25"
        (nzQueryParams)="onQueryParams($event)"
      >
        <thead>
          <tr>
            <th>{{ 'QUALITY_NCR.NUMBER' | translate }}</th>
            <th>{{ 'QUALITY_NCR.TITLE' | translate }}</th>
            <th>{{ 'QUALITY_NCR.SOURCE' | translate }}</th>
            <th>{{ 'QUALITY_NCR.SEVERITY' | translate }}</th>
            <th>{{ 'QUALITY_NCR.STATUS' | translate }}</th>
            <th>{{ 'QUALITY_NCR.DETECTED_AT' | translate }}</th>
            <th>{{ 'QUALITY_NCR.DUE_DATE' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr class="clickable" (click)="open(row)">
              <td>{{ row.number }}</td>
              <td>{{ row.title }}</td>
              <td>{{ 'QUALITY_NCR.SOURCE_' + row.source.toUpperCase() | translate }}</td>
              <td>
                <nz-tag [nzColor]="severityColor(row.severity)">{{
                  'QUALITY_NCR.SEVERITY_' + row.severity.toUpperCase() | translate
                }}</nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{
                  'QUALITY_NCR.STATUS_' + row.status.toUpperCase() | translate
                }}</nz-tag>
              </td>
              <td>{{ row.detected_at }}</td>
              <td>
                {{ row.due_date ?? '-' }}
                @if (row.is_overdue) {
                  <nz-tag nzColor="red">{{ 'QUALITY_NCR.OVERDUE' | translate }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'QUALITY_NCR.NO_NCR' | translate"></nz-empty>
      }
    </nz-card>

    <app-ncr-form-drawer
      [visible]="drawerOpen()"
      (closed)="drawerOpen.set(false)"
      (saved)="created($event)"
    />
  `,
})
export class NcrListComponent implements OnInit {
  private readonly api = inject(QualityNcrApiService);
  private readonly settings = inject(SettingsApiService);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly statuses = NCR_STATUSES;
  readonly sources = NCR_SOURCES;
  readonly severities = NCR_SEVERITIES;
  readonly priorities = NCR_PRIORITIES;

  readonly rows = signal<NcrRecord[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly kpis = signal<NcrKpis | null>(null);
  readonly users = signal<UserResource[]>([]);
  readonly drawerOpen = signal(false);
  readonly filters = signal<NcrListFilters>({ page: 1, per_page: 25 });

  ngOnInit(): void {
    this.settings.getTenantUsers().subscribe({
      next: (response) => this.users.set(response.data),
      error: () => this.users.set([]),
    });
    this.loadKpis();
    this.load();
  }

  statusColor(status: NcrRecord['status']): string {
    return NCR_STATUS_COLORS[status];
  }

  severityColor(severity: NcrRecord['severity']): string {
    return NCR_SEVERITY_COLORS[severity];
  }

  sourceBreakdown(data: NcrKpis): { key: string; count: number }[] {
    return Object.entries(data.open_nonconformities.by_source)
      .filter(([, count]) => count > 0)
      .map(([key, count]) => ({ key, count }));
  }

  patch(change: Partial<NcrListFilters>): void {
    this.filters.update((current) => ({ ...current, ...change, page: 1 }));
    this.load();
  }

  toggleOverdue(): void {
    this.patch({ overdue: !this.filters().overdue });
  }

  onQueryParams(params: NzTableQueryParams): void {
    const current = this.filters();
    if (params.pageIndex === current.page && params.pageSize === current.per_page) {
      return;
    }

    this.filters.set({ ...current, page: params.pageIndex, per_page: params.pageSize });
    this.load();
  }

  open(row: NcrRecord): void {
    void this.router.navigate(['/quality/nonconformities', row.id]);
  }

  created(record: NcrRecord): void {
    this.drawerOpen.set(false);
    this.open(record);
  }

  private loadKpis(): void {
    this.api.getKpis().subscribe({
      next: (response) => this.kpis.set(response.data),
      error: () => this.kpis.set(null),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.api.list(this.filters()).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.total.set(response.meta?.total ?? response.data.length);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('QUALITY_NCR.ACTION_ERROR'));
      },
    });
  }
}
