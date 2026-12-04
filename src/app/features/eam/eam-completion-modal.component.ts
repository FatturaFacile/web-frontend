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
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EamCatalogService, EamEnumPipe } from './eam-catalog.service';
import { EamFailureCodeSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_OUTCOMES, EamOutcome, EamWorkOrder } from './eam.models';
import { EamWorkOrderDetailStore } from './eam.stores';
import { CompletionDraft, completePayload, isCompletionValid } from './eam.util';

function emptyDraft(order: EamWorkOrder | null): CompletionDraft {
  return {
    failureCode: order?.failure_code_iso14224 ?? null,
    failureRequired: order?.maintenance_type === 'CorrectiveBreakdown',
    mechanism: null,
    cause: null,
    rootCause: order?.root_cause_analysis ?? null,
    resolutionNotes: order?.resolution_notes ?? null,
    laborHours: order?.internal_labor_hours ?? null,
    laborCost: order?.internal_labor_cost ?? null,
    vendorCost: order?.external_vendor_cost ?? null,
    operatorSignature: '',
    technicianSignature: '',
    restartedAt: order?.machine_stopped_at ? new Date() : null,
    recordInspection: order?.maintenance_type === 'SafetyInspection',
    inspectionOutcome: null,
    inspectorName: null,
    inspectorBody: null,
    nextInspection: null,
  };
}

/** Completion of a work order: ISO 14224 failure code, root cause, labour, vendor cost, the operator + technician signatures and the optional inspection outcome for the safety register. */
@Component({
  selector: 'app-eam-completion-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamEnumPipe,
    EamFailureCodeSelectComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="820px"
      [nzVisible]="visible()"
      [nzTitle]="'EAM.UI.complete_title' | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="complete-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <div class="form-grid" data-test="complete-form">
          <div class="field wide">
            <span>{{
              (draft().failureRequired ? 'EAM.UI.failure_mode_required' : 'EAM.UI.failure_code')
                | eamT
            }}</span>
            <app-eam-failure-code-select
              testId="complete-failure-code"
              [details]="true"
              [value]="draft().failureCode"
              [mechanism]="draft().mechanism"
              [cause]="draft().cause"
              (valueChange)="patch({ failureCode: $event })"
              (mechanismChange)="patch({ mechanism: $event })"
              (causeChange)="patch({ cause: $event })"
            />
          </div>
          <label class="field wide">
            <span>{{ 'EAM.UI.root_cause' | eamT }}</span>
            <textarea
              nz-input
              rows="2"
              data-test="complete-root-cause"
              [ngModel]="draft().rootCause"
              (ngModelChange)="patch({ rootCause: $event })"
            ></textarea>
          </label>
          <label class="field wide">
            <span>{{ 'EAM.UI.resolution_notes' | eamT }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="draft().resolutionNotes"
              (ngModelChange)="patch({ resolutionNotes: $event })"
            ></textarea>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.labor_hours' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              data-test="complete-hours"
              [nzMin]="0"
              [nzStep]="0.5"
              [ngModel]="draft().laborHours"
              (ngModelChange)="patch({ laborHours: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.labor_cost' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              [nzMin]="0"
              [ngModel]="draft().laborCost"
              (ngModelChange)="patch({ laborCost: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.vendor_cost' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              data-test="complete-vendor-cost"
              [nzMin]="0"
              [ngModel]="draft().vendorCost"
              (ngModelChange)="patch({ vendorCost: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.machine_restarted_at' | eamT }}</span>
            <nz-date-picker
              nzShowTime
              [ngModel]="draft().restartedAt"
              (ngModelChange)="patch({ restartedAt: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.operator_signature' | eamT }}</span>
            <input
              nz-input
              data-test="complete-operator-signature"
              [placeholder]="'EAM.UI.signature_placeholder' | eamT"
              [ngModel]="draft().operatorSignature"
              (ngModelChange)="patch({ operatorSignature: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.technician_signature' | eamT }}</span>
            <input
              nz-input
              data-test="complete-technician-signature"
              [placeholder]="'EAM.UI.signature_placeholder' | eamT"
              [ngModel]="draft().technicianSignature"
              (ngModelChange)="patch({ technicianSignature: $event })"
            />
          </label>
        </div>

        <h3 class="section-title">{{ 'EAM.UI.inspection_block' | eamT }}</h3>
        <label class="field">
          <span>{{ 'EAM.UI.record_inspection' | eamT }}</span>
          <nz-switch
            data-test="complete-record-inspection"
            [ngModel]="draft().recordInspection"
            (ngModelChange)="patch({ recordInspection: $event })"
          />
        </label>
        @if (draft().recordInspection) {
          <div class="form-grid" data-test="complete-inspection">
            <label class="field">
              <span>{{ 'EAM.UI.col_outcome' | eamT }}</span>
              <nz-select
                data-test="complete-outcome"
                [ngModel]="draft().inspectionOutcome"
                (ngModelChange)="patch({ inspectionOutcome: $event })"
              >
                @for (value of outcomes; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'outcome'"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'EAM.UI.inspector_name' | eamT }}</span>
              <input
                nz-input
                data-test="complete-inspector"
                [ngModel]="draft().inspectorName"
                (ngModelChange)="patch({ inspectorName: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'EAM.UI.inspector_body' | eamT }}</span>
              <input
                nz-input
                [ngModel]="draft().inspectorBody"
                (ngModelChange)="patch({ inspectorBody: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'EAM.UI.next_inspection_date' | eamT }}</span>
              <nz-date-picker
                [ngModel]="draft().nextInspection"
                (ngModelChange)="patch({ nextInspection: $event })"
              />
            </label>
          </div>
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
        data-test="complete-submit"
        [disabled]="!valid()"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.complete_submit' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamCompletionModalComponent {
  private readonly store = inject(EamWorkOrderDetailStore);
  private readonly catalog = inject(EamCatalogService);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly order = input.required<EamWorkOrder | null>();
  readonly completed = output<EamWorkOrder>();

  protected readonly outcomes: readonly EamOutcome[] = EAM_OUTCOMES;
  protected readonly draft = signal<CompletionDraft>(emptyDraft(null));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly valid = computed(() => isCompletionValid(this.draft()));

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => {
          this.draft.set(emptyDraft(this.order()));
          this.error.set(null);
        });
      }
    });
  }

  protected patch(change: Partial<CompletionDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected async submit(): Promise<void> {
    const order = this.order();
    if (order === null || !this.valid()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const draft = this.draft();
    const outcome = await this.store.complete(
      order.id,
      completePayload(draft, [
        this.catalog.failureLabel(draft.mechanism),
        this.catalog.failureLabel(draft.cause),
      ]),
    );
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.completed.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }
}
