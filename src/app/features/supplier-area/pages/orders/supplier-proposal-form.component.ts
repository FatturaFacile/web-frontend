import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { applyFieldErrors } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { OrderLine, OrderWorkspace, ProposalInput } from '../../domain/orders.model';
import {
  buildProposal,
  deliveryDateProblem,
  priceProblem,
  quantityProblem,
} from '../../domain/proposal-rules';
import { OrdersStore } from '../../state/orders.store';

type RowGroup = FormGroup<{
  quantity: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
  deliveryDate: FormControl<string>;
  note: FormControl<string>;
}>;

function quantityValidator(line: OrderLine): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    if (value === null || value === '' || value === undefined) {
      return null;
    }
    const problem = quantityProblem(Number(value), line.quantityReceived);
    if (problem === null) {
      return null;
    }
    return { [problem]: problem === 'quantityBelowReceived' ? { received: line.quantityReceived } : true };
  };
}

function priceValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (value === null || value === '' || value === undefined) {
    return null;
  }
  const problem = priceProblem(Number(value));
  return problem === null ? null : { [problem]: true };
}

function dateValidator(control: AbstractControl): ValidationErrors | null {
  const value: unknown = control.value;
  if (typeof value !== 'string' || value === '') {
    return null;
  }
  const problem = deliveryDateProblem(value);
  return problem === null ? null : { [problem]: true };
}

/**
 * Line level change proposal of an order: new quantity, net unit price and delivery date (and a reason) per line. A blank
 * value means "as it is"; only real changes are sent, and the order stays untouched until the buyer decides. The rules of
 * the API (quantity above zero and not below what was received, 4 decimals, no past date) are checked here first.
 */
