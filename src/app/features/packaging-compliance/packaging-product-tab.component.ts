import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { AppMoneyPipe, DecimalFormatPipe, TranslatePipe } from '@shared';
import { PackagingOptionsStore, PackagingSpecStore } from './packaging.stores';
import {
  enumKey,
  isRowActive,
  isSpecValid,
  PkgSpecRow,
  rowIssues,
  SWISS_COUNTRY,
  tariffKey,
  UNIT_WEIGHT_DECIMALS,
} from './packaging.util';

/**
 * "Environmental and packaging weights" tab of a product: the packaging levels (primary, secondary, tertiary) with material, units per package,
 * unit weight, returnable container and the Swiss vRG codes, plus the live weight and contribution estimate of the API for the unsaved values.
 */
@Component({
  selector: 'app-pkg-product-tab',
  imports: [
    AppMoneyPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [PackagingSpecStore],
  styleUrl: './packaging.scss',
  template: `
    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
        ></nz-alert>
      }
      <p class="hint">{{ 'PKG.UI.spec_hint' | translate }}</p>

      @for (row of store.rows(); track row.level) {
        <nz-card
          class="level-card"
          nzSize="small"
          [attr.data-test]="'level-' + row.level"
          [nzTitle]="levelKey(row.level) | translate"
        >
          <div class="form-grid">
            <div class="field">
              <label [for]="id(row, 'material')">{{ 'PKG.UI.f_material' | translate }}</label>
              <nz-select
                nzAllowClear
                [nzId]="id(row, 'material')"
                [nzDisabled]="!canWrite()"
                [nzPlaceHolder]="'PKG.UI.material_none' | translate"
                [ngModel]="row.material"
                (ngModelChange)="store.patchRow(row.level, { material: $event ?? null })"
              >
                @for (material of materials(); track material) {
                  <nz-option
                    [nzValue]="material"
                    [nzLabel]="materialKey(material) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label [for]="id(row, 'units')">{{ 'PKG.UI.f_units_per_package' | translate }}</label>
              <nz-input-number
                [nzId]="id(row, 'units')"
                [nzMin]="0"
                [nzStep]="1"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.units_per_package"
                (ngModelChange)="store.patchRow(row.level, { units_per_package: $event })"
              ></nz-input-number>
            </div>
            <div class="field">
              <label [for]="id(row, 'weight')">{{ 'PKG.UI.f_unit_weight_kg' | translate }}</label>
              <nz-input-number
                [nzId]="id(row, 'weight')"
                [nzMin]="0"
                [nzStep]="0.001"
                [nzPrecision]="weightDecimals"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.packaging_unit_weight_kg"
                (ngModelChange)="store.patchRow(row.level, { packaging_unit_weight_kg: $event })"
              ></nz-input-number>
            </div>
            <div class="field">
              <label [for]="id(row, 'container')">{{
                'PKG.UI.f_returnable_container' | translate
              }}</label>
              <nz-select
                nzAllowClear
                [nzId]="id(row, 'container')"
                [nzDisabled]="!canWrite() || !active(row)"
                [nzPlaceHolder]="'PKG.UI.container_none' | translate"
                [ngModel]="row.returnable_container_type_id"
                (ngModelChange)="
                  store.patchRow(row.level, { returnable_container_type_id: $event ?? null })
                "
              >
                @for (container of options.activeContainers(); track container.id) {
                  <nz-option
                    [nzValue]="container.id"
                    [nzLabel]="container.code + ' - ' + container.name"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label [for]="id(row, 'upstream')">{{
                'PKG.UI.f_conai_paid_upstream' | translate
              }}</label>
              <nz-switch
                [nzId]="id(row, 'upstream')"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.conai_paid_upstream"
                (ngModelChange)="store.patchRow(row.level, { conai_paid_upstream: $event })"
              ></nz-switch>
            </div>
          </div>

          <h5 class="section-title">
            {{ 'PKG.UI.swiss_title' | translate }}
            @if (isSwiss()) {
              <nz-tag nzColor="blue">{{ 'PKG.UI.swiss_required_badge' | translate }}</nz-tag>
            }
          </h5>
          <div class="form-grid" [attr.data-test]="'swiss-' + row.level">
            <div class="field">
              <label [for]="id(row, 'swico')">{{ 'PKG.UI.f_swico_sens_code' | translate }}</label>
              <nz-select
                nzAllowClear
                [nzId]="id(row, 'swico')"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.swico_sens_tariff_code_ch"
                (ngModelChange)="
                  store.patchRow(row.level, { swico_sens_tariff_code_ch: $event ?? null })
                "
              >
                @for (code of swicoSensCodes(); track code) {
                  <nz-option [nzValue]="code" [nzLabel]="tariffLabel(code) | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label [for]="id(row, 'inobat')">{{ 'PKG.UI.f_inobat_category' | translate }}</label>
              <nz-select
                nzAllowClear
                [nzId]="id(row, 'inobat')"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.inobat_battery_category_ch"
                (ngModelChange)="
                  store.patchRow(row.level, { inobat_battery_category_ch: $event ?? null })
                "
              >
                @for (code of inobatCodes(); track code) {
                  <nz-option [nzValue]="code" [nzLabel]="tariffLabel(code) | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label [for]="id(row, 'vetro')">{{ 'PKG.UI.f_vetroswiss_code' | translate }}</label>
              <nz-select
                nzAllowClear
                [nzId]="id(row, 'vetro')"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.vetroswiss_prs_code_ch"
                (ngModelChange)="
                  store.patchRow(row.level, { vetroswiss_prs_code_ch: $event ?? null })
                "
              >
                @for (code of vetroSwissCodes(); track code) {
                  <nz-option [nzValue]="code" [nzLabel]="tariffLabel(code) | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label [for]="id(row, 'battery')">{{
                'PKG.UI.f_battery_weight_kg' | translate
              }}</label>
              <nz-input-number
                [nzId]="id(row, 'battery')"
                [nzMin]="0"
                [nzStep]="0.001"
                [nzPrecision]="weightDecimals"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.battery_weight_kg"
                (ngModelChange)="store.patchRow(row.level, { battery_weight_kg: $event })"
              ></nz-input-number>
            </div>
            <div class="field">
              <label [for]="id(row, 'vrg')">{{
                'PKG.UI.f_units_subject_to_vrg' | translate
              }}</label>
              <nz-input-number
                [nzId]="id(row, 'vrg')"
                [nzMin]="0"
                [nzStep]="1"
                [nzDisabled]="!canWrite() || !active(row)"
                [ngModel]="row.units_subject_to_vrg"
                (ngModelChange)="store.patchRow(row.level, { units_subject_to_vrg: $event })"
              ></nz-input-number>
            </div>
          </div>
          @if (issues(row).includes('swiss')) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              class="notice"
              [attr.data-test]="'swiss-missing-' + row.level"
              [nzMessage]="'PKG.UI.swiss_missing' | translate"
            ></nz-alert>
          }
          @if (issues(row).includes('units') || issues(row).includes('weight')) {
            <nz-alert
              nzType="error"
              nzShowIcon
              class="notice"
              [attr.data-test]="'invalid-' + row.level"
              [nzMessage]="'PKG.UI.row_invalid' | translate"
            ></nz-alert>
          }
        </nz-card>
      }

      <h4 class="section-title">{{ 'PKG.UI.estimate_title' | translate }}</h4>
      <div class="toolbar">
        <div class="field">
          <label for="pkg-estimate-qty">{{ 'PKG.UI.f_estimate_quantity' | translate }}</label>
          <nz-input-number
            nzId="pkg-estimate-qty"
            data-test="estimate-quantity"
            [nzMin]="1"
            [nzStep]="1"
            [ngModel]="store.quantity()"
            (ngModelChange)="store.setQuantity($event)"
          ></nz-input-number>
        </div>
      </div>

      <nz-spin [nzSpinning]="store.estimating()">
        <div class="stats" data-test="estimate-totals">
          <nz-statistic
            [nzTitle]="'PKG.UI.total_weight_kg' | translate"
            [nzValue]="totalWeight() | appDecimal: weightDecimals"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_gross' | translate"
            [nzValue]="store.estimate()?.total_gross ?? 0 | appMoney: currency()"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_exempt' | translate"
            [nzValue]="store.estimate()?.total_exempt ?? 0 | appMoney: currency()"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_net' | translate"
            [nzValue]="store.estimate()?.total_net ?? 0 | appMoney: currency()"
          ></nz-statistic>
        </div>

        @if (store.estimateError(); as failure) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            data-test="estimate-error"
            [nzMessage]="failure.detail ?? ('PKG.UI.estimate_error' | translate)"
          ></nz-alert>
        }

        <nz-table
          nzSize="small"
          data-test="estimate-levels"
          [nzData]="levelRows()"
          [nzShowPagination]="false"
          [nzNoResult]="'PKG.UI.empty_estimate' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PKG.UI.col_level' | translate }}</th>
              <th>{{ 'PKG.UI.f_material' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_packages' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_weight_kg' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (level of levelRows(); track level.level) {
              <tr>
                <td>{{ levelKey(level.level) | translate }}</td>
                <td>{{ level.material ? (materialKey(level.material) | translate) : '' }}</td>
                <td class="numeric">{{ level.packages | appDecimal: 0 }}</td>
                <td class="numeric">{{ level.weight_kg | appDecimal: weightDecimals }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (store.estimate(); as estimate) {
          <nz-table
            class="notice"
            nzSize="small"
            data-test="estimate-contributions"
            [nzData]="estimate.contributions"
            [nzShowPagination]="false"
            [nzNoResult]="'PKG.UI.empty_contributions' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PKG.UI.col_scheme' | translate }}</th>
                <th>{{ 'PKG.UI.col_tariff_code' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_weight_kg' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_gross' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_exempt' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_net' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of estimate.contributions; track $index) {
                <tr>
                  <td>{{ schemeKey(line.scheme) | translate }}</td>
                  <td>{{ line.tariff_code ? (tariffLabel(line.tariff_code) | translate) : '' }}</td>
                  <td class="numeric">{{ line.weight_kg | appDecimal: weightDecimals }}</td>
                  <td class="numeric">{{ line.gross_amount | appMoney: line.currency }}</td>
                  <td class="numeric">{{ line.exempt_amount | appMoney: line.currency }}</td>
                  <td class="numeric">{{ line.net_amount | appMoney: line.currency }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @for (notice of estimate.notices; track notice.code) {
            <nz-alert class="notice" nzType="info" nzShowIcon [nzMessage]="notice.text"></nz-alert>
          }
          @for (warning of estimate.warnings; track warning.code) {
            <nz-alert
              class="notice"
              nzType="warning"
              nzShowIcon
              [nzMessage]="warning.message"
            ></nz-alert>
          }
        }
      </nz-spin>

      @if (canWrite()) {
        <div class="drawer-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="save-spec"
            [nzLoading]="store.saving()"
            [disabled]="!store.dirty() || !valid()"
            (click)="save()"
          >
            {{ 'PKG.UI.save' | translate }}
          </button>
        </div>
      }
    </nz-spin>
  `,
})
export class PkgProductTabComponent {
  protected readonly store = inject(PackagingSpecStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly productId = input.required<string>();
  readonly canWrite = input<boolean>(true);

  protected readonly weightDecimals = UNIT_WEIGHT_DECIMALS;
  protected readonly levelKey = (value: string): string => enumKey('LEVEL', value);
  protected readonly materialKey = (value: string): string => enumKey('MATERIAL', value);
  protected readonly schemeKey = (value: string): string => enumKey('SCHEME', value);
  protected readonly tariffLabel = tariffKey;

  /** The Swiss codes are required for products sold in Switzerland; they stay editable in every country. */
  protected readonly isSwiss = computed(() => this.options.country() === SWISS_COUNTRY);
  protected readonly currency = computed(() => this.options.currency());
  protected readonly swicoSensCodes = computed(() => {
    const codes = this.options.options()?.tariffCodes;
    return codes === undefined ? [] : [...codes.SWICO, ...codes.SENS];
  });
  protected readonly materials = computed(() => this.options.options()?.materials ?? []);
  protected readonly inobatCodes = computed(() => this.options.options()?.tariffCodes.INOBAT ?? []);
  protected readonly vetroSwissCodes = computed(
    () => this.options.options()?.tariffCodes.VETROSWISS ?? [],
  );
  protected readonly valid = computed(() =>
    isSpecValid(this.store.rows(), this.options.country() ?? ''),
  );

  /** Packages and weight per level: the answer of the API once it is there, the local estimate while it is on its way. */
  protected readonly levelRows = computed(() => {
    const estimate = this.store.estimate();
    return estimate !== null && !this.store.estimating()
      ? estimate.levels
      : this.store.preview().levels;
  });
  protected readonly totalWeight = computed(() =>
    this.levelRows().reduce((sum, level) => sum + level.weight_kg, 0),
  );

  constructor() {
    void this.options.load();
    effect(() => {
      const id = this.productId();
      untracked(() => void this.store.load(id));
    });
  }

  protected id(row: PkgSpecRow, field: string): string {
    return `pkg-${row.level}-${field}`;
  }

  protected active(row: PkgSpecRow): boolean {
    return isRowActive(row);
  }

  protected issues(row: PkgSpecRow): string[] {
    return rowIssues(row, this.options.country() ?? '');
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save();
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.saved'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
