import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  MSP_ASSET_STATUSES,
  MSP_ASSET_TYPES,
  MSP_WARRANTY_STATES,
  MspAsset,
  MspAssetPayload,
  MspAssetStatus,
  MspAssetType,
  MspWarrantyState,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspAssetDetailDrawerComponent } from './msp-asset-detail-drawer.component';
import { MspAssetDrawerComponent } from './msp-asset-drawer.component';
import { MspAssetsStore } from './msp.stores';
import { blankToNull, feedbackOf, MspFeedback, warrantyColor, warrantyIcon } from './msp.util';

/** CMDB inventory of the customer IT assets with warranty and maintenance expiry badges. */
@Component({
  selector: 'app-msp-assets',
  imports: [
    DatePipe,
    FormsModule,
    MspAssetDetailDrawerComponent,
    MspAssetDrawerComponent,
    MspCustomerSelectComponent,
    MspNoticeComponent,
    MspTagComponent,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [MspAssetsStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_ASSETS' | translate"
      [subtitle]="'MSP.UI.asset.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <div class="toolbar">
      <label class="field" for="msp-asset-filter-customer">
        <span>{{ 'MSP.UI.column.customer' | translate }}</span>
        <app-msp-customer-select
          inputId="msp-asset-filter-customer"
          [value]="customerId()"
          (valueChange)="setCustomer($event)"
        ></app-msp-customer-select>
      </label>
      <label class="field" for="msp-asset-filter-type">
        <span>{{ 'MSP.UI.asset.type' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="msp-asset-filter-type"
          data-test="filter-type"
          [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
          [ngModel]="type()"
          (ngModelChange)="setType($event ?? null)"
        >
          @for (value of types; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'MSP.V.asset_type.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="msp-asset-filter-status">
        <span>{{ 'MSP.UI.column.status' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="msp-asset-filter-status"
          data-test="filter-status"
          [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="setStatus($event ?? null)"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'MSP.V.asset_status.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="msp-asset-filter-warranty">
        <span>{{ 'MSP.UI.asset.warranty' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="msp-asset-filter-warranty"
          data-test="filter-warranty"
          [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
          [ngModel]="warranty()"
          (ngModelChange)="setWarranty($event ?? null)"
        >
          @for (value of warranties; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'MSP.V.warranty_state.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="msp-asset-filter-search">
        <span>{{ 'MSP.UI.filter.search' | translate }}</span>
        <input
          nz-input
          id="msp-asset-filter-search"
          data-test="filter-search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <button nz-button nzType="primary" data-test="new-asset" (click)="openDrawer(null)">
        {{ 'MSP.UI.asset.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="reload($event)"
      >
        <thead>
          <tr>
            <th>{{ 'MSP.UI.asset.tag' | translate }}</th>
            <th>{{ 'MSP.UI.asset.name' | translate }}</th>
            <th>{{ 'MSP.UI.column.customer' | translate }}</th>
            <th>{{ 'MSP.UI.asset.type' | translate }}</th>
            <th>{{ 'MSP.UI.column.status' | translate }}</th>
            <th>{{ 'MSP.UI.asset.warranty' | translate }}</th>
            <th>{{ 'MSP.UI.asset.maintenance' | translate }}</th>
            <th>{{ 'MSP.UI.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (asset of table.data; track asset.id) {
            <tr data-test="asset-row">
              <td class="mono">{{ asset.asset_tag }}</td>
              <td>{{ asset.name }}</td>
              <td>{{ asset.customer_name }}</td>
              <td>{{ 'MSP.V.asset_type.' + asset.asset_type | translate }}</td>
              <td>
                <app-msp-tag
                  enumName="asset_status"
                  [value]="asset.status"
                  color="blue"
                ></app-msp-tag>
              </td>
              <td>
                <app-msp-tag
                  enumName="warranty_state"
                  [value]="asset.warranty_state"
                  [color]="warrantyColor(asset.warranty_state)"
                  [icon]="warrantyIcon(asset.warranty_state)"
                ></app-msp-tag>
                @if (asset.warranty_expires_on) {
                  <div class="hint" data-test="warranty-date">
                    {{ asset.warranty_expires_on | date: 'mediumDate' }}
                    @if (asset.days_to_warranty_expiry !== null) {
                      ({{
                        'MSP.UI.asset.daysLeft'
                          | translate: { days: asset.days_to_warranty_expiry }
                      }})
                    }
                  </div>
                }
              </td>
              <td>
                <app-msp-tag
                  enumName="warranty_state"
                  [value]="asset.maintenance_state"
                  [color]="warrantyColor(asset.maintenance_state)"
                  [icon]="warrantyIcon(asset.maintenance_state)"
                ></app-msp-tag>
              </td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  data-test="open-asset"
                  [attr.aria-label]="'MSP.UI.asset.details' | translate"
                  (click)="openDetail(asset)"
                >
                  <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                </button>
                <button
                  nz-button
                  nzSize="small"
                  data-test="edit-asset"
                  [attr.aria-label]="'MSP.UI.action.edit' | translate"
                  (click)="openDrawer(asset)"
                >
                  <i class="fa-solid fa-pen" aria-hidden="true"></i>
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  [attr.aria-label]="'MSP.UI.action.delete' | translate"
                  (click)="confirmDelete(asset)"
                >
                  <i class="fa-solid fa-trash" aria-hidden="true"></i>
                </button>
              </td>
            </tr>
          } @empty {
            @if (!store.loading()) {
              <tr>
                <td colspan="8" class="hint" data-test="assets-empty">
                  {{ 'MSP.UI.asset.empty' | translate }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-msp-asset-drawer
      [open]="drawerOpen()"
      [asset]="editing()"
      [saving]="saving()"
      [feedback]="drawerFeedback()"
      (save)="save($event)"
      (closed)="drawerOpen.set(false)"
    ></app-msp-asset-drawer>

    <app-msp-asset-detail-drawer
      [asset]="store.detail()"
      [feedback]="detailFeedback()"
      (transition)="transition($event)"
      (link)="link($event.type, $event.id, true)"
      (unlink)="link($event.type, $event.id, false)"
      (closed)="closeDetail()"
    ></app-msp-asset-detail-drawer>
  `,
})
export class MspAssetsComponent implements OnInit {
  protected readonly store = inject(MspAssetsStore);
  private readonly route = inject(ActivatedRoute);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly types = MSP_ASSET_TYPES;
  protected readonly statuses = MSP_ASSET_STATUSES;
  protected readonly warranties = MSP_WARRANTY_STATES;
  protected readonly warrantyColor = warrantyColor;
  protected readonly warrantyIcon = warrantyIcon;

  protected readonly customerId = signal<string | null>(null);
  protected readonly type = signal<MspAssetType | null>(null);
  protected readonly status = signal<MspAssetStatus | null>(null);
  protected readonly warranty = signal<MspWarrantyState | null>(null);
  protected readonly search = signal('');
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly detailFeedback = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<MspAsset | null>(null);
  protected readonly saving = signal(false);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);

  ngOnInit(): void {
    this.search.set(this.route.snapshot.queryParamMap.get('search') ?? '');
    void this.reload();
    const id = this.route.snapshot.paramMap.get('id');
    if (id !== null) {
      void this.store.open(id);
    }
  }

  protected setCustomer(customerId: string | null): void {
    this.customerId.set(customerId);
    void this.reload();
  }

  protected setType(type: MspAssetType | null): void {
    this.type.set(type);
    void this.reload();
  }

  protected setStatus(status: MspAssetStatus | null): void {
    this.status.set(status);
    void this.reload();
  }

  protected setWarranty(state: MspWarrantyState | null): void {
    this.warranty.set(state);
    void this.reload();
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load({
      customer_id: this.customerId(),
      asset_type: this.type(),
      status: this.status(),
      warranty_state: this.warranty(),
      search: blankToNull(this.search()),
      page,
    });
  }

  protected openDrawer(asset: MspAsset | null): void {
    this.editing.set(asset);
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
  }

  protected async openDetail(asset: MspAsset): Promise<void> {
    this.detailFeedback.set(null);
    await this.store.open(asset.id);
  }

  protected closeDetail(): void {
    this.store.closeDetail();
  }

  protected async save(payload: MspAssetPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.save(payload, this.editing()?.id ?? null);
    this.saving.set(false);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.asset.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.asset.saved'));
    }
  }

  protected async transition(status: MspAssetStatus): Promise<void> {
    const id = this.store.detail()?.id;
    if (id === undefined) {
      return;
    }
    const outcome = await this.store.transition(id, status);
    this.detailFeedback.set(feedbackOf(outcome, 'MSP.UI.asset.transitioned'));
  }

  protected async link(type: 'ticket' | 'contract', linkedId: string, add: boolean): Promise<void> {
    const id = this.store.detail()?.id;
    if (id === undefined) {
      return;
    }
    const outcome = add
      ? await this.store.link(id, type, linkedId)
      : await this.store.unlink(id, type, linkedId);
    this.detailFeedback.set(
      feedbackOf(outcome, add ? 'MSP.UI.asset.linked' : 'MSP.UI.asset.unlinked'),
    );
  }

  protected confirmDelete(asset: MspAsset): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.asset.deleteTitle'),
      nzContent: this.i18n.translate('MSP.UI.asset.deleteContent', { name: asset.name }),
      nzOkText: this.i18n.translate('MSP.UI.action.delete'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.remove(asset.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.asset.deleted'));
      },
    });
  }
}
