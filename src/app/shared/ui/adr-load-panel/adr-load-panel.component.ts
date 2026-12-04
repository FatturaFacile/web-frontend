import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AdrLoadAssessment } from '@core/models/adr-load.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

/**
 * ADR assessment of a load (Mod 236). In `compact` mode a badge with the points total (dock appointment drawer, transport order header); the full
 * panel adds the 1,000 point rule, the incompatible pairs of the mixed loading check (ADR 7.5.2) and the warnings. All texts come from the dictionary.
 */
@Component({
  selector: 'app-adr-load-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzProgressModule, NzTagModule, TranslatePipe],
  template: `
    @if (compact()) {
      @if (assessment()?.has_dangerous_goods) {
        <nz-tag data-test="adr-badge" [nzColor]="assessment()?.blocked ? 'error' : 'warning'">
          {{ 'ADR_LOAD.BADGE' | translate }} · {{ points() }}
        </nz-tag>
      }
    } @else {
      <section class="adr-panel" data-test="adr-panel">
        <h4>{{ 'ADR_LOAD.TITLE' | translate }}</h4>
        @if (!assessment()?.has_dangerous_goods) {
          <p data-test="adr-none">{{ 'ADR_LOAD.NO_GOODS' | translate }}</p>
        } @else {
          <div class="adr-points" data-test="adr-points">
            <strong>{{ 'ADR_LOAD.POINTS' | translate }}: {{ points() }}</strong>
            <span>{{ 'ADR_LOAD.POINTS_OF' | translate: { threshold: threshold() } }}</span>
            <nz-progress
              [nzPercent]="percent()"
              [nzShowInfo]="false"
              [nzStatus]="assessment()?.requires_full_adr ? 'exception' : 'normal'"
            ></nz-progress>
            <nz-tag [nzColor]="assessment()?.requires_full_adr ? 'warning' : 'success'" data-test="adr-regime">
              {{ (assessment()?.requires_full_adr ? 'ADR_LOAD.FULL_ADR' : 'ADR_LOAD.EXEMPT') | translate }}
            </nz-tag>
          </div>

          @if (assessment()?.violations?.length) {
            <h5>{{ 'ADR_LOAD.VIOLATIONS' | translate }}</h5>
            <ul class="adr-violations" data-test="adr-violations">
              @for (violation of assessment()?.violations; track $index) {
                <li data-test="adr-violation">
                  <nz-tag [nzColor]="violation.rule === 'prohibited' ? 'error' : 'warning'">
                    {{ 'ADR_LOAD.RULE_' + violation.rule | translate }}
                  </nz-tag>
                  {{
                    'ADR_LOAD.PAIR'
                      | translate
                        : {
                            a: violation.un_number_a,
                            class_a: violation.class_a,
                            b: violation.un_number_b,
                            class_b: violation.class_b,
                          }
                  }}
                  <small>{{ violation.reason }}</small>
                </li>
              }
            </ul>
          } @else {
            <p data-test="adr-compatible">{{ 'ADR_LOAD.COMPATIBLE' | translate }}</p>
          }

          @if (assessment()?.blocked) {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-test="adr-blocked"
              [nzMessage]="'ADR_LOAD.BLOCKED' | translate"
            ></nz-alert>
          }

          @for (warning of assessment()?.warnings; track warning.code) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              data-test="adr-warning"
              [nzMessage]="warning.text"
            ></nz-alert>
          }
        }
      </section>
    }
  `,
  styles: `
    .adr-panel {
      display: grid;
      gap: var(--ff-space-2);
    }

    .adr-violations {
      margin: 0;
      padding-left: var(--ff-space-4);
    }

    small {
      display: block;
      color: var(--ff-color-text-muted);
    }
  `,
})
export class AdrLoadPanelComponent {
  readonly assessment = input<AdrLoadAssessment | null | undefined>(null);
  readonly compact = input(false);

  protected readonly points = computed(() => Math.round((this.assessment()?.total_points ?? 0) * 100) / 100);
  protected readonly threshold = computed(() => this.assessment()?.threshold ?? 1000);
  protected readonly percent = computed(() => {
    const threshold = this.threshold();

    return threshold > 0 ? Math.min(100, Math.round((this.points() / threshold) * 100)) : 0;
  });
}
