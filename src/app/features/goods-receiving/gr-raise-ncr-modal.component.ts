import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GR_NCR_SEVERITIES, GrLine, GrNcrSeverity, RaiseNcrPayload } from '@domain/goods-receiving/goods-receiving.models';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { formatQuantity } from './goods-receiving.labels';

/** Raises a supplier-defect Non-Conformity Report from a receipt line: severity, affected quantity and description. */
@Component({
  selector: 'app-gr-raise-ncr-modal',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzInputNumberModule, NzModalModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-modal [nzVisible]="line() !== null" [nzTitle]="'GR.NCR_MODAL.TITLE' | translate" [nzFooter]="footer" (nzOnCancel)="closed.emit()">
      <ng-container *nzModalContent>
        @if (line(); as current) {
          <p data-testid="ncr-line">
            {{ current.item_sku }} {{ current.description }} - {{ 'GR.NCR_MODAL.RECEIVED' | translate }}:
            <strong>{{ quantityText(current.received_quantity) }}</strong>
          </p>
        }
        <div class="field">
          <label for="gr-ncr-severity">{{ 'GR.NCR_MODAL.SEVERITY' | translate }}</label>
          <nz-select nzId="gr-ncr-severity" [ngModel]="severity()" (ngModelChange)="severity.set($event)">
            @for (option of severities; track option) {
              <nz-option [nzValue]="option" [nzLabel]="'GR.NCR.SEVERITY.' + option | translate" />
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="gr-ncr-quantity">{{ 'GR.NCR_MODAL.QUANTITY' | translate }}</label>
          <nz-input-number nzId="gr-ncr-quantity" [nzMin]="0" [nzMax]="maxQuantity()" [ngModel]="quantity()" (ngModelChange)="quantity.set($event ?? 0)" />
        </div>
        <div class="field">
          <label for="gr-ncr-description">{{ 'GR.NCR_MODAL.DESCRIPTION' | translate }}</label>
          <textarea nz-input id="gr-ncr-description" rows="3" maxlength="4000" [ngModel]="description()" (ngModelChange)="description.set($event)"></textarea>
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button type="button" (click)="closed.emit()">{{ 'GR.ACTION.CLOSE' | translate }}</button>
      <button nz-button nzType="primary" type="button" [disabled]="!valid() || saving()" (click)="submit()" data-testid="ncr-submit">
        {{ 'GR.NCR_MODAL.CONFIRM' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .field {
      margin-top: 16px;
    }
    .field label {
      display: block;
      margin-bottom: 4px;
    }
    nz-select {
      width: 100%;
    }
  `,
})
export class GrRaiseNcrModalComponent {
  /** The receipt line to report; the modal is open while there is one. */
  readonly line = input<GrLine | null>(null);
  readonly saving = input(false);
  readonly raised = output<RaiseNcrPayload>();
  readonly closed = output<void>();

  protected readonly severities = GR_NCR_SEVERITIES;
  protected readonly quantityText = formatQuantity;

  protected readonly severity = signal<GrNcrSeverity>('minor');
  protected readonly quantity = signal(0);
  protected readonly description = signal('');

  protected readonly maxQuantity = computed(() => this.line()?.received_quantity ?? 0);
  protected readonly valid = computed(() => this.quantity() > 0 && this.quantity() <= this.maxQuantity());

  constructor() {
    // A new line starts from the whole received quantity and a minor severity.
    effect(() => {
      const current = this.line();
      untracked(() => {
        this.severity.set('minor');
        this.quantity.set(current?.received_quantity ?? 0);
        this.description.set('');
      });
    });
  }

  submit(): void {
    if (!this.valid()) {
      return;
    }
    const description = this.description().trim();
    this.raised.emit({
      severity: this.severity(),
      quantity: this.quantity(),
      ...(description !== '' ? { description } : {}),
    });
  }
}
