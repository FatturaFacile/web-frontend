import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { GrProblem, problemText } from './goods-receiving.problem';

/** Shows the problem of a failed call translated: the `GR.ERR.<code>` text, else what the API answered. */
@Component({
  selector: 'app-gr-problem-alert',
  imports: [NzAlertModule],
  template: `
    @if (message(); as text) {
      <nz-alert class="gap" nzType="error" nzShowIcon [nzMessage]="text" role="alert" data-testid="problem-alert" />
    }
  `,
  styles: '.gap{display:block;margin-bottom:16px}',
})
export class GrProblemAlertComponent {
  readonly problem = input<GrProblem | null>(null);

  private readonly i18n = inject(I18nService);

  protected readonly message = computed(() => {
    const problem = this.problem();
    return problem ? problemText(this.i18n, problem) : null;
  });
}
