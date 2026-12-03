import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CMMS_PRIORITIES, CmmsApiService, CmmsPriority, CmmsWorkOrder } from '@core';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe } from '@shared';
import { CmmsAssetSelectComponent } from './cmms-selects.component';
import { isoDateTime, problemOf } from './cmms.util';

/** "Segnala guasto": quick report of a breakdown; the API opens a corrective work order whose failure time starts the downtime. */
@Component({
  selector: 'app-cmms-breakdown-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './cmms.scss',
  template: `
    <nz-modal
      nzWidth="620px"
      [nzVisible]="visible()"
      [nzTitle]="'CMMS.UI.report_breakdown' | translate"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="breakdown-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="breakdown-form">
          <div class="field wide">
            <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
            <app-cmms-asset-select
              testId="breakdown-asset"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <label class="field wide">
            <span>{{ 'CMMS.UI.col_title' | translate }}</span>
            <input nz-input formControlName="title" data-test="breakdown-title" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_priority' | translate }}</span>
            <nz-select formControlName="priority" data-test="breakdown-priority">
              @for (value of priorities; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.PRIORITY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.failed_at' | translate }}</span>
            <nz-date-picker nzShowTime formControlName="failed_at" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.symptom' | translate }}</span>
            <input nz-input formControlName="symptom" data-test="breakdown-symptom" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.failure_mode' | translate }}</span>
            <input nz-input formControlName="failure_mode" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.description' | translate }}</span>
            <textarea nz-input rows="3" formControlName="description"></textarea>
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'CMMS.UI.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        nzDanger
        type="button"
        data-test="breakdown-submit"
        [disabled]="form.invalid"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'CMMS.UI.report_breakdown_submit' | translate }}
      </button>
    </ng-template>
  `,
})
export class CmmsBreakdownModalComponent {
  private readonly api = inject(CmmsApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = model(false);
  /** Asset preselected (asset detail page). */
  readonly assetId = input<string | null>(null);
  readonly reported = output<CmmsWorkOrder>();

  protected readonly priorities = CMMS_PRIORITIES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.group({
    asset_id: ['', Validators.required],
    title: ['', Validators.required],
    priority: ['high' as CmmsPriority],
    failed_at: new FormControl<Date | null>(new Date()),
    symptom: [''],
    failure_mode: [''],
    description: [''],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.error.set(null);
        this.form.reset({
          asset_id: this.assetId() ?? '',
          priority: 'high',
          failed_at: new Date(),
        });
      }
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim());

    this.busy.set(true);
    this.error.set(null);
    try {
      const order = (
        await firstValueFrom(
          this.api.reportBreakdown({
            asset_id: value.asset_id,
            title: value.title.trim(),
            priority: value.priority,
            failed_at: isoDateTime(value.failed_at),
            symptom: blank(value.symptom),
            failure_mode: blank(value.failure_mode),
            description: blank(value.description),
          }),
        )
      ).data;
      this.visible.set(false);
      this.reported.emit(order);
    } catch (error) {
      this.error.set(problemOf(error).detail ?? 'CMMS.UI.save_error');
    } finally {
      this.busy.set(false);
    }
  }
}
