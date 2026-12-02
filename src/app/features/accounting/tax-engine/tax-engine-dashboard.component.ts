import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PeriodicTaxSummary,
  TaxJurisdiction,
  TaxResolutionResult,
  TaxRuleMatrix,
} from './tax-engine.models';
import { TaxEngineService } from './tax-engine.service';

@Component({
  selector: 'app-tax-engine-dashboard',
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  templateUrl: './tax-engine-dashboard.component.html',
})
export class TaxEngineDashboardComponent implements OnInit {
  private readonly taxEngineService = inject(TaxEngineService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly jurisdictions = signal<TaxJurisdiction[]>([]);
  readonly rulesMatrix = signal<TaxRuleMatrix[]>([]);
  readonly periodicSummary = signal<PeriodicTaxSummary | null>(null);
  readonly resolutionResult = signal<TaxResolutionResult | null>(null);
  readonly loading = signal(false);

  readonly simulatorForm = this.fb.group({
    seller_country: ['IT', [Validators.required]],
    buyer_country: ['DE', [Validators.required]],
    buyer_type: ['B2B' as 'B2B' | 'B2C' | 'PA', [Validators.required]],
    product_category: [
      'GOODS' as 'GOODS' | 'DIGITAL_SERVICES' | 'PHYSICAL_SERVICES' | 'TRIANGULATION',
      [Validators.required],
    ],
    supply_date: [new Date(), [Validators.required]],
    net_amount: [1000, [Validators.required, Validators.min(0)]],
    buyer_vat_number: ['DE123456789'],
  });

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.taxEngineService.getJurisdictions().subscribe((data) => this.jurisdictions.set(data));
    this.taxEngineService.getRulesMatrix().subscribe((data) => this.rulesMatrix.set(data));
    this.taxEngineService.getPeriodicSummary().subscribe((data) => {
      this.periodicSummary.set(data);
      this.loading.set(false);
    });
  }

  resolvePreview(): void {
    if (this.simulatorForm.invalid) {
      return;
    }
    const raw = this.simulatorForm.getRawValue();
    const supplyDateStr =
      raw.supply_date instanceof Date
        ? raw.supply_date.toISOString().slice(0, 10)
        : String(raw.supply_date);

    this.taxEngineService
      .resolveTax({
        seller_country: raw.seller_country,
        buyer_country: raw.buyer_country,
        buyer_type: raw.buyer_type,
        product_category: raw.product_category,
        supply_date: supplyDateStr,
        net_amount: raw.net_amount,
        buyer_vat_number: raw.buyer_vat_number || null,
      })
      .subscribe((res) => this.resolutionResult.set(res));
  }
}
