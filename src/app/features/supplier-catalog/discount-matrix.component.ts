import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SUP_PRICE_UNITS, SUP_RULE_TYPES, SupDiscountPayload, SupDiscountRule, SupRuleType } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SupplierCatalogDiscountStore, SupplierCatalogLookupStore } from './supplier-catalog.stores';
import { blankToNull, feedbackOf, SupFeedback, toNumber } from './supplier-catalog.util';

/** Editable copy of a discount rule. */
export interface DiscountDraft {
  id: string | null;
  rule_type: SupRuleType;
  code: string;
  description: string;
  discount_1: number;
  discount_2: number;
  discount_3: number;
  net_override_price: number | null;
  multiplier_override: number | null;
  valid_from: string;
  valid_until: string;
  is_active: boolean;
}

export function draftOfRule(rule: SupDiscountRule | null): DiscountDraft {
  return {
    id: rule?.id ?? null,
    rule_type: rule?.rule_type ?? 'family',
    code: rule?.code ?? '',
    description: rule?.description ?? '',
    discount_1: rule?.discount_1 ?? 0,
    discount_2: rule?.discount_2 ?? 0,
    discount_3: rule?.discount_3 ?? 0,
    net_override_price: rule?.net_override_price ?? null,
    multiplier_override: rule?.multiplier_override ?? null,
    valid_from: rule?.valid_from ?? '',
    valid_until: rule?.valid_until ?? '',
    is_active: rule?.is_active ?? true,
  };
}

export function rulePayload(draft: DiscountDraft, supplierId: string | null): SupDiscountPayload {
  return {
    ...(draft.id === null && supplierId !== null ? { supplier_id: supplierId } : {}),
    rule_type: draft.rule_type,
    code: draft.code.trim(),
    description: blankToNull(draft.description),
    discount_1: toNumber(draft.discount_1),
    discount_2: toNumber(draft.discount_2),
    discount_3: toNumber(draft.discount_3),
    net_override_price: draft.net_override_price === null ? null : toNumber(draft.net_override_price),
    multiplier_override: draft.multiplier_override,
    valid_from: blankToNull(draft.valid_from),
    valid_until: blankToNull(draft.valid_until),
    is_active: draft.is_active,
  };
}

export function isRuleValid(draft: DiscountDraft): boolean {
  const percents = [draft.discount_1, draft.discount_2, draft.discount_3].map(toNumber);
  return (
    draft.code.trim() !== '' &&
    percents.every((value) => value >= 0 && value <= 100) &&
    (draft.valid_from === '' || draft.valid_until === '' || draft.valid_until >= draft.valid_from)
  );
}

/**
 * Supplier discount matrix: the discount families, manufacturer and merchandise group rules with their cascading percentages (S1, S2, S3), a fixed
 * net price or a price unit override and the validity period. Every change prices the supplier articles again in the background; a METEL
 * discount family file loads many rules at once.
 */
