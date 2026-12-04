import { Component, computed, inject, OnInit, signal } from '@angular/core';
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
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WTS_SEASONS, WTS_VAT_REGIMES, WtsSeason, WtsStorageTariff, WtsVatRegime } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsTariffStore } from './workshop-tire-shop.stores';
import { feedbackOf, T, WtsFeedback } from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';

interface TariffForm {
  id: string | null;
  code: string;
  season: WtsSeason;
  fee: number;
  currency: 'CHF' | 'EUR';
  perMonths: number;
  vat: WtsVatRegime;
  active: boolean;
}

/**
 * Tariffs and statutory contributions: the storage tariffs of the tenant (the global reference rows are read only), the Italian PFU brackets and
 * the Swiss vRG fees. The PFU and vRG rows are reference values: every row carries the indicative flag and the note of the source.
 */
@Component({
  selector: 'app-wts-tariffs',
  imports: [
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
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
  ],
  providers: [WtsTariffStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_TARIFFS' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>
    <nz-alert
      class="feedback"
      nzShowIcon
      nzType="warning"
      data-test="indicative-note"
      [nzMessage]="T + '.general.indicative' | translate"
    ></nz-alert>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-card class="section" [nzTitle]="T + '.tariff.storageTitle' | translate">
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="new-tariff"
            (click)="open(null)"
          >
            {{ T + '.btn.add' | translate }}
          </button>
        </div>
        <nz-table
          #storage
          nzSize="small"
          data-test="storage-tariffs"
          [nzData]="store.storage()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ T + '.tariff.code' | translate }}</th>
              <th>{{ T + '.tariff.season' | translate }}</th>
              <th>{{ T + '.tariff.fee' | translate }}</th>
              <th>{{ T + '.tariff.perMonths' | translate }}</th>
              <th>{{ T + '.tariff.vatKey' | translate }}</th>
              <th>{{ T + '.tariff.active' | translate }}</th>
              <th>{{ T + '.general.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (tariff of storage.data; track tariff.id) {
              <tr [attr.data-test]="'tariff-' + tariff.code">
                <td>
                  {{ tariff.code }}
                  @if (tariff.is_global) {
                    <nz-tag>{{ T + '.tariff.global' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ T + '.enum.SEASON_TYPE.' + tariff.season | translate }}</td>
                <td>{{ tariff.fee_amount }} {{ tariff.currency }}</td>
                <td>{{ tariff.per_months }}</td>
                <td>{{ T + '.enum.VAT_REGIME.' + tariff.vat_rate_key | translate }}</td>
                <td>
                  {{
                    tariff.is_active
                      ? (T + '.general.yes' | translate)
                      : (T + '.general.no' | translate)
                  }}
                </td>
                <td>
                  @if (tariff.is_global) {
                    <span class="hint">{{ T + '.tariff.readOnly' | translate }}</span>
                  } @else {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'edit-' + tariff.code"
                      (click)="open(tariff)"
                    >
                      {{ T + '.btn.edit' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-card class="section" [nzTitle]="T + '.tariff.pfuTitle' | translate">
        <nz-table
          #pfu
          nzSize="small"
          data-test="pfu"
          [nzData]="store.pfu()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ T + '.tariff.code' | translate }}</th>
              <th>{{ T + '.tariff.minWeight' | translate }}</th>
              <th>{{ T + '.tariff.maxWeight' | translate }}</th>
              <th>{{ T + '.tariff.contribution' | translate }}</th>
              <th>{{ T + '.tariff.vatKey' | translate }}</th>
              <th>{{ T + '.tariff.validFrom' | translate }}</th>
              <th>{{ T + '.tariff.validTo' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of pfu.data; track row.id) {
              <tr>
                <td>{{ row.code }}</td>
                <td>{{ row.min_weight_kg }}</td>
                <td>{{ row.max_weight_kg }}</td>
                <td>{{ row.contribution_amount }} {{ row.currency }}</td>
                <td>{{ T + '.enum.VAT_REGIME.' + row.vat_regime | translate }}</td>
                <td>{{ row.valid_from }}</td>
                <td>{{ row.valid_to }}</td>
                <td>
                  @if (row.is_indicative) {
                    <nz-tag nzColor="orange">{{ T + '.general.indicative' | translate }}</nz-tag>
                  }
                  @if (row.reference_note) {
                    <small class="hint">{{ row.reference_note }}</small>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-card class="section" [nzTitle]="T + '.tariff.vrgTitle' | translate">
        <nz-table
          #vrg
          nzSize="small"
          data-test="vrg"
          [nzData]="store.disposal()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ T + '.tariff.code' | translate }}</th>
              <th>{{ T + '.tariff.category' | translate }}</th>
              <th>{{ T + '.tariff.amountPerUnit' | translate }}</th>
              <th>{{ T + '.tariff.vatKey' | translate }}</th>
              <th>{{ T + '.tariff.validFrom' | translate }}</th>
              <th>{{ T + '.tariff.validTo' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of vrg.data; track row.id) {
              <tr>
                <td>{{ row.code }}</td>
                <td>{{ T + '.enum.TIRE_CATEGORY.' + row.tire_category | translate }}</td>
                <td>{{ row.amount_per_unit }} {{ row.currency }}</td>
                <td>{{ T + '.enum.VAT_REGIME.' + row.vat_regime | translate }}</td>
                <td>{{ row.valid_from }}</td>
                <td>{{ row.valid_to }}</td>
                <td>
                  @if (row.is_indicative) {
                    <nz-tag nzColor="orange">{{ T + '.general.indicative' | translate }}</nz-tag>
                  }
                  @if (row.reference_note) {
                    <small class="hint">{{ row.reference_note }}</small>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </nz-spin>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="T + '.tariff.storageTitle' | translate"
      [nzOkText]="T + '.btn.save' | translate"
      [nzCancelText]="T + '.btn.cancel' | translate"
      [nzOkDisabled]="!formValid()"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as f) {
          <app-wts-feedback [feedback]="formFeedback()"></app-wts-feedback>
          <div class="form-grid">
            <label class="field">
              <span>{{ T + '.tariff.code' | translate }}</span>
              <input
                nz-input
                data-test="t-code"
                [disabled]="f.id !== null"
                [ngModel]="f.code"
                (ngModelChange)="patch({ code: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.tariff.season' | translate }}</span>
              <nz-select
                [ngModel]="f.season"
                (ngModelChange)="patch({ season: $event })"
                data-test="t-season"
              >
                @for (item of seasons; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="T + '.enum.SEASON_TYPE.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.tariff.fee' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="f.fee"
                (ngModelChange)="patch({ fee: $event ?? 0 })"
                data-test="t-fee"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ T + '.tariff.currency' | translate }}</span>
              <nz-select [ngModel]="f.currency" (ngModelChange)="patch({ currency: $event })">
                <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
                <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.tariff.perMonths' | translate }}</span>
              <nz-input-number
                [nzMin]="1"
                [nzMax]="36"
                [ngModel]="f.perMonths"
                (ngModelChange)="patch({ perMonths: $event ?? 1 })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ T + '.tariff.vatKey' | translate }}</span>
              <nz-select [ngModel]="f.vat" (ngModelChange)="patch({ vat: $event })">
                @for (item of regimes; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="T + '.enum.VAT_REGIME.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.tariff.active' | translate }}</span>
              <nz-switch
                [ngModel]="f.active"
                (ngModelChange)="patch({ active: $event })"
              ></nz-switch>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WtsTariffsComponent implements OnInit {
  protected readonly store = inject(WtsTariffStore);

  protected readonly T = T;
  protected readonly seasons = WTS_SEASONS;
  protected readonly regimes = WTS_VAT_REGIMES;
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly formFeedback = signal<WtsFeedback | null>(null);
  protected readonly form = signal<TariffForm | null>(null);
  protected readonly formValid = computed(() => {
    const f = this.form();
    return f !== null && /^[A-Za-z0-9_-]{1,40}$/.test(f.code) && f.fee >= 0;
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected open(tariff: WtsStorageTariff | null): void {
    this.formFeedback.set(null);
    this.form.set({
      id: tariff?.id ?? null,
      code: tariff?.code ?? '',
      season: tariff?.season ?? 'winter',
      fee: tariff?.fee_amount ?? 0,
      currency: tariff?.currency === 'EUR' ? 'EUR' : 'CHF',
      perMonths: tariff?.per_months ?? 6,
      vat: (tariff?.vat_rate_key as WtsVatRegime | undefined) ?? 'standard',
      active: tariff?.is_active ?? true,
    });
  }

  protected patch(change: Partial<TariffForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f || !this.formValid()) {
      return;
    }
    const outcome = await this.store.saveStorage(f.id, {
      ...(f.id === null ? { code: f.code } : {}),
      season: f.season,
      fee_amount: f.fee,
      currency: f.currency,
      per_months: f.perMonths,
      vat_rate_key: f.vat,
      is_active: f.active,
    });
    if (outcome.ok) {
      this.form.set(null);
      this.feedback.set(feedbackOf(outcome, `${T}.message.tariff_saved`));
    } else {
      this.formFeedback.set(feedbackOf(outcome, ''));
    }
  }
}
