import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CpqConfiguratorApiService, CpqInstance, CpqProductionHandoff } from '@core';
import { TranslatePipe } from '@shared';
import { CpqFailure, failureOf, numberOrNull } from './cpq-format';

/**
 * Production hand-off of a configured instance: releases its BOM, generates its routing and plans a production order
 * with both, then lists the orders already planned from the instance.
 */
@Component({
  selector: 'app-cpq-production-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="instance() !== null"
      [nzWidth]="640"
      [nzTitle]="('CPQ_CONFIGURATOR.PRODUCTION.TITLE' | translate) + ' · ' + (instance()?.part_number ?? '')"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <p>{{ 'CPQ_CONFIGURATOR.PRODUCTION.HINT' | translate }}</p>

        @if (failure(); as problem) {
          <nz-alert
            class="gap"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.key ? (problem.key | translate) : (problem.detail ?? ('CPQ_CONFIGURATOR.ERR.GENERIC' | translate))"
            [nzDescription]="missingCenters(problem)"
          ></nz-alert>
        }
        @if (done()) {
          <nz-alert class="gap" nzType="success" nzShowIcon [nzMessage]="'CPQ_CONFIGURATOR.PRODUCTION.DONE' | translate"></nz-alert>
        }

        <div class="form">
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.QUANTITY' | translate }}
            <nz-input-number [nzMin]="0.0001" [ngModel]="quantity()" (ngModelChange)="quantity.set(asNumber($event))"></nz-input-number>
          </label>
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.START' | translate }}
            <input nz-input type="date" [ngModel]="start()" (ngModelChange)="start.set($event)" />
          </label>
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.END' | translate }}
            <input nz-input type="date" [ngModel]="end()" (ngModelChange)="end.set($event)" />
          </label>
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.SALES_ORDER' | translate }}
            <input nz-input [ngModel]="salesOrderId()" (ngModelChange)="salesOrderId.set($event)" />
          </label>
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.QUOTE' | translate }}
            <input nz-input [ngModel]="quoteId()" (ngModelChange)="quoteId.set($event)" />
          </label>
          <label>
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.NOTES' | translate }}
            <textarea nz-input rows="2" maxlength="2000" [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea>
          </label>
          <button nz-button nzType="primary" [nzLoading]="saving()" [disabled]="quantity() === null || quantity() === 0" (click)="handOff()">
            {{ 'CPQ_CONFIGURATOR.PRODUCTION.HAND_OFF' | translate }}
          </button>
        </div>

        <h4>{{ 'CPQ_CONFIGURATOR.PRODUCTION.ORDERS' | translate }}</h4>
        <nz-table [nzData]="orders()" nzSize="small" [nzShowPagination]="false" [nzLoading]="loading()">
          <thead>
            <tr>
              <th>{{ 'CPQ_CONFIGURATOR.PRODUCTION.ORDER_NUMBER' | translate }}</th>
              <th>{{ 'CPQ_CONFIGURATOR.PRODUCTION.QUANTITY' | translate }}</th>
              <th>{{ 'CPQ_CONFIGURATOR.PRODUCTION.START' | translate }}</th>
              <th>{{ 'CPQ_CONFIGURATOR.PRODUCTION.END' | translate }}</th>
              <th>{{ 'CPQ_CONFIGURATOR.PRODUCTION.ORDER_STATUS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (order of orders(); track order.id) {
              <tr>
                <td>{{ order.order_number }}</td>
                <td>{{ order.quantity }}</td>
                <td>{{ order.planned_start_date }}</td>
                <td>{{ order.planned_end_date }}</td>
                <td>
                  <nz-tag>{{ order.order_status }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (orders().length === 0 && !loading()) {
          <nz-empty [nzNotFoundContent]="'CPQ_CONFIGURATOR.PRODUCTION.EMPTY' | translate"></nz-empty>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 12px;
    }
    .form {
      display: grid;
      gap: 12px;
      margin-bottom: 24px;
    }
    label {
      display: grid;
      gap: 4px;
    }
  `,
})
export class CpqProductionDrawerComponent {
  private readonly api = inject(CpqConfiguratorApiService);

  readonly instance = input<CpqInstance | null>(null);
  readonly closed = output<void>();
  readonly handedOff = output<CpqProductionHandoff>();

  readonly orders = signal<CpqProductionHandoff[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly done = signal(false);
  readonly failure = signal<CpqFailure | null>(null);
  readonly quantity = signal<number | null>(1);
  readonly start = signal('');
  readonly end = signal('');
  readonly salesOrderId = signal('');
  readonly quoteId = signal('');
  readonly notes = signal('');

  constructor() {
    effect(() => {
      const current = this.instance();
      this.failure.set(null);
      this.done.set(false);
      if (current !== null) {
        void this.loadOrders(current.id);
      }
    });
  }

  asNumber(value: number | string | null): number | null {
    return numberOrNull(value);
  }

  /** The codes of the work centres the routing needs and the plant does not have yet. */
  missingCenters(problem: CpqFailure): string {
    return (problem.errors['work_centers'] ?? []).join(', ');
  }

  async handOff(): Promise<void> {
    const current = this.instance();
    const quantity = this.quantity();
    if (current === null || quantity === null) {
      return;
    }

    this.saving.set(true);
    this.failure.set(null);
    this.done.set(false);
    try {
      const response = await firstValueFrom(
        this.api.handOffInstanceToProduction(current.id, {
          quantity,
          planned_start_date: this.start() || null,
          planned_end_date: this.end() || null,
          sales_order_id: this.salesOrderId().trim() || null,
          quote_id: this.quoteId().trim() || null,
          notes: this.notes().trim() || null,
        }),
      );
      this.done.set(true);
      this.handedOff.emit(response.data);
      await this.loadOrders(current.id);
    } catch (error) {
      this.failure.set(failureOf(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async loadOrders(instanceId: string): Promise<void> {
    this.loading.set(true);
    try {
      this.orders.set((await firstValueFrom(this.api.getInstanceProductionOrders(instanceId))).data);
    } catch (error) {
      this.failure.set(failureOf(error));
    } finally {
      this.loading.set(false);
    }
  }
}