@Component({
  selector: 'app-discount-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [SupplierCatalogDiscountStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_DISCOUNTS' | translate" [subtitle]="'SUPCAT.UI.discounts.subtitle' | translate">
      <button nz-button type="button" header-actions data-test="import-metel" [disabled]="supplierId() === null" [nzLoading]="store.uploading()" (click)="file.click()">
        {{ 'SUPCAT.UI.discounts.import_metel' | translate }}
      </button>
      <button nz-button nzType="primary" type="button" header-actions data-test="new-rule" [disabled]="supplierId() === null" (click)="add()">
        {{ 'SUPCAT.UI.discounts.new' | translate }}
      </button>
    </app-page-header>
    <input #file type="file" hidden data-test="metel-file" (change)="onFile($event)" />

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
    }

    <div class="toolbar">
      <div class="field grow">
        <label for="supcat-discount-matrix-1">{{ 'SUPCAT.UI.discounts.supplier' | translate }}</label>
        <nz-select nzId="supcat-discount-matrix-1" style="width: 100%" nzShowSearch data-test="supplier" [ngModel]="supplierId()" (ngModelChange)="onSupplier($event)" [nzPlaceHolder]="'SUPCAT.UI.discounts.choose_supplier' | translate">
          @for (supplier of lookups.suppliers(); track supplier.id) {
            <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.supplier_code + ' - ' + supplier.company_name"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="supcat-discount-matrix-2">{{ 'SUPCAT.UI.discounts.rule_type' | translate }}</label>
        <nz-select nzId="supcat-discount-matrix-2" style="width: 100%" nzAllowClear [ngModel]="store.filters().rule_type ?? null" (ngModelChange)="store.setFilters({ rule_type: $event ?? '' })" [nzPlaceHolder]="'SUPCAT.UI.discounts.all_types' | translate">
          @for (type of ruleTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'SUPCAT.V.' + type | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="supcat-discount-matrix-3">{{ 'SUPCAT.UI.discounts.search' | translate }}</label>
        <input id="supcat-discount-matrix-3" nz-input data-test="search" [ngModel]="store.filters().search ?? ''" (ngModelChange)="store.setFilters({ search: $event })" />
      </div>
    </div>

    <nz-table nzSize="small" data-test="rules" [nzData]="store.items()" [nzLoading]="store.loading()" [nzFrontPagination]="false" [nzScroll]="{ x: '1180px' }">
      <thead>
        <tr>
          <th>{{ 'SUPCAT.UI.discounts.rule_type' | translate }}</th>
          <th>{{ 'SUPCAT.UI.discounts.code' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.description' | translate }}</th>
          <th class="num">S1 %</th>
          <th class="num">S2 %</th>
          <th class="num">S3 %</th>
          <th class="num">{{ 'SUPCAT.UI.discounts.net_override' | translate }}</th>
          <th>{{ 'SUPCAT.UI.discounts.multiplier' | translate }}</th>
          <th>{{ 'SUPCAT.UI.discounts.valid_from' | translate }}</th>
          <th>{{ 'SUPCAT.UI.discounts.valid_until' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @if (draft(); as d) {
          @if (d.id === null) {
            <tr class="editing" data-test="draft-row">
              <ng-container *ngTemplateOutlet="editRow"></ng-container>
            </tr>
          }
        }
        @for (rule of store.items(); track rule.id) {
          @if (draft()?.id === rule.id) {
            <tr class="editing"><ng-container *ngTemplateOutlet="editRow"></ng-container></tr>
          } @else {
            <tr>
              <td>
                <nz-tag>{{ 'SUPCAT.V.' + rule.rule_type | translate }}</nz-tag>
              </td>
              <td class="nowrap">{{ rule.code }}</td>
              <td>{{ rule.description }}</td>
              <td class="num">{{ rule.discount_1 }}</td>
              <td class="num">{{ rule.discount_2 }}</td>
              <td class="num">{{ rule.discount_3 }}</td>
              <td class="num">{{ rule.net_override_price ?? '' }}</td>
              <td>{{ rule.multiplier_override ?? '' }}</td>
              <td>{{ rule.valid_from ?? '' }}</td>
              <td>{{ rule.valid_until ?? '' }}</td>
              <td class="nowrap">
                <button nz-button nzType="link" type="button" (click)="edit(rule)">{{ 'SUPCAT.UI.edit' | translate }}</button>
                <button nz-button nzType="link" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.discounts.delete_confirm' | translate" (nzOnConfirm)="remove(rule)">
                  {{ 'SUPCAT.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>

    <ng-template #editRow>
      @if (draft(); as d) {
        <td>
          <nz-select style="min-width: 150px" [ngModel]="d.rule_type" (ngModelChange)="patch({ rule_type: $event })">
            @for (type of ruleTypes; track type) {
              <nz-option [nzValue]="type" [nzLabel]="'SUPCAT.V.' + type | translate"></nz-option>
            }
          </nz-select>
        </td>
        <td><input nz-input data-test="draft-code" [ngModel]="d.code" (ngModelChange)="patch({ code: $event })" /></td>
        <td><input nz-input [ngModel]="d.description" (ngModelChange)="patch({ description: $event })" /></td>
        <td><nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="0.5" [ngModel]="d.discount_1" (ngModelChange)="patch({ discount_1: $event ?? 0 })"></nz-input-number></td>
        <td><nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="0.5" [ngModel]="d.discount_2" (ngModelChange)="patch({ discount_2: $event ?? 0 })"></nz-input-number></td>
        <td><nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="0.5" [ngModel]="d.discount_3" (ngModelChange)="patch({ discount_3: $event ?? 0 })"></nz-input-number></td>
        <td><nz-input-number [nzMin]="0" [ngModel]="d.net_override_price" (ngModelChange)="patch({ net_override_price: $event })"></nz-input-number></td>
        <td>
          <nz-select style="min-width: 90px" nzAllowClear [ngModel]="d.multiplier_override" (ngModelChange)="patch({ multiplier_override: $event ?? null })">
            @for (unit of priceUnits; track unit) {
              <nz-option [nzValue]="unit" [nzLabel]="'' + unit"></nz-option>
            }
          </nz-select>
        </td>
        <td><input nz-input type="date" [ngModel]="d.valid_from" (ngModelChange)="patch({ valid_from: $event })" /></td>
        <td><input nz-input type="date" [ngModel]="d.valid_until" (ngModelChange)="patch({ valid_until: $event })" /></td>
        <td class="nowrap">
          <button nz-button nzType="primary" type="button" data-test="save-rule" [disabled]="!valid()" (click)="save()">{{ 'SUPCAT.UI.save' | translate }}</button>
          <button nz-button type="button" (click)="draft.set(null)">{{ 'SUPCAT.UI.cancel' | translate }}</button>
        </td>
      }
    </ng-template>
  `,
})
export class DiscountMatrixComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogDiscountStore);
  protected readonly lookups = inject(SupplierCatalogLookupStore);

  protected readonly ruleTypes = SUP_RULE_TYPES;
  protected readonly priceUnits = SUP_PRICE_UNITS;
  protected readonly supplierId = signal<string | null>(null);
  protected readonly draft = signal<DiscountDraft | null>(null);
  protected readonly feedback = signal<SupFeedback | null>(null);

  ngOnInit(): void {
    void this.lookups.load();
  }

  protected valid(): boolean {
    const draft = this.draft();
    return draft !== null && isRuleValid(draft);
  }

  protected onSupplier(supplierId: string | null): void {
    this.supplierId.set(supplierId);
    this.draft.set(null);
    void this.store.setFilters({ supplier_id: supplierId ?? undefined });
  }

  protected add(): void {
    this.draft.set(draftOfRule(null));
  }

  protected edit(rule: SupDiscountRule): void {
    this.draft.set(draftOfRule(rule));
  }

  protected patch(changes: Partial<DiscountDraft>): void {
    this.draft.update((draft) => (draft === null ? null : { ...draft, ...changes }));
  }

  protected async save(): Promise<void> {
    const draft = this.draft();

    if (draft === null || !isRuleValid(draft)) {
      return;
    }

    const outcome = await this.store.save(rulePayload(draft, this.supplierId()), draft.id);
    this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.discounts.saved'));

    if (outcome.ok) {
      this.draft.set(null);
    }
  }

  protected async remove(rule: SupDiscountRule): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(rule.id), 'SUPCAT.UI.discounts.deleted'));
  }

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const supplierId = this.supplierId();

    if (file === undefined || supplierId === null) {
      return;
    }

    const outcome = await this.store.importMetel(supplierId, file);
    input.value = '';
    this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.discounts.import_started'));
  }
}
