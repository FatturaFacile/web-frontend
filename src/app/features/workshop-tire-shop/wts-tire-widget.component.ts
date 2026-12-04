import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { WtsSeason, WtsTreadConfig, WtsWheel } from '@core';
import { TranslatePipe } from '@shared';
import {
  alertKey,
  DEFAULT_TREAD,
  T,
  treadAlerts,
  WHEEL_ORDER,
  WtsDepths,
  wheelSeverity,
} from './workshop-tire-shop.util';

/**
 * The four corners of a set seen from above (AS and AD on the front axle, PS and PD on the rear axle), each with the millimetres of tread depth
 * that the mechanic measures. The tire of a corner turns red below the legal minimum and orange below the winter recommendation; the alerts
 * are listed under the car as the mechanic types. Thresholds come from the dictionary of the API.
 */
@Component({
  selector: 'app-wts-tire-widget',
  imports: [FormsModule, NzAlertModule, NzInputNumberModule, TranslatePipe],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <div class="tire-widget" data-test="tire-widget">
      <div class="tire-car">
        @for (wheel of wheels; track wheel) {
          <div class="tire-corner" [attr.data-wheel]="wheel" [attr.data-severity]="severity(wheel)">
            <label class="tire-label" [attr.for]="'tire-' + wheel">
              {{ T + '.position.' + wheel | translate }}
            </label>
            <div
              class="tire-shape"
              [class.danger]="severity(wheel) === 'danger'"
              [class.warning]="severity(wheel) === 'warning'"
            ></div>
            <nz-input-number
              class="tire-input"
              [nzId]="'tire-' + wheel"
              [nzMin]="0"
              [nzMax]="15"
              [nzStep]="0.1"
              [nzPrecision]="1"
              [nzDisabled]="readonly()"
              [attr.data-test]="'depth-' + wheel"
              [ngModel]="depths()[wheel]"
              (ngModelChange)="set(wheel, $event)"
            ></nz-input-number>
          </div>
        }
      </div>
      <div class="tire-alerts" data-test="tire-alerts">
        @for (alert of alerts(); track alert.wheel) {
          <nz-alert
            nzShowIcon
            class="tire-alert"
            [attr.data-severity]="alert.severity"
            [nzType]="alert.severity === 'danger' ? 'error' : 'warning'"
            [nzMessage]="
              alertText(alert.code)
                | translate
                  : { position: alert.positionCode, depth: alert.depth, threshold: alert.threshold }
            "
          ></nz-alert>
        }
      </div>
    </div>
  `,
})
export class WtsTireWidgetComponent {
  /** Depth in millimetres per corner; null while it is not measured. */
  readonly depths = model<WtsDepths>({ fl: null, fr: null, rl: null, rr: null });
  readonly season = input<WtsSeason | null>(null);
  readonly thresholds = input<WtsTreadConfig>(DEFAULT_TREAD);
  readonly readonly = input<boolean>(false);

  protected readonly T = T;
  protected readonly wheels = WHEEL_ORDER;
  protected readonly alerts = computed(() =>
    treadAlerts(this.depths(), this.season(), this.thresholds()),
  );

  protected severity(wheel: WtsWheel): string | null {
    return wheelSeverity(this.alerts(), wheel);
  }

  protected alertText(code: string): string {
    return alertKey(code);
  }

  protected set(wheel: WtsWheel, value: number | null): void {
    this.depths.update((depths) => ({ ...depths, [wheel]: value ?? null }));
  }
}
