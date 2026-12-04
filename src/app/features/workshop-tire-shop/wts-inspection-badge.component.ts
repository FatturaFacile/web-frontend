import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { WtsInspectionStatus } from '@core';
import { TranslatePipe } from '@shared';
import {
  countdownOf,
  daysUntil,
  inspectionColor,
  inspectionStatusFor,
  ruleKeyOf,
  T,
} from './workshop-tire-shop.util';

/**
 * Countdown of the periodic inspection (MFK in Switzerland, revisione in Italy): a coloured tag with the status, the days left and the rule
 * that sets the interval (CH 5-3-2, IT 4-2). The status comes from the API when it is sent, else it is computed from the due date.
 */
@Component({
  selector: 'app-wts-inspection-badge',
  imports: [DatePipe, NzBadgeModule, NzTagModule, NzTooltipModule, TranslatePipe],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    @if (dueDate(); as due) {
      <span class="inspection" data-test="inspection-badge">
        <nz-badge [nzColor]="color()" [nzText]="due | date: 'mediumDate'"></nz-badge>
        <nz-tag [nzColor]="color()" [attr.data-status]="resolvedStatus()">
          {{ statusKey() | translate }}
          @if (countdown(); as text) {
            · {{ text.key | translate: text.params }}
          }
        </nz-tag>
        @if (ruleKey(); as rule) {
          <small class="hint" data-test="inspection-rule" [nz-tooltip]="rule | translate">
            {{ country() }} {{ rule | translate }}
          </small>
        }
      </span>
    } @else {
      <nz-tag data-test="inspection-unknown">{{ statusKeyOf('unknown') | translate }}</nz-tag>
    }
  `,
})
export class WtsInspectionBadgeComponent {
  readonly dueDate = input<string | null>(null);
  readonly status = input<WtsInspectionStatus | null>(null);
  readonly days = input<number | null>(null);
  readonly ruleCode = input<string | null>(null);
  readonly ruleLabelKey = input<string | null>(null);
  readonly country = input<string | null>(null);

  protected readonly daysLeft = computed(() => this.days() ?? daysUntil(this.dueDate()));
  protected readonly resolvedStatus = computed(
    () => this.status() ?? inspectionStatusFor(this.daysLeft()),
  );
  protected readonly color = computed(() => inspectionColor(this.resolvedStatus()));
  protected readonly statusKey = computed(() => this.statusKeyOf(this.resolvedStatus()));
  protected readonly countdown = computed(() => countdownOf(this.daysLeft()));
  protected readonly ruleKey = computed(() => ruleKeyOf(this.ruleCode(), this.ruleLabelKey()));

  protected statusKeyOf(status: WtsInspectionStatus): string {
    return `${T}.inspection.status.${status}`;
  }
}
