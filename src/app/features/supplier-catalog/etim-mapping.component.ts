import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SupEtimMapping, SupEtimMappingPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SupplierCatalogEtimMappingStore } from './supplier-catalog-origin.stores';
import { blankToNull, feedbackOf, SupFeedback } from './supplier-catalog.util';

/** Editable copy of an ETIM class mapping. */
export interface EtimMappingDraft {
  id: string | null;
  etim_class_code: string;
  etim_version: string;
  product_category_id: string | null;
  is_active: boolean;
}

export function draftOfMapping(mapping: SupEtimMapping | null): EtimMappingDraft {
  return {
    id: mapping?.id ?? null,
    etim_class_code: mapping?.etim_class_code ?? '',
    etim_version: mapping?.etim_version ?? '',
    product_category_id: mapping?.product_category_id ?? null,
    is_active: mapping?.is_active ?? true,
  };
}

export function isMappingValid(draft: EtimMappingDraft): boolean {
  return draft.etim_class_code.trim() !== '' && draft.product_category_id !== null;
}

export function mappingPayload(draft: EtimMappingDraft): SupEtimMappingPayload {
  return {
    etim_class_code: draft.etim_class_code.trim().toUpperCase(),
    etim_version: blankToNull(draft.etim_version),
    product_category_id: draft.product_category_id ?? '',
    is_active: draft.is_active,
  };
}

/**
 * ETIM class to product category mapping: the category an article is filed under when it is promoted to a product. Applying the
 * mappings files the products promoted before the mapping existed.
 */
