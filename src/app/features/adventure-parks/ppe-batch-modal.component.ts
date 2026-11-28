import { Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { AP_PPE_CATEGORIES, AP_PPE_SIZES, ApPpeCategory, ApPpeSize } from '@core';
import { TranslatePipe } from '@shared';
import { blankToNull } from './adventure-parks.util';
import { PpeStore } from './ppe.store';

/** Creates a batch of PPE items that share category, size, brand and dates; the serial codes are generated (`PREFIX-000001`). */
@Component({
  selector: 'app-ap-ppe-batch-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'adventureParks.batch.title' | translate"
      [nzOkText]="'adventureParks.batch.submit' | translate"
      [nzCancelText]="'adventureParks.action.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      [nzOkLoading]="saving()"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <form
          [formGroup]="form"
          class="grid"
          data-test="batch-form"
          (submit)="$event.preventDefault()"
        >
          <label class="field" for="ap-batch-category">
            <span>{{ 'adventureParks.field.category' | translate }}</span>
            <nz-select nzId="ap-batch-category" formControlName="category">
              @for (value of categories; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.category.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-batch-size">
            <span>{{ 'adventureParks.field.size' | translate }}</span>
            <nz-select nzId="ap-batch-size" formControlName="size">
              @for (value of sizes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.size.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-batch-prefix">
            <span>{{ 'adventureParks.field.prefix' | translate }}</span>
            <input id="ap-batch-prefix" nz-input formControlName="prefix" />
          </label>
          <label class="field" for="ap-batch-count">
            <span>{{ 'adventureParks.field.count' | translate }}</span>
            <input
              id="ap-batch-count"
              nz-input
              type="number"
              min="1"
              max="500"
              formControlName="count"
            />
          </label>
          <label class="field" for="ap-batch-brand">
            <span>{{ 'adventureParks.field.brand' | translate }}</span>
            <input id="ap-batch-brand" nz-input formControlName="brand" />
          </label>
          <label class="field" for="ap-batch-model">
            <span>{{ 'adventureParks.field.model' | translate }}</span>
            <input id="ap-batch-model" nz-input formControlName="model" />
          </label>
          <label class="field" for="ap-batch-number">
            <span>{{ 'adventureParks.field.batchNumber' | translate }}</span>
            <input id="ap-batch-number" nz-input formControlName="batch_number" />
          </label>
          <label class="field" for="ap-batch-purchase">
            <span>{{ 'adventureParks.field.purchaseDate' | translate }}</span>
            <input id="ap-batch-purchase" nz-input type="date" formControlName="purchase_date" />
          </label>
          <label class="field" for="ap-batch-first-use">
            <span>{{ 'adventureParks.field.firstUseDate' | translate }}</span>
            <input id="ap-batch-first-use" nz-input type="date" formControlName="first_use_date" />
          </label>
          <label class="field" for="ap-batch-lifespan">
            <span>{{ 'adventureParks.field.maxLifespanDate' | translate }}</span>
            <input
              id="ap-batch-lifespan"
              nz-input
              type="date"
              formControlName="manufacturer_max_lifespan_date"
            />
          </label>
          <label class="field" for="ap-batch-next">
            <span>{{ 'adventureParks.field.nextInspectionDue' | translate }}</span>
            <input
              id="ap-batch-next"
              nz-input
              type="date"
              formControlName="next_inspection_due_date"
            />
          </label>
        </form>
        @if (error(); as key) {
          <nz-alert
            nzType="error"
            nzShowIcon
            data-test="batch-error"
            [nzMessage]="key | translate"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
    }
  `,
})
export class PpeBatchModalComponent {
  private readonly store = inject(PpeStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input(false);
  readonly closed = output<void>();
  readonly created = output<void>();

  protected readonly categories = AP_PPE_CATEGORIES;
  protected readonly sizes = AP_PPE_SIZES;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.group({
    category: this.fb.control<ApPpeCategory>('HARNESS', Validators.required),
    size: this.fb.control<ApPpeSize>('ADULT', Validators.required),
    prefix: ['', [Validators.required, Validators.maxLength(20)]],
    count: [1, [Validators.required, Validators.min(1), Validators.max(500)]],
    brand: [''],
    model: [''],
    batch_number: [''],
    purchase_date: [''],
    first_use_date: [''],
    manufacturer_max_lifespan_date: ['', Validators.required],
    next_inspection_due_date: ['', Validators.required],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    const outcome = await this.store.createBatch({
      category: value.category,
      size: value.size,
      prefix: value.prefix.trim().toUpperCase(),
      count: Number(value.count),
      brand: blankToNull(value.brand),
      model: blankToNull(value.model),
      batch_number: blankToNull(value.batch_number),
      purchase_date: blankToNull(value.purchase_date),
      first_use_date: blankToNull(value.first_use_date),
      manufacturer_max_lifespan_date: value.manufacturer_max_lifespan_date,
      next_inspection_due_date: value.next_inspection_due_date,
    });
    this.saving.set(false);
    if (outcome.ok) {
      this.created.emit();
      this.closed.emit();
    } else {
      this.error.set(outcome.errorKey);
    }
  }
}
