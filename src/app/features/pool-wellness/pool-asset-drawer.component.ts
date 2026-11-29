import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { PW_ASSET_TYPES, PwAsset, PwAssetPayload, PwAssetType } from '@core';
import { TranslatePipe } from '@shared';
import { blankToNull, PwFeedback } from './pool-wellness.util';

/** What the technical room asset form holds. */
export interface PwAssetDraft {
  asset_type: PwAssetType | null;
  name: string;
  manufacturer: string;
  model: string;
  serial_number: string;
  installed_on: string;
  warranty_expires_on: string;
  maintenance_interval_months: number | null;
  next_maintenance_due: string;
  replacement_interval_months: number | null;
  replacement_due_on: string;
  notes: string;
}

export function blankAsset(): PwAssetDraft {
  return {
    asset_type: null,
    name: '',
    manufacturer: '',
    model: '',
    serial_number: '',
    installed_on: '',
    warranty_expires_on: '',
    maintenance_interval_months: null,
    next_maintenance_due: '',
    replacement_interval_months: null,
    replacement_due_on: '',
    notes: '',
  };
}

export function draftOfAsset(asset: PwAsset | null): PwAssetDraft {
  if (asset === null) {
    return blankAsset();
  }
  return {
    asset_type: asset.asset_type,
    name: asset.name,
    manufacturer: asset.manufacturer ?? '',
    model: asset.model ?? '',
    serial_number: asset.serial_number ?? '',
    installed_on: asset.installed_on ?? '',
    warranty_expires_on: asset.warranty_expires_on ?? '',
    maintenance_interval_months: asset.maintenance_interval_months,
    next_maintenance_due: asset.next_maintenance_due ?? '',
    replacement_interval_months: asset.replacement_interval_months,
    replacement_due_on: asset.replacement_due_on ?? '',
    notes: asset.notes ?? '',
  };
}

/** The write payload; null while the type or the name is missing. */
export function assetPayloadOf(draft: PwAssetDraft): PwAssetPayload | null {
  if (draft.asset_type === null || draft.name.trim() === '') {
    return null;
  }
  return {
    asset_type: draft.asset_type,
    name: draft.name.trim(),
    manufacturer: blankToNull(draft.manufacturer),
    model: blankToNull(draft.model),
    serial_number: blankToNull(draft.serial_number),
    installed_on: blankToNull(draft.installed_on),
    warranty_expires_on: blankToNull(draft.warranty_expires_on),
    maintenance_interval_months: draft.maintenance_interval_months,
    next_maintenance_due: blankToNull(draft.next_maintenance_due),
    replacement_interval_months: draft.replacement_interval_months,
    replacement_due_on: blankToNull(draft.replacement_due_on),
    notes: blankToNull(draft.notes),
  };
}