@Component({
  selector: 'app-etim-mapping',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzInputModule, NzPopconfirmModule, NzSelectModule, NzSwitchModule, NzTableModule, PageHeaderComponent, TranslatePipe],
  providers: [SupplierCatalogEtimMappingStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_ETIM_MAPPINGS' | translate" [subtitle]="'SUPCAT.UI.etim.subtitle' | translate">
      <button nz-button type="button" header-actions data-test="apply" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.etim.apply_confirm' | translate" (nzOnConfirm)="apply()">
        {{ 'SUPCAT.UI.etim.apply' | translate }}
      </button>
      <button nz-button nzType="primary" type="button" header-actions data-test="new-mapping" (click)="add()">
        {{ 'SUPCAT.UI.etim.new' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate: f.params)"></nz-alert>
    }

    <div class="toolbar">
      <div class="field grow">
        <label for="supcat-etim-search">{{ 'SUPCAT.UI.etim.search' | translate }}</label>
        <input id="supcat-etim-search" nz-input data-test="search" [ngModel]="store.filters().search ?? ''" (ngModelChange)="store.setFilters({ search: $event })" />
      </div>
    </div>

    <nz-table nzSize="small" data-test="mappings" [nzData]="store.items()" [nzLoading]="store.loading()" [nzFrontPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPCAT.UI.etim.class_code' | translate }}</th>
          <th>{{ 'SUPCAT.UI.etim.version' | translate }}</th>
          <th>{{ 'SUPCAT.UI.etim.category' | translate }}</th>
          <th>{{ 'SUPCAT.UI.etim.active' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @if (draft(); as d) {
          @if (d.id === null) {
            <tr class="editing" data-test="draft-row">
              <td><input nz-input data-test="draft-code" [ngModel]="d.etim_class_code" (ngModelChange)="patch({ etim_class_code: $event })" /></td>
              <td><input nz-input [ngModel]="d.etim_version" (ngModelChange)="patch({ etim_version: $event })" /></td>
              <td>
                <nz-select style="min-width: 220px" nzShowSearch data-test="draft-category" [ngModel]="d.product_category_id" (ngModelChange)="patch({ product_category_id: $event })">
                  @for (category of store.categories(); track category.id) {
                    <nz-option [nzValue]="category.id" [nzLabel]="category.name"></nz-option>
                  }
                </nz-select>
              </td>
              <td><nz-switch [ngModel]="d.is_active" (ngModelChange)="patch({ is_active: $event })"></nz-switch></td>
              <td class="nowrap">
                <button nz-button nzType="primary" type="button" data-test="save-mapping" [disabled]="!valid()" (click)="save()">{{ 'SUPCAT.UI.save' | translate }}</button>
                <button nz-button type="button" (click)="draft.set(null)">{{ 'SUPCAT.UI.cancel' | translate }}</button>
              </td>
            </tr>
          }
        }
        @for (mapping of store.items(); track mapping.id) {
          @if (draft()?.id === mapping.id) {
            <tr class="editing">
              <td>{{ mapping.etim_class_code }}</td>
              <td><input nz-input [ngModel]="draft()?.etim_version" (ngModelChange)="patch({ etim_version: $event })" /></td>
              <td>
                <nz-select style="min-width: 220px" nzShowSearch [ngModel]="draft()?.product_category_id" (ngModelChange)="patch({ product_category_id: $event })">
                  @for (category of store.categories(); track category.id) {
                    <nz-option [nzValue]="category.id" [nzLabel]="category.name"></nz-option>
                  }
                </nz-select>
              </td>
              <td><nz-switch [ngModel]="draft()?.is_active" (ngModelChange)="patch({ is_active: $event })"></nz-switch></td>
              <td class="nowrap">
                <button nz-button nzType="primary" type="button" data-test="save-mapping" [disabled]="!valid()" (click)="save()">{{ 'SUPCAT.UI.save' | translate }}</button>
                <button nz-button type="button" (click)="draft.set(null)">{{ 'SUPCAT.UI.cancel' | translate }}</button>
              </td>
            </tr>
          } @else {
            <tr>
              <td class="nowrap">{{ mapping.etim_class_code }}</td>
              <td>{{ mapping.etim_version ?? '' }}</td>
              <td>{{ mapping.product_category_name ?? '' }}</td>
              <td>{{ (mapping.is_active ? 'SUPCAT.UI.etim.yes' : 'SUPCAT.UI.etim.no') | translate }}</td>
              <td class="nowrap">
                <button nz-button nzType="link" type="button" (click)="edit(mapping)">{{ 'SUPCAT.UI.edit' | translate }}</button>
                <button nz-button nzType="link" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.etim.delete_confirm' | translate" (nzOnConfirm)="remove(mapping)">
                  {{ 'SUPCAT.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>
  `,
})
export class EtimMappingComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogEtimMappingStore);

  protected readonly draft = signal<EtimMappingDraft | null>(null);
  protected readonly feedback = signal<SupFeedback | null>(null);

  ngOnInit(): void {
    void this.store.load();
    void this.store.loadCategories();
  }

  protected valid(): boolean {
    const draft = this.draft();
    return draft !== null && isMappingValid(draft);
  }

  protected add(): void {
    this.draft.set(draftOfMapping(null));
  }

  protected edit(mapping: SupEtimMapping): void {
    this.draft.set(draftOfMapping(mapping));
  }

  protected patch(changes: Partial<EtimMappingDraft>): void {
    this.draft.update((draft) => (draft === null ? null : { ...draft, ...changes }));
  }

  protected async save(): Promise<void> {
    const draft = this.draft();

    if (draft === null || !isMappingValid(draft)) {
      return;
    }

    const outcome = await this.store.save(mappingPayload(draft), draft.id);
    this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.etim.saved'));

    if (outcome.ok) {
      this.draft.set(null);
      await this.store.load();
    }
  }

  protected async remove(mapping: SupEtimMapping): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(mapping.id), 'SUPCAT.UI.etim.deleted'));
  }

  protected async apply(): Promise<void> {
    const outcome = await this.store.apply();
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'SUPCAT.UI.etim.applied', text: null, params: { count: outcome.updated } }
        : feedbackOf(outcome, 'SUPCAT.UI.etim.applied'),
    );
  }
}
