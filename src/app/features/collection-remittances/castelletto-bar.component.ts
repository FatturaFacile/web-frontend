import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CrCreditLineImpact, CrDashboardBank } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { progressColor, trafficColor } from './collection-remittances.util';

/**
 * Traffic light castelletto of a bank: for every facility the granted, utilised and available amounts with the utilisation bar and, while a remittance is
 * simulated, the utilisation after the batch with a warning above 90 percent and a block above 100 percent.
 */
@Component({
  selector: 'app-cr-castelletto-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, TranslatePipe, NzAlertModule, NzProgressModule, NzTagModule],
  template: `
    @if (bank(); as current) {
      @for (line of current.lines; track line.id) {
        <div class="line" [attr.data-facility]="line.facility_type">
          <div class="head">
            <strong>{{ 'collections.facility.' + line.facility_type | translate }}</strong>
            <nz-tag [nzColor]="color(line.traffic_light)">{{ 'collections.traffic.' + line.traffic_light | translate }}</nz-tag>
          </div>
          <nz-progress
            [nzPercent]="line.utilization_percentage"
            [nzStrokeColor]="stroke(line.traffic_light)"
            [nzShowInfo]="true"
          ></nz-progress>
          <div class="figures">
            <span>{{ 'collections.castelletto.granted' | translate }}: {{ line.granted_limit_amount | money: line.currency }}</span>
            <span>{{ 'collections.castelletto.utilized' | translate }}: {{ line.utilized_amount | money: line.currency }}</span>
            <span>{{ 'collections.castelletto.available' | translate }}: {{ line.available_amount | money: line.currency }}</span>
          </div>
        </div>
      } @empty {
        <nz-alert nzType="info" [nzMessage]="'collections.castelletto.empty' | translate"></nz-alert>
      }
    }

    @if (impact(); as simulated) {
      <div class="impact" [attr.data-exceeds]="simulated.exceeds">
        <strong>{{ 'collections.castelletto.afterBatch' | translate }}</strong>
        <nz-progress
          [nzPercent]="clamped()"
          [nzStrokeColor]="stroke(simulated.traffic_light)"
          [nzShowInfo]="true"
        ></nz-progress>
        <div class="figures">
          <span>{{ 'collections.castelletto.utilizedAfter' | translate }}: {{ simulated.utilized_after | money: currency() }}</span>
          <span>{{ 'collections.castelletto.availableAfter' | translate }}: {{ simulated.available_after | money: currency() }}</span>
        </div>
        @if (simulated.exceeds) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="'collections.castelletto.blocked' | translate"></nz-alert>
        } @else if (simulated.percentage_after >= 90) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'collections.castelletto.warning' | translate"></nz-alert>
        }
      </div>
    }
  `,
  styles: `
    .line,
    .impact {
      margin-bottom: 12px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .figures {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 12px;
      opacity: 0.85;
    }
  `,
})
export class CastellettoBarComponent {
  readonly bank = input<CrDashboardBank | null>(null);
  readonly impact = input<CrCreditLineImpact | null>(null);

  readonly currency = computed(() => this.bank()?.currency ?? 'EUR');
  readonly clamped = computed(() => Math.min(100, this.impact()?.percentage_after ?? 0));

  color = trafficColor;
  stroke = progressColor;
}
