import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { SiemTrace } from '../../../core/models/siem.model';
import { componentKey, severityColor, severityKey } from './siem.util';

/**
 * OpenTelemetry trace inspector: the end-to-end timeline of one W3C trace across the components that reported an error (Angular, WPF, Flutter,
 * Laravel API, .NET microservices, queue workers) with the sanitized stack traces. The secrets and personal identifiers were removed when the
 * error was stored.
 */
@Component({
  selector: 'app-siem-trace-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzAlertModule,
    NzDrawerModule,
    NzEmptyModule,
    NzSpinModule,
    NzTagModule,
    NzTimelineModule,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    <nz-drawer
      [nzVisible]="trace() !== null"
      [nzWidth]="780"
      [nzTitle]="'SIEM.TRACE.TITLE' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (trace(); as current) {
          <p>
            {{ 'SIEM.COL.TRACE_ID' | translate }}:
            <code class="mono" data-test="trace-id">{{ current.trace_id }}</code>
          </p>

          <nz-spin [nzSpinning]="loading()">
            @if (current.components.length > 0) {
              <div class="span-chain" data-test="span-chain">
                @for (component of current.components; track component; let last = $last) {
                  <nz-tag nzColor="blue">{{ componentLabel(component) | translate }}</nz-tag>
                  @if (!last) {
                    <span aria-hidden="true">→</span>
                  }
                }
              </div>
            }

            @if (current.timeline.length === 0 && !loading()) {
              <nz-empty [nzNotFoundContent]="'SIEM.TRACE.EMPTY' | translate"></nz-empty>
            }

            <nz-timeline>
              @for (error of current.timeline; track error.id) {
                <nz-timeline-item
                  [nzColor]="error.severity === 'Warning' ? 'orange' : 'red'"
                  [attr.data-test]="'span-' + error.id"
                >
                  <div>
                    <nz-tag [nzColor]="tone(error.severity)">{{
                      severityLabel(error.severity) | translate
                    }}</nz-tag>
                    <nz-tag>{{ componentLabel(error.service_component) | translate }}</nz-tag>
                    @if (error.http_status_code) {
                      <nz-tag>{{ error.http_status_code }}</nz-tag>
                    }
                    <span class="muted"
                      >{{ error.occurred_at | date: 'mediumTime' }} ·
                      {{ 'SIEM.COL.SPAN_ID' | translate }} {{ error.span_id ?? '—' }}</span
                    >
                  </div>
                  <strong>{{ error.exception_class ?? '' }}</strong>
                  <div>{{ error.message }}</div>
                  @if (error.request_route) {
                    <div class="muted mono">{{ error.request_route }}</div>
                  }
                  @if (error.stack_trace_sanitized) {
                    <div class="section-title">{{ 'SIEM.TRACE.STACK' | translate }}</div>
                    <pre class="code-block">{{ error.stack_trace_sanitized }}</pre>
                  }
                </nz-timeline-item>
              }
            </nz-timeline>
          </nz-spin>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class SiemTraceDrawerComponent {
  readonly trace = input<SiemTrace | null>(null);
  readonly loading = input(false);
  readonly closed = output<void>();

  protected componentLabel = componentKey;
  protected severityLabel = severityKey;
  protected tone = severityColor;
}
