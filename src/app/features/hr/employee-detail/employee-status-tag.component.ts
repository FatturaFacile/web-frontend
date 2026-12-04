import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { HrStatusTagComponent } from '../shared/hr-status-tag.component';
import { periodStatusKey } from './employee-360.utils';

/** Employment status tag that also knows the two period statuses (suspended, parental leave). */
@Component({
  selector: 'app-employee-status-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, HrStatusTagComponent],
  template: `
    @if (periodKey(); as key) {
      <nz-tag [nzColor]="value() === 'suspended' ? 'red' : 'purple'" data-testid="period-status-tag">{{ label() }}</nz-tag>
    } @else {
      <app-hr-status-tag [value]="value()" />
    }
  `,
})
export class EmployeeStatusTagComponent {
  private readonly i18n = inject(I18nService);

  readonly value = input.required<string>();

  protected readonly periodKey = computed(() => periodStatusKey(this.value()));
  protected readonly label = computed(() => {
    const key = this.periodKey();

    return key === null ? this.value() : this.i18n.translate(key);
  });
}
