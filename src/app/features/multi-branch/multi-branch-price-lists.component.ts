import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ActiveBranchStore,
  BRANCH_CURRENCIES,
  BranchCurrency,
  GeoPriceList,
  GeoPriceListPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MultiBranchPriceListEditorComponent } from './multi-branch-price-list-editor.component';
import { MultiBranchProductSelectComponent } from './multi-branch.selects.component';
import { GeoPriceListsStore } from './multi-branch.stores';
import { isoDate } from './multi-branch.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Geographic / regional price lists: list, editor in a drawer (zones, markup, surcharge, override grid) and the live price simulator. */
@Component({
  selector: 'app-multi-branch-price-lists',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    MultiBranchPriceListEditorComponent,
    MultiBranchProductSelectComponent,
    NzAlertModule,
    NzButtonModule,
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
  providers: [GeoPriceListsStore],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_PRICE_LISTS' | translate"
      [subtitle]="'BRANCH.UI.price_lists_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-price-list"
        (click)="openNew()"
      >
        {{ 'BRANCH.UI.new_price_list' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.items()"
        [nzShowPagination]="false"
        nzSize="small"
        data-test="price-lists-table"
      >
        <thead>
          <tr>
            <th>{{ 'BRANCH.UI.c_code' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_name' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_currency' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_markup' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_surcharge' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_priority' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_validity' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_overrides' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (list of table.data; track list.id) {
            <tr [attr.data-test]="'price-list-row-' + list.code">
              <td>
                <strong>{{ list.code }}</strong>
              </td>
              <td>{{ list.name }}</td>
              <td>{{ list.currency_code }}</td>
              <td>{{ list.regional_markup_or_discount_pct | number: '1.2-2' }} %</td>
              <td>{{ 'BRANCH.V.SURCHARGE.' + list.transport_zone_surcharge_type | translate }}</td>
              <td>{{ list.priority }}</td>
              <td>{{ list.valid_from ?? '…' }} → {{ list.valid_to ?? '…' }}</td>
              <td>{{ list.overrides_count ?? 0 }}</td>
              <td>
                <nz-tag [nzColor]="list.is_active ? 'green' : 'default'">{{
                  (list.is_active ? 'BRANCH.UI.active' : 'BRANCH.UI.inactive') | translate
                }}</nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'edit-' + list.code"
                  (click)="openEdit(list)"
                >
                  {{ 'BRANCH.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'BRANCH.UI.confirm_delete_price_list' | translate"
                  (nzOnConfirm)="remove(list)"
                  [attr.data-test]="'delete-' + list.code"
                >
                  {{ 'BRANCH.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="10" data-test="empty">{{ 'BRANCH.UI.no_price_lists' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <section class="simulator" data-test="simulator">
      <h3>{{ 'BRANCH.UI.simulator' | translate }}</h3>
      <p class="hint">{{ 'BRANCH.UI.simulator_hint' | translate }}</p>
      <div class="grid">
        <label class="field">
          <span>{{ 'BRANCH.UI.c_product' | translate }}</span>
          <app-mb-product-select
            [value]="simProduct()"
            (valueChange)="simProduct.set($event)"
            testId="sim-product"
          />
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_quantity' | translate }}</span>
          <nz-input-number
            [(ngModel)]="simQuantity"
            [nzMin]="0.001"
            data-test="sim-quantity"
          ></nz-input-number>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_branch' | translate }}</span>
          <nz-select nzAllowClear [(ngModel)]="simBranch" data-test="sim-branch">
            @for (branch of store.branches(); track branch.id) {
              <nz-option
                [nzValue]="branch.id"
                [nzLabel]="branch.branch_code + ' · ' + branch.name"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_country' | translate }}</span>
          <input nz-input maxlength="2" [(ngModel)]="simCountry" data-test="sim-country" />
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_canton' | translate }}</span>
          <input nz-input maxlength="2" [(ngModel)]="simCanton" data-test="sim-canton" />
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_region' | translate }}</span>
          <input nz-input [(ngModel)]="simRegion" data-test="sim-region" />
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_province' | translate }}</span>
          <input nz-input maxlength="2" [(ngModel)]="simProvince" data-test="sim-province" />
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_currency' | translate }}</span>
          <nz-select nzAllowClear [(ngModel)]="simCurrency" data-test="sim-currency">
            @for (currency of currencies; track currency) {
              <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_weight_kg' | translate }}</span>
          <nz-input-number
            [(ngModel)]="simWeight"
            [nzMin]="0"
            data-test="sim-weight"
          ></nz-input-number>
        </label>
      </div>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="simulate"
        [disabled]="!simProduct()"
        (click)="simulate()"
      >
        {{ 'BRANCH.UI.simulate' | translate }}
      </button>

      @if (store.simulationError(); as problem) {
        <nz-alert
          class="feedback"
          data-test="simulation-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="problem.detail ?? ('BRANCH.UI.load_error' | translate)"
        ></nz-alert>
      }
      @if (store.simulation(); as price) {
        <dl class="result" data-test="simulation-result">
          <dt>{{ 'BRANCH.UI.r_price_list' | translate }}</dt>
          <dd>{{ price.price_list_code }}</dd>
          <dt>{{ 'BRANCH.UI.r_source' | translate }}</dt>
          <dd>{{ 'BRANCH.V.PRICE_SOURCE.' + price.source | translate }}</dd>
          <dt>{{ 'BRANCH.UI.r_base_price' | translate }}</dt>
          <dd>{{ price.base_unit_price | number: '1.2-4' }} {{ price.currency }}</dd>
          <dt>{{ 'BRANCH.UI.c_markup' | translate }}</dt>
          <dd>{{ price.markup_pct | number: '1.2-2' }} %</dd>
          <dt>{{ 'BRANCH.UI.r_unit_price' | translate }}</dt>
          <dd data-test="result-unit-price">
            {{ price.unit_price | number: '1.2-4' }} {{ price.currency }}
          </dd>
          <dt>{{ 'BRANCH.UI.c_surcharge' | translate }}</dt>
          <dd>{{ price.transport_surcharge | number: '1.2-2' }} {{ price.currency }}</dd>
          <dt>{{ 'BRANCH.UI.r_line_total' | translate }}</dt>
          <dd data-test="result-line-total">
            <strong>{{ price.line_total | number: '1.2-2' }} {{ price.currency }}</strong>
          </dd>
        </dl>
      }
    </section>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="780"
      [nzTitle]="(editing() ? 'BRANCH.UI.edit_price_list' : 'BRANCH.UI.new_price_list') | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-multi-branch-price-list-editor
          [priceList]="editing()"
          [branches]="store.branches()"
          [saving]="saving()"
          [serverError]="serverError()"
          (saved)="save($event)"
          (cancelled)="drawerOpen.set(false)"
        />
      </ng-container>
    </nz-drawer>
  `,
})
export class MultiBranchPriceListsComponent implements OnInit {
  protected readonly store = inject(GeoPriceListsStore);
  private readonly active = inject(ActiveBranchStore);

  protected readonly currencies = BRANCH_CURRENCIES;
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<GeoPriceList | null>(null);
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly simProduct = signal<string | null>(null);
  protected simQuantity = 1;
  protected simBranch: string | null = null;
  protected simCountry = '';
  protected simCanton = '';
  protected simRegion = '';
  protected simProvince = '';
  protected simCurrency: BranchCurrency | null = null;
  protected simWeight: number | null = null;

  constructor() {
    effect(() => {
      this.active.revision();
      untracked(() => void this.store.load());
    });
  }

  ngOnInit(): void {
    void this.store.loadBranches();
  }

  protected openNew(): void {
    this.editing.set(null);
    this.serverError.set(null);
    this.drawerOpen.set(true);
  }

  protected async openEdit(list: GeoPriceList): Promise<void> {
    // The list endpoint carries no overrides: the full list is read before the editor opens.
    const outcome = await this.store.get(list.id);
    this.editing.set(outcome.value ?? list);
    this.serverError.set(null);
    this.drawerOpen.set(true);
  }

  protected async save(payload: GeoPriceListPayload): Promise<void> {
    this.saving.set(true);
    this.serverError.set(null);
    const outcome = await this.store.save(payload, this.editing()?.id);
    this.saving.set(false);

    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set({ type: 'success', key: 'BRANCH.UI.saved', text: null });
    } else {
      this.serverError.set(outcome.problem?.detail ?? null);
    }
  }

  protected async remove(list: GeoPriceList): Promise<void> {
    const outcome = await this.store.remove(list.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'BRANCH.UI.deleted', text: null }
        : { type: 'error', key: 'BRANCH.UI.delete_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected simulate(): Promise<void> {
    const product = this.simProduct();
    if (!product) {
      return Promise.resolve();
    }
    return this.store.simulate({
      product_id: product,
      quantity: this.simQuantity,
      date: isoDate(new Date()),
      country: this.simCountry.trim() || null,
      canton: this.simCanton.trim() || null,
      region: this.simRegion.trim() || null,
      province: this.simProvince.trim() || null,
      branch_id: this.simBranch,
      currency: this.simCurrency,
      weight_kg: this.simWeight,
    });
  }
}