@Component({
  selector: 'app-supplier-proposal-form',
  imports: [ReactiveFormsModule, NzAlertModule, NzButtonModule, NzInputModule, SupplierTranslatePipe],
  template: `
    <section class="proposal" aria-labelledby="proposal-title">
      <h2 id="proposal-title">{{ 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE' | st }}</h2>
      <p class="hint">{{ 'SUPPLIER_ORDERS.TOOLTIP.NET_PRICE' | st }}</p>
      @if (error(); as message) {
        <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.QUANTITY' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.UNIT_PRICE' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.DELIVERY_DATE' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.LINE_NOTE' | st }}</th>
              </tr>
            </thead>
            <tbody formArrayName="rows">
              @for (line of lines(); track line.id; let i = $index) {
                <tr [formGroupName]="i">
                  <td>
                    <strong>{{ line.lineNumber }}</strong>
                    <div class="muted">{{ line.description }}</div>
                  </td>
                  <td>
                    <div class="muted">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | st }}: {{ fmt.number(line.quantityOrdered) }}
                      {{ line.uom }}
                    </div>
                    <label class="sr-only" [for]="'proposal-quantity-' + i">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.QUANTITY' | st }} {{ line.lineNumber }}
                    </label>
                    <input
                      nz-input
                      type="number"
                      step="any"
                      inputmode="decimal"
                      [id]="'proposal-quantity-' + i"
                      formControlName="quantity"
                    />
                    @if (formErrors.of(rowControl(i, 'quantity')); as message) {
                      <div class="field-error" role="alert">{{ message }}</div>
                    }
                  </td>
                  <td>
                    <div class="muted">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | st }}: {{ fmt.unitPrice(line.unitPrice, currency()) }}
                    </div>
                    <label class="sr-only" [for]="'proposal-price-' + i">
                      {{ 'SUPPLIER_ORDERS.WORKSPACE.UNIT_PRICE' | st }} {{ line.lineNumber }}
                    </label>
                    <input
                      nz-input
                      type="number"
                      step="any"
                      inputmode="decimal"
                      [id]="'proposal-price-' + i"
                      formControlName="unitPrice"
                    />
                    @if (formErrors.of(rowControl(i, 'unitPrice')); as message) {
                      <div class="field-error" role="alert">{{ message }}</div>
                    }
                  </td>
                  <td>
                    <div class="muted">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | st }}: {{ fmt.date(line.expectedDeliveryDate) }}
                    </div>
                    <label class="sr-only" [for]="'proposal-date-' + i">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.DELIVERY_DATE' | st }} {{ line.lineNumber }}
                    </label>
                    <input nz-input type="date" [id]="'proposal-date-' + i" formControlName="deliveryDate" />
                    @if (formErrors.of(rowControl(i, 'deliveryDate')); as message) {
                      <div class="field-error" role="alert">{{ message }}</div>
                    }
                  </td>
                  <td>
                    <label class="sr-only" [for]="'proposal-note-' + i">
                      {{ 'SUPPLIER_ORDERS.PROPOSAL.LINE_NOTE' | st }} {{ line.lineNumber }}
                    </label>
                    <input nz-input maxlength="1000" [id]="'proposal-note-' + i" formControlName="note" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <label for="proposal-header-note">{{ 'SUPPLIER_ORDERS.PROPOSAL.HEADER_NOTE' | st }}</label>
        <textarea
          nz-input
          id="proposal-header-note"
          rows="3"
          maxlength="2000"
          formControlName="headerNote"
        ></textarea>

        <div class="buttons">
          <button nz-button nzType="primary" type="submit" [nzLoading]="store.busy()">
            {{ 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE' | st }}
          </button>
          <button nz-button type="button" (click)="cancelled.emit()">
            {{ 'SUPPLIER_ORDERS.ACTION.CANCEL' | st }}
          </button>
        </div>
      </form>
    </section>
  `,
  styles: `
    .proposal {
      margin-top: 16px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
      display: grid;
      gap: 8px;
    }
    form {
      display: grid;
      gap: 8px;
    }
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid #f0f0f0;
    }
    .muted,
    .hint {
      color: #595959;
      font-size: 13px;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
    .buttons {
      display: flex;
      gap: 8px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class SupplierProposalFormComponent implements OnInit {
  protected readonly store = inject(OrdersStore);
  protected readonly formErrors = inject(SupplierFormErrors);
  protected readonly fmt = inject(SupplierFormat);

  readonly workspace = input.required<OrderWorkspace>();
  readonly sent = output<void>();
  readonly cancelled = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    headerNote: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    rows: new FormArray<RowGroup>([]),
  });

  protected lines(): OrderLine[] {
    return this.workspace().lines;
  }

  protected currency(): string {
    return this.workspace().currency;
  }

  ngOnInit(): void {
    for (const line of this.workspace().lines) {
      const row: RowGroup = new FormGroup({
        quantity: new FormControl<number | null>({ value: null, disabled: line.isClosed }, [quantityValidator(line)]),
        unitPrice: new FormControl<number | null>({ value: null, disabled: line.isClosed }, [priceValidator]),
        deliveryDate: new FormControl('', {
          nonNullable: true,
          validators: [dateValidator],
        }),
        note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
      });
      if (line.isClosed) {
        row.controls.deliveryDate.disable();
        row.controls.note.disable();
      }
      this.form.controls.rows.push(row);
    }
  }

  protected rowControl(index: number, name: 'quantity' | 'unitPrice' | 'deliveryDate'): AbstractControl | null {
    return this.form.controls.rows.at(index)?.controls[name] ?? null;
  }

  protected async submit(): Promise<void> {
    if (this.store.busy()) {
      return;
    }
    this.error.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    const lines = this.workspace().lines;
    const built = buildProposal(lines, {
      headerNote: this.form.controls.headerNote.value,
      rows: this.form.controls.rows.controls.map((row) => ({
        quantity: row.controls.quantity.value,
        unitPrice: row.controls.unitPrice.value,
        deliveryDate: row.controls.deliveryDate.value || null,
        note: row.controls.note.value || null,
      })),
    });
    if (built === null) {
      this.error.set(this.formErrors.describe({ noChanges: true }));
      return;
    }

    const input: ProposalInput = built.input;
    const outcome = await this.store.propose(this.workspace().id, input);
    if (outcome.ok) {
      this.sent.emit();
      return;
    }
    // The server reports a line by its position in what was sent: map it back to the row of the form.
    const unmapped = applyFieldErrors(this.form, outcome.error, (field) =>
      field.replace(/^lines\.(\d+)/, (_match, position: string) => `rows.${built.rowIndexes[Number(position)] ?? position}`),
    );
    this.error.set(unmapped[0] ?? outcome.message);
  }
}
