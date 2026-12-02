import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSliderModule } from 'ng-zorro-antd/slider';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { SfpDriverDefinition } from '@core';
import { TranslatePipe } from '@shared';
import { clampDriver } from './financial-planning.util';

/** Driver keys that come with an explanatory hint in the dictionary. */
export const DRIVER_HINT_KEYS: ReadonlySet<string> = new Set([
  'volume_growth_pct',
  'price_index_pct',
  'cogs_inflation_pct',
  'dso',
  'dpo',
  'dio',
  'interest_shock_bps',
  'fx_delta_pct',
  'tfr_rate_pct',
  'pension_lpp_pct',
  'min_cash_buffer',
]);

/** One CFO driver: a slider and a number box that move together, within the bounds and the step of the meta. */
@Component({
  selector: 'app-sfp-driver-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzInputNumberModule, NzSliderModule, NzTooltipModule],
  template: `
    <div class="driver" role="group" [attr.aria-labelledby]="'sfp-driver-' + driverKey()">
      <div class="head">
        <label [id]="'sfp-driver-' + driverKey()" [for]="'sfp-driver-input-' + driverKey()">
          {{ 'sfp.driver.' + driverKey() | translate }}
        </label>
        @if (hasHint()) {
          <span class="hint" nz-tooltip [nzTooltipTitle]="'sfp.driver_hint.' + driverKey() | translate" tabindex="0" [attr.aria-label]="'sfp.driver_hint.' + driverKey() | translate">
            <i class="fa-solid fa-circle-info"></i>
          </span>
        }
        <span class="unit">{{ 'sfp.driver_unit.' + definition().unit | translate }}</span>
      </div>
      <div class="controls">
        @if (definition().unit !== 'flag') {
          <nz-slider
            class="slider"
            [nzMin]="definition().min"
            [nzMax]="definition().max"
            [nzStep]="definition().step"
            [nzDisabled]="disabled()"
            [ngModel]="value()"
            (ngModelChange)="change($event)"
            [attr.data-testid]="'sfp-slider-' + driverKey()"
          ></nz-slider>
        }
        <nz-input-number
          [nzId]="'sfp-driver-input-' + driverKey()"
          [nzMin]="definition().min"
          [nzMax]="definition().max"
          [nzStep]="definition().step"
          [nzDisabled]="disabled()"
          [ngModel]="value()"
          (ngModelChange)="change($event)"
          [attr.data-testid]="'sfp-input-' + driverKey()"
        ></nz-input-number>
      </div>
    </div>
  `,
  styles: `
    .driver {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 0;
    }
    .head {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .unit {
      margin-left: auto;
      opacity: 0.6;
      font-size: 12px;
    }
    .controls {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .slider {
      flex: 1 1 auto;
      min-width: 120px;
    }
  `,
})
export class DriverFieldComponent {
  readonly driverKey = input.required<string>();
  readonly definition = input.required<SfpDriverDefinition>();
  readonly value = input.required<number>();
  readonly disabled = input(false);
  readonly valueChange = output<number>();

  protected readonly hasHint = computed(() => DRIVER_HINT_KEYS.has(this.driverKey()));

  protected change(next: number | null): void {
    if (next === null || Number.isNaN(next)) {
      return;
    }
    const definition = this.definition();
    this.valueChange.emit(clampDriver(next, definition.min, definition.max));
  }
}
