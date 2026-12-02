import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WS_SIGNALS, WS_WORKFLOWS, WsEventFilters, WsSignal, WsWorkflow } from '@core';
import { TranslatePipe } from '@shared';
import {
  WsErrorPipe,
  WsLabelPipe,
  WsNoticeComponent,
  WsTagComponent,
} from './ws-shared.components';
import { WsConsoleStore } from './ws.stores';
import { SIGNAL_ICON, signalColor } from './ws.util';

const AUTO_REFRESH_MS = 10_000;
const PAGE_SIZE = 25;

/** Live scan activity: the last 24 hours in figures and every scan with its device, flow, decoded code, feedback and latency. */
@Component({
  selector: 'app-ws-console-activity',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzSelectModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    TranslatePipe,
    WsErrorPipe,
    WsLabelPipe,
    WsNoticeComponent,
    WsTagComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    <app-ws-notice [notice]="store.feedback()" (closed)="store.clearFeedback()"></app-ws-notice>

    @if (store.overview(); as overview) {
      <div class="kpi-grid">
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.scans' | translate"
            [nzValue]="overview.scans"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.success' | translate"
            [nzValue]="overview.success"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.warnings' | translate"
            [nzValue]="overview.warnings"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.errors' | translate"
            [nzValue]="overview.errors"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.errorRate' | translate"
            [nzValue]="(overview.error_rate | number: '1.0-1') + ' %'"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.latency' | translate"
            [nzValue]="overview.average_latency_ms + ' ms'"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.devicesOnline' | translate"
            [nzValue]="overview.devices_online + ' / ' + overview.devices_total"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'WMSSCAN.UI.act.openConflicts' | translate"
            [nzValue]="overview.open_conflicts"
          ></nz-statistic>
        </nz-card>
      </div>
      <p class="hint">
        {{ 'WMSSCAN.UI.act.window' | translate: { hours: overview.window_hours } }}
        @for (entry of byWorkflow(); track entry.workflow) {
          <span class="ws-tag" style="margin-left: 12px">
            {{ entry.workflow | wsLabel: 'workflow' }}: <strong>{{ entry.count }}</strong>
          </span>
        }
      </p>
    }

    <div class="toolbar">
      <div class="field">
        <label for="ws-act-device">{{ 'WMSSCAN.UI.act.device' | translate }}</label>
        <nz-select
          nzId="ws-act-device"
          nzAllowClear
          style="min-width: 200px"
          [ngModel]="deviceId()"
          (ngModelChange)="deviceId.set($event); apply()"
        >
          @for (device of store.devices(); track device.id) {
            <nz-option [nzValue]="device.id" [nzLabel]="device.name"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="ws-act-workflow">{{ 'WMSSCAN.UI.act.workflow' | translate }}</label>
        <nz-select
          nzId="ws-act-workflow"
          nzAllowClear
          style="min-width: 180px"
          [ngModel]="workflow()"
          (ngModelChange)="workflow.set($event); apply()"
        >
          @for (value of workflows; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | wsLabel: 'workflow'"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="ws-act-signal">{{ 'WMSSCAN.UI.act.signal' | translate }}</label>
        <nz-select
          nzId="ws-act-signal"
          nzAllowClear
          style="min-width: 150px"
          [ngModel]="signalFilter()"
          (ngModelChange)="signalFilter.set($event); apply()"
        >
          @for (value of signals; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | wsLabel: 'signal'"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="ws-act-range">{{ 'WMSSCAN.UI.act.dateRange' | translate }}</label>
        <nz-range-picker
          nzId="ws-act-range"
          nzShowTime
          [ngModel]="range()"
          (ngModelChange)="range.set($event); apply()"
        ></nz-range-picker>
      </div>
      <div class="field">
        <label for="ws-act-search">{{ 'WMSSCAN.UI.act.search' | translate }}</label>
        <input
          id="ws-act-search"
          nz-input
          [(ngModel)]="search"
          (keyup.enter)="apply()"
          [placeholder]="'WMSSCAN.UI.act.searchHint' | translate"
        />
      </div>
      <div class="field">
        <label for="ws-act-auto">{{ 'WMSSCAN.UI.act.autoRefresh' | translate }}</label>
        <nz-switch
          nzId="ws-act-auto"
          [ngModel]="autoRefresh()"
          (ngModelChange)="toggleAuto($event)"
        ></nz-switch>
      </div>
      <button
        type="button"
        nz-button
        nzType="primary"
        [nzLoading]="store.loading()"
        (click)="apply()"
      >
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.act.refresh' | translate }}
      </button>
    </div>

    <nz-table
      #eventsTable
      nzSize="small"
      [nzData]="store.events()"
      [nzFrontPagination]="false"
      [nzTotal]="store.eventsMeta().total"
      [nzPageIndex]="store.eventsMeta().current_page"
      [nzPageSize]="store.eventsMeta().per_page"
      [nzLoading]="store.loading()"
      (nzPageIndexChange)="goTo($event)"
    >
      <thead>
        <tr>
          <th>{{ 'WMSSCAN.UI.act.time' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.device' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.workflow' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.code' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.resolved' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.signal' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.message' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.latencyShort' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (event of eventsTable.data; track event.id) {
          <tr>
            <td>{{ event.scanned_at | date: 'medium' }}</td>
            <td>{{ event.device_name ?? '' }}</td>
            <td>
              <app-ws-tag [value]="event.workflow" group="workflow"></app-ws-tag>
              @if (event.step) {
                <span class="hint"> {{ event.step }}</span>
              }
            </td>
            <td class="mono">
              {{ event.raw_scan }}
              <div class="hint">{{ event.symbology ?? '' }} {{ event.scan_kind ?? '' }}</div>
            </td>
            <td>{{ event.resolved_type | wsLabel: 'entity' }}</td>
            <td>
              <app-ws-tag
                [value]="event.signal"
                group="signal"
                [color]="color(event.signal)"
                [icon]="icon(event.signal)"
              ></app-ws-tag>
              @if (event.error_code) {
                <div class="hint">{{ event.error_code | wsError }}</div>
              }
            </td>
            <td>{{ event.message ?? '' }}</td>
            <td>{{ event.latency_ms ?? '' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (store.events().length === 0 && !store.loading()) {
      <p class="hint">{{ 'WMSSCAN.UI.act.empty' | translate }}</p>
    }
  `,
})
export class WsConsoleActivityComponent implements OnInit {
  protected readonly store = inject(WsConsoleStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly workflows = WS_WORKFLOWS;
  protected readonly signals = WS_SIGNALS;

  protected readonly deviceId = signal<string | null>(null);
  protected readonly workflow = signal<WsWorkflow | null>(null);
  protected readonly signalFilter = signal<WsSignal | null>(null);
  protected readonly search = signal('');
  protected readonly range = signal<Date[]>([]);
  protected readonly autoRefresh = signal(false);

  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    void this.apply();
    this.destroyRef.onDestroy(() => this.stopTimer());
  }

  protected byWorkflow(): { workflow: string; count: number }[] {
    return Object.entries(this.store.overview()?.by_workflow ?? {}).map(([workflow, count]) => ({
      workflow,
      count,
    }));
  }

  protected color(signal: WsSignal): string {
    return signalColor(signal);
  }

  protected icon(signal: WsSignal): string {
    return SIGNAL_ICON[signal];
  }

  protected async apply(page = 1): Promise<void> {
    const [from, to] = this.range();
    const filters: WsEventFilters = {
      device_id: this.deviceId() ?? undefined,
      workflow: this.workflow() ?? undefined,
      signal: this.signalFilter() ?? undefined,
      search: this.search().trim() || undefined,
      from: from ? from.toISOString() : undefined,
      to: to ? to.toISOString() : undefined,
      per_page: PAGE_SIZE,
      page,
    };
    await Promise.all([this.store.loadEvents(filters), this.store.loadOverview()]);
  }

  protected goTo(page: number): void {
    void this.apply(page);
  }

  protected toggleAuto(on: boolean): void {
    this.autoRefresh.set(on);
    this.stopTimer();
    if (on) {
      this.timer = setInterval(
        () => void this.apply(this.store.eventsMeta().current_page),
        AUTO_REFRESH_MS,
      );
    }
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
