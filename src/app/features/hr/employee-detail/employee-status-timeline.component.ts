import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EmployeeResource } from '@core';
import { TranslatePipe } from '@shared';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { buildStatusTimeline } from './employee-360.utils';

/** Status history of the employee: hire, probation end, the open suspension or parental leave period, termination. */
@Component({
  selector: 'app-employee-status-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzTimelineModule, TranslatePipe],
  template: `
    <h4 class="mb-2">{{ 'HCM360.STATUS_HISTORY' | translate }}</h4>
    <nz-timeline>
      @for (entry of entries(); track entry.kind + entry.date) {
        <nz-timeline-item [nzColor]="entry.color">
          <strong data-testid="timeline-label">{{ entry.labelKey | translate }}</strong>
          <span class="ml-2">{{ entry.date | date: 'mediumDate' }}</span>
          @if (entry.kind === 'period') {
            <span class="ml-2" data-testid="timeline-period">
              @if (entry.endsOn) {
                {{ 'HCM360.PERIOD_UNTIL' | translate: { date: (entry.endsOn | date: 'mediumDate') ?? '' } }}
              } @else {
                {{ 'HCM360.PERIOD_OPEN_ENDED' | translate }}
              }
            </span>
          }
          @if (entry.reason) {
            <div class="text-secondary">{{ entry.reason }}</div>
          }
        </nz-timeline-item>
      }
    </nz-timeline>
  `,
})
export class EmployeeStatusTimelineComponent {
  readonly employee = input.required<EmployeeResource>();

  protected readonly entries = computed(() => buildStatusTimeline(this.employee()));
}
