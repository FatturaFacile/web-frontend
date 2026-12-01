import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { problemText, SpProblem } from './problem.util';

/** Shows the problem of a failed call translated: the dictionary text of its code, else what the API answered. */
@Component({
  selector: 'app-sp-problem-alert',
  imports: [NzAlertModule],
  template: `
    @if (message(); as text) {
      <nz-alert class="gap" nzType="error" nzShowIcon [nzMessage]="text" data-testid="problem-alert" role="alert"></nz-alert>
    }
  `,
  styles: '.gap{display:block;margin-bottom:16px}',
})
export class ProblemAlertComponent {
  readonly problem = input<SpProblem | null>(null);
  /** Prefix of the error dictionary of the API area (`SUPPLIER_ORDERS.ERROR.`). */
  readonly prefix = input.required<string>();
  /** The dictionary key is the code in upper case. */
  readonly upperCase = input(false);
  readonly fallbackKey = input('SUPPLIER_PORTAL.ACTION_ERROR');

  private readonly i18n = inject(I18nService);

  readonly message = computed(() => {
    const problem = this.problem();
    return problem
      ? problemText(this.i18n, problem, { prefix: this.prefix(), upperCase: this.upperCase(), fallbackKey: this.fallbackKey() })
      : null;
  });
}
