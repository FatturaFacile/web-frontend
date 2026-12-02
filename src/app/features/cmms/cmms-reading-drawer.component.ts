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
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { CMMS_READING_SOURCES, CmmsApiService, CmmsMeterReading, CmmsReadingSource } from '@core';
import { TranslatePipe } from '@shared';
import { CmmsAssetSelectComponent } from './cmms-selects.component';
import { isoDateTime, problemOf } from './cmms.util';

/**
 * Meter reading entry: a manual reading of one asset, or the IoT / MES simulator that posts to the telemetry endpoint exactly like a gateway would
 * (the counters of the asset and the trigger thresholds of its plans are evaluated by the API).
 */
@Component({
  selector: 'app-cmms-reading-drawer',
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
      nzWidth="460"
      [nzVisible]="visible()"
      [nzTitle]="'CMMS.UI.reading_title' | translate"
      [nzFooter]="footerTpl"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="reading-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        @if (done(); as reading) {
          <nz-alert
            class="feedback"
            data-test="reading-done"
            nzType="success"
            nzShowIcon
            [nzMessage]="'CMMS.UI.reading_saved' | translate: { value: reading.reading_value }"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="reading-form">
          @if (assetId() === null) {
            <div class="field wide">
              <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
              <app-cmms-asset-select
                testId="reading-asset"
                [value]="form.controls.asset_id.value"
                (valueChange)="form.controls.asset_id.setValue($event ?? '')"
              />
            </div>
          }
          <label class="field">
            <span>{{ 'CMMS.UI.reading_source' | translate }}</span>
            <nz-select formControlName="source" data-test="reading-source">
              @for (value of sources; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.READING_SOURCE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.reading_value' | translate }}</span>
            <nz-input-number
              formControlName="reading_value"
              [nzMin]="0"
              data-test="reading-value"
            />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.reading_at' | translate }}</span>
            <nz-date-picker nzShowTime formControlName="recorded_at" />
          </label>
          @if (form.controls.source.value !== 'manual') {
            <label class="field wide">
              <span>{{ 'CMMS.UI.external_ref' | translate }}</span>
              <input nz-input formControlName="external_ref" data-test="reading-ref" />
            </label>
          }
          @if (form.controls.source.value === 'manual') {
            <label class="field wide">
              <span>{{ 'CMMS.UI.notes' | translate }}</span>
              <textarea nz-input rows="2" formControlName="notes"></textarea>
            </label>
          }
        </form>
      </ng-container>
    </nz-drawer>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'CMMS.UI.close' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="reading-save"
        [disabled]="form.invalid"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'CMMS.UI.reading_submit' | translate }}
      </button>
    </ng-template>
  `,
})
export class CmmsReadingDrawerComponent {
  private readonly api = inject(CmmsApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = model(false);
  /** Asset of the reading; null shows the asset picker (plans page simulator). */
  readonly assetId = input<string | null>(null);
  readonly recorded = output<CmmsMeterReading>();

  protected readonly sources = CMMS_READING_SOURCES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<CmmsMeterReading | null>(null);

  protected readonly form = this.fb.group({
    asset_id: ['', Validators.required],
    source: ['manual' as CmmsReadingSource],
    reading_value: new FormControl<number | null>(null, Validators.required),
    recorded_at: new FormControl<Date | null>(null),
    external_ref: [''],
    notes: [''],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.error.set(null);
        this.done.set(null);
        this.form.patchValue({
          asset_id: this.assetId() ?? '',
          reading_value: null,
          notes: '',
          external_ref: '',
        });
      }
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const assetId = this.assetId() ?? value.asset_id;

    if (value.reading_value === null || assetId === '') {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      const recordedAt = isoDateTime(value.recorded_at);
      const reading =
        value.source === 'manual'
          ? (
              await firstValueFrom(
                this.api.addMeterReading(assetId, {
                  reading_value: value.reading_value,
                  recorded_at: recordedAt,
                  notes: value.notes.trim() === '' ? null : value.notes.trim(),
                }),
              )
            ).data
          : (
              await firstValueFrom(
                this.api.ingestReading({
                  asset_id: assetId,
                  reading_value: value.reading_value,
                  recorded_at: recordedAt,
                  source: value.source === 'mes' ? 'mes' : 'iot',
                  external_ref: value.external_ref.trim() === '' ? null : value.external_ref.trim(),
                }),
              )
            ).data;
      this.done.set(reading);
      this.recorded.emit(reading);
    } catch (error) {
      this.error.set(problemOf(error).detail ?? 'CMMS.UI.save_error');
    } finally {
      this.busy.set(false);
    }
  }
}
