import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SfpExportKind, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { AssessmentCardComponent } from './assessment-card.component';
import { FinancialPlanningStore } from './financial-planning.store';
import { assessmentsOfGroup, kpiNumber, KPI_STRIP, saveBlob, statusColor } from './financial-planning.util';
import { SfpNumberPipe } from './sfp-number.pipe';

/**
 * Governance and covenant early warning panel: the key indicators, the traffic lights of the bank covenants, the statutory card of the
 * jurisdiction (Art. 2086 c.c. / CCII or Art. 716a and 725 CO), the solver badge, the exports and the legal disclaimer.
 */
@Component({
  selector: 'app-sfp-governance-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AssessmentCardComponent,
    SfpNumberPipe,
    TranslatePipe,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzSkeletonModule,
    NzTagModule,
  ],
  template: `
    <section data-testid="sfp-governance-panel">
      @if (store.simulation(); as simulation) {
        <div class="toolbar">
          <span class="overall">
            {{ 'sfp.msg.overall' | translate }}:
            <nz-tag [nzColor]="color(simulation.overall)" data-testid="sfp-overall">{{ 'sfp.msg.status.' + simulation.overall | translate }}</nz-tag>
          </span>
          <span class="solver" data-testid="sfp-solver" [attr.title]="'sfp.kpi.solver' | translate">
            <nz-badge [nzStatus]="simulation.solver.all_balanced ? 'success' : 'error'" [nzText]="solverText()"></nz-badge>
          </span>
          <span class="spacer"></span>
          <button nz-button type="button" data-testid="sfp-export-pdf" [nzLoading]="store.exporting()" (click)="download('pdf')">
            {{ 'sfp.action.export_pdf' | translate }}
          </button>
          <button nz-button type="button" data-testid="sfp-export-excel" [nzLoading]="store.exporting()" (click)="download('excel')">
            {{ 'sfp.action.export_excel' | translate }}
          </button>
        </div>

        <h3>{{ 'sfp.kpi.title' | translate }}</h3>
        <div class="kpis" data-testid="sfp-kpi-strip">
          @for (item of kpis(); track item.key) {
            <nz-card nzSize="small" class="kpi">
              <div class="kpi-label">{{ 'sfp.kpi.' + item.key | translate }}</div>
              <div class="kpi-value" [attr.data-testid]="'sfp-kpi-' + item.key">
                @if (item.value === null) {
                  <span>–</span>
                } @else {
                  {{ item.value | sfpNumber: item.digits }}@if (item.suffix) { {{ item.suffix }} }
                }
              </div>
            </nz-card>
          }
        </div>

        <h3>{{ 'sfp.msg.covenants' | translate }}</h3>
        <div class="cards" data-testid="sfp-covenant-cards">
          @for (assessment of covenants(); track assessment.code) {
            <app-sfp-assessment-card [assessment]="assessment" />
          }
        </div>

        <h3>
          {{ 'sfp.msg.governance.' + simulation.governance.code | translate }}
          <nz-tag [nzColor]="color(simulation.governance.status)" data-testid="sfp-governance-status">
            {{ 'sfp.msg.status.' + simulation.governance.status | translate }}
          </nz-tag>
        </h3>
        <div class="cards" data-testid="sfp-governance-cards">
          @for (assessment of simulation.governance.checks; track assessment.code) {
            <app-sfp-assessment-card [assessment]="assessment" />
          }
        </div>

        <nz-alert class="disclaimer" nzType="info" nzShowIcon [nzMessage]="'sfp.msg.disclaimer' | translate" data-testid="sfp-disclaimer"></nz-alert>
      } @else {
        <nz-skeleton [nzActive]="true" [nzParagraph]="{ rows: 8 }" />
      }
    </section>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .spacer {
      flex: 1 1 auto;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi-label {
      opacity: 0.7;
      font-size: 12px;
    }
    .kpi-value {
      font-size: 18px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .disclaimer {
      margin-top: 8px;
    }
  `,
})
export class GovernancePanelComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly covenants = computed(() => assessmentsOfGroup(this.store.simulation()?.assessments ?? [], 'covenant'));
  protected readonly kpis = computed(() => {
    const kpis = this.store.simulation()?.kpis ?? {};

    return KPI_STRIP.map((item) => ({ ...item, value: kpiNumber(kpis[item.key]) }));
  });
  protected readonly solverText = computed(() => {
    const solver = this.store.simulation()?.solver;
    if (solver === undefined) {
      return '';
    }
    const balance = this.translate.instant(solver.all_balanced ? 'sfp.scenario.balanced' : 'sfp.scenario.unbalanced');

    return `${balance} (${solver.max_iterations})`;
  });

  protected color(status: 'green' | 'amber' | 'red'): string {
    return statusColor(status);
  }

  protected async download(kind: SfpExportKind): Promise<void> {
    const file = await this.store.exportFile(kind, (key) => this.translate.instant(key));
    if (file === null) {
      this.message.error(this.translate.instant(this.store.error() ?? 'sfp.error.generic'));

      return;
    }
    saveBlob(file.blob, file.fileName);
  }
}
