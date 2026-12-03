import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import {
  SIEM_EVENT_TYPES,
  SIEM_PLATFORMS,
  SiemAccessLogFilters,
} from '../../../core/models/siem.model';
import { SiemOriginMapComponent } from './siem-origin-map.component';
import { SiemStore } from './siem.store';
import {
  anomalyKey,
  countryFlag,
  describeDevice,
  eventColor,
  eventKey,
  isoDay,
  platformColor,
  platformKey,
  shortHash,
} from './siem.util';

/**
 * Interactive access map and access audit log: where the sign-ins of the last 24 hours came from (impossible-travel origins highlighted) and
 * the filterable log of authentication events with the platform badge, the device and the hash chain indicator of every record.
 */
@Component({
  selector: 'app-siem-access-log',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    SiemOriginMapComponent,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    <div class="section-title">{{ 'SIEM.MAP.TITLE' | translate }}</div>
    <app-siem-origin-map [origins]="store.origins()" />

    <div class="section-title">{{ 'SIEM.ACCESS.TITLE' | translate }}</div>
    <div class="filters">
      <nz-select
        [ngModel]="store.accessFilters().event_type ?? null"
        nzAllowClear
        [nzPlaceHolder]="'SIEM.FILTER.EVENT_TYPE' | translate"
        data-test="filter-event"
        (ngModelChange)="apply({ event_type: $event ?? undefined })"
      >
        @for (event of events; track event) {
          <nz-option [nzValue]="event" [nzLabel]="eventLabel(event) | translate"></nz-option>
        }
      </nz-select>
      <nz-select
        [ngModel]="store.accessFilters().client_platform ?? null"
        nzAllowClear
        [nzPlaceHolder]="'SIEM.FILTER.PLATFORM' | translate"
        data-test="filter-platform"
        (ngModelChange)="apply({ client_platform: $event ?? undefined })"
      >
        @for (platform of platforms; track platform) {
          <nz-option
            [nzValue]="platform"
            [nzLabel]="platformLabel(platform) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-range-picker
        data-test="filter-range"
        [ngModel]="range()"
        (ngModelChange)="applyRange($event)"
      ></nz-range-picker>
      <input
        nz-input
        type="search"
        [placeholder]="'SIEM.FILTER.IP' | translate"
        data-test="filter-ip"
        [ngModel]="store.accessFilters().ip_address ?? ''"
        (ngModelChange)="ip.set($event)"
        (keyup.enter)="apply({ ip_address: ip().trim() || undefined })"
      />
      <label class="switch-label">
        <nz-switch
          data-test="filter-anomalies"
          [ngModel]="store.accessFilters().anomalies_only ?? false"
          (ngModelChange)="apply({ anomalies_only: $event || undefined })"
        ></nz-switch>
        {{ 'SIEM.FILTER.ANOMALIES_ONLY' | translate }}
      </label>
      <label class="switch-label">
        <nz-switch
          data-test="filter-sysadmin"
          [ngModel]="store.accessFilters().sysadmin_only ?? false"
          (ngModelChange)="apply({ sysadmin_only: $event || undefined })"
        ></nz-switch>
        {{ 'SIEM.FILTER.SYSADMIN_ONLY' | translate }}
      </label>
    </div>

    <nz-spin [nzSpinning]="store.accessLoading()">
      <nz-table
        #logs
        nzSize="small"
        [nzData]="store.accessLogs()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1040px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'SIEM.COL.EVENT' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.USER' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.IP_GEO' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.PLATFORM' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.DEVICE' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.TIMESTAMP' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.HASH_CHAIN' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (log of logs.data; track log.id) {
            <tr [attr.data-test]="'access-' + log.id">
              <td>
                <nz-tag [nzColor]="color(log.event_type)">{{
                  eventLabel(log.event_type) | translate
                }}</nz-tag>
                @if (log.anomaly) {
                  <nz-tag nzColor="red" data-test="anomaly-tag">{{
                    anomalyLabel(log.anomaly) | translate
                  }}</nz-tag>
                }
                @if (log.is_sysadmin_action) {
                  <nz-tag nzColor="gold">{{ 'SIEM.TAG.ADMIN' | translate }}</nz-tag>
                }
              </td>
              <td>
                {{ log.user?.name ?? log.email_attempted ?? '—' }}
                <span class="muted">{{ log.user?.email }}</span>
              </td>
              <td>
                {{ log.ip_address ?? '—' }}
                <span class="muted"
                  >{{ flag(log.geo_country_code) }} {{ log.geo_city ?? '' }}
                  {{ log.geo_country_code ?? '' }}</span
                >
              </td>
              <td>
                <nz-tag [nzColor]="platformTone(log.client_platform)">{{
                  platformLabel(log.client_platform) | translate
                }}</nz-tag>
              </td>
              <td>{{ device(log.user_agent) }}</td>
              <td>{{ log.occurred_at | date: 'medium' }}</td>
              <td>
                <span
                  nz-tooltip
                  [nzTooltipTitle]="log.immutable_hash"
                  class="mono"
                  [class.hash-ok]="log.hash_verified"
                  [class.hash-bad]="!log.hash_verified"
                  [attr.data-test]="'hash-' + log.id"
                >
                  {{
                    (log.hash_verified ? 'SIEM.HASH.VERIFIED' : 'SIEM.HASH.TAMPERED') | translate
                  }}
                  · {{ short(log.immutable_hash) }}
                </span>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <nz-empty [nzNotFoundContent]="'SIEM.ACCESS.EMPTY' | translate"></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (store.accessMeta(); as meta) {
      <nz-pagination
        class="pager"
        [nzPageIndex]="meta.current_page"
        [nzPageSize]="meta.per_page"
        [nzTotal]="meta.total"
        (nzPageIndexChange)="apply({}, $event)"
      ></nz-pagination>
    }
  `,
})
export class SiemAccessLogComponent implements OnInit {
  protected readonly store = inject(SiemStore);

  protected readonly events = SIEM_EVENT_TYPES;
  protected readonly platforms = SIEM_PLATFORMS;
  protected readonly ip = signal('');
  protected readonly range = signal<Date[]>([]);

  ngOnInit(): void {
    void this.store.loadAccessLogs({ page: 1 });
  }

  /** Applies a change of the filters and goes back to the first page (or to `page`). */
  protected apply(change: Partial<SiemAccessLogFilters>, page = 1): void {
    void this.store.loadAccessLogs({ ...this.store.accessFilters(), ...change, page });
  }

  protected applyRange(range: Date[] | null): void {
    this.range.set(range ?? []);
    this.apply({ from: isoDay(range?.[0]), to: isoDay(range?.[1]) });
  }

  protected eventLabel = eventKey;
  protected anomalyLabel = anomalyKey;
  protected platformLabel = platformKey;
  protected platformTone = platformColor;
  protected color = eventColor;
  protected device = describeDevice;
  protected flag = countryFlag;
  protected short = shortHash;
}
