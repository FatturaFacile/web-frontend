import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { CutJob, CutJobParameters } from '@core';
import { TranslatePipe } from '@shared';
import { isLinear } from './cutting.util';

/** One numeric technological parameter of the form. */
interface ParameterField {
  key: keyof CutJobParameters;
  label: string;
  linearOnly?: boolean;
  sheetOnly?: boolean;
}

const NUMBER_FIELDS: readonly ParameterField[] = [
  { key: 'blade_kerf_mm', label: 'CUTTING.UI.param.blade_kerf_mm' },
  { key: 'head_trim_mm', label: 'CUTTING.UI.param.head_trim_mm' },
  { key: 'tail_trim_mm', label: 'CUTTING.UI.param.tail_trim_mm' },
  { key: 'clamp_grip_mm', label: 'CUTTING.UI.param.clamp_grip_mm', linearOnly: true },
  { key: 'part_spacing_mm', label: 'CUTTING.UI.param.part_spacing_mm', sheetOnly: true },
  {
    key: 'min_reusable_remnant_length_mm',
    label: 'CUTTING.UI.param.min_reusable_remnant_length_mm',
  },
  {
    key: 'min_reusable_remnant_width_mm',
    label: 'CUTTING.UI.param.min_reusable_remnant_width_mm',
    sheetOnly: true,
  },
  {
    key: 'min_reusable_remnant_height_mm',
    label: 'CUTTING.UI.param.min_reusable_remnant_height_mm',
    sheetOnly: true,
  },
];

/**
 * Technological parameters of a job (kerf, head / tail trim, clamp grip, part spacing, minimum reusable remnant size) and the switches
 * for the remnant priority, the 90 degree rotation and the grain enforcement. Only the parameters that apply to the job type are shown.
 */
@Component({
  selector: 'app-cutting-params-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzInputNumberModule, NzSwitchModule, TranslatePipe],
  styleUrl: './cutting.scss',
  template: `
    <div class="form-grid" data-test="params-form">
      @for (field of fields(); track field.key) {
        <label class="field" [attr.for]="'cut-p-' + field.key">
          <span>{{ field.label | translate }}</span>
          <nz-input-number
            [nzId]="'cut-p-' + field.key"
            [nzMin]="0"
            [nzDisabled]="disabled()"
            [ngModel]="number(field.key)"
            (ngModelChange)="patch(field.key, $event)"
          ></nz-input-number>
        </label>
      }
      <div class="switch-row wide">
        <nz-switch
          data-test="switch-remnant"
          [nzDisabled]="disabled()"
          [ngModel]="draft().remnant_priority_enabled"
          (ngModelChange)="patch('remnant_priority_enabled', $event)"
        ></nz-switch>
        <span>{{ 'CUTTING.UI.param.remnant_priority_enabled' | translate }}</span>
      </div>
      <div class="switch-row wide">
        <nz-switch
          data-test="switch-rotation"
          [nzDisabled]="disabled()"
          [ngModel]="draft().allow_90_deg_rotation"
          (ngModelChange)="patch('allow_90_deg_rotation', $event)"
        ></nz-switch>
        <span>{{ 'CUTTING.UI.param.allow_90_deg_rotation' | translate }}</span>
      </div>
      <div class="switch-row wide">
        <nz-switch
          data-test="switch-grain"
          [nzDisabled]="disabled()"
          [ngModel]="draft().enforce_grain_direction"
          (ngModelChange)="patch('enforce_grain_direction', $event)"
        ></nz-switch>
        <span>{{ 'CUTTING.UI.param.enforce_grain_direction' | translate }}</span>
      </div>
    </div>
    @if (!disabled()) {
      <button
        nz-button
        nzType="primary"
        type="button"
        class="apply"
        data-test="params-save"
        [disabled]="busy()"
        (click)="saved.emit(draft())"
      >
        {{ 'CUTTING.UI.action.save' | translate }}
      </button>
    }
  `,
})
export class CuttingParamsPanelComponent {
  readonly job = input.required<CutJob>();
  readonly disabled = input<boolean>(false);
  readonly busy = input<boolean>(false);
  readonly saved = output<CutJobParameters>();

  protected readonly draft = signal<CutJobParameters>({
    blade_kerf_mm: 3,
    head_trim_mm: 0,
    tail_trim_mm: 0,
    clamp_grip_mm: 0,
    part_spacing_mm: 0,
    min_reusable_remnant_length_mm: 800,
    min_reusable_remnant_width_mm: 400,
    min_reusable_remnant_height_mm: 0,
    remnant_priority_enabled: true,
    allow_90_deg_rotation: true,
    enforce_grain_direction: false,
  });

  constructor() {
    effect(() => this.draft.set({ ...this.job().parameters }));
  }

  protected fields(): readonly ParameterField[] {
    const linear = isLinear(this.job().optimization_type);
    return NUMBER_FIELDS.filter((field) => (linear ? !field.sheetOnly : !field.linearOnly));
  }

  protected number(key: keyof CutJobParameters): number {
    return Number(this.draft()[key]);
  }

  protected patch<K extends keyof CutJobParameters>(
    key: K,
    value: CutJobParameters[K] | null,
  ): void {
    const fallback = typeof this.draft()[key] === 'boolean' ? false : 0;
    this.draft.update((current) => ({ ...current, [key]: value ?? fallback }));
  }
}
