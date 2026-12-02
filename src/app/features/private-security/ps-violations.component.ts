import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PsViolation } from '@core';
import { TranslatePipe } from '@shared';
import { violationKey } from './private-security.util';

/**
 * The credentials that block an assignment: one line per missing, expired, suspended or revoked requirement, with the document, its expiry day and how
 * many days it is overdue. Used wherever the eligibility of a guard is shown (shift planner, dispatch, document ledger).
 */
@Component({
  selector: 'app-ps-violations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    @if (violations().length > 0) {
      <ul class="violations" data-test="violations">
        @for (violation of violations(); track violation.code + (violation.document_type ?? '')) {
          <li data-test="violation">
            <strong>{{ key(violation) | translate }}</strong>
            @if (violation.document_type; as type) {
              — {{ 'PRIVATE_SECURITY.V.document_type.' + type | translate }}
            }
            @if (violation.expiry_date; as expiry) {
              ({{
                'PRIVATE_SECURITY.UI.violation.expiredOn'
                  | translate: { date: expiry, days: violation.days_overdue }
              }})
            }
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './private-security.scss',
})
export class PsViolationsComponent {
  readonly violations = input<readonly PsViolation[]>([]);

  protected key(violation: PsViolation): string {
    return violationKey(violation);
  }
}
