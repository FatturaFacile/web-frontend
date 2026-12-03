import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { SIEM_PLATFORMS, SiemPlatform, SiemSession } from '../../../core/models/siem.model';
import { SiemSessionScope, SiemStore } from './siem.store';
import { countryFlag, describeDevice, platformColor, platformKey, shortHash } from './siem.util';

/**
 * Active sessions across Web, WPF desktop and Flutter mobile: the own devices of any member (`scope: 'mine'`, a page of its own) or every session
 * of the company (`scope: 'tenant'`, a tab of the SIEM console). Each live session has a "Kill session" action; "Disconnect all devices" asks
 * for a confirmation and keeps the current session. The scope comes from the route data.
 */
@Component({
  selector: 'app-siem-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    @if (standalone) {
      <app-page-header
        [title]="'SIEM.SESSIONS.MINE_TITLE' | translate"
        [subtitle]="'SIEM.SESSIONS.MINE_SUBTITLE' | translate"
      />
    }

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
        data-test="error"
      ></nz-alert>
    }
    @if (store.notice(); as notice) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="notice | translate"
        data-test="notice"
        (nzOnClose)="store.clearFeedback()"
      ></nz-alert>
    }

    <div class="filters">
      @if (scope === 'tenant') {
        <nz-select
          [ngModel]="store.sessionFilters().client_platform ?? null"
          nzAllowClear
          [nzPlaceHolder]="'SIEM.FILTER.PLATFORM' | translate"
          data-test="filter-platform"
          (ngModelChange)="filterPlatform($event)"
        >
          @for (platform of platforms; track platform) {
            <nz-option
              [nzValue]="platform"
              [nzLabel]="platformLabel(platform) | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          [ngModel]="store.sessionFilters().status ?? 'active'"
          data-test="filter-status"
          (ngModelChange)="filterStatus($event)"
        >
          <nz-option nzValue="active" [nzLabel]="'SIEM.STATUS.ACTIVE' | translate"></nz-option>
          <nz-option nzValue="revoked" [nzLabel]="'SIEM.STATUS.REVOKED' | translate"></nz-option>
          <nz-option nzValue="all" [nzLabel]="'SIEM.STATUS.ALL' | translate"></nz-option>
        </nz-select>
        <input
          nz-input
          type="search"
          [ngModel]="store.sessionFilters().ip_address ?? ''"
          [placeholder]="'SIEM.FILTER.IP' | translate"
          data-test="filter-ip"
          (ngModelChange)="ip.set($event)"
          (keyup.enter)="filterIp()"
        />
      }
      <button
        nz-button
        type="button"
        data-test="reload-sessions"
        [nzLoading]="store.sessionsLoading()"
        (click)="reload()"
      >
        {{ 'SIEM.ACTION.RELOAD' | translate }}
      </button>
      <button
        nz-button
        nzDanger
        type="button"
        data-test="revoke-all"
        [disabled]="store.otherLiveSessions().length === 0"
        (click)="confirmOpen.set(true)"
      >
        {{ 'SIEM.SESSIONS.REVOKE_ALL' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.sessionsLoading()">
      <nz-table
        #sessions
        nzSize="small"
        [nzData]="store.sessions()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '980px' }"
      >
        <thead>
          <tr>
            @if (scope === 'tenant') {
              <th scope="col">{{ 'SIEM.COL.USER' | translate }}</th>
            }
            <th scope="col">{{ 'SIEM.COL.PLATFORM' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.DEVICE' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.IP_GEO' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.STARTED' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.LAST_ACTIVITY' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.STATUS' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (session of sessions.data; track session.id) {
            <tr [attr.data-test]="'session-' + session.id">
              @if (scope === 'tenant') {
                <td>
                  {{ session.user?.name ?? session.user_id }}
                  <span class="muted">{{ session.user?.email }}</span>
                </td>
              }
              <td>
                <nz-tag [nzColor]="color(session.client_platform)">{{
                  platformLabel(session.client_platform) | translate
                }}</nz-tag>
              </td>
              <td>
                {{ device(session.user_agent) }}
                <span class="muted mono">{{ short(session.device_fingerprint) }}</span>
              </td>
              <td>
                {{ session.ip_address ?? '—' }}
                <span class="muted"
                  >{{ flag(session.geo_country_code) }} {{ session.geo_city ?? '' }}
                  {{ session.geo_country_code ?? '' }}</span
                >
              </td>
              <td>{{ session.started_at | date: 'short' }}</td>
              <td>{{ session.last_activity_at | date: 'short' }}</td>
              <td>
                @if (session.is_current) {
                  <nz-tag nzColor="green" data-test="current-badge">{{
                    'SIEM.SESSIONS.CURRENT' | translate
                  }}</nz-tag>
                }
                <nz-tag [nzColor]="session.status === 'active' ? 'blue' : 'default'">{{
                  'SIEM.STATUS.' + session.status.toUpperCase() | translate
                }}</nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'SIEM.SESSIONS.KILL_CONFIRM' | translate"
                  [attr.data-test]="'kill-' + session.id"
                  [disabled]="
                    session.status !== 'active' ||
                    session.is_current ||
                    store.revokingIds().includes(session.id)
                  "
                  [nzLoading]="store.revokingIds().includes(session.id)"
                  (nzOnConfirm)="kill(session)"
                >
                  {{ 'SIEM.SESSIONS.KILL' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="scope === 'tenant' ? 8 : 7">
                <nz-empty [nzNotFoundContent]="'SIEM.SESSIONS.EMPTY' | translate"></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="confirmOpen()"
      [nzTitle]="'SIEM.SESSIONS.REVOKE_ALL' | translate"
      [nzOkText]="'SIEM.SESSIONS.REVOKE_ALL_OK' | translate"
      [nzCancelText]="'SIEM.ACTION.CANCEL' | translate"
      [nzOkDanger]="true"
      [nzOkLoading]="store.revokingAll()"
      (nzOnOk)="revokeAll()"
      (nzOnCancel)="confirmOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p data-test="revoke-all-message">
          {{
            'SIEM.SESSIONS.REVOKE_ALL_MESSAGE'
              | translate: { count: store.otherLiveSessions().length }
          }}
        </p>
      </ng-container>
    </nz-modal>
  `,
})
export class SiemSessionsComponent implements OnInit {
  protected readonly store = inject(SiemStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly platforms = SIEM_PLATFORMS;
  protected readonly confirmOpen = signal(false);
  protected readonly ip = signal('');

  protected readonly scope: SiemSessionScope =
    this.route.snapshot.data['scope'] === 'mine' ? 'mine' : 'tenant';
  /** The own devices have a page of their own; the tenant list is a tab and uses the header of the console. */
  protected readonly standalone = this.scope === 'mine';

  ngOnInit(): void {
    void this.store.loadSessions(this.scope, { status: 'active' });
  }

  protected reload(): void {
    void this.store.loadSessions(this.scope);
  }

  protected filterPlatform(platform: SiemPlatform | null): void {
    void this.store.loadSessions(this.scope, {
      ...this.store.sessionFilters(),
      client_platform: platform ?? undefined,
    });
  }

  protected filterStatus(status: 'active' | 'revoked' | 'all'): void {
    void this.store.loadSessions(this.scope, { ...this.store.sessionFilters(), status });
  }

  protected filterIp(): void {
    void this.store.loadSessions(this.scope, {
      ...this.store.sessionFilters(),
      ip_address: this.ip().trim() || undefined,
    });
  }

  protected async kill(session: SiemSession): Promise<void> {
    if (await this.store.revokeSession(this.scope, session.id)) {
      this.refreshKpis();
    }
  }

  protected async revokeAll(): Promise<void> {
    const revoked = await this.store.revokeAll(this.scope);
    this.confirmOpen.set(false);
    if (revoked !== null) {
      this.refreshKpis();
    }
  }

  private refreshKpis(): void {
    if (this.scope === 'tenant') {
      void this.store.loadDashboard();
    }
  }

  protected platformLabel = platformKey;
  protected color = platformColor;
  protected device = describeDevice;
  protected flag = countryFlag;
  protected short = shortHash;
}
