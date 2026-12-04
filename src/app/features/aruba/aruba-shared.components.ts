import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ArubaAsyncError, ArubaNotification, ArubaTransmission } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import {
  arubaErrorKey,
  arubaErrorOf,
  arubaKnownStatus,
  arubaNotificationKey,
  arubaSortNotifications,
  arubaStatusColor,
} from './aruba.util';

/** Tag with the SDI state of an invoice and the explanation of the state as tooltip. */
@Component({
  selector: 'app-aruba-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, NzTooltipModule, TranslatePipe],
  template: `
    <nz-tag
      [nzColor]="color()"
      [nzTooltipTitle]="'ARUBA.STATUS_HELP.' + known() | translate"
      nz-tooltip
      [attr.data-test]="'aruba-status-' + known()"
    >
      {{ 'ARUBA.STATUS.' + known() | translate }}
    </nz-tag>
  `,
})
export class ArubaStatusComponent {
  readonly status = input.required<string>();

  protected readonly known = computed(() => arubaKnownStatus(this.status()));
  protected readonly color = computed(() => arubaStatusColor(this.known()));
}

/** Errors of the SDI checks of a sent invoice: the synchronous one of the upload and the asynchronous ones that arrive later. */
@Component({
  selector: 'app-aruba-errors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @for (error of errors(); track $index) {
      <nz-alert
        class="aruba-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.key | translate: { code: error.code }"
        [nzDescription]="error.description"
        data-test="aruba-error"
      />
    }
  `,
  styles: ['.aruba-error { margin-bottom: var(--space-2); }'],
})
export class ArubaErrorsComponent {
  readonly transmission = input.required<ArubaTransmission>();

  protected readonly errors = computed(() => {
    const row = this.transmission();
    const list: { key: string; code: string; description: string }[] = [];

    if (row.sync_error_code || row.sync_error_description) {
      list.push({
        key: arubaErrorKey(row.sync_error_code ?? '', 'sync'),
        code: row.sync_error_code ?? '',
        description: row.sync_error_description ?? '',
      });
    }

    for (const error of row.async_errors ?? ([] as ArubaAsyncError[])) {
      const { code, description } = arubaErrorOf(error);
      list.push({ key: arubaErrorKey(code, 'async'), code, description });
    }

    return list;
  });
}

/** What happened to an invoice at the SDI, oldest first: every notification with its type, date and result. */
@Component({
  selector: 'app-aruba-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzTagModule, NzTimelineModule, TranslatePipe],
  template: `
    <nz-timeline>
      @if (transmission().aruba_created_at) {
        <nz-timeline-item nzColor="gray">
          {{ 'ARUBA.TIMELINE.created' | translate }}
          <small>{{ transmission().aruba_created_at | date: 'medium' }}</small>
        </nz-timeline-item>
      }
      @for (notification of ordered(); track notification.id) {
        <nz-timeline-item [nzColor]="color(notification)" data-test="aruba-timeline-item">
          <strong>{{ labelKey(notification) | translate }}</strong>
          <small>{{ notification.notified_at | date: 'medium' }}</small>
          @if (notification.result) {
            <div>{{ notification.result }}</div>
          }
          <div class="file">{{ notification.filename }}</div>
        </nz-timeline-item>
      } @empty {
        <nz-timeline-item nzColor="blue" data-test="aruba-timeline-empty">
          {{ 'ARUBA.TIMELINE.waiting' | translate }}
        </nz-timeline-item>
      }
    </nz-timeline>
  `,
  styles: [
    'small { margin-left: var(--space-2); color: var(--text-secondary); } .file { color: var(--text-secondary); word-break: break-all; }',
  ],
})
export class ArubaTimelineComponent {
  readonly transmission = input.required<ArubaTransmission>();

  protected readonly ordered = computed(() =>
    arubaSortNotifications(this.transmission().notifications ?? []),
  );

  protected labelKey(notification: ArubaNotification): string {
    return arubaNotificationKey(notification.notify_type, notification.outcome_code);
  }

  protected color(notification: ArubaNotification): string {
    return (
      (
        {
          NS: 'red',
          MC: 'orange',
          AT: 'orange',
          RC: 'green',
          NE: notification.outcome_code === 'EC02' ? 'red' : 'green',
          DT: 'cyan',
          MT: 'blue',
        } as Record<string, string>
      )[notification.notify_type] ?? 'blue'
    );
  }
}
