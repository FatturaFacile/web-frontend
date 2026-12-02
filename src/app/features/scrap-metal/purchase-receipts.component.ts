import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ScrapMetalService, ScrapPurchaseReceipt } from './scrap-metal.service';

@Component({
  selector: 'app-purchase-receipts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    TranslatePipe,
    NzCardModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="p-6 space-y-6">
      <h1 class="text-2xl font-semibold">{{ 'scrap_metal.receipts.title' | translate }}</h1>

      <nz-card>
        <nz-table [nzData]="receipts()" nzSize="small">
          <thead>
            <tr>
              <th>Receipt</th>
              <th>Seller</th>
              <th>ID Document</th>
              <th>Origin</th>
              <th>Payment</th>
              <th>Total</th>
              <th>AML</th>
            </tr>
          </thead>
          <tbody>
            @for (r of receipts(); track r.id) {
              <tr>
                <td>{{ r.receipt_number }}</td>
                <td>{{ r.seller_full_name }}</td>
                <td>{{ r.id_document_type }} - {{ r.id_document_number }}</td>
                <td>{{ r.waste_origin_declaration }}</td>
                <td>{{ r.payment_method }}</td>
                <td>{{ r.total_amount | number:'1.2-2' }} {{ r.currency }}</td>
                <td>
                  <nz-tag [nzColor]="r.aml_compliant ? 'green' : 'red'">
                    {{ r.aml_compliant ? 'OK' : 'BLOCKED' }}
                  </nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </div>
  `,
})
export class PurchaseReceiptsComponent implements OnInit {
  private readonly service = inject(ScrapMetalService);
  readonly receipts = signal<ScrapPurchaseReceipt[]>([]);

  ngOnInit(): void {
    this.service.getPurchaseReceipts().subscribe((res) => this.receipts.set(res.data));
  }
}
