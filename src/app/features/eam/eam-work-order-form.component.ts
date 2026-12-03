import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EamEnumPipe } from './eam-catalog.service';
import { EamAssetSelectComponent, EamLookupSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import {
  EAM_MAINTENANCE_TYPES,
  EAM_PRIORITIES,
  EamMaintenanceType,
  EamPriority,
  EamWorkOrder,
} from './eam.models';
import { EamWorkOrdersStore } from './eam.stores';
import { blankToNull, isoDateTimeOrNull } from './eam.util';

/** Manual creation of a work order (breakdowns are reported from the quick action; plans generate the preventive ones). */
@Component({
  selector: 'app-eam-work-order-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamEnumPipe,
    EamLookupSelectComponent,
    EamTPipe,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    ReactiveFormsModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="640px"
      [nzVisible]="visible()"
      [nzTitle]="'EAM.UI.new_work_order' | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="wo-form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="wo-form">
          <div class="field wide">
            <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
            <app-eam-asset-select
              testId="wo-form-asset"
              [allowClear]="false"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.col_type' | eamT }}</span>
            <nz-select formControlName="maintenance_type" data-test="wo-form-type">
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'maintenanceType'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_priority' | eamT }}</span>
            <nz-select formControlName="priority" data-test="wo-form-priority">
              @for (value of priorities; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'priority'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide">
            <span>{{ 'EAM.UI.failure_description' | eamT }}</span>
            <textarea nz-input rows="3" formControlName="failure_description"></textarea>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.scheduled_for' | eamT }}</span>
            <nz-date-picker nzShowTime formControlName="scheduled_for" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.requires_loto' | eamT }}</span>
            <nz-switch formControlName="requires_loto" />
          </label>
          <div class="field">
            <span>{{ 'EAM.UI.assigned_technician' | eamT }}</span>
            <app-eam-lookup-select
              source="users"
              testId="wo-form-technician"
              [value]="form.controls.assigned_technician_id.value"
              (valueChange)="form.controls.assigned_technician_id.setValue($event)"
            />
          </div>
          <div class="field">
            <span>{{ 'EAM.UI.external_vendor' | eamT }}</span>
            <app-eam-lookup-select
              source="suppliers"
              testId="wo-form-vendor"
              [value]="form.controls.external_vendor_id.value"
              (valueChange)="form.controls.external_vendor_id.setValue($event)"
            />
          </div>
        </form>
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
        data-test="wo-form-save"
        [disabled]="form.controls.asset_id.value === ''"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamWorkOrderFormComponent {
  private readonly store = inject(EamWorkOrdersStore);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly saved = output<EamWorkOrder>();

  protected readonly types = EAM_MAINTENANCE_TYPES;
  protected readonly priorities = EAM_PRIORITIES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    asset_id: new FormControl<string>('', { nonNullable: true }),
    maintenance_type: new FormControl<EamMaintenanceType>('Preventive', { nonNullable: true }),
    priority: new FormControl<EamPriority>('Medium', { nonNullable: true }),
    failure_description: new FormControl<string | null>(null),
    scheduled_for: new FormControl<Date | null>(null),
    requires_loto: new FormControl<boolean>(false, { nonNullable: true }),
    assigned_technician_id: new FormControl<string | null>(null),
    external_vendor_id: new FormControl<string | null>(null),
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => {
          this.error.set(null);
          this.form.reset();
        });
      }
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const scheduled = isoDateTimeOrNull(value.scheduled_for);
    const description = blankToNull(value.failure_description);

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.create({
      asset_id: value.asset_id,
      maintenance_type: value.maintenance_type,
      priority: value.priority,
      requires_loto: value.requires_loto,
      ...(description !== null ? { failure_description: description } : {}),
      ...(scheduled !== null ? { scheduled_for: scheduled } : {}),
      ...(value.assigned_technician_id !== null
        ? { assigned_technician_id: value.assigned_technician_id }
        : {}),
      ...(value.external_vendor_id !== null
        ? { external_vendor_id: value.external_vendor_id }
        : {}),
    });
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }
}
