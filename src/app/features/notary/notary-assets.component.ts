import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NtAsset } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore, NotaryLookupStore } from './notary.stores';
import { blankToNull, feedbackOf, NtFeedback, toNumber } from './notary.util';

/** Pattern of a ZEFIX UID: CHE-123.456.789. */
export const ZEFIX_UID_PATTERN = /^CHE-\d{3}\.\d{3}\.\d{3}$/;

export function blankAsset(): NtAsset {
  return {
    asset_type: 'real_estate',
    description: null,
    foglio: null,
    particella: null,
    subalterno: null,
    cadastral_category: 'A/2',
    cadastral_income: null,
    is_appurtenance: false,
    egrid: null,
    grundbuch_folio: null,
    zefix_uid: null,
    declared_price: '0',
  };
}

export function isValidZefixUid(value: string | null | undefined): boolean {
  return !value || ZEFIX_UID_PATTERN.test(value);
}

/** Cleaned copy of the assets for the API: only the identifiers of the asset type and jurisdiction are kept. */
export function assetsPayload(assets: NtAsset[], swiss: boolean): NtAsset[] {
  return assets.map((asset) => {
    const realEstate = asset.asset_type === 'real_estate';

    return {
      asset_type: asset.asset_type,
      description: blankToNull(asset.description),
      foglio: !swiss && realEstate ? blankToNull(asset.foglio) : null,
      particella: !swiss && realEstate ? blankToNull(asset.particella) : null,
      subalterno: !swiss && realEstate ? blankToNull(asset.subalterno) : null,
      cadastral_category: !swiss && realEstate ? blankToNull(asset.cadastral_category) : null,
      cadastral_income:
        !swiss && realEstate && toNumber(asset.cadastral_income) > 0
          ? `${toNumber(asset.cadastral_income)}`
          : null,
      is_appurtenance: !swiss && realEstate && asset.is_appurtenance,
      egrid: swiss && realEstate ? blankToNull(asset.egrid) : null,
      grundbuch_folio: swiss && realEstate ? blankToNull(asset.grundbuch_folio) : null,
      zefix_uid: !realEstate ? blankToNull(asset.zefix_uid) : null,
      declared_price: `${toNumber(asset.declared_price)}`,
    };
  });
}

