import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CONSIGNMENT_LOT_STATUSES,
  CONSIGNMENT_TRAFFIC_LIGHTS,
  ConsignmentStockDirection,
  ConsignmentLot,
  ConsignmentLotStatus,
  ConsignmentTrafficLight,
} from '@core';
import { TranslatePipe } from '@shared';
import { ConsignmentConsumptionFormComponent } from './consignment-consumption-form.component';
import { ConsignmentWarehouseSelectComponent } from './consignment-selects.component';
import { ConsignmentLotsStore } from './consignment-stock.stores';
import {
  activeFilters,
  ddtRoute,
  deadlineLabel,
  documentRoute,
  isOpenLot,
  trafficLightColor,
} from './consignment-stock.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
  link: string[] | null;
}

/**
 * Lot positions (one per DDT line) with the traffic light of the statutory one year limit. Row actions: declare the consumption (drawer), register the
 * return of the goods (modal) and force the invoice of an expired lot (confirmed).
 */
@Component({
  selector: 'app-consignment-lots-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConsignmentConsumptionFormComponent,
    ConsignmentWarehouseSelectComponent,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [ConsignmentLotsStore],
  styleUrl: './consignment-stock.scss',
  template: `
    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        [nzDescription]="notice.link ? linkTpl : null"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
      <ng-template #linkTpl>
        <a [routerLink]="notice.link" data-test="document-link">{{
          'CONSIGNMENT.UI.open_document' | translate
        }}</a>
      </ng-template>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.load_error' | translate)"
      ></nz-alert>
    }

    @if (showFilters()) {
      <div class="toolbar">
        <label class="field">
          <span>{{ 'CONSIGNMENT.UI.f_traffic_light' | translate }}</span>
          <nz-select nzAllowClear data-test="filter-light" [(ngModel)]="light">
            @for (value of lights; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'CONSIGNMENT.V.TRAFFIC_LIGHT.' + value | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'CONSIGNMENT.UI.f_status' | translate }}</span>
          <nz-select nzAllowClear data-test="filter-status" [(ngModel)]="status">
            @for (value of statuses; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'CONSIGNMENT.V.LOT_STATUS.' + value | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <button nz-button type="button" data-test="apply" (click)="reload(1)">
          {{ 'CONSIGNMENT.UI.search' | translate }}
        </button>
        <span class="legend" data-test="legend">
          <nz-tag nzColor="red">{{ store.redCount() }}</nz-tag>
          <nz-tag nzColor="orange">{{ store.amberCount() }}</nz-tag>
        </span>
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="lots-table"
        [nzData]="store.items()"
        [nzFrontPagination]="false"
        [nzTotal]="store.meta()?.total ?? store.items().length"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzNoResult]="'CONSIGNMENT.UI.empty' | translate"
        (nzPageIndexChange)="reload($event)"
      >
        <thead>
          <tr>
            <th>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_ddt' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_batch' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_open_qty' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_unit_price' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_deadline' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_traffic_light' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_status' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (lot of store.items(); track lot.id) {
            <tr [attr.data-light]="lot.traffic_light">
              <td>{{ lot.partner_name }}</td>
              <td>
                <a [routerLink]="ddtLink(lot)" data-test="ddt-link">{{ lot.ddt_number }}</a>
                <div class="hint">{{ lot.ddt_date }}</div>
              </td>
              <td>{{ lot.sku }} — {{ lot.product_name }}</td>
              <td>{{ lot.batch_or_serial_number ?? '' }}</td>
              <td class="num">{{ lot.remaining_open_qty_at_partner | number: '1.0-3' }}</td>
              <td class="num">{{ lot.agreed_unit_price_at_delivery | number: '1.2-4' }}</td>
              <td>{{ lot.statutory_1year_deadline_date }}</td>
              <td>
                <nz-tag [nzColor]="lightColor(lot.traffic_light)" data-test="traffic-light">
                  @let label = deadline(lot.days_remaining);
                  {{ 'CONSIGNMENT.V.TRAFFIC_LIGHT.' + lot.traffic_light | translate }} ·
                  {{ label.key | translate: label.params }}
                </nz-tag>
              </td>
              <td>{{ 'CONSIGNMENT.V.LOT_STATUS.' + lot.status | translate }}</td>
              <td class="row-actions">
                @if (isOpen(lot)) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="declare"
                    (click)="declare(lot)"
                  >
                    {{ 'CONSIGNMENT.UI.declare_consumption' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="return"
                    (click)="openReturn(lot)"
                  >
                    {{ 'CONSIGNMENT.UI.register_return' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="force-invoice"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'CONSIGNMENT.UI.force_invoice_confirm' | translate"
                    (nzOnConfirm)="forceInvoice(lot)"
                  >
                    {{ 'CONSIGNMENT.UI.force_invoice' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="760"
      [nzVisible]="declaring() !== null"
      [nzTitle]="'CONSIGNMENT.UI.declare_consumption' | translate"
      (nzOnClose)="closeDeclaration()"
    >
      <ng-container *nzDrawerContent>
        <app-consignment-consumption-form
          [agreementId]="declaring()?.agreement_id ?? null"
          [productId]="declaring()?.product_id ?? null"
          (declared)="changed.emit(); reload()"
        />
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="returning() !== null"
      [nzTitle]="'CONSIGNMENT.UI.register_return' | translate"
      [nzOkText]="'CONSIGNMENT.UI.register_return' | translate"
      [nzCancelText]="'CONSIGNMENT.UI.cancel' | translate"
      [nzOkDisabled]="returnWarehouse() === null || (returnQty() ?? 0) <= 0"
      (nzOnOk)="registerReturn()"
      (nzOnCancel)="returning.set(null)"
    >
      <ng-container *nzModalContent>
        @if (returning(); as lot) {
          <p class="hint">{{ lot.ddt_number }} — {{ lot.product_name }}</p>
          <div class="form-grid">
            <div class="field wide">
              <span>{{
                (lot.direction === 'inbound_from_supplier'
                  ? 'CONSIGNMENT.UI.return_destination_supplier'
                  : 'CONSIGNMENT.UI.return_destination'
                ) | translate
              }}</span>
              <app-consignment-warehouse-select
                testId="return-warehouse"
                [(value)]="returnWarehouse"
              />
            </div>
            <label class="field">
              <span>{{ 'CONSIGNMENT.UI.col_qty' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                data-test="return-qty"
                [nzMax]="lot.remaining_open_qty_at_partner"
                [ngModel]="returnQty()"
                (ngModelChange)="returnQty.set($event)"
              ></nz-input-number>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ConsignmentLotsPanelComponent {
  protected readonly store = inject(ConsignmentLotsStore);

  /** Fixed direction of the panel (dashboard tabs); `null` shows both. */
  readonly direction = input<ConsignmentStockDirection | null>(null);
  readonly agreementId = input<string | null>(null);
  readonly showFilters = input(false);
  /** Emitted after a write so the host can refresh its figures. */
  readonly changed = output<void>();

  protected readonly lights = CONSIGNMENT_TRAFFIC_LIGHTS;
  protected readonly statuses = CONSIGNMENT_LOT_STATUSES;
  protected readonly isOpen = isOpenLot;
  protected readonly lightColor = trafficLightColor;

  protected light: ConsignmentTrafficLight | null = null;
  protected status: ConsignmentLotStatus | null = null;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly declaring = signal<ConsignmentLot | null>(null);
  protected readonly returning = signal<ConsignmentLot | null>(null);
  protected readonly returnWarehouse = signal<string | null>(null);
  protected readonly returnQty = signal<number | null>(null);

  constructor() {
    effect(() => {
      this.direction();
      this.agreementId();
      untracked(() => void this.reload(1));
    });
  }

  protected ddtLink(lot: ConsignmentLot): string[] {
    return ddtRoute(lot.source_delivery_note_ddt_id);
  }

  protected readonly deadline = deadlineLabel;

  protected reload(page = this.store.filters().page ?? 1): Promise<void> {
    return this.store.load(
      activeFilters({
        direction: this.direction() ?? undefined,
        agreement_id: this.agreementId() ?? undefined,
        traffic_light: this.light ?? undefined,
        status: this.status ?? undefined,
        page,
      }),
    );
  }

  protected declare(lot: ConsignmentLot): void {
    this.declaring.set(lot);
  }

  protected closeDeclaration(): void {
    this.declaring.set(null);
  }

  protected openReturn(lot: ConsignmentLot): void {
    this.returnWarehouse.set(null);
    this.returnQty.set(lot.remaining_open_qty_at_partner);
    this.returning.set(lot);
  }

  protected async registerReturn(): Promise<void> {
    const lot = this.returning();
    const warehouse = this.returnWarehouse();
    const quantity = this.returnQty();
    if (lot === null || warehouse === null || quantity === null) {
      return;
    }
    const outcome = await this.store.registerReturn(lot.agreement_id, {
      destination_warehouse_id: warehouse,
      lines: [{ lot_position_id: lot.id, product_id: lot.product_id, quantity }],
    });
    if (outcome.ok) {
      this.returning.set(null);
      this.changed.emit();
    }
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'CONSIGNMENT.UI.return_registered', text: null, link: null }
        : {
            type: 'error',
            key: 'CONSIGNMENT.UI.save_error',
            text: outcome.problem?.detail ?? null,
            link: null,
          },
    );
  }

  protected async forceInvoice(lot: ConsignmentLot): Promise<void> {
    const outcome = await this.store.forceInvoice(lot.id);
    if (outcome.ok) {
      this.changed.emit();
    }
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key: 'CONSIGNMENT.UI.invoice_forced',
            text: null,
            link: documentRoute(outcome.value?.generated_document_type ?? null),
          }
        : {
            type: 'error',
            key: 'CONSIGNMENT.UI.save_error',
            text: outcome.problem?.detail ?? null,
            link: null,
          },
    );
  }
}
