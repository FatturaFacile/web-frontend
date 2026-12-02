import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { LmeQuote, ScrapMetalService, WeighbridgeTicket } from './scrap-metal.service';

@Component({
  selector: 'app-scrap-metal-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="p-6 space-y-6">
      <div class="flex items-center justify-between">
        <h1 class="text-2xl font-semibold">{{ 'scrap_metal.dashboard.title' | translate }}</h1>
        <div class="space-x-2">
          <a nz-button nzType="primary" routerLink="/scrap-metal/tickets">{{ 'scrap_metal.tickets.title' | translate }}</a>
          <a nz-button routerLink="/scrap-metal/lme-fixing">{{ 'scrap_metal.lme.title' | translate }}</a>
          <a nz-button routerLink="/scrap-metal/purchase-receipts">{{ 'scrap_metal.receipts.title' | translate }}</a>
        </div>
      </div>

      <div nz-row [nzGutter]="16">
        <div nz-col [nzSpan]="8">
          <nz-card>
            <nz-statistic [nzValue]="todayTonnage()" [nzTitle]="'scrap_metal.dashboard.title' | translate" nzSuffix="t"></nz-statistic>
          </nz-card>
        </div>
        <div nz-col [nzSpan]="8">
          <nz-card>
            <nz-statistic [nzValue]="activeTrucks().length" [nzTitle]="'scrap_metal.dashboard.active_trucks' | translate"></nz-statistic>
          </nz-card>
        </div>
        <div nz-col [nzSpan]="8">
          <nz-card>
            <nz-statistic [nzValue]="pendingReceiptsCount()" [nzTitle]="'scrap_metal.receipts.title' | translate"></nz-statistic>
          </nz-card>
        </div>
      </div>

      <nz-card [nzTitle]="'scrap_metal.dashboard.lme_ticker' | translate">
        <nz-table [nzData]="lmeQuotes()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>Metal</th>
              <th>USD / t</th>
              <th>EUR / USD</th>
              <th>EUR / CHF</th>
            </tr>
          </thead>
          <tbody>
            @for (q of lmeQuotes(); track q.id) {
              <tr>
                <td><nz-tag nzColor="blue">{{ q.metal_code }}</nz-tag> {{ q.metal_name }}</td>
                <td>{{ q.price_usd_per_ton | number:'1.2-2' }}</td>
                <td>{{ q.eur_usd_rate | number:'1.4-4' }}</td>
                <td>{{ q.eur_chf_rate | number:'1.4-4' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-card [nzTitle]="'scrap_metal.dashboard.active_trucks' | translate">
        <nz-table [nzData]="activeTrucks()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Plate</th>
              <th>Gross (kg)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            @for (t of activeTrucks(); track t.id) {
              <tr>
                <td>{{ t.ticket_number }}</td>
                <td><nz-tag>{{ t.license_plate }}</nz-tag></td>
                <td>{{ t.gross_kg | number:'1.0-3' }}</td>
                <td><nz-tag nzColor="orange">{{ t.status }}</nz-tag></td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </div>
  `,
})
export class ScrapMetalDashboardComponent implements OnInit {
  private readonly service = inject(ScrapMetalService);

  readonly activeTrucks = signal<WeighbridgeTicket[]>([]);
  readonly lmeQuotes = signal<LmeQuote[]>([]);
  readonly todayTonnage = signal<number>(0);
  readonly pendingReceiptsCount = signal<number>(0);

  ngOnInit(): void {
    this.service.getDashboard().subscribe((res) => {
      this.activeTrucks.set(res.data.active_trucks);
      this.lmeQuotes.set(res.data.lme_quotes);
      this.todayTonnage.set(res.data.today_tonnage);
      this.pendingReceiptsCount.set(res.data.pending_receipts_count);
    });
  }
}
