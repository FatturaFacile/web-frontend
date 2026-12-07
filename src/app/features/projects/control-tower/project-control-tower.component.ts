import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProjectControlTowerRepository } from '../../../data-access/projects/project-control-tower.repository';
import { TranslatePipe } from '@shared';
import {
  EarnedValueSCurvePoint,
  ProjectControlTowerData,
  ProjectWbsControlRow,
  WipValuationResult,
} from '../../../domain/projects/project-control-tower.model';

@Component({
  selector: 'app-project-control-tower',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="control-tower-container">
      <h2>{{ 'PROJECTS.MOD187.CONTROL_TOWER_TITLE' | translate }}</h2>

      @if (tower()?.kpis?.cfo_red_alert) {
        <nz-alert
          nzType="error"
          nzShowIcon
          [nzMessage]="'PROJECTS.MOD187.CFO_RED_ALERT' | translate"
          class="mb-4"
        />
      }

      @if (tower(); as data) {
        <div class="kpi-grid">
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_CONTRACTED_REVENUE' | translate"
              [nzValue]="(data.kpis.contracted_revenue | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_REVISED_BUDGET' | translate"
              [nzValue]="(data.kpis.total_revised_budget | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_COMMITTED' | translate"
              [nzValue]="(data.kpis.total_committed | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_ACCRUED' | translate"
              [nzValue]="(data.kpis.total_accrued | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_ACTUAL' | translate"
              [nzValue]="(data.kpis.total_actual | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_EAC' | translate"
              [nzValue]="(data.kpis.total_eac | number: '1.2-2') ?? ''"
            />
          </nz-card>
          <nz-card>
            <nz-statistic
              [nzTitle]="'PROJECTS.MOD187.KPI_EXPECTED_MARGIN' | translate"
              [nzValue]="(data.kpis.expected_margin_pct | number: '1.2-2') ?? ''"
              nzSuffix="%"
            />
          </nz-card>
        </div>

        <nz-table #wbsTable [nzData]="data.wbs_rows" [nzFrontPagination]="false" class="mt-4">
          <thead>
            <tr>
              <th>WBS</th>
              <th>{{ 'PROJECTS.MOD187.WBS_BASELINE' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.WBS_VARIATIONS' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.WBS_REVISED' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.KPI_COMMITTED' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.KPI_ACCRUED' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.KPI_ACTUAL' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.WBS_EXPOSURE' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.WBS_ETC' | translate }}</th>
              <th>{{ 'PROJECTS.MOD187.WBS_EAC' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of wbsTable.data; track row.id) {
              <tr>
                <td>{{ row.cost_category }}</td>
                <td>{{ row.baseline_cost | number: '1.2-2' }}</td>
                <td>{{ row.approved_variations | number: '1.2-2' }}</td>
                <td>{{ row.revised_budget | number: '1.2-2' }}</td>
                <td>{{ row.committed_uninvoiced | number: '1.2-2' }}</td>
                <td>{{ row.received_accrued | number: '1.2-2' }}</td>
                <td>{{ row.actual_invoiced_labor | number: '1.2-2' }}</td>
                <td>{{ row.total_exposure | number: '1.2-2' }}</td>
                <td>
                  <nz-input-number
                    [ngModel]="row.etc"
                    [nzMin]="0"
                    (ngModelChange)="onEtcChange(row, $event)"
                  />
                </td>
                <td>{{ row.eac | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (data.pending_derogations.length > 0) {
          <nz-card [nzTitle]="'PROJECTS.MOD187.PO_BLOCKED_OVERRUN' | translate" class="mt-4">
            @for (d of data.pending_derogations; track d.id) {
              <div class="derogation-row">
                <nz-tag nzColor="red">{{ d.cost_category }}</nz-tag>
                <span>{{ d.overrun_amount | number: '1.2-2' }}</span>
                <button nz-button nzType="primary" (click)="approveDerogation(d.id)">
                  {{ 'PROJECTS.MOD187.APPROVE_DEROGATION' | translate }}
                </button>
                <button nz-button nzType="default" (click)="convertToChangeOrder(d.id)">
                  {{ 'PROJECTS.MOD187.CONVERT_CHANGE_ORDER' | translate }}
                </button>
              </div>
            }
          </nz-card>
        }

        <nz-card [nzTitle]="'PROJECTS.MOD187.WIP_WIZARD_TITLE' | translate" class="mt-4">
          <button nz-button nzType="primary" (click)="runWip('CH')">
            {{ 'PROJECTS.MOD187.RUN_WIP_VALUATION' | translate }} (CH FER 22)
          </button>
          <button nz-button nzType="default" (click)="runWip('IT')" class="ml-2">
            {{ 'PROJECTS.MOD187.RUN_WIP_VALUATION' | translate }} (IT OIC 23)
          </button>
          @if (lastWip(); as wip) {
            <div class="mt-2">
              <nz-tag nzColor="blue">{{ wip.standard_applied }}</nz-tag>
              <span>POC: {{ wip.poc_pct | number: '1.2-2' }}%</span>
            </div>
          }
        </nz-card>
      }
    </div>
  `,
  styles: [
    `
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
      }
      .derogation-row {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 8px;
      }
    `,
  ],
})
export class ProjectControlTowerComponent implements OnInit {
  private readonly repo = inject(ProjectControlTowerRepository);

  readonly projectId = input.required<string>();
  readonly tower = signal<ProjectControlTowerData | null>(null);
  readonly sCurve = signal<EarnedValueSCurvePoint[]>([]);
  readonly lastWip = signal<WipValuationResult | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.projectId();
    this.repo.getControlTower(id).subscribe((data) => {
      this.tower.set(data);
      this.lastWip.set(data.latest_valuation);
    });
    this.repo.getSCurve(id).subscribe((points) => this.sCurve.set(points));
  }

  onEtcChange(row: ProjectWbsControlRow, value: number | null): void {
    this.repo.updateWbsEtc(this.projectId(), row.id, value).subscribe(() => this.load());
  }

  approveDerogation(derogationId: string): void {
    this.repo.approveDerogation(this.projectId(), derogationId).subscribe(() => this.load());
  }

  convertToChangeOrder(derogationId: string): void {
    this.repo.convertDerogationToChangeOrder(this.projectId(), derogationId).subscribe(() => this.load());
  }

  runWip(countryCode: 'CH' | 'IT'): void {
    const kpis = this.tower()?.kpis;
    this.repo
      .runWipValuation(this.projectId(), {
        country_code: countryCode,
        as_of_date: new Date().toISOString().slice(0, 10),
        pv_bcws: kpis?.total_revised_budget ?? 0,
        ev_bcwp: kpis?.total_actual ?? 0,
        billed_to_date: 0,
        is_ultra_annual: true,
      })
      .subscribe((res) => {
        this.lastWip.set(res);
        this.load();
      });
  }
}
