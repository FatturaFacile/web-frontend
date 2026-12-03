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
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { EamCatalogService, EamEnumPipe } from './eam-catalog.service';
import { EamLookupSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import {
  EAM_ASSET_STATUSES,
  EAM_CRITICALITIES,
  EAM_JURISDICTIONS,
  EAM_TAX_CREDIT_PROGRAMS,
  EamAsset,
  EamAssetNode,
  EamAssetPayload,
  EamAssetStatus,
  EamCriticality,
  EamHierarchyLevel,
  EamJurisdiction,
  EamTaxCreditProgram,
} from './eam.models';
import { EamAssetsStore } from './eam.stores';
import {
  allowedChildLevels,
  blankToNull,
  descendantIds,
  findNode,
  flattenTree,
  isoDateOrNull,
  parseDay,
} from './eam.util';

/** Create / edit modal of an asset: identity, position in the hierarchy, technical data, criticality, tax credit programme and sworn appraisal. */
@Component({
  selector: 'app-eam-asset-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamEnumPipe,
    EamLookupSelectComponent,
    EamTPipe,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    ReactiveFormsModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="860px"
      [nzVisible]="visible()"
      [nzTitle]="(asset() ? 'EAM.UI.edit_asset' : 'EAM.UI.new_asset') | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="asset-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="asset-form">
          <label class="field">
            <span>{{ 'EAM.UI.col_code' | eamT }}</span>
            <input nz-input formControlName="asset_code" data-test="asset-code" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_name' | eamT }}</span>
            <input nz-input formControlName="name" data-test="asset-name" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.qr_tag' | eamT }}</span>
            <input
              nz-input
              formControlName="asset_tag_qr"
              [placeholder]="'EAM.UI.qr_tag_placeholder' | eamT"
            />
          </label>

          <label class="field">
            <span>{{ 'EAM.UI.parent_asset' | eamT }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              formControlName="parent_asset_id"
              data-test="asset-parent"
            >
              @for (node of parentOptions(); track node.id) {
                <nz-option
                  [nzValue]="node.id"
                  [nzLabel]="node.asset_code + ' — ' + node.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_level' | eamT }}</span>
            <nz-select formControlName="hierarchy_level" data-test="asset-level">
              @for (level of levels(); track level) {
                <nz-option
                  [nzValue]="level"
                  [nzLabel]="level | eamEnum: 'hierarchyLevel'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span>{{ 'EAM.UI.work_center' | eamT }}</span>
            <app-eam-lookup-select
              source="workCenters"
              testId="asset-work-center"
              [value]="form.controls.work_center_id.value"
              (valueChange)="form.controls.work_center_id.setValue($event)"
            />
          </div>

          <label class="field">
            <span>{{ 'EAM.UI.manufacturer' | eamT }}</span>
            <input nz-input formControlName="manufacturer" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.model' | eamT }}</span>
            <input nz-input formControlName="model" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.serial_number' | eamT }}</span>
            <input nz-input formControlName="serial_number" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.commissioning_date' | eamT }}</span>
            <nz-date-picker formControlName="commissioning_date" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.fixed_asset_id' | eamT }}</span>
            <input nz-input formControlName="fixed_asset_id" />
          </label>
          <div class="field">
            <span>{{ 'EAM.UI.responsible_user' | eamT }}</span>
            <app-eam-lookup-select
              source="users"
              testId="asset-responsible"
              [value]="form.controls.responsible_user_id.value"
              (valueChange)="form.controls.responsible_user_id.setValue($event)"
            />
          </div>

          <label class="field">
            <span>{{ 'EAM.UI.col_status' | eamT }}</span>
            <nz-select formControlName="status" data-test="asset-status">
              @for (value of statuses; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'assetStatus'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_criticality' | eamT }}</span>
            <nz-select formControlName="criticality_class" data-test="asset-criticality">
              @for (value of criticalities; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'criticalityClass'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.jurisdiction' | eamT }}</span>
            <nz-select nzAllowClear formControlName="jurisdiction" data-test="asset-jurisdiction">
              @for (value of jurisdictions; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'jurisdiction'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.equipment_class' | eamT }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              formControlName="equipment_class"
              data-test="asset-equipment-class"
            >
              @for (code of equipmentClasses(); track code.code) {
                <nz-option
                  [nzValue]="code.code"
                  [nzLabel]="code.code + ' — ' + code.label"
                ></nz-option>
              }
            </nz-select>
          </label>

          <label class="field">
            <span>{{ 'EAM.UI.replacement_value' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              formControlName="replacement_value"
              [nzMin]="0"
              [nzStep]="1000"
              data-test="asset-replacement-value"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.tax_credit_program' | eamT }}</span>
            <nz-select formControlName="tax_credit_program" data-test="asset-tax-credit">
              @for (value of taxPrograms; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'taxCreditProgram'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.sworn_appraisal_reference' | eamT }}</span>
            <input
              nz-input
              formControlName="sworn_appraisal_reference"
              data-test="asset-appraisal-ref"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.sworn_appraisal_date' | eamT }}</span>
            <nz-date-picker formControlName="sworn_appraisal_date" />
          </label>
        </form>
        @if (appraisalMissing()) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            data-test="appraisal-warning"
            [nzMessage]="'EAM.UI.appraisal_required_hint' | eamT"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'EAM.UI.cancel' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="asset-save"
        [disabled]="form.invalid"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamAssetFormComponent {
  private readonly store = inject(EamAssetsStore);
  private readonly catalog = inject(EamCatalogService);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  /** The asset to edit; `null` creates one. */
  readonly asset = input<EamAsset | null>(null);
  /** Parent preselected when a child is added from the detail panel. */
  readonly parentId = input<string | null>(null);
  readonly saved = output<EamAsset>();

  protected readonly statuses = EAM_ASSET_STATUSES;
  protected readonly criticalities = EAM_CRITICALITIES;
  protected readonly jurisdictions = EAM_JURISDICTIONS;
  protected readonly taxPrograms = EAM_TAX_CREDIT_PROGRAMS;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    parent_asset_id: new FormControl<string | null>(null),
    hierarchy_level: new FormControl<EamHierarchyLevel>('machine', { nonNullable: true }),
    work_center_id: new FormControl<string | null>(null),
    fixed_asset_id: new FormControl<string | null>(null),
    asset_code: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    asset_tag_qr: new FormControl<string | null>(null),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    manufacturer: new FormControl<string | null>(null),
    model: new FormControl<string | null>(null),
    serial_number: new FormControl<string | null>(null),
    commissioning_date: new FormControl<Date | null>(null),
    status: new FormControl<EamAssetStatus>('operational', { nonNullable: true }),
    criticality_class: new FormControl<EamCriticality>('C_Standard', { nonNullable: true }),
    jurisdiction: new FormControl<EamJurisdiction | null>(null),
    equipment_class: new FormControl<string | null>(null),
    replacement_value: new FormControl<number | null>(null),
    tax_credit_program: new FormControl<EamTaxCreditProgram>('none', { nonNullable: true }),
    sworn_appraisal_reference: new FormControl<string | null>(null),
    sworn_appraisal_date: new FormControl<Date | null>(null),
    responsible_user_id: new FormControl<string | null>(null),
  });

  /** Bumped when the parent changes, so the allowed levels follow it. */
  private readonly parentRevision = signal(0);

  /** Every asset except the edited one and its descendants (an asset must not be moved below itself). */
  protected readonly parentOptions = computed<EamAssetNode[]>(() => {
    const tree = this.store.tree();
    const forbidden = this.asset()
      ? descendantIds(tree, this.asset()?.id ?? '')
      : new Set<string>();
    return flattenTree(tree).filter((node) => !forbidden.has(node.id));
  });

  protected readonly levels = computed<EamHierarchyLevel[]>(() => {
    this.parentRevision();
    const parentId = this.form.controls.parent_asset_id.value;
    const parent = parentId === null ? null : findNode(this.store.tree(), parentId);
    return allowedChildLevels(parent?.hierarchy_level ?? null);
  });

  protected readonly equipmentClasses = computed(() =>
    this.catalog.failureCodes().filter((code) => code.level === 'equipment_class'),
  );

  /** Industria 4.0 / Transizione 5.0 assets need a sworn appraisal for the tax credit: the API flags the gap, the form warns early. */
  protected readonly appraisalMissing = computed(() => {
    this.parentRevision();
    const program = this.form.controls.tax_credit_program.value;
    return (
      program !== 'none' && blankToNull(this.form.controls.sworn_appraisal_reference.value) === null
    );
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => this.reset());
      }
    });
    this.form.controls.parent_asset_id.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.onParentChange());
    this.form.controls.tax_credit_program.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.parentRevision.update((value) => value + 1));
    this.form.controls.sworn_appraisal_reference.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.parentRevision.update((value) => value + 1));
  }

  protected onParentChange(): void {
    this.parentRevision.update((value) => value + 1);
    const allowed = this.levels();
    if (!allowed.includes(this.form.controls.hierarchy_level.value)) {
      this.form.controls.hierarchy_level.setValue(allowed[0] ?? 'machine');
    }
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const payload: EamAssetPayload = {
      parent_asset_id: value.parent_asset_id,
      hierarchy_level: value.hierarchy_level,
      work_center_id: value.work_center_id,
      fixed_asset_id: blankToNull(value.fixed_asset_id),
      asset_code: value.asset_code.trim(),
      asset_tag_qr: blankToNull(value.asset_tag_qr),
      name: value.name.trim(),
      manufacturer: blankToNull(value.manufacturer),
      model: blankToNull(value.model),
      serial_number: blankToNull(value.serial_number),
      commissioning_date: isoDateOrNull(value.commissioning_date),
      status: value.status,
      criticality_class: value.criticality_class,
      jurisdiction: value.jurisdiction,
      equipment_class: value.equipment_class,
      replacement_value: value.replacement_value,
      tax_credit_program: value.tax_credit_program,
      sworn_appraisal_reference: blankToNull(value.sworn_appraisal_reference),
      sworn_appraisal_date: isoDateOrNull(value.sworn_appraisal_date),
      responsible_user_id: value.responsible_user_id,
    };

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.save(payload, this.asset()?.id ?? null);
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }

  private reset(): void {
    const asset = this.asset();
    this.error.set(null);
    this.form.reset({
      parent_asset_id: asset ? asset.parent_asset_id : this.parentId(),
      hierarchy_level: asset?.hierarchy_level ?? 'machine',
      work_center_id: asset?.work_center_id ?? null,
      fixed_asset_id: asset?.fixed_asset_id ?? null,
      asset_code: asset?.asset_code ?? '',
      asset_tag_qr: asset?.asset_tag_qr ?? null,
      name: asset?.name ?? '',
      manufacturer: asset?.manufacturer ?? null,
      model: asset?.model ?? null,
      serial_number: asset?.serial_number ?? null,
      commissioning_date: asset?.commissioning_date ? parseDay(asset.commissioning_date) : null,
      status: asset?.status ?? 'operational',
      criticality_class: asset?.criticality_class ?? 'C_Standard',
      jurisdiction: asset?.jurisdiction ?? null,
      equipment_class: asset?.equipment_class ?? null,
      replacement_value: asset?.replacement_value ?? null,
      tax_credit_program: asset?.tax_credit_program ?? 'none',
      sworn_appraisal_reference: asset?.sworn_appraisal_reference ?? null,
      sworn_appraisal_date: asset?.sworn_appraisal_date
        ? parseDay(asset.sworn_appraisal_date)
        : null,
      responsible_user_id: asset?.responsible_user_id ?? null,
    });
    this.parentRevision.update((value) => value + 1);
    const allowed = this.levels();
    if (!asset && !allowed.includes(this.form.controls.hierarchy_level.value)) {
      this.form.controls.hierarchy_level.setValue(allowed[0] ?? 'machine');
    }
  }
}
