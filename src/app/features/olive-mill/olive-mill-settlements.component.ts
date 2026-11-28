import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OM_SETTLEMENT_MODES,
  OM_TARIFF_MODES,
  OmCycle,
  OmSettlementMode,
  OmSettlementPayload,
  OmTariffMode,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OliveLookupStore, OliveSettlementStore } from './olive-mill.stores';
import { absAmount, OLIVE_MILL_MODULE, OmOutcome, toNumber } from './olive-mill.util';

/**
 * Settlement wizard of the milling service: tariff (per quintal of olives, per kg of oil, flat, pure molenda percentage), settlement in cash, fully in
 * kind (the mill keeps the oil) or hybrid; the live preview shows the service invoice, the purchase document of the retained oil and the cash balance
 * with its direction, and one click creates both documents, the SIAN load and the compensation.
 */
@Component({
  selector: 'app-olive-mill-settlements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [OliveSettlementStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_SETTLEMENTS' | translate"
      [subtitle]="'oliveMill.section.settlementsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (notice(); as text) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="text | translate"
      ></nz-alert>
    }
    @if (failure(); as problem) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.key | translate: problem.params"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <h3 class="section-title">{{ 'oliveMill.section.toSettle' | translate }}</h3>
      <nz-table #pending nzSize="small" [nzData]="store.completed()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ 'oliveMill.column.lot' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.farmer' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.netWeight' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.output' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.yield' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.molenda' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of pending.data; track row.id) {
            <tr [attr.data-test]="'cycle-' + row.id">
              <td>{{ row.lot_code }}</td>
              <td>{{ row.farmer_name ?? '-' }}</td>
              <td class="numeric">{{ num(row.input_net_kg) | number: '1.0-3' }}</td>
              <td class="numeric">{{ num(row.output_kg) | number: '1.0-3' }}</td>
              <td class="numeric">{{ num(row.yield_percent) | number: '1.0-2' }} %</td>
              <td class="numeric">{{ num(row.molenda_kg) | number: '1.0-3' }}</td>
              <td>
                @if (canWrite) {
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'settle-' + row.id"
                    (click)="open(row)"
                  >
                    {{ 'oliveMill.action.settle' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">{{ 'oliveMill.empty.toSettle' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'oliveMill.section.settled' | translate }}</h3>
      <nz-table #done nzSize="small" [nzData]="store.settlements()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ 'oliveMill.column.settledAt' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.lot' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.farmer' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.settlementMode' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.serviceTotal' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.retainedKg' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.purchaseTotal' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.cashBalance' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of done.data; track row.id) {
            <tr>
              <td>{{ row.settled_at | date: 'short' }}</td>
              <td>{{ row.lot_code }}</td>
              <td>{{ row.farmer_name ?? '-' }}</td>
              <td>{{ 'oliveMill.settlementMode.' + row.settlement_mode | translate }}</td>
              <td class="numeric">{{ num(row.service_total) | number: '1.2-2' }}</td>
              <td class="numeric">{{ num(row.retained_kg) | number: '1.0-3' }}</td>
              <td class="numeric">{{ num(row.purchase_total) | number: '1.2-2' }}</td>
              <td class="numeric">{{ num(row.cash_balance) | number: '1.2-2' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8">{{ 'oliveMill.empty.settlements' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="target() !== null"
      nzPlacement="right"
      [nzWidth]="760"
      [nzTitle]="'oliveMill.section.settlementWizard' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (target(); as cycle) {
          <p class="hint">
            {{ cycle.lot_code }} · {{ cycle.farmer_name ?? '-' }} ·
            {{ 'oliveMill.column.output' | translate }}:
            {{ num(cycle.output_kg) | number: '1.0-3' }} kg ·
            {{ 'oliveMill.column.molenda' | translate }}:
            {{ num(cycle.molenda_kg) | number: '1.0-3' }} kg
          </p>
        }
        <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-t-tariff">{{
                'oliveMill.field.tariffMode' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-t-tariff" formControlName="tariff_mode">
                  @for (value of tariffs; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.tariffMode.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-t-value">{{
                'oliveMill.field.tariffValue.' + form.controls.tariff_mode.value | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-t-value"
                  type="number"
                  min="0"
                  step="0.0001"
                  formControlName="tariff_value"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-t-vat">{{
                'oliveMill.field.serviceVatRate' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-t-vat"
                  type="number"
                  min="0"
                  max="100"
                  formControlName="service_vat_rate"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-t-mode">{{
                'oliveMill.field.settlementMode' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-t-mode" formControlName="settlement_mode">
                  @for (value of modes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.settlementMode.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            @if (form.controls.settlement_mode.value === 'HYBRID_MOLENDA') {
              <nz-form-item>
                <nz-form-label nzFor="om-t-pct">{{
                  'oliveMill.field.molendaPercent' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-t-pct"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    formControlName="molenda_percent"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-t-fixed">{{
                  'oliveMill.field.fixedRetainedKg' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-t-fixed"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="fixed_retained_kg"
                /></nz-form-control>
              </nz-form-item>
            }
            @if (form.controls.settlement_mode.value !== 'CASH_OR_BANK') {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-t-price">{{
                  'oliveMill.field.oilPrice' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-t-price"
                    type="number"
                    min="0"
                    step="0.0001"
                    formControlName="oil_price_per_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-t-pvat">{{
                  'oliveMill.field.purchaseVatRate' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-t-pvat"
                    type="number"
                    min="0"
                    max="100"
                    formControlName="purchase_vat_rate"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-t-tank">{{
                  'oliveMill.field.destinationTank' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="om-t-tank" nzAllowClear formControlName="tank_id">
                    @for (tank of lookup.tanks(); track tank.id) {
                      <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
          </div>

          @if (store.previewError(); as problem) {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-test="preview-error"
              [nzMessage]="
                problem.errorKey ?? 'oliveMill.error.unknown' | translate: problem.params
              "
            ></nz-alert>
          }

          @if (store.preview(); as preview) {
            <div class="compare-grid" data-test="preview">
              <div class="kpi" data-test="service-invoice">
                <div class="kpi-title">{{ 'oliveMill.label.serviceInvoice' | translate }}</div>
                <div>
                  {{ 'oliveMill.label.net' | translate }}:
                  {{ num(preview.documents.service_invoice.net) | number: '1.2-2' }}
                </div>
                <div>
                  {{ 'oliveMill.label.vat' | translate }}:
                  {{ num(preview.documents.service_invoice.vat) | number: '1.2-2' }}
                </div>
                <div class="kpi-value">
                  {{ num(preview.documents.service_invoice.total) | number: '1.2-2' }}
                </div>
              </div>
              <div class="kpi" data-test="purchase-document">
                <div class="kpi-title">{{ 'oliveMill.label.purchaseDocument' | translate }}</div>
                <div>
                  {{ num(preview.calculation.retained_kg) | number: '1.0-3' }} kg ({{
                    num(preview.calculation.retained_percent) | number: '1.0-2'
                  }}
                  %)
                </div>
                <div>
                  {{ 'oliveMill.label.net' | translate }}:
                  {{ num(preview.documents.purchase_document.net) | number: '1.2-2' }}
                </div>
                <div>
                  {{ 'oliveMill.label.vat' | translate }}:
                  {{ num(preview.documents.purchase_document.vat) | number: '1.2-2' }}
                </div>
                <div class="kpi-value">
                  {{ num(preview.documents.purchase_document.total) | number: '1.2-2' }}
                </div>
              </div>
              <div class="kpi" data-test="cash-balance">
                <div class="kpi-title">{{ 'oliveMill.label.cashBalance' | translate }}</div>
                <div class="kpi-value">
                  {{ abs(preview.calculation.cash_balance) | number: '1.2-2' }}
                </div>
                <nz-tag
                  [nzColor]="preview.calculation.cash_direction === 'none' ? 'default' : 'blue'"
                  >{{
                    'oliveMill.cashDirection.' + preview.calculation.cash_direction | translate
                  }}</nz-tag
                >
                <div>
                  {{ 'oliveMill.label.compensation' | translate }}:
                  {{ num(preview.calculation.compensation) | number: '1.2-2' }}
                </div>
                <div>
                  {{ 'oliveMill.label.farmerPickup' | translate }}:
                  {{ num(preview.calculation.farmer_pickup_kg) | number: '1.0-3' }} kg
                </div>
              </div>
            </div>
            @if (preview.requires_tank && !form.controls.tank_id.value) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'oliveMill.alert.tankRequired' | translate"
              ></nz-alert>
            }
          }

          <div class="drawer-actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="confirm-settlement"
              [disabled]="
                form.invalid ||
                store.preview() === null ||
                (store.preview()?.requires_tank === true && !form.controls.tank_id.value)
              "
            >
              {{ 'oliveMill.action.settleNow' | translate }}
            </button>
            <button nz-button type="button" (click)="close()">
              {{ 'oliveMill.action.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class OliveMillSettlementsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly store = inject(OliveSettlementStore);
  protected readonly lookup = inject(OliveLookupStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(OLIVE_MILL_MODULE);

  protected readonly tariffs = OM_TARIFF_MODES;
  protected readonly modes = OM_SETTLEMENT_MODES;
  protected readonly num = toNumber;
  protected readonly abs = absAmount;

  protected readonly notice = signal<string | null>(null);
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);
  protected readonly target = signal<OmCycle | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    tariff_mode: ['PER_QUINTAL_OLIVES' as OmTariffMode, Validators.required],
    tariff_value: [0, [Validators.required, Validators.min(0)]],
    service_vat_rate: [22 as number | null],
    settlement_mode: ['CASH_OR_BANK' as OmSettlementMode, Validators.required],
    molenda_percent: [null as number | null],
    fixed_retained_kg: [null as number | null],
    oil_price_per_kg: [null as number | null],
    purchase_vat_rate: [4 as number | null],
    tank_id: [null as string | null],
    notes: [''],
  });

  constructor() {
    this.form.valueChanges
      .pipe(debounceTime(350), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => void this.simulate());
  }

  ngOnInit(): void {
    void this.lookup.load();
    void this.store.load();
  }

  protected open(cycle: OmCycle): void {
    const constants = this.lookup.constants();
    this.failure.set(null);
    this.store.clearPreview();
    this.form.reset({
      tariff_mode: 'PER_QUINTAL_OLIVES',
      tariff_value: 0,
      service_vat_rate: constants.serviceVatRate,
      settlement_mode: 'CASH_OR_BANK',
      molenda_percent: null,
      fixed_retained_kg: null,
      oil_price_per_kg: null,
      purchase_vat_rate: constants.oilPurchaseVatRate,
      tank_id: null,
      notes: '',
    });
    this.target.set(cycle);
  }

  protected close(): void {
    this.target.set(null);
    this.store.clearPreview();
  }

  private payload(): OmSettlementPayload {
    const v = this.form.getRawValue();
    const inKind = v.settlement_mode !== 'CASH_OR_BANK';

    return {
      tariff_mode: v.tariff_mode,
      tariff_value: toNumber(v.tariff_value),
      service_vat_rate: v.service_vat_rate,
      settlement_mode: v.settlement_mode,
      molenda_percent: v.settlement_mode === 'HYBRID_MOLENDA' ? v.molenda_percent : null,
      fixed_retained_kg: v.settlement_mode === 'HYBRID_MOLENDA' ? v.fixed_retained_kg : null,
      oil_price_per_kg: inKind ? v.oil_price_per_kg : null,
      purchase_vat_rate: inKind ? v.purchase_vat_rate : null,
      tank_id: inKind ? v.tank_id : null,
      notes: v.notes === '' ? null : v.notes,
    };
  }

  private async simulate(): Promise<void> {
    const cycle = this.target();
    if (cycle !== null && this.form.valid) {
      await this.store.simulate(cycle.id, this.payload());
    }
  }

  protected async submit(): Promise<void> {
    const cycle = this.target();
    if (cycle === null) {
      return;
    }
    const outcome: OmOutcome = await this.store.settle(cycle.id, this.payload());
    this.failure.set(
      outcome.ok
        ? null
        : { key: outcome.errorKey ?? 'oliveMill.error.unknown', params: outcome.params },
    );
    this.notice.set(outcome.ok ? 'oliveMill.message.settled' : null);
    if (outcome.ok) {
      this.close();
      void this.lookup.load(true);
      void this.store.load();
    }
  }
}
