import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { SfpAssessment } from '@core';
import { TranslatePipe } from '@shared';
import { remedyKey, statusColor, summarizeAssessment } from './financial-planning.util';
import { SfpNumberPipe } from './sfp-number.pipe';

/** Traffic light card of one covenant or statutory check: status, worst value, first breach or warning month, legal basis and remedy. */
@Component({
  selector: 'app-sfp-assessment-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SfpNumberPipe, TranslatePipe, NzBadgeModule, NzCardModule, NzTagModule, NzTooltipModule],
  template: `
    <nz-card class="card" [class]="'status-' + assessment().status" nzSize="small" [attr.data-testid]="'sfp-assess-' + assessment().code" [attr.data-status]="assessment().status">
      <div class="head">
        <nz-badge [nzColor]="color()"></nz-badge>
        <strong
          nz-tooltip
          [nzTooltipTitle]="'sfp.assess.' + assessment().code + '.note' | translate"
          tabindex="0"
          [attr.aria-label]="('sfp.assess.' + assessment().code + '.title' | translate) + ': ' + ('sfp.assess.' + assessment().code + '.note' | translate)"
        >
          {{ 'sfp.assess.' + assessment().code + '.title' | translate }}
        </strong>
        <nz-tag class="status" [nzColor]="color()" data-testid="sfp-assess-status">{{ 'sfp.msg.status.' + assessment().status | translate }}</nz-tag>
      </div>
      <dl class="facts">
        <dt>{{ 'sfp.msg.worst_value' | translate }}</dt>
        <dd data-testid="sfp-assess-worst">
          @switch (summary().value) {
            @case ('unbounded') {
              {{ 'sfp.msg.unbounded' | translate }}
            }
            @case ('none') {
              {{ 'sfp.msg.no_debt_service' | translate }}
            }
            @default {
              {{ assessment().worst_value | sfpNumber: digits() }}
            }
          }
        </dd>
        <dt>{{ 'sfp.covenant.threshold' | translate }}</dt>
        <dd>{{ 'sfp.comparator.' + assessment().comparator | translate }}: {{ assessment().threshold | sfpNumber: digits() }}</dd>
      </dl>
      <p class="timing" data-testid="sfp-assess-timing">{{ summary().messageKey | translate: (summary().params ?? {}) }}</p>
      <p class="legal"><span class="caption">{{ 'sfp.msg.legal_basis' | translate }}:</span> {{ 'sfp.assess.' + assessment().code + '.legal' | translate }}</p>
      @if (remedy(); as key) {
        <div class="remedy" data-testid="sfp-assess-remedy">
          <strong>{{ 'sfp.msg.remediation' | translate }}</strong>
          <p>{{ key | translate }}</p>
        </div>
      }
    </nz-card>
  `,
  styles: `
    .card {
      height: 100%;
      border-left: 4px solid transparent;
    }
    .status-green {
      border-left-color: #52c41a;
    }
    .status-amber {
      border-left-color: #faad14;
    }
    .status-red {
      border-left-color: #f5222d;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .status {
      margin-left: auto;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 2px 12px;
      margin: 0 0 8px;
    }
    .facts dd {
      margin: 0;
    }
    .legal,
    .timing {
      margin: 0 0 6px;
    }
    .caption {
      opacity: 0.7;
    }
    .remedy p {
      margin: 4px 0 0;
    }
  `,
})
export class AssessmentCardComponent {
  readonly assessment = input.required<SfpAssessment>();

  protected readonly color = computed(() => statusColor(this.assessment().status));
  protected readonly summary = computed(() => summarizeAssessment(this.assessment()));
  protected readonly digits = signal(2);
  protected readonly remedy = computed(() => remedyKey(this.assessment().code, this.assessment().status));
}
