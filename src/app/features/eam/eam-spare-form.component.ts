import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EamAssetSelectComponent, EamItemSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EamCriticalSpare } from './eam.models';
import { EamSparesStore } from './eam.stores';

/** Configuration of a critical spare: the asset it protects, the spare part item, the minimum stock, the reorder quantity and the lead time. */
@Component({
  selector: 'app-eam-spare-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamItemSelectComponent,
    EamTPipe,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzModalModule,
    NzSwitchModule,
    ReactiveFormsModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="620px"
      [nzVisible]="visible()"
      [nzTitle]="(spare() ? 'EAM.UI.edit_spare' : 'EAM.UI.new_spare') | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="spare-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="spare-form">
          <div class="field wide">
            <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
            <app-eam-asset-select
              testId="spare-asset"
              [allowClear]="false"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <div class="field wide">
            <span>{{ 'EAM.UI.col_item' | eamT }}</span>
            <app-eam-item-select
              testId="spare-item"
              [value]="form.controls.warehouse_item_id.value"
              (valueChange)="form.controls.warehouse_item_id.setValue($event ?? '')"
            />
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.min_stock' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              formControlName="min_stock_threshold"
              data-test="spare-min"
              [nzMin]="0"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.reorder_qty' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              formControlName="reorder_qty"
              data-test="spare-reorder"
              [nzMin]="0"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.lead_time_days' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              formControlName="lead_time_days"
              data-test="spare-lead"
              [nzMin]="0"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.critical_spare' | eamT }}</span>
            <nz-switch formControlName="is_critical_spare" />
          </label>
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
        data-test="spare-save"
        [disabled]="form.invalid"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamSpareFormComponent {
  private readonly store = inject(EamSparesStore);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly spare = input<EamCriticalSpare | null>(null);
  readonly saved = output<EamCriticalSpare>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    asset_id: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    warehouse_item_id: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    min_stock_threshold: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    reorder_qty: new FormControl<number>(0, { nonNullable: true, validators: [Validators.min(0)] }),
    lead_time_days: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.min(0)],
    }),
    is_critical_spare: new FormControl<boolean>(true, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => this.reset());
      }
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.save(
      {
        asset_id: value.asset_id,
        warehouse_item_id: value.warehouse_item_id,
        min_stock_threshold: value.min_stock_threshold ?? 0,
        reorder_qty: value.reorder_qty ?? 0,
        lead_time_days: value.lead_time_days ?? 0,
        is_critical_spare: value.is_critical_spare,
      },
      this.spare()?.id ?? null,
    );
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }

  private reset(): void {
    const spare = this.spare();
    this.error.set(null);
    this.form.reset({
      asset_id: spare?.asset_id ?? '',
      warehouse_item_id: spare?.warehouse_item_id ?? '',
      min_stock_threshold: spare?.min_stock_threshold ?? 0,
      reorder_qty: spare?.reorder_qty ?? 0,
      lead_time_days: spare?.lead_time_days ?? 0,
      is_critical_spare: spare?.is_critical_spare ?? true,
    });
  }
}
