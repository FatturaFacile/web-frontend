import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AdrLoadApiService, CrossDockOrder } from '@core';
import { AdrLoadPanelComponent, TranslatePipe } from '@shared';

/**
 * Cross-docking with the ADR check (Mod 236): the orders with the ADR badge of the goods consolidated for the outbound door and, for the selected
 * order, the points total against the 1,000 point threshold, the incompatible pairs and the re-check action. The editing of the orders (receive,
 * allocate, ship) stays on the cross-dock orders page.
 */
@Component({
  selector: 'app-wms-cross-dock-adr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AdrLoadPanelComponent, NzAlertModule, NzButtonModule, NzSpinModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <h2>{{ 'ADR_LOAD.ORDERS' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon data-test="error" [nzMessage]="'ADR_LOAD.LOAD_ERROR' | translate"></nz-alert>
    }
    <nz-spin [nzSpinning]="loading()">
      <div class="layout">
        <nz-table #table [nzData]="orders()" [nzShowPagination]="false" nzSize="small" data-test="orders">
          <thead>
            <tr>
              <th>{{ 'ADR_LOAD.NUMBER' | translate }}</th>
              <th>{{ 'ADR_LOAD.INBOUND' | translate }}</th>
              <th>{{ 'ADR_LOAD.OUTBOUND' | translate }}</th>
              <th>{{ 'ADR_LOAD.STATUS' | translate }}</th>
              <th>{{ 'ADR_LOAD.BADGE' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (order of table.data; track order.id) {
              <tr data-test="order-row" [class.selected]="order.id === selectedId()" (click)="select(order.id)">
                <td>{{ order.number }}</td>
                <td>{{ order.inbound_reference }}</td>
                <td>{{ order.outbound_reference }}</td>
                <td>
                  <nz-tag>{{ 'ADR_LOAD.STATUS_' + order.status | translate }}</nz-tag>
                </td>
                <td><app-adr-load-panel [assessment]="order.adr" [compact]="true" /></td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" data-test="empty">{{ 'ADR_LOAD.EMPTY' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <aside>
          @if (selected(); as order) {
            <app-adr-load-panel [assessment]="order.adr" />
            <button nz-button nzType="primary" type="button" data-test="recheck" [disabled]="checking()" (click)="recheck(order.id)">
              {{ 'ADR_LOAD.RECHECK' | translate }}
            </button>
          } @else {
            <p data-test="select-hint">{{ 'ADR_LOAD.SELECT_ORDER' | translate }}</p>
          }
        </aside>
      </div>
    </nz-spin>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: var(--ff-space-4);
    }

    tr.selected {
      background: var(--ff-color-primary-subtle);
    }

    tbody tr {
      cursor: pointer;
    }

    aside {
      display: grid;
      gap: var(--ff-space-3);
      align-content: start;
    }
  `,
})
export class WmsCrossDockAdrComponent implements OnInit {
  private readonly api = inject(AdrLoadApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly orders = signal<CrossDockOrder[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly checking = signal(false);
  protected readonly error = signal(false);
  protected readonly selected = computed(() => this.orders().find((order) => order.id === this.selectedId()) ?? null);

  ngOnInit(): void {
    this.load();
  }

  protected select(id: string): void {
    this.selectedId.set(id);
  }

  protected recheck(id: string): void {
    this.checking.set(true);
    this.error.set(false);
    this.api
      .checkCrossDockAdr(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data }) => {
          this.orders.update((rows) => rows.map((row) => (row.id === data.id ? data : row)));
          this.checking.set(false);
        },
        error: () => {
          this.error.set(true);
          this.checking.set(false);
        },
      });
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .listCrossDockOrders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data }) => {
          this.orders.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
