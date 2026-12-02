import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ScrapMetalService, WeighbridgeTicket } from './scrap-metal.service';

@Component({
  selector: 'app-weighbridge-tickets',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="p-6 space-y-6">
      <h1 class="text-2xl font-semibold">{{ 'scrap_metal.tickets.title' | translate }}</h1>

      <nz-card [nzTitle]="'scrap_metal.tickets.new' | translate">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <input nz-input [(ngModel)]="licensePlate" placeholder="AB123CD" />
            <button nz-button nzType="link" nzSize="small" (click)="lookupPlate()">
              {{ 'scrap_metal.tickets.plate_lookup' | translate }}
            </button>
          </div>
          <nz-input-number [(ngModel)]="grossKg" [nzMin]="0" nzPlaceHolder="Gross kg" class="w-full"></nz-input-number>
          <nz-input-number [(ngModel)]="tareKg" [nzMin]="0" nzPlaceHolder="Tare kg" class="w-full"></nz-input-number>
          <button nz-button nzType="primary" (click)="createTicket()">
            {{ 'scrap_metal.tickets.new' | translate }}
          </button>
        </div>
      </nz-card>

      <nz-card>
        <nz-table [nzData]="tickets()" nzSize="small">
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Plate</th>
              <th>Net (kg)</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (t of tickets(); track t.id) {
              <tr>
                <td>{{ t.ticket_number }}</td>
                <td><nz-tag>{{ t.license_plate }}</nz-tag></td>
                <td>{{ t.payable_net_kg | number:'1.0-3' }}</td>
                <td>{{ t.total_amount | number:'1.2-2' }} {{ t.currency }}</td>
                <td><nz-tag>{{ t.status }}</nz-tag></td>
                <td class="space-x-2">
                  <a nz-button nzSize="small" [href]="service.getAcceptanceReportUrl(t.id)" target="_blank">
                    {{ 'scrap_metal.tickets.acceptance_pdf' | translate }}
                  </a>
                  <button nz-button nzSize="small" nzType="primary" (click)="emitReverseCharge(t.id)" [disabled]="t.status === 'INVOICED'">
                    {{ 'scrap_metal.tickets.reverse_charge' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </div>
  `,
})
export class WeighbridgeTicketsComponent implements OnInit {
  readonly service = inject(ScrapMetalService);
  private readonly message = inject(NzMessageService);

  readonly tickets = signal<WeighbridgeTicket[]>([]);
  licensePlate = '';
  grossKg = 0;
  tareKg = 0;

  ngOnInit(): void {
    this.loadTickets();
  }

  loadTickets(): void {
    this.service.getTickets().subscribe((res) => this.tickets.set(res.data));
  }

  lookupPlate(): void {
    if (!this.licensePlate) return;
    this.service.lookupVehicleTare(this.licensePlate).subscribe((res) => {
      if (res.data) {
        this.tareKg = res.data.tare_kg;
      }
    });
  }

  createTicket(): void {
    this.service
      .createTicket({
        direction: 'INBOUND',
        license_plate: this.licensePlate,
        gross_kg: this.grossKg,
        tare_kg: this.tareKg,
        weigh_mode: this.tareKg > 0 ? 'SINGLE_PASS_TARE' : 'TWO_PASS',
      })
      .subscribe(() => {
        this.loadTickets();
        this.licensePlate = '';
        this.grossKg = 0;
        this.tareKg = 0;
      });
  }

  emitReverseCharge(ticketId: string): void {
    this.service.emitReverseChargeInvoice(ticketId).subscribe(() => {
      this.message.success('N6.1');
      this.loadTickets();
    });
  }
}
