import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EMPTY, Observable } from 'rxjs';
import { SinkholeLogsDrawerComponent } from '../components/sinkhole-logs-drawer.component';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import { SandboxStatus, SinkholePage, SinkholeQuery } from '../models/sandbox-demo.models';
import { badgeColor } from '../sandbox-demo.util';
import { SandboxAdminStore } from '../store/sandbox-admin.store';
import { SandboxDemoStore } from '../store/sandbox-demo.store';

/** Default life of a staging clone, in hours. */
export const DEFAULT_CLONE_TTL_HOURS = 72;

const STATUS_COLORS: Readonly<Record<string, string>> = {
  provisioning: 'processing',
  ready: 'success',
  failed: 'error',
  expired_purged: 'default',
};

/** Tenant administration of the staging sandboxes: masked clones of the active tenant, with reset, purge and sink-hole logs. */
@Component({
  selector: 'app-sandbox-admin-page',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    SinkholeLogsDrawerComponent,
  ],
  template: `
    <section class="sandbox-admin" data-testid="sandbox-admin-page">
      <header class="sandbox-admin__header">
        <div>
          <h1 class="sandbox-admin__title">{{ demo.t('admin.title') }}</h1>
          <p class="sandbox-admin__description">{{ demo.t('admin.description') }}</p>
        </div>
        @if (demo.hasTexts()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            (click)="cloneOpen.set(true)"
            data-testid="sandbox-admin-clone"
          >
            <i class="fa-solid fa-clone" aria-hidden="true"></i>
            {{ demo.t('admin.clone_button') }}
          </button>
        }
      </header>

      @if (admin.failed()) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="admin.error() ?? demo.t('admin.clone_error')" />
      }

      <nz-table
        #sandboxTable
        [nzData]="admin.items()"
        [nzLoading]="admin.loading()"
        [nzFrontPagination]="false"
        [nzNoResult]="emptyTpl"
        nzSize="middle"
      >
        <thead>
          <tr>
            <th>{{ demo.t('admin.col.status') }}</th>
            <th>{{ demo.t('admin.col.type') }}</th>
            <th>{{ demo.t('admin.col.pii') }}</th>
            <th>{{ demo.t('admin.col.created') }}</th>
            <th>{{ demo.t('admin.col.expires') }}</th>
            <th>{{ demo.t('admin.col.sinkhole') }}</th>
            <th>{{ demo.t('admin.col.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of sandboxTable.data; track item.id) {
            <tr [attr.data-testid]="'sandbox-row-' + item.id">
              <td>
                <nz-tag [nzColor]="statusColor(item)">{{ demo.t('admin.status.' + item.status) }}</nz-tag>
                @if (item.status === 'provisioning') {
                  <nz-progress [nzPercent]="item.progress_percent" nzSize="small" nzStatus="active" />
                  <small>{{ stepLabel(item) }}</small>
                }
              </td>
              <td>
                <nz-tag [nzColor]="typeColor(item)">{{ item.badge_label }}</nz-tag>
              </td>
              <td>{{ item.mask_pii_on_clone ? demo.t('admin.pii_masked') : demo.t('admin.pii_clear') }}</td>
              <td>{{ item.created_at | date: 'short' }}</td>
              <td>{{ item.expires_at ? (item.expires_at | date: 'short') : '' }}</td>
              <td>{{ item.sinkhole.intercepted_count }}</td>
              <td class="sandbox-admin__actions">
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  type="button"
                  [disabled]="item.status !== 'ready' || isBusy(item)"
                  [nzLoading]="isBusy(item)"
                  (click)="open(item)"
                  data-testid="sandbox-open"
                >
                  {{ demo.t('admin.open') }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="item.status === 'expired_purged'"
                  (click)="showLogs(item)"
                  data-testid="sandbox-logs"
                >
                  {{ demo.t('admin.sinkhole_logs') }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="demo.t('reset.body')"
                  [nzOkText]="demo.t('reset.confirm')"
                  [nzCancelText]="demo.t('reset.cancel')"
                  (nzOnConfirm)="admin.reset(item.id)"
                  [disabled]="item.status !== 'ready' || isBusy(item)"
                  data-testid="sandbox-reset"
                >
                  {{ demo.t('admin.reset') }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="demo.t('admin.purge_confirm')"
                  [nzOkText]="demo.t('admin.purge')"
                  [nzCancelText]="demo.t('admin.cancel')"
                  nzOkDanger
                  (nzOnConfirm)="admin.purge(item.id)"
                  [disabled]="isBusy(item)"
                  data-testid="sandbox-purge"
                >
                  {{ demo.t('admin.purge') }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #emptyTpl>
        <nz-empty [nzNotFoundContent]="demo.t('admin.empty')" />
      </ng-template>

      <nz-modal
        [nzVisible]="cloneOpen()"
        [nzTitle]="demo.t('admin.clone_modal_title')"
        [nzOkText]="demo.t('admin.confirm_clone')"
        [nzCancelText]="demo.t('admin.cancel')"
        [nzOkLoading]="admin.cloning()"
        (nzOnOk)="confirmClone()"
        (nzOnCancel)="cloneOpen.set(false)"
      >
        <ng-container *nzModalContent>
          <div class="sandbox-admin__field">
            <label for="sandbox-mask-pii">{{ demo.t('admin.mask_pii_label') }}</label>
            <nz-switch nzId="sandbox-mask-pii" [ngModel]="maskPii()" (ngModelChange)="maskPii.set($event)" />
            <small class="sandbox-admin__hint">{{ demo.t('admin.mask_pii_hint') }}</small>
          </div>
          <div class="sandbox-admin__field">
            <label for="sandbox-ttl-hours">{{ demo.t('admin.ttl_label') }}</label>
            <nz-input-number
              nzId="sandbox-ttl-hours"
              [nzMin]="1"
              [nzStep]="1"
              [ngModel]="ttlHours()"
              (ngModelChange)="ttlHours.set($event ?? 1)"
            />
          </div>
        </ng-container>
      </nz-modal>

      @if (logsFor()) {
        <app-sinkhole-logs-drawer [(visible)]="logsOpen" [loader]="logsLoader()" />
      }
    </section>
  `,
  styles: [
    `
      .sandbox-admin__header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        margin-bottom: 16px;
      }
      .sandbox-admin__title {
        margin: 0 0 4px;
        font-size: 20px;
      }
      .sandbox-admin__description {
        margin: 0;
        opacity: 0.75;
      }
      .sandbox-admin__actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .sandbox-admin__field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 16px;
      }
      .sandbox-admin__hint {
        opacity: 0.7;
      }
    `,
  ],
})
export class SandboxAdminPageComponent implements OnInit, OnDestroy {
  protected readonly demo = inject(SandboxDemoStore);
  protected readonly admin = inject(SandboxAdminStore);
  private readonly api = inject(SandboxDemoApi);

