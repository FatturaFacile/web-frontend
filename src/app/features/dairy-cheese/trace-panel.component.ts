import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DAIRY_TRACE_DIRECTIONS, DAIRY_TRACE_SOURCES } from '@core';
import { TranslatePipe } from '@shared';
import { ComplianceStore } from './compliance.store';
import { enumKey, flattenTrace, metaText, traceIcon } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';

/**
 * HACCP recall tracer (Mod 298): searches a casein plaque serial, a vat batch, a delivery or a laboratory result and draws the
 * lineage tree forward (to tanks, batches, wheels and customers) or backward (to every contributing farmer and delivery),
 * and builds the recall report, optionally marking the affected wheels as recalled.
 */
@Component({
  selector: 'app-dairy-trace-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      <label class="field" for="dairy-trace-type">
        <span>{{ 'DAIRY.FIELD.TRACE_SOURCE' | translate }}</span>
        <nz-select
          nzId="dairy-trace-type"
          class="medium"
          [ngModel]="store.traceType()"
          (ngModelChange)="store.setTraceInput({ traceType: $event })"
        >
          @for (type of sources; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="enumKey('trace_source', type) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dairy-trace-direction">
        <span>{{ 'DAIRY.FIELD.DIRECTION' | translate }}</span>
        <nz-select
          nzId="dairy-trace-direction"
          class="medium"
          [ngModel]="store.traceDirection()"
          (ngModelChange)="store.setTraceInput({ traceDirection: $event })"
        >
          @for (direction of directions; track direction) {
            <nz-option
              [nzValue]="direction"
              [nzLabel]="enumKey('trace_direction', direction) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="dairy-trace-query">
        <span>{{ queryLabelKey() | translate }}</span>
        <input
          nz-input
          id="dairy-trace-query"
          [ngModel]="store.traceQuery()"
          (ngModelChange)="store.setTraceInput({ traceQuery: $event })"
          (keyup.enter)="run()"
        />
      </label>
      <button
        nz-button
        nzType="primary"
        [disabled]="store.traceQuery().trim() === '' || store.loading()"
        [nzLoading]="store.loading()"
        (click)="run()"
      >
        {{ 'DAIRY.TRACE.SEARCH' | translate }}
      </button>
    </div>

    @if (store.trace(); as result) {
      <div class="summary">
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.farmers"
            [nzTitle]="'DAIRY.TRACE.FARMERS' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.deliveries"
            [nzTitle]="'DAIRY.TRACE.DELIVERIES' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.tanks"
            [nzTitle]="'DAIRY.TRACE.TANKS' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.batches"
            [nzTitle]="'DAIRY.TRACE.BATCHES' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.wheels"
            [nzTitle]="'DAIRY.TRACE.WHEELS' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + result.summary.customers"
            [nzTitle]="'DAIRY.TRACE.CUSTOMERS' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="(result.summary.wheels_kg | number: '1.0-1') ?? ''"
            nzSuffix="kg"
            [nzTitle]="'DAIRY.TRACE.WHEELS_KG' | translate"
          ></nz-statistic
        ></nz-card>
      </div>

      <nz-card [nzTitle]="'DAIRY.TRACE.LINEAGE' | translate" nzSize="small">
        <ul class="tree">
          @for (entry of lineage(); track entry.node.type + entry.node.id + $index) {
            <li class="node" [style.padding-left.px]="entry.depth * 24">
              <i [class]="icon(entry.node.type)" aria-hidden="true"></i>
              <nz-tag [nzColor]="tagColor(entry.node.type)">{{
                enumKey('trace_node', entry.node.type) | translate
              }}</nz-tag>
              <strong>{{ entry.node.label }}</strong>
              @if (detail(entry.node); as text) {
                <span class="sub">{{ text }}</span>
              }
            </li>
          }
        </ul>
      </nz-card>

      <nz-card class="recall" [nzTitle]="'DAIRY.TRACE.RECALL' | translate" nzSize="small">
        @if (canRecall()) {
          <div class="toolbar">
            <label class="field grow" for="dairy-recall-reason">
              <span>{{ 'DAIRY.FIELD.RECALL_REASON' | translate }}</span>
              <input
                nz-input
                id="dairy-recall-reason"
                [ngModel]="reason()"
                (ngModelChange)="reason.set($event)"
              />
            </label>
            <label
              for="dairy-cb-4"
              nzId="dairy-cb-4"
              nz-checkbox
              [ngModel]="apply()"
              (ngModelChange)="apply.set($event)"
              >{{ 'DAIRY.TRACE.APPLY_RECALL' | translate }}</label
            >
            <button
              nz-button
              nzType="primary"
              [nzDanger]="apply()"
              [disabled]="reason().trim() === '' || store.saving()"
              [nzLoading]="store.saving()"
              nz-popconfirm
              [nzPopconfirmTitle]="'DAIRY.TRACE.CONFIRM_RECALL' | translate"
              [nzCondition]="!apply()"
              (nzOnConfirm)="report()"
            >
              {{ 'DAIRY.TRACE.GENERATE_REPORT' | translate }}
            </button>
          </div>
        } @else {
          <nz-alert
            nzType="info"
            nzShowIcon
            [nzMessage]="'DAIRY.FILING.READ_ONLY' | translate"
          ></nz-alert>
        }

        @if (store.recall(); as recall) {
          <nz-alert
            class="gap"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'DAIRY.TRACE.REPORT_READY' | translate: { id: recall.report_id }"
            [nzDescription]="recall.generated_at"
          ></nz-alert>
          <h4>{{ 'DAIRY.TRACE.AFFECTED_CUSTOMERS' | translate }}</h4>
          <nz-table nzSize="small" [nzData]="recall.customers" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'DAIRY.FIELD.CUSTOMER' | translate }}</th>
                <th>{{ 'DAIRY.TRACE.WHEELS' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (customer of recall.customers; track customer.name) {
                <tr>
                  <td>{{ customer.name }}</td>
                  <td>{{ customer.wheels }}</td>
                  <td>{{ customer.kg | number: '1.0-1' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h4 class="gap">{{ 'DAIRY.TRACE.AFFECTED_WHEELS' | translate }}</h4>
          <nz-table nzSize="small" [nzData]="recall.affected_wheels" [nzPageSize]="10">
            <thead>
              <tr>
                <th>{{ 'DAIRY.FIELD.SERIAL' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.VAT_BATCH' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.POSITION' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.CURRENT_KG' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (wheel of recall.affected_wheels; track wheel.id) {
                <tr>
                  <td>{{ wheel.serial }}</td>
                  <td>{{ wheel.vat_batch_code }}</td>
                  <td>{{ wheel.room ?? '' }} {{ wheel.rack ?? '' }} {{ wheel.shelf ?? '' }}</td>
                  <td>{{ wheel.current_weight_kg | number: '1.0-2' }}</td>
                  <td>{{ enumKey('wheel_status', wheel.status) | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <div class="actions">
            <button nz-button (click)="printReport()">
              {{ 'DAIRY.TRACE.PRINT_REPORT' | translate }}
            </button>
          </div>
        }
      </nz-card>
    } @else if (!store.loading()) {
      <nz-empty [nzNotFoundContent]="'DAIRY.TRACE.EMPTY' | translate"></nz-empty>
    }
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .grow {
      flex: 1;
      min-width: 220px;
    }

    .medium {
      min-width: 160px;
    }

    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }

    .tree {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .node {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-top: 4px;
      padding-bottom: 4px;
      border-bottom: 1px dashed #f0f0f0;
    }

    .sub {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }

    .recall {
      margin-top: 16px;
    }

    .gap {
      margin-top: 12px;
    }

    .actions {
      margin-top: 12px;
    }
  `,
})
export class TracePanelComponent {
  readonly canRecall = input.required<boolean>();

  readonly store = inject(ComplianceStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly sources = DAIRY_TRACE_SOURCES;
  protected readonly directions = DAIRY_TRACE_DIRECTIONS;
  protected readonly reason = signal('');
  protected readonly apply = signal(false);

  protected readonly lineage = computed(() => {
    const result = this.store.trace();
    return result ? flattenTrace(result.root) : [];
  });

  protected readonly queryLabelKey = computed(() =>
    this.store.traceType() === 'wheel' ? 'DAIRY.FIELD.SERIAL_OR_ID' : 'DAIRY.FIELD.RECORD_ID',
  );

  protected enumKey(group: string, value: string): string {
    return enumKey(group, value);
  }

  protected icon(type: Parameters<typeof traceIcon>[0]): string {
    return traceIcon(type);
  }

  protected tagColor(type: string): string {
    switch (type) {
      case 'farmer':
        return 'green';
      case 'customer':
        return 'purple';
      case 'wheel':
        return 'gold';
      case 'batch':
        return 'blue';
      default:
        return 'default';
    }
  }

  protected detail(node: Parameters<typeof metaText>[0]): string {
    return ['kg', 'date', 'code', 'status']
      .map((key) => metaText(node, key))
      .filter((value) => value !== '')
      .join(' · ');
  }

  protected async run(): Promise<void> {
    const outcome = await this.store.runTrace();
    if (!outcome.ok) {
      this.feedback.report(outcome, 'DAIRY.MSG.SAVED');
    }
  }

  protected async report(): Promise<void> {
    const outcome = await this.store.recallReport(this.reason().trim(), this.apply());
    this.feedback.report(outcome, 'DAIRY.TRACE.REPORT_DONE');
  }

  protected printReport(): void {
    window.print();
  }
}
