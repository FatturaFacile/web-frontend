import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { Asn } from '../../domain/orders.model';
import { AsnStore } from '../../state/asn.store';
import { asnStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/asns/:id`: one shipping notice with its lines (supplier lot and expiry) and logistic units (SSCC).
 * A draft can be edited and submitted; a draft or submitted notice can be cancelled until the warehouse starts receiving.
 */
@Component({
  selector: 'app-supplier-asn-detail-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  providers: [AsnStore],
  template: `
    <p><a [routerLink]="base + '/asns'">{{ 'SUPPLIER_ORDERS.NAV.ASNS' | st }}</a></p>
    <app-supplier-state
      [loading]="store.currentLoading()"
      [error]="store.currentError()"
      (retry)="reload()"
    >
      @if (store.current(); as asn) {
        <header class="head">
          <h1>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.ASN' | st }} {{ asn.asnNumber }}</h1>
          <app-supplier-tag
            prefix="SUPPLIER_ORDERS.ASN.STATUS"
            [value]="asn.status"
            [color]="statusColor(asn.status)"
          />
        </header>

        @if (error(); as message) {
          <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
        }

        <dl class="facts">
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | st }}</dt>
            <dd>
              @if (asn.order; as order) {
                <a [routerLink]="base + '/orders/' + order.id">{{ order.orderNumber }}</a>
              }
            </dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | st }}</dt>
            <dd>{{ asn.supplierDdtNumber }}</dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.DDT_DATE' | st }}</dt>
            <dd>{{ fmt.date(asn.supplierDdtDate) }}</dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.SHIP_DATE' | st }}</dt>
            <dd>{{ fmt.date(asn.shipDate) }}</dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.ASN.EXPECTED_ARRIVAL' | st }}</dt>
            <dd>{{ fmt.date(asn.expectedArrivalDate) }}</dd>
          </div>
          @if (asn.carrierName) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.ASN.CARRIER' | st }}</dt>
              <dd>{{ asn.carrierName }}</dd>
            </div>
          }
          @if (asn.trackingNumber) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.ASN.TRACKING' | st }}</dt>
              <dd>{{ asn.trackingNumber }}</dd>
            </div>
          }
          @if (asn.packagesCount !== null) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.ASN.PACKAGES' | st }}</dt>
              <dd>{{ asn.packagesCount }}</dd>
            </div>
          }
          @if (asn.grossWeightKg !== null) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | st }}</dt>
              <dd>{{ fmt.number(asn.grossWeightKg, 3) }}</dd>
            </div>
          }
          @if (asn.cancelReason) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.ASN.CANCEL_REASON' | st }}</dt>
              <dd>{{ asn.cancelReason }}</dd>
            </div>
          }
        </dl>
        @if (asn.notes) {
          <p class="muted">{{ 'SUPPLIER_ORDERS.ASN.NOTES' | st }}: {{ asn.notes }}</p>
        }

        <section class="actions">
          @if (asn.canEdit) {
            <a nz-button [routerLink]="base + '/asns/' + asn.id + '/edit'">
              {{ 'SELF_BILLING.ACTION.EDIT' | st }}
            </a>
          } @else if (asn.status !== 'CANCELLED') {
            <p class="muted" role="note">{{ 'SUPPLIER_ORDERS.TOOLTIP.DRAFT_ONLY_EDIT' | st }}</p>
          }
          @if (asn.canSubmit) {
            <button
              nz-button
              nzType="primary"
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'SUPPLIER_ORDERS.ACTION.SUBMIT' | st"
              [nzOkText]="'SUPPLIER_ORDERS.ACTION.SUBMIT' | st"
              [nzCancelText]="'SUPPLIER_ORDERS.ACTION.CANCEL' | st"
              [nzLoading]="store.saving()"
              (nzOnConfirm)="submit(asn.id)"
            >
              {{ 'SUPPLIER_ORDERS.ACTION.SUBMIT' | st }}
            </button>
          }
          @if (asn.status !== 'CANCELLED') {
            <button
              nz-button
              type="button"
              data-test="download-packing-list"
              [nzLoading]="store.downloading() === 'packing-list'"
              (click)="download(asn, 'packing-list')"
            >
              {{ 'SUPPLIER_ORDERS.ASN.DOWNLOAD_PACKING_LIST' | st }}
            </button>
            <button
              nz-button
              type="button"
              data-test="print-sscc-labels"
              [disabled]="asn.logisticUnits.length === 0"
              [nzLoading]="store.downloading() === 'sscc-labels'"
              (click)="download(asn, 'sscc-labels')"
            >
              {{ 'SUPPLIER_ORDERS.ASN.PRINT_SSCC_LABELS' | st }}
            </button>
            @if (asn.logisticUnits.length === 0) {
              <p class="muted" role="note">{{ 'SUPPLIER_ORDERS.ASN.NO_UNITS_FOR_LABELS' | st }}</p>
            }
          }
          @if (asn.canCancel) {
            <button nz-button nzDanger type="button" (click)="cancelling.set(!cancelling())">
              {{ 'SUPPLIER_ORDERS.ACTION.CANCEL' | st }}
            </button>
            <p class="muted" role="note">{{ 'SUPPLIER_ORDERS.TOOLTIP.CANCEL_BEFORE_RECEIVING' | st }}</p>
          }
        </section>

        @if (cancelling() && asn.canCancel) {
          <form class="cancel" (ngSubmit)="cancel(asn.id)" novalidate>
            <label for="asn-cancel-reason">{{ 'SUPPLIER_ORDERS.ASN.CANCEL_REASON' | st }}</label>
            <textarea nz-input id="asn-cancel-reason" rows="2" maxlength="1000" [formControl]="reason"></textarea>
            <button nz-button nzDanger nzType="primary" type="submit" [nzLoading]="store.saving()">
              {{ 'SUPPLIER_ORDERS.ACTION.CANCEL' | st }}
            </button>
          </form>
        }

        <h2>{{ 'SUPPLIER_ORDERS.ASN.LINES' | st }}</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.DESCRIPTION' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.QTY_SHIPPED' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.QTY_RECEIVED' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.LOT' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.PRODUCTION_DATE' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.LOT_EXPIRY' | st }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of asn.lines; track line.lineNumber) {
                <tr>
                  <td>{{ line.lineNumber }}</td>
                  <td>
                    {{ line.description }}
                    @if (line.itemSku) {
                      <div class="muted">{{ line.itemSku }}</div>
                    }
                  </td>
                  <td>{{ fmt.number(line.quantityShipped) }} {{ line.uom }}</td>
                  <td>{{ fmt.number(line.quantityReceived) }}</td>
                  <td>{{ line.supplierLotNumber }}</td>
                  <td>{{ fmt.date(line.productionDate) }}</td>
                  <td>{{ fmt.date(line.lotExpiryDate) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (asn.logisticUnits.length > 0) {
          <h2>{{ 'SUPPLIER_ORDERS.ASN.UNITS' | st }}</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.SSCC' | st }}</th>
                  <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.UNIT_TYPE' | st }}</th>
                  <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | st }}</th>
                  <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.PACKED_QUANTITY' | st }}</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (unit of asn.logisticUnits; track unit.sscc) {
                  <tr>
                    <td>{{ unit.sscc }}</td>
                    <td>{{ 'SUPPLIER_ORDERS.ASN.UNIT_TYPE_' + unit.unitType.toUpperCase() | st }}</td>
                    <td>{{ fmt.number(unit.grossWeightKg, 3) }}</td>
                    <td>
                      @for (packed of unit.lines; track packed.lineNumber) {
                        <div>
                          {{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }} {{ packed.lineNumber }}:
                          {{ fmt.number(packed.quantity) }}
                        </div>
                      }
                    </td>
                    <td>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="print-unit-label"
                        (click)="download(asn, 'sscc-labels', unit.sscc)"
                      >
                        {{ 'SUPPLIER_ORDERS.ASN.PRINT_UNIT_LABEL' | st }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin: 0;
      font-size: 22px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin: 16px 0;
    }
    .facts dt,
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .facts dd {
      margin: 0;
      font-weight: 600;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .cancel {
      display: grid;
      gap: 8px;
      max-width: 480px;
      margin-bottom: 16px;
    }
    .table-wrap {
      overflow-x: auto;
      background: #fff;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid #f0f0f0;
    }
  `,
})
export class SupplierAsnDetailPageComponent {
  protected readonly store = inject(AsnStore);
  protected readonly fmt = inject(SupplierFormat);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly route = inject(ActivatedRoute);

  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly statusColor = asnStatusColor;
  protected readonly cancelling = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(1000)],
  });

  private asnId = '';

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.asnId = params.get('id') ?? '';
      this.cancelling.set(false);
      this.error.set(null);
      void this.store.loadAsn(this.asnId);
    });
  }

  protected reload(): void {
    void this.store.loadAsn(this.asnId);
  }

  protected async submit(id: string): Promise<void> {
    this.error.set(null);
    const outcome = await this.store.submit(id);
    if (outcome.ok) {
      this.message.success(this.translator.t('SUPPLIER_ORDERS.ASN.SUBMITTED_OK'));
    } else {
      this.error.set(outcome.message);
    }
  }

  protected async download(
    asn: Pick<Asn, 'id' | 'asnNumber'>,
    kind: 'packing-list' | 'sscc-labels',
    sscc: string | null = null,
  ): Promise<void> {
    this.error.set(null);
    const outcome = await this.store.downloadDocument(asn, kind, sscc);
    if (!outcome.ok) {
      this.error.set(outcome.message);
    }
  }

  protected async cancel(id: string): Promise<void> {
    if (this.reason.invalid) {
      return;
    }
    this.error.set(null);
    const outcome = await this.store.cancel(id, this.reason.value.trim() || null);
    if (outcome.ok) {
      this.cancelling.set(false);
      this.message.success(this.translator.t('SUPPLIER_ORDERS.ASN.CANCELLED_OK'));
    } else {
      this.error.set(outcome.message);
    }
  }
}
