import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SupEtimFeature, SupItemDetail } from '@core';
import { TranslatePipe } from '@shared';
import { discountChain } from './supplier-catalog.util';

/** A row of the ETIM feature table. */
export interface EtimRow {
  code: string;
  value: string;
  unit: string;
}

/** The ETIM features of an article as table rows (a multi-valued feature joins its values). */
export function etimRows(features: Record<string, SupEtimFeature> | null | undefined): EtimRow[] {
  return Object.entries(features ?? {}).map(([code, feature]) => ({
    code,
    value: Array.isArray(feature.value) ? feature.value.join(', ') : feature.value,
    unit: feature.unit ?? '',
  }));
}

/**
 * Side drawer of a catalogue article: identifiers, ETIM technical attributes, data sheets and images, the offers of every supplier for the same
 * EAN / part number, and the promotion to a product.
 */
@Component({
  selector: 'app-catalog-item-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, NzButtonModule, NzDescriptionsModule, NzDrawerModule, NzSpinModule, NzTableModule, NzTagModule, TranslatePipe],
  styleUrl: './supplier-catalog.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="720"
      [nzTitle]="detail()?.short_description ?? detail()?.manufacturer_code ?? ('SUPCAT.UI.drawer.title' | translate)"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="loading()">
          @if (detail(); as item) {
            <div class="drawer-section">
              <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.supplier' | translate">{{ item.supplier_name }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.supplier_sku' | translate">{{ item.supplier_sku }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.mpn' | translate">{{ item.manufacturer_code }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.manufacturer' | translate">{{ item.manufacturer_name }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.ean' | translate">{{ item.ean_gtin }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.etim' | translate">
                  @if (item.etim_class_code) {
                    <nz-tag nzColor="blue">{{ item.etim_class_code }} {{ item.etim_version }}</nz-tag>
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.list_price' | translate">
                  {{ item.list_price | currency: item.currency : 'symbol' : '1.2-4' }}
                  @if (item.price_unit_multiplier > 1) {
                    <span class="hint">{{ 'SUPCAT.UI.drawer.per_units' | translate: { count: item.price_unit_multiplier } }}</span>
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.discount' | translate">{{ discount() }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.net_price' | translate">
                  <strong>{{ item.net_price | currency: item.currency : 'symbol' : '1.2-4' }}</strong>
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.moq' | translate">{{ item.moq | number: '1.0-3' }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.order_multiple' | translate">{{ item.order_multiple | number: '1.0-3' }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.lead_time' | translate">
                  @if (item.lead_time_days !== null) {
                    {{ 'SUPCAT.UI.days' | translate: { count: item.lead_time_days } }}
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'SUPCAT.UI.col.status' | translate">
                  @if (item.is_promoted) {
                    <nz-tag nzColor="green">{{ 'SUPCAT.V.promoted' | translate }}</nz-tag>
                  } @else {
                    <nz-tag>{{ 'SUPCAT.V.virtual' | translate }}</nz-tag>
                  }
                </nz-descriptions-item>
              </nz-descriptions>
              @if (item.long_description) {
                <p class="section-title">{{ item.long_description }}</p>
              }
            </div>

            <div class="drawer-section">
              @if (!item.is_promoted) {
                <button nz-button nzType="primary" type="button" data-test="promote" [nzLoading]="promoting()" (click)="promote.emit()">
                  {{ 'SUPCAT.UI.drawer.promote' | translate }}
                </button>
              } @else {
                <nz-tag nzColor="green" data-test="promoted-tag">{{ 'SUPCAT.UI.drawer.promoted_hint' | translate }}</nz-tag>
              }
              <button nz-button type="button" data-test="compare" (click)="compare.emit()">{{ 'SUPCAT.UI.drawer.compare' | translate }}</button>
            </div>

            <h4>{{ 'SUPCAT.UI.drawer.etim_features' | translate }}</h4>
            <nz-table class="drawer-section" nzSize="small" [nzData]="features()" [nzShowPagination]="false" [nzFrontPagination]="false" data-test="etim-features">
              <thead>
                <tr>
                  <th>{{ 'SUPCAT.UI.drawer.feature' | translate }}</th>
                  <th>{{ 'SUPCAT.UI.drawer.value' | translate }}</th>
                  <th>{{ 'SUPCAT.UI.drawer.unit' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of features(); track row.code) {
                  <tr>
                    <td>{{ row.code }}</td>
                    <td>{{ row.value }}</td>
                    <td>{{ row.unit }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (item.image_urls.length > 0 || item.datasheet_urls.length > 0) {
              <h4>{{ 'SUPCAT.UI.drawer.media' | translate }}</h4>
              <div class="media drawer-section">
                @for (url of item.image_urls; track url) {
                  <img [src]="url" [alt]="item.short_description ?? item.supplier_sku" loading="lazy" />
                }
                @for (url of item.datasheet_urls; track url) {
                  <a nz-button nzType="link" [href]="url" target="_blank" rel="noopener noreferrer">{{ 'SUPCAT.UI.drawer.datasheet' | translate }}</a>
                }
              </div>
            }

            <h4>{{ 'SUPCAT.UI.drawer.offers' | translate }}</h4>
            <nz-table nzSize="small" [nzData]="item.competing_offers" [nzShowPagination]="false" [nzFrontPagination]="false" data-test="competing-offers">
              <thead>
                <tr>
                  <th>{{ 'SUPCAT.UI.col.supplier' | translate }}</th>
                  <th class="num">{{ 'SUPCAT.UI.col.list_price' | translate }}</th>
                  <th>{{ 'SUPCAT.UI.col.discount' | translate }}</th>
                  <th class="num">{{ 'SUPCAT.UI.col.net_price' | translate }}</th>
                  <th class="num">{{ 'SUPCAT.UI.col.moq' | translate }}</th>
                  <th class="num">{{ 'SUPCAT.UI.col.lead_time' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (offer of item.competing_offers; track offer.item_id) {
                  <tr [class.best]="offer.item_id === bestOfferId()">
                    <td>{{ offer.supplier_name }}</td>
                    <td class="num">{{ offer.list_unit | currency: offer.base_currency : 'symbol' : '1.2-4' }}</td>
                    <td>{{ chain(offer.discounts) }}</td>
                    <td class="num">{{ offer.net_unit | currency: offer.base_currency : 'symbol' : '1.2-4' }}</td>
                    <td class="num">{{ offer.moq | number: '1.0-3' }}</td>
                    <td class="num">{{ offer.lead_time_days ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class CatalogItemDrawerComponent {
  readonly visible = input.required<boolean>();
  readonly detail = input.required<SupItemDetail | null>();
  readonly loading = input(false);
  readonly promoting = input(false);

  readonly closed = output<void>();
  readonly promote = output<void>();
  readonly compare = output<void>();

  protected readonly features = computed(() => etimRows(this.detail()?.etim_features));
  protected readonly discount = computed(() => discountChain(this.detail()?.discounts));
  protected readonly bestOfferId = computed(() => {
    const offers = this.detail()?.competing_offers ?? [];
    return offers.length === 0 ? null : offers.reduce((best, offer) => (offer.net_unit < best.net_unit ? offer : best)).item_id;
  });

  protected chain(discounts: readonly number[]): string {
    return discountChain(discounts);
  }
}
