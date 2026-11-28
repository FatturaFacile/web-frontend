import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { SoPlant } from '@core';
import { TranslatePipe } from '@shared';

/** The plant the screen works on. */
@Component({
  selector: 'app-solar-plant-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <label class="picker">
      <span>{{ 'solarOm.field.plant' | translate }}</span>
      <nz-select
        nzShowSearch
        [nzAllowClear]="allowClear()"
        class="select"
        data-testid="plant-picker"
        [ngModel]="value()"
        (ngModelChange)="changed.emit($event ?? null)"
      >
        @for (plant of plants(); track plant.id) {
          <nz-option [nzValue]="plant.id" [nzLabel]="plant.code + ' — ' + plant.name"></nz-option>
        }
      </nz-select>
    </label>
  `,
  styles: [
    '.picker{display:flex;flex-direction:column;gap:4px;min-width:280px}.picker>span{font-size:12px;color:rgba(0,0,0,.65)}.select{width:100%}',
  ],
})
export class PlantPickerComponent {
  readonly plants = input.required<SoPlant[]>();
  readonly value = input<string | null>(null);
  readonly allowClear = input(false);
  readonly changed = output<string | null>();
}
