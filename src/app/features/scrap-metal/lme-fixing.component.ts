import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FixingContract, LmeQuote, ScrapMetalService } from './scrap-metal.service';

@Component({
  selector: 'app-lme-fixing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="p-6 space-y-6">
      <div class="flex items-center justify-between">
        <h1 class="text-2xl font-semibold">{{ 'scrap_metal.lme.title' | translate }}</h1>
        <button nz-button nzType="primary" (click)="syncQuotes()">Sync LME</button>
      </div>

      <nz-card>
        <nz-table [nzData]="quotes()" nzSize="small">
          <thead>
            <tr>
              <th>Date</th>
              <th>Metal</th>
              <th>USD / t</th>
              <th>EUR/USD</th>
              <th>EUR/CHF</th>
            </tr>
          </thead>
          <tbody>
            @for (q of quotes(); track q.id) {
              <tr>
                <td>{{ q.quote_date }}</td>
                <td><nz-tag>{{ q.metal_code }}</nz-tag> {{ q.metal_name }}</td>
                <td>{{ q.price_usd_per_ton | number:'1.2-2' }}</td>
                <td>{{ q.eur_usd_rate | number:'1.4-4' }}</td>
                <td>{{ q.eur_chf_rate | number:'1.4-4' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-card>
        <nz-table [nzData]="contracts()" nzSize="small">
          <thead>
            <tr>
              <th>Contract</th>
              <th>Supplier</th>
              <th>Metal</th>
              <th>Tonnage Progress</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            @for (c of contracts(); track c.id) {
              <tr>
                <td>{{ c.contract_number }}</td>
                <td>{{ c.supplier_name }}</td>
                <td><nz-tag>{{ c.metal_code }}</nz-tag></td>
                <td class="w-64">
                  <nz-progress [nzPercent]="percent(c)" nzSize="small"></nz-progress>
                </td>
                <td><nz-tag>{{ c.status }}</nz-tag></td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </div>
  `,
})
export class LmeFixingComponent implements OnInit {
  private readonly service = inject(ScrapMetalService);

  readonly quotes = signal<LmeQuote[]>([]);
  readonly contracts = signal<FixingContract[]>([]);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.service.getLmeQuotes().subscribe((res) => this.quotes.set(res.data));
    this.service.getFixingContracts().subscribe((res) => this.contracts.set(res.data));
  }

  syncQuotes(): void {
    this.service.syncLmeQuotes().subscribe(() => this.load());
  }

  percent(c: FixingContract): number {
    if (!c.locked_tonnage) return 0;
    return Math.min(100, Math.round((c.consumed_tonnage / c.locked_tonnage) * 100));
  }
}
