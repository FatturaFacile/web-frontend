import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { IotBoardMachine, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { reportOutcome } from './iot-andon.notify';
import { IotStore } from './iot-andon.store';
import { blankToNull, dispatchColor } from './iot-andon.util';

interface ParamRow {
  key: string;
  value: string;
}

/**
 * Downlink drawer (Mod 163): sends a work order phase, part program, target quantity and recipe parameters to the CNC/PLC of a gateway and shows the
 * dispatch status and the acknowledgment of the machine.
 */
@Component({
  selector: 'app-dispatch-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    JsonPipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="machine() !== null"
      [nzWidth]="520"
      [nzTitle]="('iot.dispatch.title' | translate) + ' — ' + (machine()?.gateway_name ?? '')"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.error(); as key) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="key | translate"></nz-alert>
        }

        <div class="field">
          <label for="iot-d-wo">{{ 'iot.field.workOrder' | translate }}</label>
          <nz-select id="iot-d-wo" class="full" data-test="work-order" [ngModel]="workOrderId()" (ngModelChange)="workOrderId.set($event); phaseId.set(null)">
            @for (order of orders(); track order.id) {
              <nz-option [nzValue]="order.id" [nzLabel]="order.order_number"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="iot-d-phase">{{ 'iot.field.phase' | translate }}</label>
          <nz-select id="iot-d-phase" class="full" nzAllowClear [ngModel]="phaseId()" (ngModelChange)="phaseId.set($event)">
            @for (phase of phases(); track phase.id) {
              <nz-option [nzValue]="phase.id" [nzLabel]="phase.sequence + ' · ' + phase.name"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="iot-d-program">{{ 'iot.field.partProgram' | translate }}</label>
          <input nz-input id="iot-d-program" data-test="program" [ngModel]="program()" (ngModelChange)="program.set($event)" />
        </div>
        <div class="field">
          <label for="iot-d-qty">{{ 'iot.field.targetQuantity' | translate }}</label>
          <nz-input-number id="iot-d-qty" class="full" [nzMin]="1" [ngModel]="quantity()" (ngModelChange)="quantity.set($event)"></nz-input-number>
        </div>

        <h4>{{ 'iot.dispatch.parameters' | translate }}</h4>
        @for (row of rows(); track $index; let i = $index) {
          <div class="param">
            <input nz-input [placeholder]="'iot.dispatch.paramKey' | translate" [ngModel]="row.key" (ngModelChange)="setRow(i, 'key', $event)" />
            <input nz-input [placeholder]="'iot.dispatch.paramValue' | translate" [ngModel]="row.value" (ngModelChange)="setRow(i, 'value', $event)" />
            <button nz-button nzDanger type="button" [attr.aria-label]="'iot.action.remove' | translate" (click)="removeRow(i)">×</button>
          </div>
        }
        <button nz-button nzType="dashed" type="button" data-test="add-param" (click)="addRow()">
          {{ 'iot.dispatch.addParameter' | translate }}
        </button>

        <div class="submit">
          <button nz-button nzType="primary" type="button" data-test="send" [disabled]="!canSend()" [nzLoading]="store.saving()" (click)="send()">
            {{ 'iot.action.dispatch' | translate }}
          </button>
        </div>

        @if (store.lastDispatch(); as result) {
          <div class="result" data-test="dispatch-result">
            <h4>{{ 'iot.dispatch.result' | translate }}</h4>
            <nz-tag [nzColor]="color(result.dispatch_status)">{{ 'iot.enum.dispatchStatus.' + result.dispatch_status | translate }}</nz-tag>
            <nz-tag>{{ 'iot.enum.protocol.' + result.protocol_used | translate }}</nz-tag>
            @if (result.machine_ack_payload) {
              <pre>{{ result.machine_ack_payload | json }}</pre>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .field {
      margin-bottom: 12px;
    }
    .field label {
      display: block;
      font-weight: 600;
      margin-bottom: 4px;
    }
    .full {
      width: 100%;
    }
    .param {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 8px;
      margin-bottom: 8px;
    }
    .submit {
      margin-top: 16px;
    }
    .result {
      margin-top: 16px;
    }
    pre {
      max-height: 200px;
      overflow: auto;
    }
  `,
})
export class DispatchDrawerComponent {
  readonly machine = input<IotBoardMachine | null>(null);
  readonly closed = output<void>();

  protected readonly store = inject(IotStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly workOrderId = signal<string | null>(null);
  protected readonly phaseId = signal<string | null>(null);
  protected readonly program = signal('');
  protected readonly quantity = signal<number | null>(null);
  protected readonly rows = signal<ParamRow[]>([{ key: '', value: '' }]);

  protected readonly orders = computed(() => this.store.lookups()?.work_orders ?? []);
  protected readonly phases = computed(() =>
    (this.store.lookups()?.phases ?? []).filter((p) => p.production_order_id === this.workOrderId()),
  );
  protected readonly canSend = computed(
    () => this.workOrderId() !== null && this.program().trim() !== '' && (this.quantity() ?? 0) > 0,
  );

  protected readonly color = dispatchColor;

  constructor() {
    // A freshly opened drawer starts from the work order and program the machine runs.
    effect(() => {
      const machine = this.machine();
      this.store.clearDispatch();
      this.workOrderId.set(machine?.work_order?.id ?? null);
      this.phaseId.set(null);
      this.program.set(machine?.part_program_code ?? '');
      this.quantity.set(machine?.target_quantity ? Number(machine.target_quantity) : null);
      this.rows.set([{ key: '', value: '' }]);
    });
  }

  protected setRow(index: number, field: keyof ParamRow, value: string): void {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  protected addRow(): void {
    this.rows.update((rows) => [...rows, { key: '', value: '' }]);
  }

  protected removeRow(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected close(): void {
    this.closed.emit();
  }

  protected async send(): Promise<void> {
    const machine = this.machine();
    const workOrderId = this.workOrderId();
    if (machine === null || workOrderId === null) {
      return;
    }
    const parameters: Record<string, string> = {};
    for (const row of this.rows()) {
      const key = blankToNull(row.key);
      if (key !== null) {
        parameters[key] = row.value;
      }
    }
    const outcome = await this.store.dispatchRecipe(machine.gateway_id, {
      work_order_id: workOrderId,
      work_order_phase_id: this.phaseId(),
      part_program_code: this.program().trim(),
      target_quantity: this.quantity() ?? 0,
      recipe_parameters: parameters,
    });
    reportOutcome(this.message, this.translate, outcome, 'iot.message.dispatched');
  }
}
