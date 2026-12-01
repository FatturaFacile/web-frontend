import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PermissionsService, PkgTariff } from '@core';
import {
  AppMoneyPipe,
  DateFormatPipe,
  DecimalFormatPipe,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import { PackagingOptionsStore, TariffsStore } from './packaging.stores';
import {
  enumKey,
  isoDate,
  isTariffValid,
  PACKAGING_MODULE,
  PkgProblem,
  PkgTariffForm,
  tariffFormOf,
  tariffLabelKey,
} from './packaging.util';

/** Countries that have a tariff table. */
const TARIFF_COUNTRIES: readonly string[] = ['IT', 'CH'];

/**
 * Tariff tables of the environmental contributions (CONAI contribution by material and band, SWICO / SENS / INOBAT / VetroSwiss vRG).
 * The reference rows of the platform are read only; the company rows are created, edited and deleted here.
 */
@Component({
  selector: 'app-pkg-tariffs',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [TariffsStore],
  styleUrl: './packaging.scss',
  template: `
    <app-page-header
      [title]="'PKG.UI.tariffs_page_title' | translate"
      [subtitle]="'PKG.UI.tariffs_page_hint' | translate"
    >
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          header-actions
          data-test="new-tariff"
          (click)="openForm(null)"
        >
          {{ 'PKG.UI.new_tariff' | translate }}
        </button>
      }
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="pkg-t-country">{{ 'PKG.UI.f_country' | translate }}</label>
        <nz-select
          nzAllowClear
          nzId="pkg-t-country"
          data-test="filter-country"
          [ngModel]="country"
          (ngModelChange)="country = $event ?? null"
        >
          @for (code of countries; track code) {
            <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pkg-t-scheme">{{ 'PKG.UI.f_scheme' | translate }}</label>
        <nz-select
          nzAllowClear
          nzId="pkg-t-scheme"
          data-test="filter-scheme"
          [ngModel]="scheme"
          (ngModelChange)="scheme = $event ?? null"
        >
          @for (item of schemes(); track item) {
            <nz-option [nzValue]="item" [nzLabel]="schemeKey(item) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pkg-t-valid">{{ 'PKG.UI.f_valid_on' | translate }}</label>
        <nz-date-picker
          nzId="pkg-t-valid"
          data-test="filter-valid-on"
          [ngModel]="validOn"
          (ngModelChange)="validOn = $event"
        ></nz-date-picker>
      </div>
      <div class="field grow">
        <label for="pkg-t-search">{{ 'PKG.UI.f_search' | translate }}</label>
        <input
          nz-input
          id="pkg-t-search"
          data-test="filter-search"
          [ngModel]="search"
          (ngModelChange)="search = $event"
          (keyup.enter)="apply()"
        />
      </div>
      <button nz-button type="button" data-test="apply" (click)="apply()">
        {{ 'PKG.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="tariffs-table"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 20"
        (nzPageIndexChange)="store.goToPage($event)"
        [nzNoResult]="'PKG.UI.empty_tariffs' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'PKG.UI.f_country' | translate }}</th>
            <th>{{ 'PKG.UI.f_scheme' | translate }}</th>
            <th>{{ 'PKG.UI.col_tariff_code' | translate }}</th>
            <th>{{ 'PKG.UI.f_material' | translate }}</th>
            <th>{{ 'PKG.UI.f_basis' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.f_rate_per_ton' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.f_rate_per_kg' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.f_rate_per_unit' | translate }}</th>
            <th>{{ 'PKG.UI.f_valid_from' | translate }}</th>
            <th>{{ 'PKG.UI.f_valid_to' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (tariff of store.items(); track tariff.id) {
            <tr [attr.data-test]="'tariff-' + tariff.id">
              <td>{{ tariff.country_iso }}</td>
              <td>{{ schemeKey(tariff.scheme) | translate }}</td>
              <td>
                {{ tariff.custom_label ?? (labelKey(tariff) | translate) }}
                @if (tariff.is_global) {
                  <nz-tag nzColor="blue" data-test="global-badge">{{
                    'PKG.UI.global_badge' | translate
                  }}</nz-tag>
                }
              </td>
              <td>{{ tariff.material ? (materialKey(tariff.material) | translate) : '' }}</td>
              <td>{{ basisKey(tariff.basis) | translate }}</td>
              <td class="numeric">
                {{
                  tariff.rate_per_ton === null
                    ? ''
                    : (tariff.rate_per_ton | appMoney: tariff.currency)
                }}
              </td>
              <td class="numeric">
                {{ tariff.rate_per_kg === null ? '' : (tariff.rate_per_kg | appDecimal: 4) }}
              </td>
              <td class="numeric">
                {{ tariff.rate_per_unit === null ? '' : (tariff.rate_per_unit | appDecimal: 4) }}
              </td>
              <td>{{ tariff.valid_from | appDate: 'regional' }}</td>
              <td>{{ tariff.valid_to | appDate: 'regional' }}</td>
              <td>
                @if (canWrite && !tariff.is_global) {
                  <div class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="edit"
                      (click)="openForm(tariff)"
                    >
                      {{ 'PKG.UI.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-test="delete"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'PKG.UI.delete_confirm' | translate"
                      [nzOkText]="'PKG.UI.delete' | translate"
                      [nzCancelText]="'PKG.UI.cancel' | translate"
                      (nzOnConfirm)="remove(tariff)"
                    >
                      {{ 'PKG.UI.delete' | translate }}
                    </button>
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="formOpen()"
      [nzWidth]="560"
      [nzTitle]="(editingId() === null ? 'PKG.UI.new_tariff' : 'PKG.UI.edit_tariff') | translate"
      (nzOnClose)="formOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (formProblem(); as failure) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.detail ?? ('PKG.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <div class="field">
            <label for="pkg-tf-country">{{ 'PKG.UI.f_country' | translate }}</label>
            <nz-select
              nzId="pkg-tf-country"
              [ngModel]="form().country_iso"
              (ngModelChange)="patch({ country_iso: $event ?? null })"
            >
              @for (code of countries; track code) {
                <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-tf-scheme">{{ 'PKG.UI.f_scheme' | translate }}</label>
            <nz-select
              nzId="pkg-tf-scheme"
              data-test="form-scheme"
              [ngModel]="form().scheme"
              (ngModelChange)="patch({ scheme: $event ?? null })"
            >
              @for (item of schemes(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="schemeKey(item) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-tf-code">{{ 'PKG.UI.col_tariff_code' | translate }}</label>
            <input
              nz-input
              id="pkg-tf-code"
              data-test="form-code"
              maxlength="64"
              [ngModel]="form().tariff_code"
              (ngModelChange)="patch({ tariff_code: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-tf-material">{{ 'PKG.UI.f_material' | translate }}</label>
            <nz-select
              nzAllowClear
              nzId="pkg-tf-material"
              [ngModel]="form().material"
              (ngModelChange)="patch({ material: $event ?? null })"
            >
              @for (item of materials(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="materialKey(item) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-tf-basis">{{ 'PKG.UI.f_basis' | translate }}</label>
            <nz-select
              nzId="pkg-tf-basis"
              data-test="form-basis"
              [ngModel]="form().basis"
              (ngModelChange)="patch({ basis: $event ?? null })"
            >
              @for (item of bases(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="basisKey(item) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-tf-currency">{{ 'PKG.UI.f_currency' | translate }}</label>
            <input
              nz-input
              id="pkg-tf-currency"
              maxlength="3"
              [ngModel]="form().currency"
              (ngModelChange)="patch({ currency: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-tf-ton">{{ 'PKG.UI.f_rate_per_ton' | translate }}</label>
            <nz-input-number
              nzId="pkg-tf-ton"
              data-test="form-rate-ton"
              [nzMin]="0"
              [nzStep]="1"
              [nzPrecision]="4"
              [ngModel]="form().rate_per_ton"
              (ngModelChange)="patch({ rate_per_ton: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-tf-kg">{{ 'PKG.UI.f_rate_per_kg' | translate }}</label>
            <nz-input-number
              nzId="pkg-tf-kg"
              [nzMin]="0"
              [nzStep]="0.01"
              [nzPrecision]="6"
              [ngModel]="form().rate_per_kg"
              (ngModelChange)="patch({ rate_per_kg: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-tf-unit">{{ 'PKG.UI.f_rate_per_unit' | translate }}</label>
            <nz-input-number
              nzId="pkg-tf-unit"
              [nzMin]="0"
              [nzStep]="0.01"
              [nzPrecision]="6"
              [ngModel]="form().rate_per_unit"
              (ngModelChange)="patch({ rate_per_unit: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-tf-from">{{ 'PKG.UI.f_valid_from' | translate }}</label>
            <nz-date-picker
              nzId="pkg-tf-from"
              [ngModel]="form().valid_from"
              (ngModelChange)="patch({ valid_from: $event })"
            ></nz-date-picker>
          </div>
          <div class="field">
            <label for="pkg-tf-to">{{ 'PKG.UI.f_valid_to' | translate }}</label>
            <nz-date-picker
              nzId="pkg-tf-to"
              [ngModel]="form().valid_to"
              (ngModelChange)="patch({ valid_to: $event })"
            ></nz-date-picker>
          </div>
          <div class="field wide">
            <label for="pkg-tf-label">{{ 'PKG.UI.f_custom_label' | translate }}</label>
            <input
              nz-input
              id="pkg-tf-label"
              maxlength="120"
              [ngModel]="form().custom_label"
              (ngModelChange)="patch({ custom_label: $event })"
            />
          </div>
        </div>
        <div class="drawer-actions">
          <button nz-button type="button" (click)="formOpen.set(false)">
            {{ 'PKG.UI.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="form-save"
            [nzLoading]="store.saving()"
            [disabled]="!valid()"
            (click)="save()"
          >
            {{ 'PKG.UI.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class TariffsComponent implements OnInit {
  protected readonly store = inject(TariffsStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = inject(PermissionsService).canWrite(PACKAGING_MODULE);
  protected readonly countries = TARIFF_COUNTRIES;

  protected country: string | null = null;
  protected scheme: string | null = null;
  protected validOn: Date | null = null;
  protected search = '';

  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<PkgTariffForm>(tariffFormOf(null, 'IT', 'EUR'));
  protected readonly formProblem = signal<PkgProblem | null>(null);

  protected readonly schemes = computed(() => this.options.options()?.schemes ?? []);
  protected readonly materials = computed(() => this.options.options()?.materials ?? []);
  protected readonly bases = computed(() => this.options.options()?.tariffBases ?? []);
  protected readonly valid = computed(() => isTariffValid(this.form()));

  protected readonly schemeKey = (value: string): string => enumKey('SCHEME', value);
  protected readonly materialKey = (value: string): string => enumKey('MATERIAL', value);
  protected readonly basisKey = (value: string): string => enumKey('BASIS', value);
  protected readonly labelKey = tariffLabelKey;

  ngOnInit(): void {
    void this.options.load();
    void this.store.load();
  }

  protected apply(): Promise<void> {
    return this.store.setFilters({
      country_iso: this.country ?? undefined,
      scheme: this.scheme ?? undefined,
      active_on: this.validOn === null ? undefined : isoDate(this.validOn),
      q: this.search.trim() === '' ? undefined : this.search.trim(),
    });
  }

  protected openForm(tariff: PkgTariff | null): void {
    this.formProblem.set(null);
    this.editingId.set(tariff?.id ?? null);
    this.form.set(tariffFormOf(tariff, this.options.country() ?? 'IT', this.options.currency()));
    this.formOpen.set(true);
  }

  protected patch(changes: Partial<PkgTariffForm>): void {
    this.form.update((current) => ({ ...current, ...changes }));
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(this.form(), this.editingId());
    if (outcome.ok) {
      this.formOpen.set(false);
      this.message.success(this.i18n.translate('PKG.UI.saved'));
    } else {
      this.formProblem.set(outcome.problem);
    }
  }

  protected async remove(tariff: PkgTariff): Promise<void> {
    const outcome = await this.store.remove(tariff.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.deleted'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
