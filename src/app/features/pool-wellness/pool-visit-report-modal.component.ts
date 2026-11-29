import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import { PoolWellnessApiService } from '@core';
import { TranslatePipe } from '@shared';
import { PoolLsiGaugeComponent } from './pool-lsi-gauge.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessLookupStore, PoolWellnessVisitsStore } from './pool-wellness.stores';
import {
  cleanParams,
  complianceColor,
  complianceIcon,
  failureOf,
  formatReading,
  openBlobInTab,
  PwFeedback,
  readingRows,
  severityColor,
  severityIcon,
} from './pool-wellness.util';

/**
 * Preview of the report a technician hands to the customer after a visit: the readings with their compliance, the saturation
 * index, the corrective actions, the chemicals added, the tasks done and the photos. The printable version opens in a new tab.
 */
@Component({
  selector: 'app-pool-visit-report-modal',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzModalModule,
    NzSpinModule,
    NzTableModule,
    PoolLsiGaugeComponent,
    PoolTagComponent,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-modal
      nzWidth="860px"
      [nzVisible]="open()"
      [nzTitle]="'POOL.UI.report.title' | translate"
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-spin [nzSpinning]="store.reportLoading()">
          @if (feedback(); as f) {
            <nz-alert
              class="feedback"
              data-test="report-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="f.text ?? (f.key | translate: f.params)"
            ></nz-alert>
          }
          @if (store.report(); as report) {
            <div class="report-sheet" data-test="report-sheet">
              <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
                <nz-descriptions-item [nzTitle]="'POOL.UI.report.number' | translate">
                  {{ report.number }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.column.visitType' | translate">
                  {{ 'POOL.V.' + report.visit_type | translate }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.field.installation' | translate">
                  {{ report.installation.name }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.field.customer' | translate">
                  {{ report.customer_name ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'POOL.UI.field.addressLine' | translate"
                  [nzSpan]="2"
                >
                  {{ report.installation.address ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.field.volume' | translate">
                  {{ report.installation.volume_cubic_meters }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.field.standardProfile' | translate">
                  {{ 'POOL.V.' + report.installation.standard_profile | translate }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.column.date' | translate">
                  {{ report.scheduled_date | date: 'mediumDate' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'POOL.UI.visit.completedAt' | translate">
                  {{ report.completed_at ? (report.completed_at | date: 'short') : '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'POOL.UI.column.technician' | translate"
                  [nzSpan]="2"
                >
                  {{ report.technician_name ?? '—' }}
                </nz-descriptions-item>
              </nz-descriptions>

              @if (report.compliance; as compliance) {
                <section>
                  <h4>{{ 'POOL.UI.report.readings' | translate }}</h4>
                  <app-pool-tag
                    data-test="report-compliance"
                    [value]="compliance.status"
                    [color]="color(compliance.status)"
                    [icon]="icon(compliance.status)"
                  ></app-pool-tag>
                  <nz-table
                    #parameters
                    nzSize="small"
                    [nzData]="compliance.parameters"
                    [nzShowPagination]="false"
                  >
                    <thead>
                      <tr>
                        <th>{{ 'POOL.UI.report.parameter' | translate }}</th>
                        <th>{{ 'POOL.UI.report.value' | translate }}</th>
                        <th>{{ 'POOL.UI.report.limits' | translate }}</th>
                        <th>{{ 'POOL.UI.column.status' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (parameter of parameters.data; track parameter.key) {
                        <tr data-test="report-parameter">
                          <td>{{ 'POOL.PARAM.' + parameter.key | translate }}</td>
                          <td>{{ number(parameter.value, parameter.key) }} {{ parameter.unit }}</td>
                          <td>{{ limits(parameter.min, parameter.max, parameter.key) }}</td>
                          <td>
                            <app-pool-tag
                              [value]="parameter.status"
                              [color]="color(parameter.status)"
                              [icon]="icon(parameter.status)"
                            ></app-pool-tag>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </section>
              } @else if (rows().length > 0) {
                <section>
                  <h4>{{ 'POOL.UI.report.readings' | translate }}</h4>
                  <ul class="plain-list">
                    @for (row of rows(); track row.key) {
                      <li>
                        {{ 'POOL.PARAM.' + row.key | translate }}:
                        {{ formatReading(row.value, row.decimals) }} {{ row.unit }}
                      </li>
                    }
                  </ul>
                </section>
              }

              @if (report.lsi) {
                <section>
                  <h4>{{ 'POOL.UI.calculator.lsiTitle' | translate }}</h4>
                  <app-pool-lsi-gauge [lsi]="report.lsi"></app-pool-lsi-gauge>
                </section>
              }

              @if (report.corrective_actions.length > 0) {
                <section>
                  <h4>{{ 'POOL.UI.calculator.actionsTitle' | translate }}</h4>
                  @for (action of report.corrective_actions; track action.code) {
                    <div class="action-item" data-test="report-action">
                      <app-pool-tag
                        [labelKey]="'POOL.UI.severity.' + action.severity"
                        [color]="severityColor(action.severity)"
                        [icon]="severityIcon(action.severity)"
                      ></app-pool-tag>
                      <span>{{
                        'POOL.ACTION.' + action.code | translate: params(action.params)
                      }}</span>
                    </div>
                  }
                </section>
              }

              <section>
                <h4>{{ 'POOL.UI.report.chemicals' | translate }}</h4>
                <ul class="plain-list">
                  @for (chemical of report.chemicals_added; track $index) {
                    <li data-test="report-chemical">
                      {{ chemical.description }} — {{ chemical.quantity }} {{ chemical.unit }}
                    </li>
                  } @empty {
                    <li class="hint">{{ 'POOL.UI.empty.chemicals' | translate }}</li>
                  }
                </ul>
              </section>

              <section>
                <h4>{{ 'POOL.UI.report.tasks' | translate }}</h4>
                <ul class="plain-list">
                  @for (task of report.tasks; track task.code) {
                    <li data-test="report-task">
                      <i
                        [class]="task.done ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"
                        aria-hidden="true"
                      ></i>
                      {{ 'POOL.STEP.' + task.code | translate }}
                      <span class="visually-hidden">{{
                        (task.done ? 'POOL.UI.report.done' : 'POOL.UI.report.notDone') | translate
                      }}</span>
                    </li>
                  }
                </ul>
              </section>

              @if (report.photos.length > 0) {
                <section>
                  <h4>{{ 'POOL.UI.visit.photos' | translate }}</h4>
                  <ul class="plain-list">
                    @for (photo of report.photos; track photo.path) {
                      <li class="mono">
                        {{ 'POOL.V.' + photo.kind | translate }} — {{ photo.path }}
                      </li>
                    }
                  </ul>
                </section>
              }

              @if (report.notes) {
                <section>
                  <h4>{{ 'POOL.UI.visit.notes' | translate }}</h4>
                  <p>{{ report.notes }}</p>
                </section>
              }
            </div>
          }
        </nz-spin>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button
        nz-button
        data-test="print-report"
        [disabled]="visitId() === null || store.report() === null"
        [nzLoading]="printing()"
        (click)="print()"
      >
        <i class="fa-solid fa-print" aria-hidden="true"></i>
        {{ 'POOL.UI.report.print' | translate }}
      </button>
      <button nz-button nzType="primary" (click)="closed.emit()">
        {{ 'POOL.UI.action.close' | translate }}
      </button>
    </ng-template>
  `,
})
export class PoolVisitReportModalComponent {
  protected readonly store = inject(PoolWellnessVisitsStore);
  private readonly lookup = inject(PoolWellnessLookupStore);
  private readonly api = inject(PoolWellnessApiService);

  readonly open = input(false);
  /** The visit whose printable report the footer opens. */
  readonly visitId = input<string | null>(null);
  readonly closed = output<void>();

  protected readonly printing = signal(false);
  protected readonly feedback = signal<PwFeedback | null>(null);
  protected readonly color = complianceColor;
  protected readonly icon = complianceIcon;
  protected readonly severityColor = severityColor;
  protected readonly severityIcon = severityIcon;
  protected readonly formatReading = formatReading;

  protected readonly rows = computed(() =>
    readingRows(this.store.report()?.readings, this.lookup.parameters()),
  );

  protected number(value: number | null, key: string): string {
    const definition = this.lookup.parameters().find((item) => item.key === key);
    return formatReading(value, definition?.decimals ?? 1);
  }

  protected limits(min: number | null, max: number | null, key: string): string {
    if (min === null && max === null) {
      return '—';
    }
    return `${min === null ? '' : this.number(min, key)} – ${max === null ? '' : this.number(max, key)}`;
  }

  protected params(
    params: Record<string, string | number | null>,
  ): Record<string, string | number> {
    return cleanParams(params);
  }

  /** Downloads the printable HTML with the authenticated client and opens it in a new tab. */
  protected async print(): Promise<void> {
    const id = this.visitId();
    if (id === null) {
      return;
    }
    this.printing.set(true);
    this.feedback.set(null);
    try {
      openBlobInTab(await firstValueFrom(this.api.getVisitReportPrint(id)));
    } catch (error) {
      const outcome = failureOf(error);
      this.feedback.set({
        type: 'error',
        key: outcome.code ? `POOL.ERR.${outcome.code}` : 'POOL.UI.error.unknown',
        params: {},
        text: outcome.message,
      });
    } finally {
      this.printing.set(false);
    }
  }
}
