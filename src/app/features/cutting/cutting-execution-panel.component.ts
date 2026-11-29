import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CUT_EXPORT_FORMATS, CutExportFormat, CutLabel, CutPattern } from '@core';
import { TranslatePipe } from '@shared';
import {
  confirmedPieces,
  executionColor,
  formatMm,
  nextPendingStep,
  stepsOf,
} from './cutting.util';

/** One step of the machine program with its state for the operator. */
export interface StepView {
  step: number;
  done: boolean;
  next: boolean;
  pieces: number;
}

/**
 * Shop-floor view of the selected pattern: the CNC exports (CSV, XML, DXF, ISO G-code, cut sheets with labels), the step by step execution where
 * the operator confirms one cut at a time (the thermal labels of the pieces it releases appear), and the confirmation of the whole pattern that
 * deducts the stock and registers the reusable remnants in the WMS.
 */
@Component({
  selector: 'app-cutting-execution-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './cutting.scss',
  template: `
    <section aria-labelledby="cut-export-title">
      <h4 id="cut-export-title" class="section-title">
        {{ 'CUTTING.UI.export.title' | translate }}
      </h4>
      <div class="toolbar">
        @for (format of formats; track format) {
          <button
            nz-button
            type="button"
            [attr.data-test]="'export-' + format"
            [disabled]="busy()"
            (click)="exported.emit(format)"
          >
            {{ 'CUTTING.UI.export.' + format | translate }}
          </button>
        }
      </div>
    </section>

    @if (pattern(); as p) {
      <section aria-labelledby="cut-exec-title">
        <h4 id="cut-exec-title" class="section-title">
          {{ 'CUTTING.UI.exec.title' | translate }} #{{ p.sequence }}
          <nz-tag [nzColor]="statusColor(p)" data-test="exec-status">{{
            'CUTTING.V.' + p.execution_status | translate
          }}</nz-tag>
        </h4>

        @if (!executable()) {
          <p class="hint" data-test="exec-locked">{{ 'CUTTING.UI.exec.locked' | translate }}</p>
        }

        <nz-progress
          [nzPercent]="progress()"
          nzSize="small"
          data-test="exec-progress"
        ></nz-progress>
        <p class="hint">
          {{ confirmed() }} / {{ total() }} {{ 'CUTTING.UI.exec.pieces_cut' | translate }}
        </p>

        <div class="steps" data-test="steps" role="list">
          @for (view of steps(); track view.step) {
            <nz-tag
              role="listitem"
              [nzColor]="view.done ? 'green' : view.next ? 'blue' : 'default'"
              [attr.data-state]="view.done ? 'done' : view.next ? 'next' : 'todo'"
            >
              {{ view.step }}
            </nz-tag>
          }
        </div>

        <div class="toolbar">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="confirm-step"
            [disabled]="!canStep()"
            (click)="confirmNext()"
          >
            {{ 'CUTTING.UI.exec.confirm_step' | translate }}
            @if (next() !== null) {
              ({{ next() }})
            }
          </button>
          <label class="field" for="cut-rack">
            <span>{{ 'CUTTING.UI.exec.location' | translate }}</span>
            <input
              nz-input
              id="cut-rack"
              data-test="exec-location"
              [ngModel]="location()"
              (ngModelChange)="location.set($event)"
            />
          </label>
          <button
            nz-button
            type="button"
            data-test="confirm-pattern"
            [disabled]="!canPattern()"
            nz-popconfirm
            [nzPopconfirmTitle]="'CUTTING.UI.exec.confirm_pattern_hint' | translate"
            (nzOnConfirm)="patternConfirmed.emit(location())"
          >
            {{ 'CUTTING.UI.exec.confirm_pattern' | translate }}
          </button>
        </div>

        @if (p.created_remnant_specs.length > 0) {
          <h5>{{ 'CUTTING.UI.exec.new_remnants' | translate }}</h5>
          <ul class="plain-list" data-test="new-remnants">
            @for (spec of p.created_remnant_specs; track spec.barcode) {
              <li>
                <code>{{ spec.barcode }}</code> · {{ size(spec.length_mm, spec.width_mm) }} mm
                @if (spec.remnant_lot_id) {
                  <nz-tag nzColor="green">{{ 'CUTTING.UI.exec.registered' | translate }}</nz-tag>
                }
              </li>
            }
          </ul>
        }

        @if (labels().length > 0) {
          <h5>{{ 'CUTTING.UI.exec.labels' | translate }}</h5>
          <div data-test="labels">
            @for (label of labels(); track label.placement_id) {
              <div class="label-card" data-test="label-card">
                <strong
                  >{{ label.job_code }} · P{{ label.pattern_sequence }}-{{
                    label.piece_index
                  }}</strong
                >
                <div>
                  {{ label.label }}
                  @if (label.customer) {
                    · {{ label.customer }}
                  }
                </div>
                <div>
                  {{ 'CUTTING.UI.field.assembly_position' | translate }}:
                  {{ label.assembly_position }}
                </div>
                <div>
                  {{ size(label.length_mm, label.width_mm) }} mm · {{ label.left_angle_deg }}° /
                  {{ label.right_angle_deg }}°
                </div>
                <code>{{ label.barcode.value }}</code>
              </div>
            }
          </div>
        }
      </section>
    }
  `,
})
export class CuttingExecutionPanelComponent {
  readonly pattern = input<CutPattern | null>(null);
  readonly executable = input<boolean>(false);
  readonly busy = input<boolean>(false);
  readonly labels = input<readonly CutLabel[]>([]);

  readonly exported = output<CutExportFormat>();
  readonly stepConfirmed = output<number>();
  readonly patternConfirmed = output<string | null>();

  protected readonly formats = CUT_EXPORT_FORMATS;
  protected readonly location = signal<string | null>(null);

  protected readonly next = computed(() => {
    const pattern = this.pattern();
    return pattern ? nextPendingStep(pattern) : null;
  });
  protected readonly confirmed = computed(() => {
    const pattern = this.pattern();
    return pattern ? confirmedPieces(pattern) : 0;
  });
  protected readonly total = computed(() => this.pattern()?.placements?.length ?? 0);
  protected readonly progress = computed(() =>
    this.total() === 0 ? 0 : Math.round((this.confirmed() / this.total()) * 100),
  );
  protected readonly executed = computed(() => this.pattern()?.execution_status === 'Executed');
  protected readonly canStep = computed(
    () => this.executable() && !this.executed() && !this.busy() && this.next() !== null,
  );
  protected readonly canPattern = computed(
    () => this.executable() && !this.executed() && !this.busy(),
  );

  protected readonly steps = computed<StepView[]>(() => {
    const pattern = this.pattern();
    if (!pattern) {
      return [];
    }
    const placements = pattern.placements ?? [];
    const next = this.next();
    return stepsOf(pattern).map((step) => {
      const released = placements.filter((placement) => placement.step_sequence === step);
      return {
        step,
        done:
          released.length > 0
            ? released.every((placement) => placement.cut_confirmed)
            : next === null || step < next,
        next: step === next,
        pieces: released.length,
      };
    });
  });

  protected statusColor(pattern: CutPattern): string {
    return executionColor(pattern.execution_status);
  }

  protected size(length: number, width: number): string {
    return width > 0 ? `${formatMm(length)} × ${formatMm(width)}` : formatMm(length);
  }

  protected confirmNext(): void {
    const step = this.next();
    if (step !== null) {
      this.stepConfirmed.emit(step);
    }
  }
}
