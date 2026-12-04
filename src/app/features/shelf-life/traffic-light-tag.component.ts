import { Component, computed, input } from '@angular/core';
import { ShelfLifeTrafficLight } from '@core';
import { TranslatePipe } from '@shared';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { trafficLightColor } from './shelf-life.util';

/** Coloured tag of an expiry traffic light (green over 90 days, yellow 30-90, red under 30, black expired). */
@Component({
  selector: 'app-traffic-light-tag',
  imports: [NzTagModule, TranslatePipe],
  template: `
    @if (light(); as value) {
      <nz-tag [nzColor]="color()" [attr.data-light]="value">{{
        'shelfLife.trafficLight.' + value | translate
      }}</nz-tag>
    }
  `,
})
export class TrafficLightTagComponent {
  readonly light = input<ShelfLifeTrafficLight | null | undefined>(null);

  protected readonly color = computed(() => trafficLightColor(this.light()));
}
