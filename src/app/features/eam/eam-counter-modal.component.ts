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
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { EamEnumPipe } from './eam-catalog.service';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_COUNTER_SOURCES, EamAsset, EamCounterPayload, EamCounterSource } from './eam.models';
import { EamAssetsStore } from './eam.stores';
import { isoDateTimeOrNull } from './eam.util';

export type EamCounterMode = 'set' | 'add';

export interface EamMetricRow {
  key: string;
  value: number | null;
}

/** Builds the payload of the counters endpoint: absolute values or deltas, plus the IoT metrics typed by hand. Blank counters are left out. */
export function counterPayload(input: {
  mode: EamCounterMode;
  hours: number | null;
  strokes: number | null;
  metrics: readonly EamMetricRow[];
  source: EamCounterSource;
  recordedAt: Date | null;
}): EamCounterPayload {
  const metrics = Object.fromEntries(
    input.metrics
      .filter((row) => row.key.trim() !== '' && row.value !== null)
      .map((row) => [row.key.trim(), row.value as number]),
  );
  const recordedAt = isoDateTimeOrNull(input.recordedAt);

  return {
    source: input.source,
    ...(input.hours !== null
      ? input.mode === 'set'
        ? { running_hours: input.hours }
        : { running_hours_delta: input.hours }
      : {}),
    ...(input.strokes !== null
      ? input.mode === 'set'
        ? { cycles_stroke: input.strokes }
        : { cycles_stroke_delta: input.strokes }
      : {}),
    ...(Object.keys(metrics).length > 0 ? { iot_metrics: metrics } : {}),
    ...(recordedAt !== null ? { recorded_at: recordedAt } : {}),
  };
}

/** Manual entry of the running hours / production strokes counters (and IoT metric values) of an asset. */
@Component({
  selector: 'app-eam-counter-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamEnumPipe,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSegmentedModule,
    NzSelectModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="560px"
      [nzVisible]="visible()"
      [nzTitle]="'EAM.UI.counters_title' | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="counter-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        @if (asset(); as current) {
          <p class="hint" data-test="counter-current">
            {{
              'EAM.UI.counters_current'
                | eamT
                  : { hours: current.running_hours_counter, strokes: current.cycles_stroke_counter }
            }}
          </p>
        }
        <div class="form-grid">
          <div class="field wide">
            <nz-segmented
              data-test="counter-mode"
              [nzOptions]="modeOptions()"
              [ngModel]="mode()"
              (ngModelChange)="mode.set($event === 'add' ? 'add' : 'set')"
            ></nz-segmented>
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.running_hours' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              data-test="counter-hours"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="hours()"
              (ngModelChange)="hours.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.cycles_stroke' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              data-test="counter-strokes"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="strokes()"
              (ngModelChange)="strokes.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.counter_source' | eamT }}</span>
            <nz-select
              data-test="counter-source"
              [ngModel]="source()"
              (ngModelChange)="source.set($event)"
            >
              @for (value of sources; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'counterSource'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.recorded_at' | eamT }}</span>
            <nz-date-picker
              nzShowTime
              [ngModel]="recordedAt()"
              (ngModelChange)="recordedAt.set($event)"
            />
          </label>
        </div>

        <h4>{{ 'EAM.UI.iot_metrics' | eamT }}</h4>
        @for (row of metrics(); track $index; let index = $index) {
          <div class="kit-row">
            <input
              nz-input
              [attr.aria-label]="'EAM.UI.iot_metric_key' | eamT"
              [placeholder]="'EAM.UI.iot_metric_key' | eamT"
              [ngModel]="row.key"
              (ngModelChange)="setMetric(index, { key: $event, value: row.value })"
            />
            <nz-input-number
              [attr.aria-label]="'EAM.UI.iot_metric_value' | eamT"
              [ngModel]="row.value"
              (ngModelChange)="setMetric(index, { key: row.key, value: $event })"
            />
            <button nz-button nzDanger type="button" (click)="removeMetric(index)">
              {{ 'EAM.UI.remove' | eamT }}
            </button>
          </div>
        }
        <button
          nz-button
          type="button"
          class="add-line"
          data-test="counter-add-metric"
          (click)="addMetric()"
        >
          {{ 'EAM.UI.add_metric' | eamT }}
        </button>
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
        data-test="counter-save"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamCounterModalComponent {
  private readonly store = inject(EamAssetsStore);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly asset = input.required<EamAsset | null>();
  readonly saved = output<EamAsset>();

  protected readonly sources = EAM_COUNTER_SOURCES;
  protected readonly mode = signal<EamCounterMode>('set');
  protected readonly hours = signal<number | null>(null);
  protected readonly strokes = signal<number | null>(null);
  protected readonly source = signal<EamCounterSource>('manual');
  protected readonly recordedAt = signal<Date | null>(null);
  protected readonly metrics = signal<EamMetricRow[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly modeOptions = computed<{ label: string; value: EamCounterMode }[]>(() => [
    { label: this.texts.t('EAM.UI.counter_mode_set'), value: 'set' },
    { label: this.texts.t('EAM.UI.counter_mode_add'), value: 'add' },
  ]);

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => {
          this.mode.set('set');
          this.hours.set(null);
          this.strokes.set(null);
          this.source.set('manual');
          this.recordedAt.set(null);
          this.metrics.set([]);
          this.error.set(null);
        });
      }
    });
  }

  protected addMetric(): void {
    this.metrics.update((rows) => [...rows, { key: '', value: null }]);
  }

  protected setMetric(index: number, row: EamMetricRow): void {
    this.metrics.update((rows) =>
      rows.map((current, position) => (position === index ? row : current)),
    );
  }

  protected removeMetric(index: number): void {
    this.metrics.update((rows) => rows.filter((_row, position) => position !== index));
  }

  protected async submit(): Promise<void> {
    const asset = this.asset();
    if (asset === null) {
      return;
    }

    const payload = counterPayload({
      mode: this.mode(),
      hours: this.hours(),
      strokes: this.strokes(),
      metrics: this.metrics(),
      source: this.source(),
      recordedAt: this.recordedAt(),
    });

    if (Object.keys(payload).length === 1) {
      this.error.set(this.texts.t('EAM.UI.counters_empty'));
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.recordCounters(asset.id, payload);
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }
}
