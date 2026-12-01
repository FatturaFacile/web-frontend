import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ADR_LANGUAGES, AdrLanguage } from '@core';
import { downloadBlob, TranslatePipe } from '@shared';
import { AdrPanelStore } from './dangerous-goods.stores';
import { gaugeOf, numberText, tunnelColor, usedCategories } from './dangerous-goods.util';

/**
 * ADR compliance panel of a delivery note (Mod 236): 1,000 point gauge with the category breakdown, tunnel badge, mixed loading block banner,
 * driver and vehicle check, official ADR 5.4.1.1.1 lines and the ADR 5.4.3 written instructions. Hidden when the note carries no dangerous goods.
 */
@Component({
  selector: 'app-adr-compliance-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [AdrPanelStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    @if (store.visible()) {
      <nz-card [nzTitle]="'ADR.UI.panel_title' | translate" class="adr-panel" data-test="adr-panel">
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.error(); as error) {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-test="adr-error"
              [nzMessage]="error.detail ?? ('ADR.UI.load_error' | translate)"
            ></nz-alert>
          }
          @if (store.evaluation(); as evaluation) {
            @if (store.view().blocked) {
              <nz-alert
                class="feedback"
                data-test="adr-blocked"
                nzType="error"
                nzShowIcon
                [nzMessage]="'ADR.UI.mixed_blocked' | translate"
              ></nz-alert>
            } @else if (store.view().hasConditionalLoading) {
              <nz-alert
                class="feedback"
                data-test="adr-conditional"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'ADR.UI.mixed_conditional' | translate"
              ></nz-alert>
            }
            @for (violation of evaluation.mixed_loading.violations; track $index) {
              <nz-alert
                class="feedback"
                nzShowIcon
                data-test="adr-violation"
                [nzType]="violation.rule === 'prohibited' ? 'error' : 'warning'"
                [nzMessage]="violation.class_a + ' / ' + violation.class_b"
                [nzDescription]="violation.reason"
              ></nz-alert>
            }

            <section class="gauge" data-test="adr-gauge">
              <nz-progress
                nzType="circle"
                [nzPercent]="gauge().percent"
                [nzStrokeColor]="strokeColor()"
                [nzFormat]="pointsFormat"
              ></nz-progress>
              <div class="gauge-numbers">
                <span class="points" data-test="adr-points">{{
                  numberText(evaluation.points.total_points)
                }}</span>
                <span class="hint">
                  {{
                    'ADR.UI.points_of'
                      | translate
                        : {
                            points: numberText(evaluation.points.total_points),
                            threshold: evaluation.points.threshold,
                          }
                  }}
                </span>
                <div class="badges">
                  @if (gauge().overThreshold) {
                    <nz-tag nzColor="red" data-test="adr-full">{{
                      'ADR.UI.full_adr' | translate
                    }}</nz-tag>
                  } @else {
                    <nz-tag nzColor="green" data-test="adr-exempt">{{
                      'ADR.UI.exempt' | translate
                    }}</nz-tag>
                  }
                  @if (evaluation.points.restrictive_tunnel_code; as tunnel) {
                    <nz-tag [nzColor]="tunnelColor(tunnel)" data-test="adr-tunnel">
                      {{ 'ADR.UI.tunnel_code' | translate }}: {{ tunnel }}
                    </nz-tag>
                  }
                  @if (evaluation.points.limited_quantity_gross_kg > 0) {
                    <nz-tag
                      [nzColor]="
                        evaluation.points.limited_quantity_limit_exceeded ? 'orange' : 'blue'
                      "
                    >
                      {{
                        'ADR.UI.lq_summary'
                          | translate
                            : { kg: numberText(evaluation.points.limited_quantity_gross_kg) }
                      }}
                    </nz-tag>
                  }
                  @if (!store.view().blocked && !store.view().hasConditionalLoading) {
                    <nz-tag nzColor="green" data-test="adr-mixed-ok">{{
                      'ADR.UI.mixed_ok' | translate
                    }}</nz-tag>
                  }
                </div>
              </div>
            </section>

            <h4 class="section-title">{{ 'ADR.UI.breakdown_title' | translate }}</h4>
            <nz-table
              class="breakdown"
              nzSize="small"
              [nzData]="categories()"
              [nzShowPagination]="false"
              [nzFrontPagination]="false"
              data-test="adr-breakdown"
            >
              <thead>
                <tr>
                  <th>{{ 'ADR.UI.col_category' | translate }}</th>
                  <th>{{ 'ADR.UI.col_mult' | translate }}</th>
                  <th>{{ 'ADR.UI.col_qty' | translate }}</th>
                  <th>{{ 'ADR.UI.col_points' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of categories(); track row.category) {
                  <tr>
                    <td>{{ row.category }}</td>
                    <td>{{ row.multiplier ?? '∞' }}</td>
                    <td>{{ numberText(row.net_quantity) }}</td>
                    <td>{{ numberText(row.points) }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h4 class="section-title">{{ 'ADR.UI.driver_title' | translate }}</h4>
            <div class="checks">
              <label class="field">
                <span>{{ 'ADR.UI.driver_select' | translate }}</span>
                <nz-select
                  nzAllowClear
                  data-test="adr-driver"
                  [ngModel]="store.driverId()"
                  (ngModelChange)="assign($event, store.vehicleId())"
                >
                  @for (driver of store.drivers(); track driver.id) {
                    <nz-option [nzValue]="driver.id" [nzLabel]="driver.driver_name"></nz-option>
                  }
                </nz-select>
                @if (evaluation.driver.checked) {
                  <nz-tag
                    [nzColor]="evaluation.driver.valid ? 'green' : 'red'"
                    data-test="adr-driver-check"
                  >
                    {{
                      (evaluation.driver.valid ? 'ADR.UI.driver_valid' : 'ADR.UI.driver_invalid')
                        | translate
                    }}
                  </nz-tag>
                }
              </label>
              <label class="field">
                <span>{{ 'ADR.UI.vehicle_select' | translate }}</span>
                <nz-select
                  nzAllowClear
                  data-test="adr-vehicle"
                  [ngModel]="store.vehicleId()"
                  (ngModelChange)="assign(store.driverId(), $event)"
                >
                  @for (vehicle of store.vehicles(); track vehicle.id) {
                    <nz-option [nzValue]="vehicle.id" [nzLabel]="vehicle.license_plate"></nz-option>
                  }
                </nz-select>
                @if (evaluation.vehicle.checked) {
                  <nz-tag
                    [nzColor]="evaluation.vehicle.valid ? 'green' : 'red'"
                    data-test="adr-vehicle-check"
                  >
                    {{
                      (evaluation.vehicle.valid ? 'ADR.UI.driver_valid' : 'ADR.UI.driver_invalid')
                        | translate
                    }}
                  </nz-tag>
                }
              </label>
            </div>

            @if (evaluation.warnings.length > 0) {
              <h4 class="section-title">{{ 'ADR.UI.warnings_title' | translate }}</h4>
              @for (warning of evaluation.warnings; track warning.code) {
                <nz-alert
                  class="feedback"
                  nzShowIcon
                  [nzType]="warning.severity === 'error' ? 'error' : 'warning'"
                  [nzMessage]="warning.text"
                  [attr.data-code]="warning.code"
                ></nz-alert>
              }
            }

            @if (evaluation.requirements.length > 0) {
              <h4 class="section-title">{{ 'ADR.UI.requirements_title' | translate }}</h4>
              <div class="badges" data-test="adr-requirements">
                @for (requirement of evaluation.requirements; track requirement.code) {
                  <nz-tag nzColor="blue">{{ requirement.text }}</nz-tag>
                }
              </div>
            }

            <h4 class="section-title">{{ 'ADR.UI.lines_title' | translate }}</h4>
            <ul class="official-lines" data-test="adr-lines">
              @for (line of evaluation.lines; track line.key) {
                <li>
                  <nz-tag>{{ line.un_number }}</nz-tag>
                  <span class="mono">{{ line.official_description }}</span>
                </li>
              }
            </ul>

            <div class="actions">
              <label class="field">
                <span>{{ 'ADR.UI.instructions_language' | translate }}</span>
                <nz-select
                  data-test="adr-language"
                  [ngModel]="store.language() ?? evaluation.language"
                  (ngModelChange)="changeLanguage($event)"
                >
                  @for (code of languages; track code) {
                    <nz-option
                      [nzValue]="code"
                      [nzLabel]="'ADR.V.LANGUAGE.' + code | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <button
                nz-button
                nzType="default"
                type="button"
                data-test="adr-recalculate"
                (click)="refresh()"
              >
                {{ 'ADR.UI.recalculate' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="adr-instructions"
                (click)="printInstructions()"
              >
                {{ 'ADR.UI.print_instructions' | translate }}
              </button>
            </div>
          }
        </nz-spin>
      </nz-card>
    }
  `,
})
export class AdrCompliancePanelComponent {
  protected readonly store = inject(AdrPanelStore);

  /** Delivery note shown by the panel; the panel reloads whenever it changes. */
  readonly deliveryNoteId = input.required<string>();
  /** Bumped by the editor after a save so the check is recalculated on the new lines. */
  readonly refreshToken = input<number>(0);

  protected readonly languages = ADR_LANGUAGES;
  protected readonly numberText = numberText;
  protected readonly tunnelColor = tunnelColor;

  protected readonly gauge = computed(() => {
    const points = this.store.evaluation()?.points;
    return gaugeOf(
      points?.total_points ?? 0,
      points?.threshold,
      points?.requires_full_adr ?? false,
    );
  });
  protected readonly categories = computed(() =>
    usedCategories(this.store.evaluation()?.points.category_breakdown ?? []),
  );
  protected readonly strokeColor = computed(
    () => ({ green: '#52c41a', orange: '#fa8c16', red: '#f5222d' })[this.gauge().color],
  );
  protected readonly pointsFormat = (percent: number): string => `${percent}%`;

  constructor() {
    effect(() => {
      const id = this.deliveryNoteId();
      this.refreshToken();
      untracked(() => void this.store.load(id, this.store.language()));
    });
  }

  protected refresh(): void {
    void this.store.load(this.deliveryNoteId(), this.store.language());
  }

  protected changeLanguage(language: AdrLanguage): void {
    this.store.setLanguage(language);
    this.refresh();
  }

  protected assign(driverId: string | null, vehicleId: string | null): void {
    void this.store.assign(driverId ?? null, vehicleId ?? null);
  }

  protected async printInstructions(): Promise<void> {
    const { blob } = await this.store.instructions();
    if (blob !== null) {
      downloadBlob(blob, `adr-instructions-${this.deliveryNoteId()}.pdf`);
    }
  }
}
