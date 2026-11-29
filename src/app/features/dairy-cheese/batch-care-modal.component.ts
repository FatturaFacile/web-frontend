import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  DAIRY_BATCH_CARE_SCOPES,
  DAIRY_CARE_TYPES,
  DairyBatchCareScope,
  DairyCareType,
} from '@core';
import { TranslatePipe } from '@shared';
import { CellarStore } from './cellar.store';
import { blankToNull, enumKey, isBatchCare, TargetOption } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';

/**
 * Records a care operation (turning, brining, brushing, rind washing) for a whole shelf, rack or vat batch at once. The scope and
 * its target can be preset by the caller (a rack of the map) or chosen in the dialog.
 */
@Component({
  selector: 'app-dairy-batch-care-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzInputModule, NzModalModule, NzSelectModule],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'DAIRY.CARE.BATCH_TITLE' | translate"
      [nzOkText]="'DAIRY.CARE.EXECUTE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="close()"
      (nzOnOk)="execute()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-bc-type">
            <span>{{ 'DAIRY.FIELD.CARE_TYPE' | translate }}</span>
            <nz-select
              nzId="dairy-bc-type"
              [ngModel]="careType()"
              (ngModelChange)="careType.set($event)"
            >
              @for (type of careTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="careKey(type) | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-bc-scope">
            <span>{{ 'DAIRY.FIELD.SCOPE' | translate }}</span>
            <nz-select
              nzId="dairy-bc-scope"
              [ngModel]="currentScope()"
              (ngModelChange)="changeScope($event)"
            >
              @for (option of scopes; track option) {
                <nz-option [nzValue]="option" [nzLabel]="scopeKey(option) | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-bc-target">
            <span>{{ 'DAIRY.FIELD.TARGET' | translate }}</span>
            <nz-select
              nzId="dairy-bc-target"
              nzShowSearch
              [ngModel]="resolvedTarget()"
              (ngModelChange)="targetOverride.set($event)"
            >
              @for (option of targetOptions(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-bc-notes">
            <span>{{ 'DAIRY.FIELD.NOTES' | translate }}</span>
            <input
              nz-input
              id="dairy-bc-notes"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: grid;
      gap: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
  `,
})
export class BatchCareModalComponent {
  readonly open = input.required<boolean>();
  /** Scope and target preset by the caller; the dialog starts from them. */
  readonly presetScope = input<DairyBatchCareScope>('rack');
  readonly presetTarget = input<string | null>(null);
  /** Choices of the target per scope: racks and shelves come from the cellar, batches from the batch list. */
  readonly rackOptions = input<TargetOption[]>([]);
  readonly shelfOptions = input<TargetOption[]>([]);
  readonly batchOptions = input<TargetOption[]>([]);
  readonly closed = output<void>();

  readonly store = inject(CellarStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly careTypes = DAIRY_CARE_TYPES.filter((type) => isBatchCare(type));
  protected readonly scopes = DAIRY_BATCH_CARE_SCOPES;
  protected readonly careType = signal<DairyCareType>('turning');
  protected readonly notes = signal('');
  private readonly scopeOverride = signal<DairyBatchCareScope | null>(null);
  protected readonly targetOverride = signal<string | null>(null);

  protected readonly currentScope = computed(() => this.scopeOverride() ?? this.presetScope());

  protected readonly targetOptions = computed(() => {
    switch (this.currentScope()) {
      case 'rack':
        return this.rackOptions();
      case 'shelf':
        return this.shelfOptions();
      case 'batch':
        return this.batchOptions();
    }
  });

  protected readonly resolvedTarget = computed(() => this.targetOverride() ?? this.presetTarget());
  protected readonly valid = computed(() => this.resolvedTarget() !== null);

  protected careKey(type: string): string {
    return enumKey('care_type', type);
  }

  protected scopeKey(scope: string): string {
    return enumKey('care_scope', scope);
  }

  protected changeScope(scope: DairyBatchCareScope): void {
    this.scopeOverride.set(scope);
    this.targetOverride.set(null);
  }

  protected async execute(): Promise<void> {
    const target = this.resolvedTarget();
    if (target === null) {
      return;
    }
    const outcome = await this.store.executeBatchCare({
      care_type: this.careType(),
      scope: this.currentScope(),
      target_id: target,
      notes: blankToNull(this.notes()),
    });
    if (this.feedback.report(outcome, 'DAIRY.CARE.EXECUTED')) {
      this.close();
    }
  }

  protected close(): void {
    this.scopeOverride.set(null);
    this.targetOverride.set(null);
    this.notes.set('');
    this.closed.emit();
  }
}
