import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PlgInstalledPlugin } from '@core';
import { TranslatePipe } from '@shared';
import { PluginExecutionLogStore } from './plugins.stores';
import { circuitHelpKey, circuitKey, firstLine, healthColor } from './plugins.util';

type LogFilter = 'all' | 'success' | 'failure';

/**
 * Health of an installed plugin: the circuit breaker badge (CLOSED healthy, HALF_OPEN recovering, OPEN tripped), the failures in a row, the enable switch, the
 * reset of a tripped circuit and the paginated execution audit with the duration and the expandable error trace of every failed run. The host performs the
 * actions (it owns the installed plugins store); this component only reports them.
 */
@Component({
  selector: 'app-plugin-health-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzRadioModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [PluginExecutionLogStore],
  template: `
    <section class="monitor" data-test="health-monitor">
      <div class="status">
        <nz-tag
          data-test="state-tag"
          [attr.data-health]="plugin().health"
          [nzColor]="color(plugin().health)"
        >
          {{ stateKey() | translate }}
        </nz-tag>
        <p class="help" data-test="state-help">{{ helpKey() | translate }}</p>

        <nz-statistic
          data-test="failures"
          [nzTitle]="'PLUGINS.HEALTH.failures' | translate"
          [nzValue]="plugin().consecutive_failures"
        />

        @if (plugin().circuit_opened_at; as openedAt) {
          <p data-test="opened-at">
            {{ 'PLUGINS.HEALTH.opened_at' | translate }}: {{ openedAt | date: 'medium' }}
          </p>
        }

        <label class="toggle">
          <nz-switch
            data-test="enabled-switch"
            [ngModel]="plugin().is_enabled"
            (ngModelChange)="enabledChange.emit($event)"
          />
          {{
            (plugin().is_enabled ? 'PLUGINS.HEALTH.enabled' : 'PLUGINS.HEALTH.disabled') | translate
          }}
        </label>

        <button
          nz-button
          nzDanger
          type="button"
          data-test="reset"
          [disabled]="!canReset()"
          (click)="resetRequested.emit()"
        >
          {{ 'PLUGINS.HEALTH.reset' | translate }}
        </button>
      </div>

      <h3>{{ 'PLUGINS.HEALTH.title' | translate }}</h3>
      <nz-radio-group
        class="filter"
        data-test="filter"
        nzButtonStyle="solid"
        [ngModel]="filter()"
        (ngModelChange)="setFilter($event)"
      >
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="all">{{ 'PLUGINS.HEALTH.filter_all' | translate }}</label>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="success">{{ 'PLUGINS.HEALTH.success' | translate }}</label>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="failure">{{ 'PLUGINS.HEALTH.failure' | translate }}</label>
      </nz-radio-group>

      <nz-table
        #logs
        nzSize="small"
        data-test="log-table"
        [nzData]="log.items()"
        [nzFrontPagination]="false"
        [nzTotal]="log.meta()?.total ?? 0"
        [nzPageIndex]="log.page()"
        [nzPageSize]="10"
        [nzLoading]="log.loading()"
        [nzNoResult]="'PLUGINS.HEALTH.empty' | translate"
        (nzPageIndexChange)="log.setPage($event)"
      >
        <thead>
          <tr>
            <th nzWidth="40px"></th>
            <th>{{ 'PLUGINS.HEALTH.log_time' | translate }}</th>
            <th>{{ 'PLUGINS.HEALTH.log_hook' | translate }}</th>
            <th>{{ 'PLUGINS.HEALTH.log_point' | translate }}</th>
            <th>{{ 'PLUGINS.HEALTH.log_duration' | translate }}</th>
            <th>{{ 'PLUGINS.HEALTH.log_result' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of logs.data; track row.id) {
            <tr [attr.data-test]="'log-' + row.id">
              <td
                [nzShowExpand]="!!row.error_log"
                [nzExpand]="isExpanded(row.id)"
                (nzExpandChange)="toggle(row.id, $event)"
              ></td>
              <td>{{ row.executed_at | date: 'short' }}</td>
              <td>
                <code>{{ row.hook_event_name }}</code>
              </td>
              <td>{{ row.extension_point ?? '' }}</td>
              <td>{{ 'PLUGINS.HEALTH.ms' | translate: { value: row.duration_ms } }}</td>
              <td>
                <nz-tag [nzColor]="row.success ? 'green' : 'red'" data-test="result-tag">
                  {{
                    (row.success ? 'PLUGINS.HEALTH.success' : 'PLUGINS.HEALTH.failure') | translate
                  }}
                </nz-tag>
                @if (!row.success) {
                  <span class="summary">{{ summary(row.error_log) }}</span>
                }
              </td>
            </tr>
            @if (row.error_log) {
              <tr [nzExpand]="isExpanded(row.id)" [attr.data-test]="'trace-' + row.id">
                <td colspan="6">
                  <strong>{{ 'PLUGINS.HEALTH.error_details' | translate }}</strong>
                  <pre class="trace">{{ row.error_log }}</pre>
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </section>
  `,
  styles: `
    .status {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }

    .help {
      flex-basis: 100%;
      margin: 0;
      color: var(--ff-color-text-muted, #6b7280);
    }

    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .filter {
      margin-bottom: 12px;
    }

    .summary {
      margin-left: 8px;
      color: var(--ff-color-text-muted, #6b7280);
    }

    .trace {
      margin: 8px 0 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: 12px;
    }
  `,
})
export class PluginHealthMonitorComponent {
  readonly plugin = input.required<PlgInstalledPlugin>();

  /** The administrator asks to close a tripped circuit breaker. */
  readonly resetRequested = output<void>();
  /** The administrator switches the plugin on or off. */
  readonly enabledChange = output<boolean>();

  protected readonly log = inject(PluginExecutionLogStore);
  protected readonly filter = signal<LogFilter>('all');
  protected readonly color = healthColor;
  protected readonly summary = firstLine;
  private readonly expanded = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect(() => {
      const pluginId = this.plugin().plugin_id;
      untracked(() => {
        this.filter.set('all');
        this.expanded.set(new Set());
        void this.log.open(pluginId);
      });
    });
  }

  protected stateKey(): string {
    return circuitKey(this.plugin().circuit_breaker_state);
  }

  protected helpKey(): string {
    return circuitHelpKey(this.plugin().circuit_breaker_state);
  }

  protected canReset(): boolean {
    return (
      this.plugin().circuit_breaker_state !== 'CLOSED' || this.plugin().consecutive_failures > 0
    );
  }

  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  protected toggle(id: string, open: boolean): void {
    this.expanded.update((ids) => {
      const next = new Set(ids);
      if (open) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  }

  protected setFilter(filter: LogFilter): void {
    this.filter.set(filter);
    void this.log.setSuccess(filter === 'all' ? null : filter === 'success');
  }
}
