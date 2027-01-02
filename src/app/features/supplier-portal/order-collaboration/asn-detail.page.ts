import { Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { OrderCollaborationApiService } from '@data-access/supplier-portal/order-collaboration-api.service';
import { canStartReceiving } from '@domain/supplier-portal/order-collaboration.models';
import { DateFormatPipe, DecimalFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { ASN_COLORS, asnStatusKey, unitTypeKey } from '../shared/sp-labels';
import { OrderCollaborationStore } from './order-collaboration.store';

/**
 * One incoming shipping notice: header, lines with lots and expiry, logistic units by SSCC and the receiving data the warehouse
 * books the goods from (with the actions that move the notice to receiving or link a posted goods receipt).
 */
@Component({
  selector: 'app-asn-detail-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OrderCollaborationStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'SUPPLIER_ORDERS.PAGE_TITLE.ASN' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/order-collaboration/asns">{{ 'COMMON.BACK' | translate }}</a>
    </app-page-header>

    <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_ORDERS.ERROR." [upperCase]="true" />

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.asn(); as asn) {
        <nz-card class="gap">
          <dl class="facts">
            <dt>{{ 'COMMON.STATUS' | translate }}</dt>
            <dd><nz-tag [nzColor]="colors[asn.status]" data-testid="status-tag">{{ statusKey(asn.status) | translate }}</nz-tag></dd>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUPPLIER' | translate }}</dt>
            <dd>{{ asn.supplierName }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | translate }}</dt>
            <dd>
              <a [routerLink]="['/purchases/orders']" [queryParams]="{ search: asn.purchaseOrderNumber }">{{ asn.purchaseOrderNumber }}</a>
            </dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | translate }}</dt>
            <dd>{{ asn.supplierDdtNumber }} {{ asn.supplierDdtDate | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.SHIP_DATE' | translate }}</dt>
            <dd>{{ asn.shipDate | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.EXPECTED_ARRIVAL' | translate }}</dt>
            <dd>{{ asn.expectedArrivalDate | appDate: 'shortDate' }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.CARRIER' | translate }}</dt>
            <dd>{{ asn.carrierName }} {{ asn.trackingNumber }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.PACKAGES' | translate }}</dt>
            <dd>{{ asn.packagesCount }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | translate }}</dt>
            <dd>{{ asn.grossWeightKg | appDecimal: 3 }}</dd>
            @if (asn.cancelReason) {
              <dt>{{ 'SUPPLIER_ORDERS.ASN.CANCEL_REASON' | translate }}</dt>
              <dd>{{ asn.cancelReason }}</dd>
            }
            @if (asn.notes) {
              <dt>{{ 'SUPPLIER_ORDERS.ASN.NOTES' | translate }}</dt>
              <dd>{{ asn.notes }}</dd>
            }
          </dl>
          <button nz-button type="button" class="doc" (click)="download(asn, 'packing-list')" data-testid="packing-list">
            {{ 'SUPPLIER_ORDERS.ASN.DOWNLOAD_PACKING_LIST' | translate }}
          </button>
          @if (asn.units.length > 0) {
            <button nz-button type="button" class="doc" (click)="download(asn, 'sscc-labels')" data-testid="sscc-labels">
              {{ 'SUPPLIER_ORDERS.ASN.PRINT_SSCC_LABELS' | translate }}
            </button>
          }
          @if (canStart()) {
            <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="startReceiving()" data-testid="start-receiving">
              {{ 'SUPPLIER_ORDERS.ACTION.START_RECEIVING' | translate }}
            </button>
          }
        </nz-card>

        <nz-card class="gap" [nzTitle]="'SUPPLIER_ORDERS.ASN.LINES' | translate">
          <nz-table #lines nzSize="small" [nzData]="asn.lines" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.WORKSPACE.DESCRIPTION' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.QTY_SHIPPED' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.QTY_RECEIVED' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.LOT' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.PRODUCTION_DATE' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.LOT_EXPIRY' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines.data; track line.id) {
                <tr data-testid="asn-line">
                  <td>{{ line.lineNumber }}</td>
                  <td>{{ line.itemSku }} {{ line.description }}</td>
                  <td>{{ line.quantityShipped | appDecimal: 4 }} {{ line.uom }}</td>
                  <td>{{ line.quantityReceived | appDecimal: 4 }}</td>
                  <td>{{ line.supplierLotNumber }}</td>
                  <td>{{ line.productionDate | appDate: 'shortDate' }}</td>
                  <td>{{ line.lotExpiryDate | appDate: 'shortDate' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <nz-card class="gap" [nzTitle]="'SUPPLIER_ORDERS.ASN.UNITS' | translate">
          <nz-table #units nzSize="small" [nzData]="asn.units" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SUPPLIER_ORDERS.ASN.SSCC' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.UNIT_TYPE' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.PACKED_QUANTITY' | translate }}</th>
                <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
              </tr>
            </thead>
            <tbody>
              @for (unit of units.data; track unit.id) {
                <tr data-testid="asn-unit">
                  <td>{{ unit.sscc }}</td>
                  <td>{{ unitType(unit.unitType) | translate }}</td>
                  <td>{{ unit.grossWeightKg | appDecimal: 3 }}</td>
                  <td>
                    @for (packed of unit.lines; track packed.lineNumber) {
                      <span class="packed">#{{ packed.lineNumber }}: {{ packed.quantity | appDecimal: 4 }}</span>
                    }
                  </td>
                  <td>
                    <button nz-button nzSize="small" type="button" (click)="useUnit(unit.sscc)" data-testid="use-unit">
                      {{ 'SUPPLIER_ORDERS.ACTION.USE_FOR_RECEIPT' | translate }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="empty">-</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }

      @if (store.receiving(); as receiving) {
        <nz-card class="gap" [nzTitle]="'SUPPLIER_ORDERS.PAGE_TITLE.RECEIVING_LOOKUP' | translate" data-testid="receiving">
          <p>
            @if (receiving.receivable) {
              <nz-tag nzColor="green">{{ 'SUPPLIER_ORDERS.ASN.RECEIVABLE' | translate }}</nz-tag>
            } @else {
              <nz-tag nzColor="orange">{{ 'SUPPLIER_ORDERS.ASN.NOT_RECEIVABLE' | translate }}</nz-tag>
            }
            @if (receiving.logisticUnit; as unit) {
              <nz-tag>{{ 'SUPPLIER_ORDERS.ASN.SSCC' | translate }}: {{ unit.sscc }}</nz-tag>
            }
            <strong>{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | translate }}:</strong> {{ receiving.receipt.supplierDeliveryNoteRef }}
          </p>
          <nz-table #receipt nzSize="small" [nzData]="receiving.lines" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.WORKSPACE.DESCRIPTION' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.QTY_EXPECTED' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.QTY_RECEIVED' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.LOT' | translate }}</th>
                <th>{{ 'SUPPLIER_ORDERS.ASN.LOT_EXPIRY' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of receipt.data; track line.asnLineId) {
                <tr data-testid="receiving-line">
                  <td>{{ line.lineNumber }}</td>
                  <td>{{ line.sku }} {{ line.description }}</td>
                  <td>{{ line.quantityExpected | appDecimal: 4 }} {{ line.uom }}</td>
                  <td>{{ line.quantityReceived | appDecimal: 4 }}</td>
                  <td>{{ line.lotNumber }}</td>
                  <td>{{ line.expirationDate | appDate: 'shortDate' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }

      @if (store.asn(); as asn) {
        @if (asn.status === 'SUBMITTED' || asn.status === 'RECEIVING') {
          <form class="link" [formGroup]="linkForm" (ngSubmit)="linkReceipt()">
            <label for="asn-receipt">{{ 'SUPPLIER_ORDERS.ASN.RECEIPT_ID' | translate }}</label>
            <input nz-input id="asn-receipt" formControlName="receiptId" data-testid="receipt-input" />
            <button nz-button type="submit" [disabled]="linkForm.invalid || store.saving()" data-testid="link-receipt">
              {{ 'SUPPLIER_ORDERS.ACTION.LINK_RECEIPT' | translate }}
            </button>
          </form>
        }
      }
    </nz-spin>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 0 0 12px;
    }
    dd {
      margin: 0;
    }
    .doc {
      margin-inline-end: 8px;
    }
    .packed {
      display: inline-block;
      margin-inline-end: 12px;
    }
    .link {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
    }
    .link input {
      width: 320px;
    }
    .link label {
      display: block;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class AsnDetailPageComponent {
  protected readonly store = inject(OrderCollaborationStore);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly queryParams = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly message = inject(NzMessageService);
  private readonly api = inject(OrderCollaborationApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly colors = ASN_COLORS;
  protected readonly statusKey = asnStatusKey;
  protected readonly unitType = unitTypeKey;

  readonly asnId = computed(() => this.params().get('id') ?? '');
  readonly canStart = computed(() => {
    const asn = this.store.asn();
    return asn !== null && canStartReceiving(asn);
  });
  readonly title = computed(() => this.store.asn()?.asnNumber ?? this.i18n.translate('SUPPLIER_ORDERS.PAGE_TITLE.ASN'));
  readonly linkForm = this.fb.group({ receiptId: ['', [Validators.required, Validators.pattern(/\S/)]] });

  constructor() {
    effect(() => {
      const id = this.asnId();
      const sscc = this.queryParams().get('sscc');
      if (id) {
        untracked(() => this.store.loadAsn(id, sscc));
      }
    });
  }

  /** Shows the receiving data of one pallet or box only. */
  useUnit(sscc: string): void {
    this.store.loadReceiving(this.asnId(), sscc);
  }

  download(asn: { id: string; asnNumber: string }, kind: 'packing-list' | 'sscc-labels'): void {
    this.api
      .asnDocument(asn.id, kind)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = `${kind}-${asn.asnNumber}.pdf`;
          link.click();
          URL.revokeObjectURL(link.href);
        },
        error: () => this.message.error(this.i18n.translate('SUPPLIER_AREA.ERROR.DOWNLOAD_FAILED')),
      });
  }

  startReceiving(): void {
    this.store
      .startReceiving(this.asnId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SUPPLIER_ORDERS.ASN.RECEIVING_STARTED_OK'));
          this.store.loadReceiving(this.asnId());
        }
      });
  }

  linkReceipt(): void {
    if (this.linkForm.invalid) {
      return;
    }
    this.store
      .linkReceipt(this.asnId(), this.linkForm.getRawValue().receiptId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SUPPLIER_ORDERS.ASN.RECEIPT_LINKED_OK'));
          this.linkForm.reset({ receiptId: '' });
          this.store.loadReceiving(this.asnId());
        }
      });
  }
}
