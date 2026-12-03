import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { IaAccountingStandard, IaAllocationMethod, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { IA_METHODS, IA_STANDARDS, monthOptions, yearOptions } from './industrial-accounting.util';

/**
 * Period (year / month), methodology (CH BAB / FER or IT OIC 13) and allocation method (step-down or reciprocal) selectors shared by the pages of the
 * module. It writes the selection into the store and tells the page to reload.
 */
@Component({
  selector: 'app-ia-period-bar',
  imports: [FormsModule, NzSegmentedModule, NzSelectModule, TranslatePipe],
  template: `
    <div class="ia-toolbar" data-testid="ia-period-bar">
      <nz-select
        class="ia-year"
        [ngModel]="store.year()"
        (ngModelChange)="onPeriod($event, store.month())"
        [attr.aria-label]="'ica.period.year' | translate"
        data-testid="ia-year"
      >
        @for (year of years; track year) {
          <nz-option [nzValue]="year" [nzLabel]="'' + year" />
        }
      </nz-select>
      <nz-select
        class="ia-month"
        [ngModel]="store.month()"
        (ngModelChange)="onPeriod(store.year(), $event)"
        [attr.aria-label]="'ica.period.month' | translate"
        data-testid="ia-month"
      >
        @for (month of months; track month) {
          <nz-option [nzValue]="month" [nzLabel]="'ica.month.' + month | translate" />
        }
      </nz-select>
      <nz-segmented
        [nzOptions]="standardOptions()"
        [ngModel]="store.standard()"
        (ngModelChange)="onStandard($event)"
        data-testid="ia-standard"
      />
      @if (showMethod()) {
        <nz-segmented
          [nzOptions]="methodOptions()"
          [ngModel]="store.method()"
          (ngModelChange)="onMethod($event)"
          data-testid="ia-method"
        />
      }
      <ng-content />
    </div>
  `,
  styles: [
    '.ia-toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:16px}.ia-year{width:96px}.ia-month{width:150px}',
  ],
})
export class IaPeriodBarComponent {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);
  readonly showMethod = input<boolean>(false);
  readonly changed = output<void>();

  protected readonly years = yearOptions();
  protected readonly months = monthOptions();

  protected readonly standardOptions = computed(() =>
    IA_STANDARDS.map((value) => ({ value, label: this.i18n.translate(`ica.standard.${value}`) })),
  );

  protected readonly methodOptions = computed(() =>
    IA_METHODS.map((value) => ({ value, label: this.i18n.translate(`ica.method.${value}`) })),
  );

  protected onPeriod(year: number, month: number): void {
    this.store.setPeriod(year, month);
    this.changed.emit();
  }

  protected onStandard(standard: IaAccountingStandard): void {
    this.store.setStandard(standard);
    this.changed.emit();
  }

  protected onMethod(method: IaAllocationMethod): void {
    this.store.setMethod(method);
    this.changed.emit();
  }
}
