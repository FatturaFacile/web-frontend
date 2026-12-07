import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { TranslatePipe } from '@shared';
import { PosSyncService } from './pos-sync.service';
import { isKnownConflictCode } from './pos-util';

/** Persistent connection indicator of the POS header: state, pending count, issue list and "sync now". */
@Component({
  selector: 'app-pos-sync-indicator',
  imports: [DatePipe, NzBadgeModule, NzButtonModule, NzPopoverModule, TranslatePipe],
  template: `
    <button
      nz-button
      nz-popover
      type="button"
      class="indicator"
      data-testid="sync-indicator"
      [attr.data-state]="state()"
      [nzPopoverContent]="panel"
      nzPopoverTrigger="click"
      nzPopoverPlacement="bottomRight"
      [attr.aria-label]="'POSTERMINAL.UI.sync.title' | translate"
    >
      <span class="dot" [attr.data-state]="state()" aria-hidden="true"></span>
      <span data-testid="sync-state">{{ 'POSTERMINAL.V.connection.' + state() | translate }}</span>
      @if (pending() > 0) {
        <nz-badge
          [nzCount]="pending()"
          [nzOverflowCount]="99"
          data-testid="sync-pending"
          class="count"
        />
      }
      @if (sync.issues().length > 0) {
        <i
          class="fa-solid fa-triangle-exclamation warn"
          data-testid="sync-warning"
          aria-hidden="true"
        ></i>
      }
    </button>

    <ng-template #panel>
      <div class="panel">
        <div class="head">
          <strong>{{ 'POSTERMINAL.UI.sync.title' | translate }}</strong>
          <button
            nz-button
            nzType="primary"
            nzSize="small"
            type="button"
            data-testid="sync-now"
            [disabled]="sync.syncing()"
            (click)="syncNow()"
          >
            {{ 'POSTERMINAL.UI.sync.syncNow' | translate }}
          </button>
        </div>
        <p class="muted">{{ 'POSTERMINAL.UI.sync.pending' | translate: { count: pending() } }}</p>
        @if (sync.lastSyncedAt(); as at) {
          <p class="muted">
            {{ 'POSTERMINAL.UI.sync.lastSynced' | translate }} {{ at | date: 'short' }}
          </p>
        }

        <strong>{{ 'POSTERMINAL.UI.sync.issues' | translate }}</strong>
        @for (issue of sync.issues(); track issue.id) {
          <div class="issue" data-testid="sync-issue" [attr.data-kind]="issue.kind">
            <div class="issue-body">
              <span class="kind">{{ 'POSTERMINAL.V.issue.' + issue.kind | translate }}</span>
              <span class="ref">{{ issue.reference.slice(0, 8) }}</span>
              @if (issue.message) {
                <span class="msg">{{ issue.message }}</span>
              } @else {
                <span class="msg">{{ fallbackKey(issue.code) | translate }}</span>
              }
            </div>
            <button
              nz-button
              nzType="text"
              nzSize="small"
              type="button"
              [attr.aria-label]="'POSTERMINAL.UI.sync.dismiss' | translate"
              (click)="dismiss(issue.id)"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
        } @empty {
          <p class="muted" data-testid="sync-no-issues">
            {{ 'POSTERMINAL.UI.sync.noIssues' | translate }}
          </p>
        }
      </div>
    </ng-template>
  `,
  styles: `
    .indicator {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--ant-color-success, #52c41a);
    }
    .dot[data-state='offline'] {
      background: var(--ant-color-error, #ff4d4f);
    }
    .dot[data-state='syncing'] {
      background: var(--ant-color-warning, #faad14);
      animation: pulse 1s infinite;
    }
    .warn {
      color: var(--ant-color-warning, #faad14);
    }
    .panel {
      width: 320px;
      max-height: 360px;
      overflow: auto;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .muted {
      margin: 0 0 8px;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .issue {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .issue-body {
      display: flex;
      flex-direction: column;
      font-size: 13px;
    }
    .kind {
      font-weight: 600;
    }
    .ref {
      font-family: monospace;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    @keyframes pulse {
      50% {
        opacity: 0.35;
      }
    }
  `,
})
export class PosSyncIndicatorComponent {
  protected readonly sync = inject(PosSyncService);

  protected readonly state = this.sync.connection;
  protected readonly pending = computed(() => this.sync.pendingCount());

  /** The label of an issue without a server message: the one of its conflict code, else a generic text. */
  protected fallbackKey(code: string | null): string {
    return isKnownConflictCode(code)
      ? `POSTERMINAL.V.conflict.${code}`
      : 'POSTERMINAL.UI.sync.noDetails';
  }

  protected syncNow(): void {
    void this.sync.checkNow();
  }

  protected dismiss(id: string): void {
    void this.sync.dismissIssue(id);
  }
}
