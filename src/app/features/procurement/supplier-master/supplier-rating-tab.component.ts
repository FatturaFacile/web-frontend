import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import {
  PO_STAGES,
  PoOverride,
  PoStage,
  RATING_COMPONENTS,
  RatingComponent,
} from '@domain/procurement/supplier-master.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SupplierDetailStore } from './supplier-detail.store';
import {
  chartPoints,
  eligibilityAlertType,
  eligibilityState,
  issueKey,
  polyline,
  scoreStatus,
  tierColor,
  toIsoDate,
} from './supplier-master.helpers';

const CHART_W = 640;
const CHART_H = 200;
const MIN_REASON = 10;
const GRID = [0, 25, 50, 75, 100];

/**
 * Vendor rating dashboard: score, tier and component breakdown, history, purchase order eligibility per stage and the
 * audited overrides.
 */
@Component({
  selector: 'app-supplier-rating-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    @if (store.forbidden()) {
      <nz-alert nzType="warning" nzShowIcon class="gap" [nzMessage]="'supplier_master.forbidden' | translate" data-testid="rating-forbidden" />
    } @else if (store.error()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.rating.error' | translate"
        [nzDescription]="store.error()"
      />
    }

    @if (rating(); as r) {
      <nz-card class="gap" data-testid="rating-kpis">
        <div class="kpis">
          <nz-statistic
            [nzTitle]="'supplier_master.rating.score' | translate"
            [nzValue]="r.rated ? (r.score ?? 0) : '—'"
            [nzSuffix]="r.rated ? '/ 100' : ''"
          />
          <div>
            <div class="kpi-title">{{ 'supplier_master.rating.tier' | translate }}</div>
            @if (r.tier) {
              <nz-tag [nzColor]="tierColor(r.tier)" class="tier" data-testid="rating-tier">{{
                'supplier_master.tier.' + r.tier | translate
              }}</nz-tag>
            } @else {
              <span class="muted">{{ 'supplier_master.registry.notRated' | translate }}</span>
            }
          </div>
          @for (component of components; track component) {
            <nz-statistic
              [nzTitle]="'supplier_master.component.' + component | translate"
              [nzValue]="r.components[component] ?? '—'"
              [nzSuffix]="r.components[component] === null ? '' : '%'"
            />
          }
        </div>
        <div class="toolbar">
          <button
            nz-button
            type="button"
            (click)="recalculate()"
            [nzLoading]="store.busy()['recalculate'] === true"
            data-testid="recalculate-rating"
          >
            <span nz-icon nzType="sync" aria-hidden="true"></span>
            {{ 'supplier_master.rating.recalculate' | translate }}
          </button>
          @if (r.calculated_at) {
            <span class="muted">{{ 'supplier_master.rating.calculatedAt' | translate }}: {{ r.calculated_at }}</span>
          }
        </div>
        @if (!r.rated) {
          <nz-alert class="gap-top" nzType="info" nzShowIcon [nzMessage]="'supplier_master.rating.notRated' | translate" />
        }
      </nz-card>

      <nz-card [nzTitle]="'supplier_master.rating.breakdown' | translate" class="gap" data-testid="rating-breakdown">
        <nz-table [nzData]="breakdown()" [nzFrontPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'supplier_master.rating.col.component' | translate }}</th>
              <th>{{ 'supplier_master.rating.col.value' | translate }}</th>
              <th>{{ 'supplier_master.rating.col.weight' | translate }}</th>
              <th>{{ 'supplier_master.rating.col.contribution' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of breakdown(); track row.component) {
              <tr>
                <td>
                  {{ 'supplier_master.component.' + row.component | translate }}
                  <div class="muted">{{ 'supplier_master.componentHint.' + row.component | translate }}</div>
                </td>
                <td class="value">
                  @if (row.value !== null) {
                    <nz-progress [nzPercent]="row.value" nzSize="small" [nzStatus]="status(row.value)" />
                  } @else {
                    <span class="muted">{{ 'supplier_master.rating.noData' | translate }}</span>
                  }
                </td>
                <td>{{ row.weight }} %</td>
                <td>{{ row.contribution }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (r.sample) {
          <p class="muted">
            {{
              'supplier_master.rating.sample'
                | translate: { receipts: r.sample.receipt_lines ?? 0, invoices: r.sample.invoice_match_lines ?? 0 }
            }}
          </p>
        }
      </nz-card>
    }

    <nz-card [nzTitle]="'supplier_master.rating.trend' | translate" class="gap" data-testid="rating-trend">
      @if (points().length === 0) {
        <nz-empty [nzNotFoundContent]="'supplier_master.rating.noHistory' | translate" />
      } @else {
        <svg
          [attr.viewBox]="'0 0 ' + chartWidth + ' ' + chartHeight"
          class="chart"
          role="img"
          [attr.aria-label]="'supplier_master.rating.trend' | translate"
        >
          @for (line of gridLines(); track line.value) {
            <line [attr.x1]="12" [attr.x2]="chartWidth - 12" [attr.y1]="line.y" [attr.y2]="line.y" class="grid-line" />
            <text [attr.x]="14" [attr.y]="line.y - 2" class="axis">{{ line.value }}</text>
          }
          <polyline [attr.points]="line()" class="series" fill="none" />
          @for (point of points(); track point.snapshot.id) {
            <circle [attr.cx]="point.x" [attr.cy]="point.y" r="4" class="dot">
              <title>{{ point.snapshot.calculated_at }} — {{ point.snapshot.score }} ({{ point.snapshot.tier }})</title>
            </circle>
          }
        </svg>
        <ul class="history" data-testid="rating-history">
          @for (snapshot of recent(); track snapshot.id) {
            <li>
              <nz-tag [nzColor]="tierColor(snapshot.tier)">{{ snapshot.tier }}</nz-tag>
              <strong>{{ snapshot.score }}</strong>
              <span class="muted">
                {{ snapshot.calculated_at }} · {{ 'supplier_master.trigger.' + snapshot.trigger | translate }}
              </span>
            </li>
          }
        </ul>
      }
    </nz-card>

    <nz-card [nzTitle]="'supplier_master.eligibility.title' | translate" class="gap" data-testid="eligibility-panel">
      @if (store.eligibility(); as eligibility) {
        <div class="stages">
          @for (stage of stages; track stage) {
            @let evaluation = eligibility[stage];
            @let state = stateOf(stage);
            <div class="stage" [attr.data-testid]="'stage-' + stage">
              <div class="stage-head">
                <strong>{{ 'supplier_master.stage.' + stage | translate }}</strong>
                <nz-tag>{{ 'supplier_master.blockMode.' + evaluation.mode | translate }}</nz-tag>
              </div>
              <nz-alert
                [nzType]="alertType(state)"
                nzShowIcon
                [nzMessage]="'supplier_master.eligibility.state.' + state | translate"
                [nzDescription]="stageIssues"
              />
              <ng-template #stageIssues>
                @if (evaluation.issues.length > 0) {
                  <ul class="issues">
                    @for (issue of evaluation.issues; track $index) {
                      <li>
                        {{ issueKey(issue.code) | translate }}
                        @if (issue.document_type) {
                          — {{ 'supplier_master.docType.' + issue.document_type | translate }}
                        }
                      </li>
                    }
                  </ul>
                }
                @if (evaluation.override; as override) {
                  <div>
                    {{ 'supplier_master.eligibility.overrideBy' | translate }}: {{ override.reason }}
                    @if (override.valid_until) {
                      ({{ override.valid_until }})
                    }
                  </div>
                }
              </ng-template>
            </div>
          }
        </div>
      }
    </nz-card>

    <nz-card [nzTitle]="'supplier_master.override.title' | translate" data-testid="override-panel">
      <p class="muted">{{ 'supplier_master.override.hint' | translate }}</p>
      <div class="override-form">
        <nz-checkbox-group
          [ngModel]="selectedStages()"
          (ngModelChange)="selectedStages.set($event)"
          [nzOptions]="stageOptions()"
          data-testid="override-stages"
        />
        <textarea
          nz-input
          rows="3"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
          [placeholder]="'supplier_master.override.reasonPlaceholder' | translate"
          [attr.aria-label]="'supplier_master.override.reason' | translate"
          data-testid="override-reason"
        ></textarea>
        @if (reasonTooShort()) {
          <div class="bad">{{ 'supplier_master.override.reasonTooShort' | translate: { min: minReason } }}</div>
        }
        <nz-date-picker
          [ngModel]="validUntil()"
          (ngModelChange)="validUntil.set($event)"
          [nzDisabledDate]="beforeToday"
          [nzPlaceHolder]="'supplier_master.override.validUntil' | translate"
          nzAllowClear
        />
        <button
          nz-button
          nzType="primary"
          type="button"
          (click)="grant()"
          [disabled]="!canGrant()"
          [nzLoading]="store.busy()['override'] === true"
          data-testid="grant-override"
        >
          {{ 'supplier_master.override.grant' | translate }}
        </button>
      </div>

      <nz-table [nzData]="store.overrides()" [nzFrontPagination]="false" [nzNoResult]="noOverrides" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'supplier_master.override.col.actions' | translate }}</th>
            <th>{{ 'supplier_master.override.reason' | translate }}</th>
            <th>{{ 'supplier_master.override.validUntil' | translate }}</th>
            <th>{{ 'supplier_master.override.col.grantedBy' | translate }}</th>
            <th>{{ 'supplier_master.override.col.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (override of store.overrides(); track override.id) {
            <tr>
              <td>
                @for (action of override.actions; track action) {
                  <nz-tag>{{ 'supplier_master.stage.' + action | translate }}</nz-tag>
                }
              </td>
              <td>{{ override.reason }}</td>
              <td>{{ override.valid_until ?? '—' }}</td>
              <td>
                {{ override.granted_by ?? '—' }}
                <div class="muted">{{ override.granted_at }}</div>
              </td>
              <td>
                <nz-tag [nzColor]="override.active ? 'success' : 'default'">{{
                  (override.revoked_at ? 'supplier_master.override.revoked' : override.active ? 'supplier_master.override.active' : 'supplier_master.override.expired') | translate
                }}</nz-tag>
              </td>
              <td>
                @if (override.active) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'supplier_master.override.revokeConfirm' | translate"
                    (nzOnConfirm)="revoke(override)"
                  >
                    {{ 'supplier_master.override.revoke' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noOverrides>
        <nz-empty [nzNotFoundContent]="'supplier_master.override.empty' | translate" />
      </ng-template>
    </nz-card>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .gap-top {
      display: block;
      margin-top: 12px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 16px;
    }
    .kpi-title {
      color: rgba(0, 0, 0, 0.45);
      font-size: 14px;
      margin-bottom: 4px;
    }
    .tier {
      font-size: 18px;
      padding: 2px 12px;
    }
    .toolbar {
      margin-top: 16px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .muted {
      color: rgba(0, 0, 0, 0.45);
      font-size: 12px;
    }
    .bad {
      color: #cf1322;
      font-size: 12px;
    }
    .value {
      min-width: 180px;
    }
    .chart {
      width: 100%;
      max-width: 720px;
      height: auto;
    }
    .grid-line {
      stroke: rgba(0, 0, 0, 0.08);
      stroke-width: 1;
    }
    .axis {
      font-size: 9px;
      fill: rgba(0, 0, 0, 0.45);
    }
    .series {
      stroke: #1677ff;
      stroke-width: 2;
    }
    .dot {
      fill: #1677ff;
    }
    .history {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
    }
    .history li {
      margin-bottom: 4px;
    }
    .stages {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
    }
    .stage-head {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .issues {
      margin: 0;
      padding-left: 18px;
    }
    .override-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 560px;
      margin-bottom: 16px;
    }
  `,
})
export class SupplierRatingTabComponent implements OnInit {
  protected readonly store = inject(SupplierDetailStore);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly components = RATING_COMPONENTS;
  protected readonly stages = PO_STAGES;
  protected readonly chartWidth = CHART_W;
  protected readonly chartHeight = CHART_H;
  protected readonly minReason = MIN_REASON;
  protected readonly tierColor = tierColor;
  protected readonly issueKey = issueKey;
  protected readonly alertType = eligibilityAlertType;

  protected readonly rating = this.store.rating;
  protected readonly points = computed(() => chartPoints(this.store.history(), CHART_W, CHART_H));
  protected readonly line = computed(() => polyline(this.points()));
  protected readonly recent = computed(() => [...this.store.history()].reverse().slice(0, 8));
  protected readonly gridLines = computed(() =>
    GRID.map((value) => ({ value, y: 12 + (CHART_H - 24) - (value / 100) * (CHART_H - 24) })),
  );

  /** Value, weight and weighted contribution of each component (the API weights sum to 100). */
  protected readonly breakdown = computed(() => {
    const rating = this.rating();
    return RATING_COMPONENTS.map((component: RatingComponent) => {
      const value = rating?.components[component] ?? null;
      const weight = rating?.weights?.[component] ?? 0;
      return {
        component,
        value,
        weight,
        contribution: value === null ? '—' : ((value * weight) / 100).toFixed(1),
      };
    });
  });

  protected readonly selectedStages = signal<PoStage[]>([]);
  protected readonly reason = signal('');
  protected readonly validUntil = signal<Date | null>(null);
  protected readonly reasonTooShort = computed(
    () => this.reason().trim().length > 0 && this.reason().trim().length < MIN_REASON,
  );
  protected readonly canGrant = computed(
    () => this.selectedStages().length > 0 && this.reason().trim().length >= MIN_REASON,
  );

  protected readonly stageOptions = computed(() =>
    PO_STAGES.map((stage) => ({
      label: this.i18n.translate(`supplier_master.stage.${stage}`),
      value: stage,
    })),
  );

  protected readonly beforeToday = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date.getTime() < today.getTime();
  };

  ngOnInit(): void {
    this.store.loadRating();
    this.store.loadEligibility();
    this.store.loadOverrides();
  }

  protected status(value: number): 'success' | 'normal' | 'exception' {
    return scoreStatus(value);
  }

  protected stateOf(stage: PoStage) {
    const eligibility = this.store.eligibility();
    return eligibility ? eligibilityState(eligibility[stage]) : 'ok';
  }

  protected recalculate(): void {
    this.store.recalculateRating(() => {
      this.message.success(this.i18n.translate('supplier_master.rating.recalculated'));
      this.refresh();
    });
  }

  protected grant(): void {
    if (!this.canGrant()) {
      return;
    }
    this.store.grantOverride(
      {
        actions: this.selectedStages(),
        reason: this.reason().trim(),
        valid_until: toIsoDate(this.validUntil()),
      },
      () => {
        this.message.success(this.i18n.translate('supplier_master.override.granted'));
        this.selectedStages.set([]);
        this.reason.set('');
        this.validUntil.set(null);
        this.refresh();
      },
    );
  }

  protected revoke(override: PoOverride): void {
    this.store.revokeOverride(override.id, () => {
      this.message.success(this.i18n.translate('supplier_master.override.revokedDone'));
      this.refresh();
    });
  }

  private refresh(): void {
    this.store.loadRating();
    this.store.loadEligibility();
    this.store.loadOverrides();
    this.store.loadProfile();
  }
}