  protected readonly cloneOpen = signal(false);
  protected readonly maskPii = signal(true);
  protected readonly ttlHours = signal(DEFAULT_CLONE_TTL_HOURS);
  protected readonly logsFor = signal<SandboxStatus | null>(null);
  protected readonly logsOpen = signal(false);
  /** One stable function per selected sandbox: the drawer input must not change on every check. */
  protected readonly logsLoader = computed<(query: SinkholeQuery) => Observable<SinkholePage>>(() => {
    const item = this.logsFor();
    return (query) => (item ? this.api.getEnvironmentSinkholeLogs(item.id, query) : EMPTY);
  });

  ngOnInit(): void {
    // The texts of the page come from the public catalog as well, so an empty list still shows words.
    void this.demo.loadCatalog();
    void this.admin.load();
  }

  ngOnDestroy(): void {
    this.admin.stopPolling();
  }

  protected statusColor(item: SandboxStatus): string {
    return STATUS_COLORS[item.status] ?? 'default';
  }

  protected typeColor(item: SandboxStatus): string {
    return badgeColor(item.badge_code);
  }

  protected stepLabel(item: SandboxStatus): string {
    return (item.progress_step ? this.demo.t('progress.' + item.progress_step) : '') || item.progress_label || '';
  }

  protected isBusy(item: SandboxStatus): boolean {
    return this.admin.busyIds().includes(item.id);
  }

  protected open(item: SandboxStatus): void {
    void this.admin.open(item);
  }

  protected showLogs(item: SandboxStatus): void {
    this.logsFor.set(item);
    this.logsOpen.set(true);
  }

  protected async confirmClone(): Promise<void> {
    const created = await this.admin.clone({
      mask_pii_on_clone: this.maskPii(),
      ttl_hours: Math.max(1, Math.floor(this.ttlHours())),
    });
    if (created) {
      this.cloneOpen.set(false);
    }
  }
}