/** Create and edit drawer of a technical room asset: pumps, dosing controllers, electrolysis cells, UV lamps, sensors, filters. */
@Component({
  selector: 'app-pool-asset-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="560"
      [nzVisible]="open()"
      [nzTitle]="(asset() === null ? 'POOL.UI.asset.new' : 'POOL.UI.asset.edit') | translate"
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
        @if (showErrors() && payload() === null) {
          <nz-alert
            class="feedback"
            data-test="asset-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'POOL.UI.asset.requiredFields' | translate"
          ></nz-alert>
        }

        <div class="form-grid single">
          <label class="field" for="pw-asset-type">
            <span>{{ 'POOL.UI.field.assetType' | translate }} *</span>
            <nz-select
              nzId="pw-asset-type"
              data-test="asset-type"
              [ngModel]="draft().asset_type"
              (ngModelChange)="patch({ asset_type: $event ?? null })"
            >
              @for (type of types; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'POOL.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-asset-name">
            <span>{{ 'POOL.UI.field.name' | translate }} *</span>
            <input
              nz-input
              id="pw-asset-name"
              data-test="asset-name"
              required
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="pw-asset-manufacturer">
            <span>{{ 'POOL.UI.field.manufacturer' | translate }}</span>
            <input
              nz-input
              id="pw-asset-manufacturer"
              [ngModel]="draft().manufacturer"
              (ngModelChange)="patch({ manufacturer: $event })"
            />
          </label>
          <label class="field" for="pw-asset-model">
            <span>{{ 'POOL.UI.field.model' | translate }}</span>
            <input
              nz-input
              id="pw-asset-model"
              [ngModel]="draft().model"
              (ngModelChange)="patch({ model: $event })"
            />
          </label>
          <label class="field" for="pw-asset-serial">
            <span>{{ 'POOL.UI.field.serialNumber' | translate }}</span>
            <input
              nz-input
              id="pw-asset-serial"
              [ngModel]="draft().serial_number"
              (ngModelChange)="patch({ serial_number: $event })"
            />
          </label>
          <label class="field" for="pw-asset-installed">
            <span>{{ 'POOL.UI.field.installedOn' | translate }}</span>
            <input
              nz-input
              id="pw-asset-installed"
              type="date"
              [ngModel]="draft().installed_on"
              (ngModelChange)="patch({ installed_on: $event })"
            />
          </label>
          <label class="field" for="pw-asset-warranty">
            <span>{{ 'POOL.UI.field.warrantyExpiresOn' | translate }}</span>
            <input
              nz-input
              id="pw-asset-warranty"
              type="date"
              [ngModel]="draft().warranty_expires_on"
              (ngModelChange)="patch({ warranty_expires_on: $event })"
            />
          </label>
          <label class="field" for="pw-asset-maintenance-interval">
            <span>{{ 'POOL.UI.field.maintenanceInterval' | translate }}</span>
            <nz-input-number
              nzId="pw-asset-maintenance-interval"
              [nzMin]="1"
              [nzStep]="1"
              [ngModel]="draft().maintenance_interval_months"
              (ngModelChange)="patch({ maintenance_interval_months: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-asset-maintenance-due">
            <span>{{ 'POOL.UI.field.nextMaintenanceDue' | translate }}</span>
            <input
              nz-input
              id="pw-asset-maintenance-due"
              type="date"
              [ngModel]="draft().next_maintenance_due"
              (ngModelChange)="patch({ next_maintenance_due: $event })"
            />
          </label>
          <label class="field" for="pw-asset-replacement-interval">
            <span>{{ 'POOL.UI.field.replacementInterval' | translate }}</span>
            <nz-input-number
              nzId="pw-asset-replacement-interval"
              [nzMin]="1"
              [nzStep]="1"
              [ngModel]="draft().replacement_interval_months"
              (ngModelChange)="patch({ replacement_interval_months: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-asset-replacement-due">
            <span>{{ 'POOL.UI.field.replacementDueOn' | translate }}</span>
            <input
              nz-input
              id="pw-asset-replacement-due"
              type="date"
              [ngModel]="draft().replacement_due_on"
              (ngModelChange)="patch({ replacement_due_on: $event })"
            />
          </label>
          <label class="field" for="pw-asset-notes">
            <span>{{ 'POOL.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="pw-asset-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="asset-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'POOL.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'POOL.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolAssetDrawerComponent {
  readonly open = input(false);
  /** The asset being edited, null to create one. */
  readonly asset = input<PwAsset | null>(null);
  readonly saving = input(false);
  readonly feedback = input<PwFeedback | null>(null);
  readonly save = output<PwAssetPayload>();
  readonly closed = output<void>();

  protected readonly types = PW_ASSET_TYPES;
  protected readonly draft = signal<PwAssetDraft>(blankAsset());
  protected readonly showErrors = signal(false);
  protected readonly payload = computed(() => assetPayloadOf(this.draft()));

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

  protected patch(change: Partial<PwAssetDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected submit(): void {
    const payload = this.payload();
    if (payload === null) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(payload);
  }
}
