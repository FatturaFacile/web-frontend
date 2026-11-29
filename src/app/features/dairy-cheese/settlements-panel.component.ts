import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DAIRY_DOCUMENT_TYPES, DairyDocumentType, DairySettlement } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import { enumKey, isPeriod, statusColor } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

/**
 * Monthly milk settlement (Mod 298): generates the liquidation of a month for all or some breeders from a pricing grid, shows the
 * itemized payout of every farmer (base price, quality bonus and penalties, cheese-milk supplement), approves it (`settle`
 * ability) and hands it to the billing engine as a self-billing document, credit note or invoice.
 */
@Component({
  selector: 'app-dairy-settlements-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    MoneyPipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="'DAIRY.SETTLEMENT.GENERATE' | translate" nzSize="small">
      <div class="toolbar">
        <label class="field" for="dairy-set-period">
          <span>{{ 'DAIRY.FIELD.PERIOD' | translate }}</span>
          <input
            type="month"
            id="dairy-set-period"
            class="period"
            [ngModel]="store.settlementPeriod()"
            (ngModelChange)="changePeriod($event)"
          />
        </label>
        @if (canWrite()) {
          <label class="field" for="dairy-set-grid">
            <span>{{ 'DAIRY.FIELD.PRICING_GRID' | translate }}</span>
            <nz-select
              nzId="dairy-set-grid"
              class="wide"
              [ngModel]="gridId()"
              (ngModelChange)="gridId.set($event)"
            >
              @for (grid of store.grids(); track grid.id) {
                <nz-option [nzValue]="grid.id" [nzLabel]="grid.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-set-breeders">
            <span>{{ 'DAIRY.FIELD.BREEDERS' | translate }}</span>
            <nz-select
              nzId="dairy-set-breeders"
              class="wide"
              nzMode="multiple"
              nzAllowClear
              [nzPlaceHolder]="'DAIRY.SETTLEMENT.ALL_BREEDERS' | translate"
              [ngModel]="breederIds()"
              (ngModelChange)="breederIds.set($event)"
            >
              @for (breeder of lookups.breeders(); track breeder.id) {
                <nz-option [nzValue]="breeder.id" [nzLabel]="breeder.name"></nz-option>
              }
            </nz-select>
          </label>
          <button
            nz-button
            nzType="primary"
            [disabled]="!canGenerate() || store.saving()"
            [nzLoading]="store.saving()"
            (click)="generate()"
          >
            {{ 'DAIRY.SETTLEMENT.GENERATE_ACTION' | translate }}
          </button>
        }
      </div>
    </nz-card>

    <nz-card class="list" [nzTitle]="'DAIRY.SETTLEMENT.LIST' | translate" nzSize="small">
      @if (!canSettle()) {
        <nz-alert
          class="note"
          nzType="info"
          nzShowIcon
          [nzMessage]="'DAIRY.SETTLEMENT.SETTLE_READ_ONLY' | translate"
        ></nz-alert>
      }
      <nz-table
        #settlementTable
        nzSize="small"
        [nzData]="store.settlements()"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th nzWidth="40px"></th>
            <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.AVG_FAT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.AVG_PROTEIN' | translate }}</th>
            <th>{{ 'DAIRY.SETTLEMENT.BASE' | translate }}</th>
            <th>{{ 'DAIRY.SETTLEMENT.QUALITY' | translate }}</th>
            <th>{{ 'DAIRY.SETTLEMENT.SUPPLEMENT' | translate }}</th>
            <th>{{ 'DAIRY.SETTLEMENT.PENALTY' | translate }}</th>
            <th>{{ 'DAIRY.SETTLEMENT.NET' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (settlement of settlementTable.data; track settlement.id) {
            <tr>
              <td
                [nzExpand]="expanded() === settlement.id"
                (nzExpandChange)="toggle(settlement.id)"
              ></td>
              <td>{{ settlement.breeder_name }}</td>
              <td>{{ settlement.total_kg | number: '1.0-1' }}</td>
              <td>{{ settlement.avg_fat_pct | number: '1.2-2' }}</td>
              <td>{{ settlement.avg_protein_pct | number: '1.2-2' }}</td>
              <td>{{ settlement.base_amount | money: settlement.currency }}</td>
              <td>{{ settlement.quality_adjustment | money: settlement.currency }}</td>
              <td>{{ settlement.supplement_amount | money: settlement.currency }}</td>
              <td>{{ settlement.penalty_amount | money: settlement.currency }}</td>
              <td>
                <strong>{{ settlement.net_amount | money: settlement.currency }}</strong>
              </td>
              <td>
                <nz-tag [nzColor]="color(settlement.status)">{{
                  statusKey(settlement.status) | translate
                }}</nz-tag>
              </td>
              <td>
                @if (canSettle()) {
                  @if (settlement.status === 'draft') {
                    <button nz-button nzType="link" (click)="approve(settlement)">
                      {{ 'DAIRY.SETTLEMENT.APPROVE' | translate }}
                    </button>
                  }
                  @if (settlement.status === 'approved' && !settlement.document_id) {
                    @for (type of documentTypes; track type) {
                      <button nz-button nzType="link" (click)="createDocument(settlement, type)">
                        {{ documentKey(type) | translate }}
                      </button>
                    }
                  }
                }
                @if (settlement.document_id) {
                  <nz-tag nzColor="blue">{{
                    'DAIRY.SETTLEMENT.DOCUMENT_CREATED' | translate
                  }}</nz-tag>
                }
              </td>
            </tr>
            <tr [nzExpand]="expanded() === settlement.id">
              <nz-table nzSize="small" [nzData]="settlement.lines" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th>{{ 'DAIRY.FIELD.COMPONENT' | translate }}</th>
                    <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
                    <th>{{ 'DAIRY.SETTLEMENT.RATE' | translate }}</th>
                    <th>{{ 'DAIRY.SETTLEMENT.AMOUNT' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of settlement.lines; track $index) {
                    <tr>
                      <td>{{ line.label_key | translate }}</td>
                      <td>{{ line.quantity_kg | number: '1.0-1' }}</td>
                      <td>{{ line.rate }}</td>
                      <td>{{ line.amount | money: settlement.currency }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </tr>
          }
        </tbody>
        @if (store.settlements().length > 0) {
          <tfoot nzSummary>
            <tr>
              <td></td>
              <td>
                <strong>{{ 'DAIRY.FIELD.TOTAL' | translate }}</strong>
              </td>
              <td>
                <strong>{{ store.settlementTotals().kg | number: '1.0-1' }}</strong>
              </td>
              <td colspan="6"></td>
              <td>
                <strong>{{ store.settlementTotals().net | money: currency() }}</strong>
              </td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        }
      </nz-table>
    </nz-card>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .period {
      height: 32px;
      padding: 0 8px;
      border: 1px solid var(--ant-border-color-base, #d9d9d9);
      border-radius: 6px;
    }

    .wide {
      min-width: 220px;
    }

    .list {
      margin-top: 16px;
    }

    .note {
      margin-bottom: 12px;
    }
  `,
})
export class SettlementsPanelComponent {
  readonly canWrite = input.required<boolean>();
  readonly canSettle = input.required<boolean>();

  readonly store = inject(CollectionStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly documentTypes = DAIRY_DOCUMENT_TYPES;
  protected readonly gridId = signal<string | null>(null);
  protected readonly breederIds = signal<string[]>([]);
  protected readonly expanded = signal<string | null>(null);

  protected readonly canGenerate = computed(
    () => this.gridId() !== null && isPeriod(this.store.settlementPeriod()),
  );
  protected readonly currency = computed(() => this.store.settlements()[0]?.currency ?? 'CHF');

  protected statusKey(status: string): string {
    return enumKey('settlement_status', status);
  }

  protected documentKey(type: string): string {
    return enumKey('document_type', type);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected toggle(id: string): void {
    this.expanded.update((current) => (current === id ? null : id));
  }

  protected async changePeriod(period: string): Promise<void> {
    if (isPeriod(period)) {
      await this.store.setSettlementPeriod(period);
    }
  }

  protected async generate(): Promise<void> {
    const gridId = this.gridId();
    if (gridId === null) {
      return;
    }
    const breederIds = this.breederIds();
    const outcome = await this.store.generateSettlements({
      period: this.store.settlementPeriod(),
      grid_id: gridId,
      ...(breederIds.length > 0 ? { breeder_ids: breederIds } : {}),
    });
    this.feedback.report(outcome, 'DAIRY.SETTLEMENT.GENERATED');
  }

  protected async approve(settlement: DairySettlement): Promise<void> {
    this.feedback.report(
      await this.store.approveSettlement(settlement.id),
      'DAIRY.SETTLEMENT.APPROVED',
    );
  }

  protected async createDocument(
    settlement: DairySettlement,
    type: DairyDocumentType,
  ): Promise<void> {
    this.feedback.report(
      await this.store.createSettlementDocument(settlement.id, type),
      'DAIRY.SETTLEMENT.DOCUMENT_DONE',
    );
  }
}
