import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ER_QUALITY_TIERS,
  ER_RMA_STATUSES,
  ErQualityTier,
  ErRmaClaim,
  ErRmaStatus,
  ErVariant,
  ErVariantPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RepairPartsStore } from './electronics-repair.stores';
import { ErFeedback, feedbackOf, toNumber } from './electronics-repair.util';

const BLANK: ErVariantPayload = {
  sku: '',
  barcode: null,
  part_name: '',
  brand: null,
  device_model: '',
  quality_tier: 'OEM_ServicePack',
  drawer_bin: null,
  stock_quantity: 0,
  reorder_level: 0,
  retail_price: 0,
  b2b_price: 0,
  unit_cost: 0,
  supplier_warranty_months: 12,
  supplier_name: null,
  is_active: true,
};

/**
 * Spare parts by quality grade (OEM service pack, pulled original, refurbished, soft OLED, in-cell) with the drawer stock, the retail and
 * B2B price and the supplier warranty, and the supplier RMA claims of the defective parts with their tracking and credit note.
 */
@Component({
  selector: 'app-repair-parts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [RepairPartsStore],
  styleUrl: './electronics-repair.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EREPAIR_PARTS' | translate"
      [subtitle]="'erepair.section.partsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }
    @if (feedback(); as notice) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="notice.type" nzShowIcon [nzMessage]="notice.key | translate: notice.params"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'erepair.tab.catalogue' | translate">
          <div class="toolbar">
            <label class="field">
              <span>{{ 'erepair.column.tier' | translate }}</span>
              <nz-select nzAllowClear [ngModel]="tierFilter()" (ngModelChange)="filterTier($event)" data-test="tier-filter">
                @for (tier of tiers; track tier) {
                  <nz-option [nzValue]="tier" [nzLabel]="'erepair.tier.' + tier | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'erepair.field.search' | translate }}</span>
              <input nz-input data-test="part-search" [ngModel]="search()" (ngModelChange)="search.set($event)" (keyup.enter)="reload()" />
            </label>
            <span class="spacer"></span>
            <button nz-button nzType="primary" type="button" data-test="new-part" (click)="edit(null)">{{ 'erepair.action.newPart' | translate }}</button>
          </div>
          <nz-table #variants [nzData]="store.variants()" nzSize="small" [nzShowPagination]="false" data-test="variants">
            <thead>
              <tr>
                <th>{{ 'erepair.column.sku' | translate }}</th>
                <th>{{ 'erepair.column.part' | translate }}</th>
                <th>{{ 'erepair.field.model' | translate }}</th>
                <th>{{ 'erepair.column.tier' | translate }}</th>
                <th>{{ 'erepair.column.bin' | translate }}</th>
                <th>{{ 'erepair.column.stock' | translate }}</th>
                <th>{{ 'erepair.column.retail' | translate }}</th>
                <th>{{ 'erepair.column.b2b' | translate }}</th>
                <th>{{ 'erepair.column.warranty' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (variant of variants.data; track variant.id) {
                <tr [attr.data-test]="'variant-' + variant.sku">
                  <td>{{ variant.sku }}</td>
                  <td>{{ variant.part_name }}</td>
                  <td>{{ variant.device_model }}</td>
                  <td>{{ 'erepair.tier.' + variant.quality_tier | translate }}</td>
                  <td>{{ variant.drawer_bin }}</td>
                  <td>
                    <nz-tag [nzColor]="variant.low_stock ? 'red' : 'green'">{{ variant.stock_quantity }}</nz-tag>
                  </td>
                  <td>{{ variant.retail_price }}</td>
                  <td>{{ variant.b2b_price }}</td>
                  <td>{{ 'erepair.months' | translate: { count: variant.supplier_warranty_months } }}</td>
                  <td>
                    <button nz-button nzSize="small" type="button" [attr.data-test]="'receive-' + variant.sku" (click)="receive(variant)">{{ 'erepair.action.receiveStock' | translate }}</button>
                    <button nz-button nzSize="small" type="button" (click)="edit(variant)">{{ 'erepair.action.edit' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'erepair.tab.rma' | translate">
          <nz-table #claims [nzData]="store.claims()" nzSize="small" [nzShowPagination]="false" data-test="claims">
            <thead>
              <tr>
                <th>{{ 'erepair.column.rma' | translate }}</th>
                <th>{{ 'erepair.column.ticket' | translate }}</th>
                <th>{{ 'erepair.column.supplier' | translate }}</th>
                <th>{{ 'erepair.column.status' | translate }}</th>
                <th>{{ 'erepair.column.tracking' | translate }}</th>
                <th>{{ 'erepair.column.creditNote' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (claim of claims.data; track claim.id) {
                <tr [attr.data-test]="'claim-' + claim.rma_number">
                  <td>{{ claim.rma_number }}</td>
                  <td>{{ claim.ticket_number }}</td>
                  <td>{{ claim.supplier_name }}</td>
                  <td><nz-tag>{{ 'erepair.rma.' + claim.status | translate }}</nz-tag></td>
                  <td>{{ claim.tracking_code }}</td>
                  <td>{{ claim.credit_note_reference }} {{ claim.resolved_at | date: 'shortDate' }}</td>
                  <td>
                    @if (claim.status === 'OPEN') {
                      <button nz-button nzSize="small" type="button" [attr.data-test]="'ship-' + claim.rma_number" (click)="advance(claim, 'SHIPPED')">{{ 'erepair.action.markShipped' | translate }}</button>
                    }
                    @if (claim.status === 'SHIPPED') {
                      <button nz-button nzSize="small" type="button" [attr.data-test]="'credit-' + claim.rma_number" (click)="advance(claim, 'CREDITED')">{{ 'erepair.action.markCredited' | translate }}</button>
                      <button nz-button nzSize="small" nzDanger type="button" (click)="advance(claim, 'REJECTED')">{{ 'erepair.action.markRejected' | translate }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="'erepair.section.part' | translate"
      [nzOkDisabled]="!formValid()"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as part) {
          <div class="form-grid">
            <label class="field"><span>{{ 'erepair.column.sku' | translate }}</span><input nz-input data-test="f-sku" [ngModel]="part.sku" (ngModelChange)="patch({ sku: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.barcode' | translate }}</span><input nz-input data-test="f-barcode" [ngModel]="part.barcode" (ngModelChange)="patch({ barcode: $event })" /></label>
            <label class="field"><span>{{ 'erepair.column.part' | translate }}</span><input nz-input data-test="f-name" [ngModel]="part.part_name" (ngModelChange)="patch({ part_name: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.model' | translate }}</span><input nz-input data-test="f-model" [ngModel]="part.device_model" (ngModelChange)="patch({ device_model: $event })" /></label>
            <label class="field">
              <span>{{ 'erepair.column.tier' | translate }}</span>
              <nz-select [ngModel]="part.quality_tier" (ngModelChange)="patch({ quality_tier: $event })" data-test="f-tier">
                @for (tier of tiers; track tier) {
                  <nz-option [nzValue]="tier" [nzLabel]="'erepair.tier.' + tier | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field"><span>{{ 'erepair.column.bin' | translate }}</span><input nz-input [ngModel]="part.drawer_bin" (ngModelChange)="patch({ drawer_bin: $event })" /></label>
            <label class="field"><span>{{ 'erepair.column.stock' | translate }}</span><nz-input-number [nzMin]="0" [ngModel]="part.stock_quantity" (ngModelChange)="patch({ stock_quantity: $event ?? 0 })"></nz-input-number></label>
            <label class="field"><span>{{ 'erepair.field.reorderLevel' | translate }}</span><nz-input-number [nzMin]="0" [ngModel]="part.reorder_level" (ngModelChange)="patch({ reorder_level: $event ?? 0 })"></nz-input-number></label>
            <label class="field"><span>{{ 'erepair.column.retail' | translate }}</span><nz-input-number [nzMin]="0" [nzStep]="1" [ngModel]="part.retail_price" (ngModelChange)="patch({ retail_price: $event ?? 0 })" data-test="f-retail"></nz-input-number></label>
            <label class="field"><span>{{ 'erepair.column.b2b' | translate }}</span><nz-input-number [nzMin]="0" [nzStep]="1" [ngModel]="part.b2b_price" (ngModelChange)="patch({ b2b_price: $event ?? 0 })"></nz-input-number></label>
            <label class="field"><span>{{ 'erepair.column.warranty' | translate }}</span><nz-input-number [nzMin]="0" [nzMax]="120" [ngModel]="part.supplier_warranty_months" (ngModelChange)="patch({ supplier_warranty_months: $event ?? 0 })"></nz-input-number></label>
            <label class="field"><span>{{ 'erepair.column.supplier' | translate }}</span><input nz-input [ngModel]="part.supplier_name" (ngModelChange)="patch({ supplier_name: $event })" /></label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="receiving() !== null"
      [nzTitle]="'erepair.action.receiveStock' | translate"
      (nzOnOk)="confirmReceive()"
      (nzOnCancel)="receiving.set(null)"
    >
      <ng-container *nzModalContent>
        <nz-input-number class="full" data-test="receive-delta" [ngModel]="delta()" (ngModelChange)="delta.set($event ?? 0)"></nz-input-number>
      </ng-container>
    </nz-modal>
  `,
})
export class RepairPartsComponent implements OnInit {
  protected readonly store = inject(RepairPartsStore);
  protected readonly tiers = ER_QUALITY_TIERS;
  protected readonly statuses = ER_RMA_STATUSES;

  readonly feedback = signal<ErFeedback | null>(null);
  readonly tierFilter = signal<ErQualityTier | null>(null);
  readonly search = signal('');
  readonly form = signal<(ErVariantPayload & { id?: string }) | null>(null);
  readonly receiving = signal<ErVariant | null>(null);
  readonly delta = signal(0);

  ngOnInit(): void {
    void this.store.load();
  }

  protected formValid(): boolean {
    const part = this.form();
    return part !== null && part.sku.trim() !== '' && part.part_name.trim() !== '' && part.device_model.trim() !== '';
  }

  protected reload(): Promise<void> {
    return this.store.load({ quality_tier: this.tierFilter() ?? '', search: this.search() });
  }

  protected filterTier(tier: ErQualityTier | null): void {
    this.tierFilter.set(tier);
    void this.reload();
  }

  protected edit(variant: ErVariant | null): void {
    this.form.set(
      variant === null
        ? { ...BLANK }
        : {
            id: variant.id,
            sku: variant.sku,
            barcode: variant.barcode,
            part_name: variant.part_name,
            brand: variant.brand,
            device_model: variant.device_model,
            quality_tier: variant.quality_tier,
            drawer_bin: variant.drawer_bin,
            stock_quantity: variant.stock_quantity,
            reorder_level: variant.reorder_level,
            retail_price: toNumber(variant.retail_price),
            b2b_price: toNumber(variant.b2b_price),
            unit_cost: toNumber(variant.unit_cost),
            supplier_warranty_months: variant.supplier_warranty_months,
            supplier_name: variant.supplier_name,
            is_active: variant.is_active,
          },
    );
  }

  protected patch(change: Partial<ErVariantPayload>): void {
    this.form.update((current) => (current === null ? current : { ...current, ...change }));
  }

  protected async save(): Promise<void> {
    const part = this.form();
    if (part === null || !this.formValid()) {
      return;
    }
    const { id, ...payload } = part;
    const outcome = await this.store.saveVariant(payload, id);
    if (outcome.ok) {
      this.form.set(null);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.partSaved'));
  }

  protected receive(variant: ErVariant): void {
    this.delta.set(0);
    this.receiving.set(variant);
  }

  protected async confirmReceive(): Promise<void> {
    const variant = this.receiving();
    if (variant === null || this.delta() === 0) {
      return;
    }
    const outcome = await this.store.adjustStock(variant.id, this.delta());
    this.receiving.set(null);
    this.feedback.set(feedbackOf(outcome, 'erepair.message.stockAdjusted'));
  }

  protected async advance(claim: ErRmaClaim, status: ErRmaStatus): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.updateClaim(claim.id, { status }), 'erepair.message.rmaSaved'));
  }
}
