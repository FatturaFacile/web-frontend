import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { gaugeModel } from './quality-inspection.util';

/**
 * The LSL / nominal / USL gauge of a measured value with its green (inside the tolerance band) or red (outside) badge.
 * The verdict is computed locally with the rule of the API: LSL <= value <= USL.
 */
@Component({
  selector: 'app-qi-gauge',
  imports: [DecimalPipe, NzTagModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    @let g = model();
    <div
      class="gauge"
      [class.pass]="g.state === 'pass'"
      [class.fail]="g.state === 'fail'"
      role="img"
      [attr.aria-label]="'QI.F.gauge' | translate"
      [attr.data-state]="g.state"
      data-test="gauge"
    >
      <div class="gauge-track">
        <div
          class="gauge-band"
          [style.left.%]="g.bandStartPct"
          [style.width.%]="g.bandEndPct - g.bandStartPct"
        ></div>
        @if (g.nominalPct !== null) {
          <div class="gauge-mark nominal" [style.left.%]="g.nominalPct"></div>
        }
        @if (g.lslPct !== null) {
          <div class="gauge-mark" [style.left.%]="g.lslPct"></div>
        }
        @if (g.uslPct !== null) {
          <div class="gauge-mark" [style.left.%]="g.uslPct"></div>
        }
        @if (g.valuePct !== null) {
          <div class="gauge-value" [style.left.%]="g.valuePct" data-test="gauge-value"></div>
        }
      </div>
      <div class="gauge-legend">
        <span
          >{{ 'QI.F.lsl' | translate }} {{ lsl() !== null ? (lsl() | number: '1.0-4') : '–' }}</span
        >
        <span
          >{{ 'QI.F.nominal' | translate }}
          {{ nominal() !== null ? (nominal() | number: '1.0-4') : '–' }}</span
        >
        <span
          >{{ 'QI.F.usl' | translate }} {{ usl() !== null ? (usl() | number: '1.0-4') : '–' }}</span
        >
      </div>
    </div>
    @if (g.state !== 'empty') {
      <nz-tag [nzColor]="g.state === 'pass' ? 'green' : 'red'" data-test="gauge-badge">{{
        'QI.V.' + g.state | translate
      }}</nz-tag>
    }
  `,
})
export class ToleranceGaugeComponent {
  readonly lsl = input<number | null>(null);
  readonly nominal = input<number | null>(null);
  readonly usl = input<number | null>(null);
  readonly value = input<number | null>(null);

  protected readonly model = computed(() =>
    gaugeModel(this.lsl(), this.nominal(), this.usl(), this.value()),
  );
}
