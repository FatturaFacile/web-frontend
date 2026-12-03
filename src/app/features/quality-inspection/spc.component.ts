import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QiErrorComponent } from './qi-error.component';
import { isoDaysAgo, mergeOptions } from './quality-inspection.util';
import { ReferenceStore } from './reference.store';
import { buildRangeChart, buildXbarChart } from './spc-chart';
import { SpcStore } from './spc.store';

/**
 * The SPC dashboard: the quantitative parameter of a control plan over a period, its X-bar chart with the center line,
 * the control limits (UCL / LCL), the specification limits (USL / LSL) and the nominal, the R chart and the capability
 * cards (Cp, Cpk coloured by 1.00 and 1.33, mean, standard deviation and the share out of specification).
 */
@Component({
  selector: 'app-qi-spc',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    TranslatePipe,
  ],
  providers: [SpcStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_SPC_CHARTS' | translate"
      [subtitle]="'QI.HINT.spc' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field wide" for="qi-spc-parameter">
        <span>{{ 'QI.F.parameter' | translate }}</span>
        <nz-select
          nzId="qi-spc-parameter"
          nzShowSearch
          [nzLoading]="store.loadingParameters()"
          [ngModel]="parameterId()"
          (ngModelChange)="parameterId.set($event); refresh()"
        >
          @for (option of visibleParameters(); track option.id) {
            <nz-option
              [nzValue]="option.id"
              [nzLabel]="option.planCode + ' v' + option.planVersion + ' · ' + option.name"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field wide" for="qi-spc-product">
        <span>{{ 'QI.F.product' | translate }}</span>
        <nz-select
          nzId="qi-spc-product"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          [ngModel]="productId()"
          (ngModelChange)="productId.set($event); refresh()"
          (nzOnSearch)="reference.searchProducts($event)"
        >
          @for (option of productChoices(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="qi-spc-from">
        <span>{{ 'QI.F.from' | translate }}</span>
        <input
          nz-input
          id="qi-spc-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); refresh()"
        />
      </label>
      <label class="field" for="qi-spc-to">
        <span>{{ 'QI.F.to' | translate }}</span>
        <input
          nz-input
          id="qi-spc-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); refresh()"
        />
      </label>
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.chart(); as chart) {
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-label">Cp</div>
            <div class="kpi-value" data-test="cp">
              {{ chart.cp !== null ? (chart.cp | number: '1.2-2') : '–' }}
            </div>
          </div>
          <div class="kpi" [class]="'kpi ' + store.capabilityColor()" data-test="cpk-card">
            <div class="kpi-label">Cpk</div>
            <div class="kpi-value" data-test="cpk">
              {{ chart.cpk !== null ? (chart.cpk | number: '1.2-2') : '–' }}
            </div>
            <div class="kpi-sub">{{ 'QI.HINT.cpk_scale' | translate }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.mean' | translate }}</div>
            <div class="kpi-value" data-test="mean">
              {{ chart.mean !== null ? (chart.mean | number: '1.0-4') : '–' }}
            </div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.std_dev' | translate }}</div>
            <div class="kpi-value" data-test="sigma">
              {{ chart.sigma !== null ? (chart.sigma | number: '1.0-4') : '–' }}
            </div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.out_of_spec_pct' | translate }}</div>
            <div class="kpi-value" data-test="oos">
              {{
                chart.out_of_spec_pct !== null
                  ? (chart.out_of_spec_pct | number: '1.0-2') + ' %'
                  : '–'
              }}
            </div>
            <div class="kpi-sub">
              {{ chart.subgroup_count }} {{ 'QI.F.subgroups' | translate }} ·
              {{ chart.sample_count }}
              {{ 'QI.F.samples' | translate }}
            </div>
          </div>
        </div>

        @if (chart.points.length > 0) {
          @let x = xbar();
          @let r = range();
          <h4 class="section-title">
            {{ 'QI.S.xbar_chart' | translate }} · {{ chart.parameter.name }}
            @if (chart.parameter.unit) {
              <span class="muted">({{ chart.parameter.unit }})</span>
            }
          </h4>
          @if (x) {
            <svg
              class="spc-chart"
              data-test="xbar-chart"
              [attr.viewBox]="'0 0 ' + x.box.width + ' ' + x.box.height"
              role="img"
              [attr.aria-label]="'QI.S.xbar_chart' | translate"
            >
              @for (line of x.lines; track line.key) {
                <line
                  class="line"
                  [class]="'line limit-' + line.key"
                  [attr.x1]="x.box.padLeft"
                  [attr.x2]="x.box.width - x.box.padRight"
                  [attr.y1]="line.y"
                  [attr.y2]="line.y"
                />
                <text
                  class="label"
                  [attr.x]="x.box.width - x.box.padRight + 6"
                  [attr.y]="line.y + 4"
                >
                  {{ 'QI.F.' + line.key | translate }} {{ line.value | number: '1.0-4' }}
                </text>
              }
              <polyline class="series" [attr.points]="x.polyline" />
              @for (dot of x.dots; track dot.point.key) {
                <circle
                  class="point"
                  [class.outlier]="dot.outlier"
                  [attr.cx]="dot.x"
                  [attr.cy]="dot.y"
                  [attr.r]="dot.outlier ? 6 : 4"
                  [attr.data-outlier]="dot.outlier"
                >
                  <title>{{ dot.point.number }} · {{ dot.point.mean | number: '1.0-4' }}</title>
                </circle>
              }
            </svg>
          }
          <div class="legend">
            <span
              ><i class="swatch" style="border-color: #cf1322"></i>{{ 'QI.F.ucl' | translate }} /
              {{ 'QI.F.lcl' | translate }}</span
            >
            <span
              ><i class="swatch" style="border-color: #389e0d"></i>{{ 'QI.F.cl' | translate }}</span
            >
            <span
              ><i class="swatch" style="border-color: #d46b08"></i>{{ 'QI.F.usl' | translate }} /
              {{ 'QI.F.lsl' | translate }}</span
            >
            <span
              ><i class="swatch" style="border-color: #1677ff"></i
              >{{ 'QI.F.nominal' | translate }}</span
            >
          </div>

          <h4 class="section-title">{{ 'QI.S.range_chart' | translate }}</h4>
          @if (r) {
            <svg
              class="spc-chart"
              data-test="range-chart"
              [attr.viewBox]="'0 0 ' + r.box.width + ' ' + r.box.height"
              role="img"
              [attr.aria-label]="'QI.S.range_chart' | translate"
            >
              @for (line of r.lines; track line.key) {
                <line
                  class="line"
                  [class]="'line limit-' + line.key"
                  [attr.x1]="r.box.padLeft"
                  [attr.x2]="r.box.width - r.box.padRight"
                  [attr.y1]="line.y"
                  [attr.y2]="line.y"
                />
                <text
                  class="label"
                  [attr.x]="r.box.width - r.box.padRight + 6"
                  [attr.y]="line.y + 4"
                >
                  {{ 'QI.F.' + line.key | translate }} {{ line.value | number: '1.0-4' }}
                </text>
              }
              <polyline class="series" [attr.points]="r.polyline" />
              @for (dot of r.dots; track dot.point.key) {
                <circle
                  class="point"
                  [class.outlier]="dot.outlier"
                  [attr.cx]="dot.x"
                  [attr.cy]="dot.y"
                  r="4"
                >
                  <title>{{ dot.point.number }} · {{ dot.point.range | number: '1.0-4' }}</title>
                </circle>
              }
            </svg>
          }

          <h4 class="section-title">{{ 'QI.S.subgroups' | translate }}</h4>
          <nz-table nzSize="small" [nzData]="chart.points" [nzPageSize]="15">
            <thead>
              <tr>
                <th scope="col">{{ 'QI.F.number' | translate }}</th>
                <th scope="col">{{ 'QI.F.lot' | translate }}</th>
                <th scope="col">{{ 'QI.F.inspected_at' | translate }}</th>
                <th scope="col" class="num">n</th>
                <th scope="col" class="num">{{ 'QI.KPI.mean' | translate }}</th>
                <th scope="col" class="num">{{ 'QI.F.range' | translate }}</th>
                <th scope="col">{{ 'QI.F.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (point of chart.points; track point.key) {
                <tr [attr.data-test]="'point-' + point.key">
                  <th scope="row">{{ point.number }}</th>
                  <td>{{ point.lot_code }}</td>
                  <td>{{ point.inspected_at | date: 'short' }}</td>
                  <td class="num">{{ point.n }}</td>
                  <td class="num">{{ point.mean | number: '1.0-4' }}</td>
                  <td class="num">{{ point.range | number: '1.0-4' }}</td>
                  <td>
                    @if (point.out_of_control) {
                      <nz-tag nzColor="red">{{ 'QI.F.out_of_control' | translate }}</nz-tag>
                    }
                    @if (point.out_of_spec) {
                      <nz-tag nzColor="orange">{{ 'QI.F.out_of_spec' | translate }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <nz-empty [nzNotFoundContent]="'QI.M.no_spc_data' | translate"></nz-empty>
        }
      } @else if (!store.loading()) {
        <nz-empty [nzNotFoundContent]="'QI.M.pick_parameter' | translate"></nz-empty>
      }
    </nz-spin>
  `,
})
export class SpcComponent implements OnInit {
  protected readonly store = inject(SpcStore);
  protected readonly reference = inject(ReferenceStore);

  protected readonly parameterId = signal<string | null>(null);
  protected readonly productId = signal<string | null>(null);
  protected readonly from = signal(isoDaysAgo(90));
  protected readonly to = signal('');

  /** The parameters of the plans of the chosen product (and of the plans that cover every product). */
  protected readonly visibleParameters = computed(() => {
    const product = this.productId();

    return this.store
      .parameters()
      .filter(
        (option) => product === null || option.productId === null || option.productId === product,
      );
  });
  protected readonly productChoices = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [this.productId()]),
  );
  protected readonly xbar = computed(() => {
    const chart = this.store.chart();

    return chart && chart.points.length > 0 ? buildXbarChart(chart) : null;
  });
  protected readonly range = computed(() => {
    const chart = this.store.chart();

    return chart && chart.points.length > 0 ? buildRangeChart(chart) : null;
  });

  ngOnInit(): void {
    void this.reference.searchProducts('');
    void this.store.loadParameters().then(() => {
      const first = this.store.parameters()[0];
      if (first !== undefined && this.parameterId() === null) {
        this.parameterId.set(first.id);
        this.refresh();
      }
    });
  }

  protected refresh(): void {
    const parameter = this.parameterId();
    if (parameter === null) {
      this.store.clearChart();

      return;
    }
    const product = this.productId();
    const from = this.from();
    const to = this.to();
    void this.store.loadChart({
      parameter_id: parameter,
      limit: 200,
      ...(product ? { product_id: product } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  }
}
