import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { FiscalPrintersApiService, isFeatureFlagEnabled, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { FiscalCheckoutComponent } from './fp-checkout.component';
import { FISCAL_PRINTERS_MODULE } from './fiscal-printers.util';

/**
 * Entry point of the fiscal checkout inside the till: a button that appears only when the module is enabled for the member and at
 * least one fiscal device is configured, and that opens the fiscal checkout of the sale just charged.
 */
@Component({
  selector: 'app-fiscal-checkout-launcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FiscalCheckoutComponent, NzButtonModule, TranslatePipe],
  template: `
    @if (available()) {
      <button nz-button type="button" (click)="open.set(true)">
        {{ 'FISCAL_PRINTERS.BTN.fiscal_receipt' | translate }}
      </button>
      <app-fiscal-checkout
        [visible]="open()"
        [posOrderId]="posOrderId()"
        [total]="total()"
        [cashPaid]="cashPaid()"
        (closed)="open.set(false)"
      />
    }
  `,
})
export class FiscalCheckoutLauncherComponent implements OnInit {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly permissions = inject(PermissionsService);

  readonly posOrderId = input.required<string>();
  readonly total = input<string | number>(0);
  readonly cashPaid = input<string | number>(0);

  readonly open = signal(false);
  private readonly hasDevice = signal(false);

  readonly enabled = computed(
    () =>
      isFeatureFlagEnabled(FISCAL_PRINTERS_MODULE) &&
      this.permissions.hasAccess(FISCAL_PRINTERS_MODULE),
  );
  readonly available = computed(() => this.enabled() && this.hasDevice());

  ngOnInit(): void {
    if (this.enabled()) {
      this.api.listDevices({ per_page: 1 }).subscribe({
        next: (response) => this.hasDevice.set(response.data.length > 0),
      });
    }
  }
}
