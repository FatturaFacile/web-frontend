import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  MSP_ASSET_STATUSES,
  MSP_ASSET_TYPES,
  MSP_CRITICALITIES,
  MspAsset,
  MspAssetPayload,
  MspAssetStatus,
  MspAssetType,
  MspCriticality,
} from '@core';
import { TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import {
  attributeRowsOf,
  attributesOf,
  blankToNull,
  MspAttributeRow,
  MspFeedback,
} from './msp.util';

/** What the asset form holds. */
export interface MspAssetDraft {
  customer_id: string | null;
  asset_tag: string;
  name: string;
  asset_type: MspAssetType;
  status: MspAssetStatus;
  criticality: MspCriticality;
  manufacturer: string;
  model: string;
  serial_number: string;
  hostname: string;
  ip_address: string;
  location: string;
  purchased_on: string;
  warranty_expires_on: string;
  maintenance_expires_on: string;
  attributes: MspAttributeRow[];
  notes: string;
}

export function blankAsset(): MspAssetDraft {
  return {
    customer_id: null,
    asset_tag: '',
    name: '',
    asset_type: 'server',
    status: 'active',
    criticality: 'medium',
    manufacturer: '',
    model: '',
    serial_number: '',
    hostname: '',
    ip_address: '',
    location: '',
    purchased_on: '',
    warranty_expires_on: '',
    maintenance_expires_on: '',
    attributes: [],
    notes: '',
  };
}

export function draftOfAsset(asset: MspAsset | null): MspAssetDraft {
  if (asset === null) {
    return blankAsset();
  }
  return {
    customer_id: asset.customer_id,
    asset_tag: asset.asset_tag,
    name: asset.name,
    asset_type: asset.asset_type,
    status: asset.status,
    criticality: asset.criticality,
    manufacturer: asset.manufacturer ?? '',
    model: asset.model ?? '',
    serial_number: asset.serial_number ?? '',
    hostname: asset.hostname ?? '',
    ip_address: asset.ip_address ?? '',
    location: asset.location ?? '',
    purchased_on: asset.purchased_on ?? '',
    warranty_expires_on: asset.warranty_expires_on ?? '',
    maintenance_expires_on: asset.maintenance_expires_on ?? '',
    attributes: attributeRowsOf(asset.custom_attributes),
    notes: asset.notes ?? '',
  };
}

/** Translation keys of the fields the draft still lacks. */
export function assetErrors(draft: MspAssetDraft): string[] {
  const missing: string[] = [];
  if (draft.customer_id === null) {
    missing.push('MSP.UI.asset.customer');
  }
  if (draft.name.trim() === '') {
    missing.push('MSP.UI.asset.name');
  }
  return missing;
}

export function assetPayloadOf(draft: MspAssetDraft): MspAssetPayload {
  return {
    customer_id: draft.customer_id ?? '',
    asset_tag: blankToNull(draft.asset_tag),
    name: draft.name.trim(),
    asset_type: draft.asset_type,
    status: draft.status,
    criticality: draft.criticality,
    manufacturer: blankToNull(draft.manufacturer),
    model: blankToNull(draft.model),
    serial_number: blankToNull(draft.serial_number),
    hostname: blankToNull(draft.hostname),
    ip_address: blankToNull(draft.ip_address),
    location: blankToNull(draft.location),
    purchased_on: blankToNull(draft.purchased_on),
    warranty_expires_on: blankToNull(draft.warranty_expires_on),
    maintenance_expires_on: blankToNull(draft.maintenance_expires_on),
    custom_attributes: attributesOf(draft.attributes),
    notes: blankToNull(draft.notes),
  };
}

/** Create and edit drawer of a configuration item (CMDB asset) of a customer, with its custom key / value attributes. */
@Component({
  selector: 'app-msp-asset-drawer',
  imports: [
    FormsModule,
    MspCustomerSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="open()"
      [nzTitle]="(asset() === null ? 'MSP.UI.asset.new' : 'MSP.UI.asset.edit') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="asset-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        @if (showErrors() && errors().length > 0) {
          <nz-alert
            class="feedback"
            data-test="asset-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'MSP.UI.contract.requiredFields' | translate"
          ></nz-alert>
          <ul class="error">
            @for (key of errors(); track key) {
              <li>{{ key | translate }}</li>
            }
          </ul>
        }

        <div class="form-grid">
          <label class="field" for="msp-asset-customer">
            <span>{{ 'MSP.UI.asset.customer' | translate }} *</span>
            <app-msp-customer-select
              inputId="msp-asset-customer"
              [disabled]="asset() !== null"
              [value]="draft().customer_id"
              (valueChange)="patch({ customer_id: $event })"
            ></app-msp-customer-select>
          </label>
          <label class="field" for="msp-asset-name">
            <span>{{ 'MSP.UI.asset.name' | translate }} *</span>
            <input
              nz-input
              id="msp-asset-name"
              data-test="asset-name"
              maxlength="200"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="msp-asset-tag">
            <span>{{ 'MSP.UI.asset.tag' | translate }}</span>
            <input
              nz-input
              id="msp-asset-tag"
              maxlength="60"
              [placeholder]="'MSP.UI.asset.tagAuto' | translate"
              [ngModel]="draft().asset_tag"
              (ngModelChange)="patch({ asset_tag: $event })"
            />
          </label>
          <label class="field" for="msp-asset-type">
            <span>{{ 'MSP.UI.asset.type' | translate }}</span>
            <nz-select
              nzId="msp-asset-type"
              data-test="asset-type"
              [ngModel]="draft().asset_type"
              (ngModelChange)="patch({ asset_type: $event })"
            >
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'MSP.V.asset_type.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-asset-status">
            <span>{{ 'MSP.UI.column.status' | translate }}</span>
            <nz-select
              nzId="msp-asset-status"
              [ngModel]="draft().status"
              (ngModelChange)="patch({ status: $event })"
            >
              @for (status of statuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'MSP.V.asset_status.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-asset-criticality">
            <span>{{ 'MSP.UI.asset.criticality' | translate }}</span>
            <nz-select
              nzId="msp-asset-criticality"
              [ngModel]="draft().criticality"
              (ngModelChange)="patch({ criticality: $event })"
            >
              @for (level of criticalities; track level) {
                <nz-option
                  [nzValue]="level"
                  [nzLabel]="'MSP.V.criticality.' + level | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-asset-manufacturer">
            <span>{{ 'MSP.UI.asset.manufacturer' | translate }}</span>
            <input
              nz-input
              id="msp-asset-manufacturer"
              [ngModel]="draft().manufacturer"
              (ngModelChange)="patch({ manufacturer: $event })"
            />
          </label>
          <label class="field" for="msp-asset-model">
            <span>{{ 'MSP.UI.asset.model' | translate }}</span>
            <input
              nz-input
              id="msp-asset-model"
              [ngModel]="draft().model"
              (ngModelChange)="patch({ model: $event })"
            />
          </label>
          <label class="field" for="msp-asset-serial">
            <span>{{ 'MSP.UI.asset.serial' | translate }}</span>
            <input
              nz-input
              id="msp-asset-serial"
              [ngModel]="draft().serial_number"
              (ngModelChange)="patch({ serial_number: $event })"
            />
          </label>
          <label class="field" for="msp-asset-hostname">
            <span>{{ 'MSP.UI.asset.hostname' | translate }}</span>
            <input
              nz-input
              id="msp-asset-hostname"
              [ngModel]="draft().hostname"
              (ngModelChange)="patch({ hostname: $event })"
            />
          </label>
          <label class="field" for="msp-asset-ip">
            <span>{{ 'MSP.UI.asset.ip' | translate }}</span>
            <input
              nz-input
              id="msp-asset-ip"
              [ngModel]="draft().ip_address"
              (ngModelChange)="patch({ ip_address: $event })"
            />
          </label>
          <label class="field" for="msp-asset-location">
            <span>{{ 'MSP.UI.asset.location' | translate }}</span>
            <input
              nz-input
              id="msp-asset-location"
              [ngModel]="draft().location"
              (ngModelChange)="patch({ location: $event })"
            />
          </label>
          <label class="field" for="msp-asset-purchased">
            <span>{{ 'MSP.UI.asset.purchasedOn' | translate }}</span>
            <input
              nz-input
              id="msp-asset-purchased"
              type="date"
              [ngModel]="draft().purchased_on"
              (ngModelChange)="patch({ purchased_on: $event })"
            />
          </label>
          <label class="field" for="msp-asset-warranty">
            <span>{{ 'MSP.UI.asset.warrantyExpires' | translate }}</span>
            <input
              nz-input
              id="msp-asset-warranty"
              type="date"
              data-test="asset-warranty"
              [ngModel]="draft().warranty_expires_on"
              (ngModelChange)="patch({ warranty_expires_on: $event })"
            />
          </label>
          <label class="field" for="msp-asset-maintenance">
            <span>{{ 'MSP.UI.asset.maintenanceExpires' | translate }}</span>
            <input
              nz-input
              id="msp-asset-maintenance"
              type="date"
              [ngModel]="draft().maintenance_expires_on"
              (ngModelChange)="patch({ maintenance_expires_on: $event })"
            />
          </label>
          <label class="field wide" for="msp-asset-notes">
            <span>{{ 'MSP.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="msp-asset-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.asset.attributes' | translate }}</h4>
        @for (row of draft().attributes; track $index; let index = $index) {
          <div class="attr-row" data-test="attribute-row">
            <input
              nz-input
              [attr.aria-label]="'MSP.UI.asset.attributeKey' | translate"
              [placeholder]="'MSP.UI.asset.attributeKey' | translate"
              [ngModel]="row.key"
              (ngModelChange)="patchRow(index, { key: $event })"
            />
            <input
              nz-input
              [attr.aria-label]="'MSP.UI.asset.attributeValue' | translate"
              [placeholder]="'MSP.UI.asset.attributeValue' | translate"
              [ngModel]="row.value"
              (ngModelChange)="patchRow(index, { value: $event })"
            />
            <button
              nz-button
              [attr.aria-label]="'MSP.UI.action.remove' | translate"
              (click)="removeRow(index)"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
        }
        <button nz-button data-test="add-attribute" (click)="addRow()">
          {{ 'MSP.UI.asset.addAttribute' | translate }}
        </button>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="asset-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'MSP.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'MSP.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class MspAssetDrawerComponent {
  readonly open = input(false);
  readonly asset = input<MspAsset | null>(null);
  readonly saving = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly save = output<MspAssetPayload>();
  readonly closed = output<void>();

  protected readonly types = MSP_ASSET_TYPES;
  protected readonly statuses = MSP_ASSET_STATUSES;
  protected readonly criticalities = MSP_CRITICALITIES;
  protected readonly draft = signal<MspAssetDraft>(blankAsset());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => assetErrors(this.draft()));

  constructor() {
    effect(() => {
      const asset = this.asset();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfAsset(asset));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<MspAssetDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected addRow(): void {
    this.draft.update((draft) => ({
      ...draft,
      attributes: [...draft.attributes, { key: '', value: '' }],
    }));
  }

  protected removeRow(index: number): void {
    this.draft.update((draft) => ({
      ...draft,
      attributes: draft.attributes.filter((_, position) => position !== index),
    }));
  }

  protected patchRow(index: number, change: Partial<MspAttributeRow>): void {
    this.draft.update((draft) => ({
      ...draft,
      attributes: draft.attributes.map((row, position) =>
        position === index ? { ...row, ...change } : row,
      ),
    }));
  }

  protected submit(): void {
    if (this.errors().length > 0) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(assetPayloadOf(this.draft()));
  }
}
