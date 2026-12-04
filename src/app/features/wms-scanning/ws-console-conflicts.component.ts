import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  WS_CONFLICT_ACTIONS,
  WS_CONFLICT_POLICIES,
  WsConflictAction,
  WsConflictPolicy,
  WsSyncLog,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  WsErrorPipe,
  WsLabelPipe,
  WsNoticeComponent,
  WsTagComponent,
} from './ws-shared.components';
import { WsConsoleStore } from './ws.stores';
import { prettyJson } from './ws.util';

interface Decision {
  log: WsSyncLog;
  action: WsConflictAction;
}

const ACTION_ICON: Record<WsConflictAction, string> = {
  retry: 'fa-solid fa-rotate-right',
  accept: 'fa-solid fa-check',
  discard: 'fa-solid fa-trash',
};

/** Offline sync conflicts: the events a terminal sent that the rules refused, with the payload and a decision for each. */
@Component({
  selector: 'app-ws-console-conflicts',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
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

    <div class="ws-panel">
      <h3 style="margin-top: 0">{{ 'WMSSCAN.UI.conf.policyTitle' | translate }}</h3>
      <p class="hint">{{ 'WMSSCAN.UI.conf.policyHelp' | translate }}</p>
      <div class="field" style="max-width: 420px">
        <label for="ws-conf-policy">{{ 'WMSSCAN.UI.conf.policy' | translate }}</label>
        <nz-select nzId="ws-conf-policy" [ngModel]="policy()" (ngModelChange)="policy.set($event)">
          @for (option of policies; track option) {
            <nz-option [nzValue]="option" [nzLabel]="option | wsLabel: 'policy'"></nz-option>
          }
        </nz-select>
      </div>
      <p class="hint">{{ policy() | wsLabel: 'policy_hint' }}</p>
      <div class="ws-actions">
        <button
          type="button"
          nz-button
          nzType="primary"
          [disabled]="store.busy() || policy() === store.syncSettings()?.conflict_policy"
          (click)="savePolicy()"
        >
          {{ 'WMSSCAN.UI.common.save' | translate }}
        </button>
      </div>
    </div>

    <div class="toolbar">
      <h3 style="margin: 0">{{ 'WMSSCAN.UI.conf.open' | translate }}</h3>
      <span class="spacer"></span>
      <button type="button" nz-button (click)="reload()">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.act.refresh' | translate }}
      </button>
    </div>

    <nz-table
      #conflictsTable
      nzSize="small"
      [nzData]="store.conflicts()"
      [nzFrontPagination]="false"
      [nzTotal]="store.conflictsMeta().total"
      [nzPageIndex]="store.conflictsMeta().current_page"
      [nzPageSize]="store.conflictsMeta().per_page"
      [nzLoading]="store.loading()"
      (nzPageIndexChange)="store.loadConflicts($event)"
    >
      <thead>
        <tr>
          <th>{{ 'WMSSCAN.UI.conf.device' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.workflow' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.conf.sequence' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.time' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.conf.reason' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (log of conflictsTable.data; track log.id) {
          <tr>
            <td class="mono">{{ log.device_uid }}</td>
            <td>
              <app-ws-tag [value]="log.workflow" group="workflow"></app-ws-tag>
              <div class="hint">{{ log.operation | wsLabel: 'operation' }}</div>
            </td>
            <td>{{ log.sequence_number }}</td>
            <td>{{ log.scanned_at | date: 'medium' }}</td>
            <td>
              <strong>{{ log.conflict_code | wsError }}</strong>
              <div class="hint">{{ log.conflict_message ?? '' }}</div>
            </td>
            <td>
              <div class="ws-actions" style="margin: 0">
                <button type="button" nz-button nzSize="small" (click)="viewing.set(log)">
                  {{ 'WMSSCAN.UI.conf.payload' | translate }}
                </button>
                @for (action of actions; track action) {
                  <button
                    type="button"
                    nz-button
                    nzSize="small"
                    [nzType]="action === 'retry' ? 'primary' : 'default'"
                    [nzDanger]="action === 'discard'"
                    (click)="decide(log, action)"
                  >
                    <i [class]="icon(action)" aria-hidden="true"></i>
                    {{ action | wsLabel: 'action' }}
                  </button>
                }
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (store.conflicts().length === 0 && !store.loading()) {
      <p class="hint">{{ 'WMSSCAN.UI.conf.empty' | translate }}</p>
    }

    <h3 style="margin-top: 32px">{{ 'WMSSCAN.UI.conf.log' | translate }}</h3>
    <nz-table
      #logTable
      nzSize="small"
      [nzData]="store.syncLogs()"
      [nzFrontPagination]="false"
      [nzTotal]="store.syncLogsMeta().total"
      [nzPageIndex]="store.syncLogsMeta().current_page"
      [nzPageSize]="store.syncLogsMeta().per_page"
      (nzPageIndexChange)="store.loadSyncLogs($event)"
    >
      <thead>
        <tr>
          <th>{{ 'WMSSCAN.UI.conf.device' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.workflow' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.conf.sequence' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.act.time' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.status' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.conf.processed' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.conf.resolution' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (log of logTable.data; track log.id) {
          <tr>
            <td class="mono">{{ log.device_uid }}</td>
            <td><app-ws-tag [value]="log.workflow" group="workflow"></app-ws-tag></td>
            <td>{{ log.sequence_number }}</td>
            <td>{{ log.scanned_at | date: 'medium' }}</td>
            <td>
              <app-ws-tag
                [value]="log.status"
                group="sync"
                [color]="statusColor(log.status)"
              ></app-ws-tag>
              @if (log.conflict_code) {
                <div class="hint">{{ log.conflict_code | wsError }}</div>
              }
            </td>
            <td>{{ log.processed_at ? (log.processed_at | date: 'medium') : '' }}</td>
            <td>
              @if (log.resolution) {
                {{ log.resolution | wsLabel: 'action' }}
                @if (log.auto_resolution_policy) {
                  <div class="hint">{{ log.auto_resolution_policy | wsLabel: 'policy' }}</div>
                }
                <div class="hint">{{ log.resolution_note ?? '' }}</div>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (store.syncLogs().length === 0) {
      <p class="hint">{{ 'WMSSCAN.UI.conf.logEmpty' | translate }}</p>
    }

    <nz-modal
      [nzVisible]="viewing() !== null"
      [nzTitle]="'WMSSCAN.UI.conf.payload' | translate"
      [nzWidth]="720"
      [nzFooter]="null"
      (nzOnCancel)="viewing.set(null)"
    >
      <ng-container *nzModalContent>
        @if (viewing(); as log) {
          <p>
            <strong>{{ log.conflict_code | wsError }}</strong> — {{ log.conflict_message ?? '' }}
          </p>
          <h4>{{ 'WMSSCAN.UI.conf.payload' | translate }}</h4>
          <pre class="ws-json mono" tabindex="0">{{ pretty(log.payload) }}</pre>
          @if (log.result) {
            <h4>{{ 'WMSSCAN.UI.conf.result' | translate }}</h4>
            <pre class="ws-json mono" tabindex="0">{{ pretty(log.result) }}</pre>
          }
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="decision() !== null"
      [nzTitle]="decisionTitle()"
      [nzOkText]="'WMSSCAN.UI.common.confirm' | translate"
      [nzCancelText]="'WMSSCAN.UI.common.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="decision.set(null)"
      (nzOnOk)="confirm()"
    >
      <ng-container *nzModalContent>
        <p>{{ 'WMSSCAN.UI.conf.hint_' + (decision()?.action ?? 'retry') | translate }}</p>
        <div class="field">
          <label for="ws-conf-note">{{ 'WMSSCAN.UI.conf.note' | translate }}</label>
          <textarea
            id="ws-conf-note"
            nz-input
            rows="3"
            maxlength="1000"
            [(ngModel)]="note"
          ></textarea>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class WsConsoleConflictsComponent implements OnInit {
  protected readonly store = inject(WsConsoleStore);

  protected readonly actions = WS_CONFLICT_ACTIONS;
  protected readonly policies = WS_CONFLICT_POLICIES;
  protected readonly pretty = prettyJson;

  protected readonly policy = signal<WsConflictPolicy>('manual');
  protected readonly viewing = signal<WsSyncLog | null>(null);
  protected readonly decision = signal<Decision | null>(null);
  protected readonly note = signal('');

  protected readonly decisionTitle = computed(() => {
    const current = this.decision();
    return current === null ? '' : `${current.log.device_uid} #${current.log.sequence_number}`;
  });

  ngOnInit(): void {
    void this.reload();
    void this.store.loadSyncSettings().then(() => this.syncPolicy());
  }

  protected reload(): Promise<unknown> {
    return Promise.all([this.store.loadConflicts(), this.store.loadSyncLogs()]);
  }

  protected async savePolicy(): Promise<void> {
    if (await this.store.saveSyncPolicy(this.policy())) {
      this.syncPolicy();
    }
  }

  /** The choice shows the policy the server holds. */
  private syncPolicy(): void {
    this.policy.set(this.store.syncSettings()?.conflict_policy ?? 'manual');
  }

  protected icon(action: WsConflictAction): string {
    return ACTION_ICON[action];
  }

  protected statusColor(status: string): string {
    return status === 'conflict'
      ? 'red'
      : status === 'processed' || status === 'resolved'
        ? 'green'
        : 'default';
  }

  protected decide(log: WsSyncLog, action: WsConflictAction): void {
    this.note.set('');
    this.decision.set({ log, action });
  }

  protected async confirm(): Promise<void> {
    const current = this.decision();
    if (current === null) {
      return;
    }
    const done = await this.store.resolveConflict(current.log.id, {
      action: current.action,
      note: this.note().trim() || null,
    });
    if (done) {
      this.decision.set(null);
    }
  }
}
