import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';
import {
  InventoryPeriodClosing,
  InventoryPeriodClosingApiService,
  InventoryPeriodClosingFilterParams,
  ListFacade,
} from '@core';

/** Paginated inventory period closings. A 403 on the list hides the close / reopen actions. */
@Injectable()
export class PeriodClosingFacade extends ListFacade<InventoryPeriodClosing, InventoryPeriodClosingFilterParams> {
  private readonly api = inject(InventoryPeriodClosingApiService);
  readonly forbidden = signal(false);

  constructor() {
    super();
  }

  protected override fetch(params: InventoryPeriodClosingFilterParams) {
    return this.api.list(params).pipe(
      tap({
        next: () => this.forbidden.set(false),
        error: (err: unknown) => this.forbidden.set(err instanceof HttpErrorResponse && err.status === 403),
      }),
    );
  }
}
