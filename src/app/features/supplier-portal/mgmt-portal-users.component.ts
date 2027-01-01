import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProcurementApiService, ProcurementSupplier } from '@core';
import { TranslatePipe } from '@shared';
import { PortalUsersPanelComponent } from './qualification/portal-users-panel.component';
import { QualificationStore } from './qualification/qualification.store';

/** The people of a supplier who can sign in: choose the supplier, then invite, suspend, reactivate or invite again. */
@Component({
  selector: 'app-mgmt-portal-users',
  imports: [PortalUsersPanelComponent, TranslatePipe],
  providers: [QualificationStore],
  template: `
    <label for="portal-users-supplier">{{ 'SUPPLIER_PORTAL_MGMT.SUPPLIER' | translate }}</label>
    <select id="portal-users-supplier" (change)="select($event)">
      <option value="">-</option>
      @for (supplier of suppliers(); track supplier.id) {
        <option [value]="supplier.id">{{ supplier.company_name }}</option>
      }
    </select>
    @if (supplierId(); as id) {
      <app-portal-users-panel [supplierId]="id" />
    }
  `,
})
export class MgmtPortalUsersComponent implements OnInit {
  private readonly procurement = inject(ProcurementApiService);
  private readonly store = inject(QualificationStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly suppliers = signal<ProcurementSupplier[]>([]);
  readonly supplierId = signal<string | null>(null);

  ngOnInit(): void {
    this.procurement
      .getSuppliers({ per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.suppliers.set(response.data) });
  }

  select(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    this.supplierId.set(id || null);
    if (id) {
      this.store.clearError();
      this.store.loadPortalUsers(id);
    }
  }
}
