import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  CMMS_ASSET_LEVELS,
  CMMS_CRITICALITIES,
  CMMS_METER_TYPES,
  CMMS_OPERATIONAL_STATUSES,
  CmmsAsset,
  CmmsAssetLevel,
  CmmsAssetPayload,
  CmmsCriticality,
  CmmsMeterType,
  CmmsOperationalStatus,
} from '@core';
import { TranslatePipe } from '@shared';
import { CmmsAssetSelectComponent } from './cmms-selects.component';
import { CmmsAssetsStore } from './cmms.stores';
import { allowedChildLevels, flattenTree, isoDate } from './cmms.util';

function specGroup(fb: NonNullableFormBuilder, key = '', value = '') {
  return fb.group({ key: [key, Validators.required], value: [value] });
}

type SpecGroup = ReturnType<typeof specGroup>;

/** Create / edit drawer of an asset: identity, hierarchy position, technical data, meter and the key-value technical specs. */
@Component({
  selector: 'app-cmms-asset-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './cmms.scss',
  template: `
    <nz-drawer
      nzWidth="720"
      [nzVisible]="visible()"
      [nzTitle]="(asset() ? 'CMMS.UI.edit_asset' : 'CMMS.UI.new_asset') | translate"
      [nzFooter]="footerTpl"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="asset-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="asset-form">
          <label class="field">
            <span>{{ 'CMMS.UI.col_code' | translate }}</span>
            <input nz-input formControlName="code" data-test="asset-code" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_name' | translate }}</span>
            <input nz-input formControlName="name" data-test="asset-name" />
          </label>
          <div class="field">
            <span>{{ 'CMMS.UI.parent_asset' | translate }}</span>
            <app-cmms-asset-select
              testId="asset-parent"
              [value]="form.controls.parent_id.value"
              (valueChange)="onParent($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'CMMS.UI.col_level' | translate }}</span>
            <nz-select formControlName="asset_level" data-test="asset-level">
              @for (value of levels(); track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.ASSET_LEVEL.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_criticality' | translate }}</span>
            <nz-select formControlName="criticality">
              @for (value of criticalities; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.CRITICALITY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_status' | translate }}</span>
            <nz-select formControlName="operational_status">
              @for (value of statuses; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.OPERATIONAL_STATUS.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.serial_number' | translate }}</span>
            <input nz-input formControlName="serial_number" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.manufacturer' | translate }}</span>
            <input nz-input formControlName="manufacturer" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.model' | translate }}</span>
            <input nz-input formControlName="model" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.manufacture_year' | translate }}</span>
            <nz-input-number formControlName="manufacture_year" [nzMin]="1900" [nzMax]="2200" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.installation_date' | translate }}</span>
            <nz-date-picker formControlName="installation_date" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.warranty_expires_at' | translate }}</span>
            <nz-date-picker formControlName="warranty_expires_at" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.location' | translate }}</span>
            <input nz-input formControlName="location" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.department' | translate }}</span>
            <input nz-input formControlName="department" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.barcode' | translate }}</span>
            <input nz-input formControlName="barcode" data-test="asset-barcode" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.meter_type' | translate }}</span>
            <nz-select nzAllowClear formControlName="meter_type" data-test="asset-meter-type">
              @for (value of meterTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.METER_TYPE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.meter_unit' | translate }}</span>
            <input nz-input formControlName="meter_unit" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.operating_hours_per_day' | translate }}</span>
            <nz-input-number formControlName="operating_hours_per_day" [nzMin]="0" [nzMax]="24" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.description' | translate }}</span>
            <textarea nz-input rows="2" formControlName="description"></textarea>
          </label>
        </form>

        <h4 class="section-title">{{ 'CMMS.UI.specs' | translate }}</h4>
        <div data-test="specs-editor">
          @for (spec of specs.controls; track spec; let i = $index) {
            <div class="spec-row" [formGroup]="spec">
              <input nz-input formControlName="key" [attr.data-test]="'spec-key-' + i" />
              <input nz-input formControlName="value" [attr.data-test]="'spec-value-' + i" />
              <button nz-button nzSize="small" type="button" (click)="removeSpec(i)">
                {{ 'CMMS.UI.remove' | translate }}
              </button>
            </div>
          }
          <button nz-button type="button" data-test="add-spec" (click)="addSpec()">
            {{ 'CMMS.UI.add_spec' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <ng-template #footerTpl>
      <button nz-button type="button" data-test="asset-cancel" (click)="visible.set(false)">
        {{ 'CMMS.UI.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="asset-save"
        [disabled]="!valid()"
        [nzLoading]="busy()"
        (click)="save()"
      >
        {{ 'CMMS.UI.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class CmmsAssetFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(CmmsAssetsStore);

  readonly visible = model(false);
  /** Asset being edited; null creates a new one. */
  readonly asset = input<CmmsAsset | null>(null);
  /** Parent preselected for a new asset. */
  readonly defaultParentId = input<string | null>(null);
  readonly saved = output<CmmsAsset>();

  protected readonly criticalities = CMMS_CRITICALITIES;
  protected readonly statuses = CMMS_OPERATIONAL_STATUSES;
  protected readonly meterTypes = CMMS_METER_TYPES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly parentLevel = signal<CmmsAssetLevel | null>(null);
  private readonly revision = signal(0);

  protected readonly levels = computed<readonly CmmsAssetLevel[]>(() =>
    this.parentLevel() === null ? CMMS_ASSET_LEVELS : allowedChildLevels(this.parentLevel()),
  );

  protected readonly form = this.fb.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    parent_id: new FormControl<string | null>(null),
    asset_level: ['machine' as CmmsAssetLevel],
    criticality: ['medium' as CmmsCriticality],
    operational_status: ['active' as CmmsOperationalStatus],
    serial_number: [''],
    manufacturer: [''],
    model: [''],
    manufacture_year: new FormControl<number | null>(null),
    installation_date: new FormControl<Date | null>(null),
    warranty_expires_at: new FormControl<Date | null>(null),
    location: [''],
    department: [''],
    barcode: [''],
    meter_type: new FormControl<CmmsMeterType | null>(null),
    meter_unit: [''],
    operating_hours_per_day: new FormControl<number | null>(null),
    description: [''],
    specs: this.fb.array<SpecGroup>([]),
  });

  protected get specs(): FormArray<SpecGroup> {
    return this.form.controls.specs;
  }

  constructor() {
    this.form.valueChanges.subscribe(() => this.revision.update((n) => n + 1));

    effect(() => {
      if (this.visible()) {
        this.reset(this.asset(), this.defaultParentId());
      }
    });
  }

  protected valid(): boolean {
    this.revision();
    return this.form.valid;
  }

  protected onParent(parentId: string | null): void {
    this.form.controls.parent_id.setValue(parentId);
    this.updateParentLevel(parentId);
  }

  private updateParentLevel(parentId: string | null): void {
    const parent =
      parentId === null
        ? null
        : flattenTree(this.store.tree()).find((node) => node.id === parentId);
    this.parentLevel.set(parent?.asset_level ?? null);
    const allowed = this.levels();
    if (!allowed.includes(this.form.controls.asset_level.value)) {
      this.form.controls.asset_level.setValue(allowed[0] ?? 'component');
    }
  }

  protected addSpec(): void {
    this.specs.push(specGroup(this.fb));
  }

  protected removeSpec(index: number): void {
    this.specs.removeAt(index);
  }

  private reset(asset: CmmsAsset | null, parentId: string | null): void {
    this.error.set(null);
    this.updateParentLevel(asset?.parent_id ?? parentId);
    this.specs.clear();
    for (const [key, value] of Object.entries(asset?.specs ?? {})) {
      this.specs.push(specGroup(this.fb, key, String(value)));
    }
    this.form.patchValue({
      code: asset?.code ?? '',
      name: asset?.name ?? '',
      parent_id: asset?.parent_id ?? parentId,
      asset_level: asset?.asset_level ?? 'machine',
      criticality: asset?.criticality ?? 'medium',
      operational_status: asset?.operational_status ?? 'active',
      serial_number: asset?.serial_number ?? '',
      manufacturer: asset?.manufacturer ?? '',
      model: asset?.model ?? '',
      manufacture_year: asset?.manufacture_year ?? null,
      installation_date: asset?.installation_date ? new Date(asset.installation_date) : null,
      warranty_expires_at: asset?.warranty_expires_at ? new Date(asset.warranty_expires_at) : null,
      location: asset?.location ?? '',
      department: asset?.department ?? '',
      barcode: asset?.barcode ?? '',
      meter_type: asset?.meter_type ?? null,
      meter_unit: asset?.meter_unit ?? '',
      operating_hours_per_day: asset?.operating_hours_per_day ?? null,
      description: asset?.description ?? '',
    });
  }

  protected payload(): CmmsAssetPayload {
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim());
    const specs: Record<string, string> = {};
    for (const spec of value.specs) {
      if (spec.key.trim() !== '') {
        specs[spec.key.trim()] = spec.value;
      }
    }

    return {
      code: value.code.trim(),
      name: value.name.trim(),
      parent_id: value.parent_id,
      asset_level: value.asset_level,
      criticality: value.criticality,
      operational_status: value.operational_status,
      serial_number: blank(value.serial_number),
      manufacturer: blank(value.manufacturer),
      model: blank(value.model),
      manufacture_year: value.manufacture_year,
      installation_date: value.installation_date ? isoDate(value.installation_date) : null,
      warranty_expires_at: value.warranty_expires_at ? isoDate(value.warranty_expires_at) : null,
      location: blank(value.location),
      department: blank(value.department),
      barcode: blank(value.barcode),
      meter_type: value.meter_type,
      meter_unit: blank(value.meter_unit),
      operating_hours_per_day: value.operating_hours_per_day,
      description: blank(value.description),
      specs,
    };
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.save(this.payload(), this.asset()?.id ?? null);
    this.busy.set(false);

    if (!outcome.ok || outcome.value === null) {
      this.error.set(outcome.problem?.detail ?? 'CMMS.UI.save_error');
      return;
    }

    this.visible.set(false);
    this.saved.emit(outcome.value);
  }
}
