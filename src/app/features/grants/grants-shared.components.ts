import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { GR_PILLARS, GrPillarKey, GrPillarState, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { enumKey, errorText, GrFeedback, pillarReasonKey } from './grants.util';

/** Success or refusal of a write: the refusal is the dictionary text of the API code (`GRANTS.ERR.<code>`). */
@Component({
  selector: 'app-grants-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule],
  template: `
    @if (feedback(); as item) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="item.type"
        [nzMessage]="text(item)"
      ></nz-alert>
    }
  `,
  styles: [':host{display:block}.feedback{margin-bottom:16px}'],
})
export class GrantsFeedbackComponent {
  private readonly i18n = inject(I18nService);

  readonly feedback = input<GrFeedback | null>(null);

  protected text(item: GrFeedback): string {
    return item.type === 'success'
      ? this.i18n.translate(item.key)
      : errorText(item.outcome, (key, params) => this.i18n.translate(key, params));
  }
}

/**
 * Traffic light of the five pillars (semaforo dei 5 pilastri) of one asset: order and down payment, supplier invoices, delivery and IoT
 * interconnection, technical appraisal (GSE ex-post and auditor), F24 quotas and OIC 16 deferral. Each light has a tooltip with its reason.
 */
@Component({
  selector: 'app-grants-pillar-lights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTooltipModule, TranslatePipe],
  template: `
    <div class="pillar-lights" data-test="pillar-lights">
      @for (key of keys; track key) {
        @if (pillars()[key]; as state) {
          <span
            class="pillar-light"
            [class.is-green]="state.light === 'green'"
            [class.is-amber]="state.light === 'amber'"
            [class.is-red]="state.light === 'red'"
            [attr.data-test]="'pillar-' + key"
            [attr.data-light]="state.light"
            nz-tooltip
            [nzTooltipTitle]="tooltip(key, state)"
            role="img"
            [attr.aria-label]="label(key) + ': ' + (lightKey(state) | translate)"
          ></span>
        }
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-block;
      }
      .pillar-lights {
        display: inline-flex;
        gap: 6px;
        align-items: center;
      }
      .pillar-light {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        display: inline-block;
        border: 1px solid rgba(0, 0, 0, 0.15);
      }
      .is-green {
        background: #52c41a;
      }
      .is-amber {
        background: #faad14;
      }
      .is-red {
        background: #f5222d;
      }
    `,
  ],
})
export class GrantsPillarLightsComponent {
  private readonly i18n = inject(I18nService);

  readonly pillars = input.required<Record<GrPillarKey, GrPillarState>>();

  protected readonly keys = GR_PILLARS;

  protected label(key: GrPillarKey): string {
    return this.i18n.translate(enumKey('PILLAR', key));
  }

  protected lightKey(state: GrPillarState): string {
    return enumKey('LIGHT', state.light);
  }

  protected tooltip(key: GrPillarKey, state: GrPillarState): string {
    return `${this.label(key)}: ${this.i18n.translate(pillarReasonKey(state.reason))}`;
  }
}
