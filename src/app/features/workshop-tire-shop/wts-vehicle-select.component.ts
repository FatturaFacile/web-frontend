import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { WorkshopTireShopApiService, WtsVehicle } from '@core';
import { vehicleLabel } from './workshop-tire-shop.util';

/** Vehicle picker (server side search by plate, VIN, make or model over the vehicle registry). */
@Component({
  selector: 'app-wts-vehicle-select',
  imports: [FormsModule, NzSelectModule],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="wts-select"
      [nzId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="pick($event)"
      (nzOnSearch)="search($event)"
    >
      @for (vehicle of vehicles(); track vehicle.id) {
        @if (vehicle.id !== excludeId()) {
          <nz-option [nzValue]="vehicle.id" [nzLabel]="label(vehicle)"></nz-option>
        }
      }
    </nz-select>
  `,
})
export class WtsVehicleSelectComponent {
  private readonly api = inject(WorkshopTireShopApiService);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('wts-vehicle');
  /** A vehicle the list leaves out (the courtesy car is never the vehicle of the order). */
  readonly excludeId = input<string | null>(null);
  /** The whole vehicle that was picked, for the screens that prefill from it (customer, tire sizes). */
  readonly vehicleChange = output<WtsVehicle | null>();

  protected readonly vehicles = signal<WtsVehicle[]>([]);

  constructor() {
    void this.search('');
    // A vehicle chosen from outside (a deep link, a loaded order) must be one of the options to show its label.
    effect(() => {
      const id = this.value();
      if (id) {
        void this.ensure(id);
      }
    });
  }

  protected label(vehicle: WtsVehicle): string {
    return vehicleLabel(vehicle);
  }

  protected pick(id: string | null): void {
    this.value.set(id ?? null);
    this.vehicleChange.emit(this.vehicles().find((vehicle) => vehicle.id === id) ?? null);
  }

  private async ensure(id: string): Promise<void> {
    if (this.vehicles().some((vehicle) => vehicle.id === id)) {
      return;
    }
    try {
      const vehicle = (await firstValueFrom(this.api.getVehicle(id))).data;
      this.vehicles.update((list) => [vehicle, ...list]);
    } catch {
      // The option stays missing: the select shows the raw id.
    }
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listVehicles({ search: term, per_page: 20 }));
      this.vehicles.set(page.data);
    } catch {
      this.vehicles.set([]);
    }
  }
}
