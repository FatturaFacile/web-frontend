import { Component, computed, inject, input, model, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { EamApiService } from './eam-api.service';
import { EamCatalogService } from './eam-catalog.service';
import { EamTPipe } from './eam-translation.service';
import { EamAsset, EamItemLookup, EamLookup } from './eam.models';

export type EamLookupSource = 'workCenters' | 'warehouses' | 'users' | 'suppliers';

const SELECT_STYLE = '.eam-select { width: 100%; min-width: 200px; }';

/** Picker over the small lookup lists of the API (work centres, warehouses, users) and the server-searched suppliers. */
@Component({
  selector: 'app-eam-lookup-select',
  imports: [FormsModule, NzSelectModule, EamTPipe],
  template: `
    <nz-select
      nzShowSearch
      nzAllowClear
      class="eam-select"
      [nzServerSearch]="source() === 'suppliers'"
      [attr.data-test]="testId()"
      [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (option of options(); track option.id) {
        <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
      }
    </nz-select>
  `,
  styles: [SELECT_STYLE],
})
export class EamLookupSelectComponent implements OnInit {
  private readonly api = inject(EamApiService);

  readonly source = input.required<EamLookupSource>();
  readonly value = model<string | null>(null);
  readonly testId = input<string>('eam-lookup');
  protected readonly options = signal<EamLookup[]>([]);

  ngOnInit(): void {
    void this.search('');
  }

  protected async search(term: string): Promise<void> {
    if (this.source() !== 'suppliers' && term !== '') {
      return;
    }
    try {
      const source = this.source();
      const response =
        source === 'workCenters'
          ? this.api.lookupWorkCenters()
          : source === 'warehouses'
            ? this.api.lookupWarehouses()
            : source === 'users'
              ? this.api.lookupUsers()
              : this.api.lookupSuppliers(term);
      const list = (await firstValueFrom(response)).data;
      this.options.set(Array.isArray(list) ? list : []);
    } catch {
      this.options.set([]);
    }
  }
}

/** Asset picker with server side search; `picked` also hands out the whole asset (QR tag, status, ...). */
@Component({
  selector: 'app-eam-asset-select',
  imports: [FormsModule, NzSelectModule, EamTPipe],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      [nzAllowClear]="allowClear()"
      class="eam-select"
      [attr.data-test]="testId()"
      [nzPlaceHolder]="'EAM.UI.select_asset' | eamT"
      [ngModel]="value()"
      (ngModelChange)="choose($event)"
      (nzOnSearch)="search($event)"
    >
      @for (asset of assets(); track asset.id) {
        <nz-option
          [nzValue]="asset.id"
          [nzLabel]="asset.asset_code + ' — ' + asset.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [SELECT_STYLE],
})
export class EamAssetSelectComponent implements OnInit {
  private readonly api = inject(EamApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('eam-asset');
  readonly allowClear = input(true);
  readonly picked = output<EamAsset | null>();
  protected readonly assets = signal<EamAsset[]>([]);

  ngOnInit(): void {
    void this.search('');
  }

  /** Makes sure an asset chosen elsewhere (a QR scan) is among the options. */
  include(asset: EamAsset): void {
    if (!this.assets().some((entry) => entry.id === asset.id)) {
      this.assets.update((list) => [asset, ...list]);
    }
  }

  protected choose(id: string | null): void {
    this.value.set(id ?? null);
    this.picked.emit(this.assets().find((asset) => asset.id === id) ?? null);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listAssets({ q: term, per_page: 20 }));
      this.assets.set(Array.isArray(page.data) ? page.data : []);
    } catch {
      this.assets.set([]);
    }
  }
}

/** Spare part (warehouse item) picker with server side search; `picked` hands out the whole item (SKU, unit cost). */
@Component({
  selector: 'app-eam-item-select',
  imports: [FormsModule, NzSelectModule, EamTPipe],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="eam-select"
      [attr.data-test]="testId()"
      [nzPlaceHolder]="'EAM.UI.select_item' | eamT"
      [ngModel]="value()"
      (ngModelChange)="choose($event)"
      (nzOnSearch)="search($event)"
    >
      @for (item of items(); track item.id) {
        <nz-option [nzValue]="item.id" [nzLabel]="item.sku + ' — ' + item.name"></nz-option>
      }
    </nz-select>
  `,
  styles: [SELECT_STYLE],
})
export class EamItemSelectComponent implements OnInit {
  private readonly api = inject(EamApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('eam-item');
  readonly picked = output<EamItemLookup | null>();
  protected readonly items = signal<EamItemLookup[]>([]);

  ngOnInit(): void {
    void this.search('');
  }

  protected choose(id: string | null): void {
    this.value.set(id ?? null);
    this.picked.emit(this.items().find((item) => item.id === id) ?? null);
  }

  protected async search(term: string): Promise<void> {
    try {
      const list = (await firstValueFrom(this.api.lookupItems(term))).data;
      this.items.set(Array.isArray(list) ? list : []);
    } catch {
      this.items.set([]);
    }
  }
}

/**
 * ISO 14224 failure classification. The failure mode is the value that work orders submit (`value`); with `details` the optional
 * mechanism (family, then mechanism) and cause selects are shown too (`mechanism` and `cause`): the screens put their labels in
 * front of the root cause text.
 */
@Component({
  selector: 'app-eam-failure-code-select',
  imports: [FormsModule, NzSelectModule, EamTPipe],
  template: `
    <div class="failure-cascade" [attr.data-test]="testId()">
      <div class="field">
        <span>{{ 'EAM.UI.fc_failure_mode' | eamT }}</span>
        <nz-select
          nzShowSearch
          nzAllowClear
          class="eam-select"
          [attr.data-test]="testId() + '-mode'"
          [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
          [ngModel]="value()"
          (ngModelChange)="value.set($event ?? null)"
        >
          @for (code of modes(); track code.code) {
            <nz-option [nzValue]="code.code" [nzLabel]="code.label"></nz-option>
          }
        </nz-select>
      </div>
      @if (details()) {
        <div class="field">
          <span>{{ 'EAM.UI.fc_mechanism_family' | eamT }}</span>
          <nz-select
            nzShowSearch
            nzAllowClear
            class="eam-select"
            [attr.data-test]="testId() + '-family'"
            [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
            [ngModel]="family()"
            (ngModelChange)="chooseFamily($event ?? null)"
          >
            @for (code of families(); track code.code) {
              <nz-option [nzValue]="code.code" [nzLabel]="code.label"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <span>{{ 'EAM.UI.fc_mechanism' | eamT }}</span>
          <nz-select
            nzShowSearch
            nzAllowClear
            class="eam-select"
            [attr.data-test]="testId() + '-mechanism'"
            [nzDisabled]="family() === null"
            [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
            [ngModel]="mechanism()"
            (ngModelChange)="mechanism.set($event ?? null)"
          >
            @for (code of mechanisms(); track code.code) {
              <nz-option [nzValue]="code.code" [nzLabel]="code.label"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <span>{{ 'EAM.UI.fc_cause' | eamT }}</span>
          <nz-select
            nzShowSearch
            nzAllowClear
            class="eam-select"
            [attr.data-test]="testId() + '-cause'"
            [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
            [ngModel]="cause()"
            (ngModelChange)="cause.set($event ?? null)"
          >
            @for (code of causes(); track code.code) {
              <nz-option [nzValue]="code.code" [nzLabel]="code.label"></nz-option>
            }
          </nz-select>
        </div>
      }
    </div>
  `,
  styles: [
    SELECT_STYLE,
    '.failure-cascade { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px 16px; } .field { display: flex; flex-direction: column; gap: 4px; } .field > span { font-size: 12px; }',
  ],
})
export class EamFailureCodeSelectComponent {
  private readonly catalog = inject(EamCatalogService);

  /** The failure mode. */
  readonly value = model<string | null>(null);
  /** The mechanism below the chosen family (only with `details`). */
  readonly mechanism = model<string | null>(null);
  readonly cause = model<string | null>(null);
  /** Also ask the mechanism and the cause. */
  readonly details = input(false);
  readonly testId = input<string>('eam-failure-code');

  protected readonly family = signal<string | null>(null);

  protected readonly modes = this.catalog.failureModes;
  protected readonly families = this.catalog.mechanismFamilies;
  protected readonly causes = this.catalog.failureCauses;
  protected readonly mechanisms = computed(() => this.catalog.mechanismsOf(this.family()));

  protected chooseFamily(family: string | null): void {
    this.family.set(family);
    this.mechanism.set(null);
  }
}