/** Assets of the deed: cadastral data (Foglio, Particella, Subalterno, category, income) in Italy, EGRID / Grundbuch folio / ZEFIX UID in Switzerland. */
@Component({
  selector: 'app-notary-assets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.assets.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="assets-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }
      <nz-table nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.assets.type' | translate }}</th>
            <th>{{ 'NOTARY.UI.field.description' | translate }}</th>
            @if (swiss()) {
              <th>EGRID</th>
              <th>{{ 'NOTARY.UI.assets.grundbuch' | translate }}</th>
              <th>ZEFIX UID</th>
            } @else {
              <th>{{ 'NOTARY.UI.assets.foglio' | translate }}</th>
              <th>{{ 'NOTARY.UI.assets.particella' | translate }}</th>
              <th>{{ 'NOTARY.UI.assets.subalterno' | translate }}</th>
              <th>{{ 'NOTARY.UI.field.cadastralCategory' | translate }}</th>
              <th>{{ 'NOTARY.UI.field.cadastralIncome' | translate }}</th>
              <th>{{ 'NOTARY.UI.assets.appurtenance' | translate }}</th>
            }
            <th>{{ 'NOTARY.UI.assets.declaredPrice' | translate }}</th>
            @if (!swiss()) {
              <th>{{ 'NOTARY.UI.assets.cadastralValue' | translate }}</th>
            }
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (asset of rows(); track $index) {
            <tr data-test="asset-row">
              <td>
                <nz-select
                  [nzDisabled]="frozen()"
                  [ngModel]="asset.asset_type"
                  (ngModelChange)="patch($index, { asset_type: $event })"
                >
                  @for (type of types(); track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'NOTARY.V.' + type | translate"></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <input
                  nz-input
                  maxlength="200"
                  [attr.aria-label]="'NOTARY.UI.field.description' | translate"
                  [disabled]="frozen()"
                  [ngModel]="asset.description"
                  (ngModelChange)="patch($index, { description: $event })"
                />
              </td>
              @if (swiss()) {
                <td>
                  <input
                    nz-input
                    maxlength="40"
                    aria-label="EGRID"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.egrid"
                    (ngModelChange)="patch($index, { egrid: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    maxlength="40"
                    [attr.aria-label]="'NOTARY.UI.assets.grundbuch' | translate"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.grundbuch_folio"
                    (ngModelChange)="patch($index, { grundbuch_folio: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    maxlength="20"
                    aria-label="ZEFIX UID"
                    [disabled]="frozen() || asset.asset_type === 'real_estate'"
                    [ngModel]="asset.zefix_uid"
                    (ngModelChange)="patch($index, { zefix_uid: $event })"
                  />
                  @if (!validUid(asset.zefix_uid)) {
                    <span class="hint" data-test="uid-error">{{
                      'NOTARY.UI.validation.zefixUid' | translate
                    }}</span>
                  }
                </td>
              } @else {
                <td>
                  <input
                    nz-input
                    maxlength="20"
                    [attr.aria-label]="'NOTARY.UI.assets.foglio' | translate"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.foglio"
                    (ngModelChange)="patch($index, { foglio: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    maxlength="20"
                    [attr.aria-label]="'NOTARY.UI.assets.particella' | translate"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.particella"
                    (ngModelChange)="patch($index, { particella: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    maxlength="20"
                    [attr.aria-label]="'NOTARY.UI.assets.subalterno' | translate"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.subalterno"
                    (ngModelChange)="patch($index, { subalterno: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    maxlength="10"
                    [attr.aria-label]="'NOTARY.UI.field.cadastralCategory' | translate"
                    [disabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.cadastral_category"
                    (ngModelChange)="patch($index, { cadastral_category: $event })"
                  />
                </td>
                <td>
                  <nz-input-number
                    [nzMin]="0"
                    [nzDisabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="number(asset.cadastral_income)"
                    (ngModelChange)="patch($index, { cadastral_income: '' + ($event ?? 0) })"
                  ></nz-input-number>
                </td>
                <td>
                  <nz-switch
                    [nzDisabled]="frozen() || asset.asset_type !== 'real_estate'"
                    [ngModel]="asset.is_appurtenance"
                    (ngModelChange)="patch($index, { is_appurtenance: $event })"
                  ></nz-switch>
                </td>
              }
              <td>
                <nz-input-number
                  [nzMin]="0"
                  [nzDisabled]="frozen()"
                  [ngModel]="number(asset.declared_price)"
                  (ngModelChange)="patch($index, { declared_price: '' + ($event ?? 0) })"
                ></nz-input-number>
              </td>
              @if (!swiss()) {
                <td class="amount" data-test="cadastral-value">
                  {{ number(asset.cadastral_value) | currency: 'EUR' }}
                </td>
              }
              <td>
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  data-test="remove-asset"
                  [disabled]="frozen()"
                  (click)="remove($index)"
                >
                  {{ 'NOTARY.UI.action.remove' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <p class="hint">
        {{ 'NOTARY.UI.assets.declaredVsCadastral' | translate }}:
        {{ declaredTotal() | currency: swiss() ? 'CHF' : 'EUR' }}
        @if (!swiss()) {
          / {{ cadastralTotal() | currency: 'EUR' }}
        }
      </p>
      <div class="row-actions">
        <button nz-button data-test="add-asset" [disabled]="frozen()" (click)="add()">
          {{ 'NOTARY.UI.assets.add' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="save-assets"
          [nzLoading]="store.busy()"
          [disabled]="frozen() || !valid()"
          (click)="save()"
        >
          {{ 'NOTARY.UI.action.save' | translate }}
        </button>
      </div>
    </nz-card>
  `,
})
export class NotaryAssetsComponent {
  protected readonly store = inject(NotaryDossierStore);
  private readonly lookup = inject(NotaryLookupStore);

  protected readonly frozen = this.store.stipulated;
  protected readonly rows = signal<NtAsset[]>([]);
  protected readonly feedback = signal<NtFeedback | null>(null);

  protected readonly types = computed(() => this.lookup.catalogs()?.asset_types ?? []);
  protected readonly swiss = computed(() => this.store.dossier()?.jurisdiction === 'CH');
  protected readonly valid = computed(() => this.rows().every((row) => isValidZefixUid(row.zefix_uid)));
  protected readonly declaredTotal = computed(() =>
    this.rows().reduce((sum, row) => sum + toNumber(row.declared_price), 0),
  );
  protected readonly cadastralTotal = computed(() =>
    this.rows().reduce((sum, row) => sum + toNumber(row.cadastral_value), 0),
  );

  constructor() {
    effect(() => {
      const dossier = this.store.dossier();
      this.rows.set(dossier ? dossier.assets.map((asset) => ({ ...asset })) : []);
    });
  }

  protected number(value: string | null | undefined): number {
    return toNumber(value);
  }

  protected validUid(value: string | null | undefined): boolean {
    return isValidZefixUid(value);
  }

  protected add(): void {
    this.rows.update((rows) => [...rows, blankAsset()]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<NtAsset>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveAssets(assetsPayload(this.rows(), this.swiss()));
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.assetsSaved'));
  }
}
