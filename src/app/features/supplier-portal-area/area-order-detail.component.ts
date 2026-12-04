import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AreaRecord, SupplierAmendment, SupplierAmendmentReason, SupplierPortalAreaApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AMENDMENT_REASONS, AMENDMENT_STATUSES, apiErrorMessage, CONFIRMATION_STATES, numberOrNull, statusStyle, text, textOrNull } from './supplier-area.utils';

/** One purchase order: lines, one-click acceptance and counter-proposals with their state. */
@Component({
  selector: 'app-area-order-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzAlertModule, NzButtonModule, NzCardModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <a routerLink="/supplier-portal-area/orders">{{ 'SUPPLIER_AREA.BACK' | translate }}</a>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    @if (order(); as o) {
      <h2>{{ text(o, 'order_number') }} <nz-tag [nzColor]="state().color">{{ state().label | translate }}</nz-tag></h2>
      <p>{{ 'SUPPLIER_AREA.EXPECTED_DELIVERY' | translate }}: {{ text(o, 'expected_delivery_date') }} · {{ text(o, 'total_gross') }} {{ text(o, 'currency') }}</p>
      @if (text(o, 'supplier_confirmation_number')) {
        <p>{{ 'SUPPLIER_AREA.CONFIRMATION_NUMBER' | translate }}: {{ text(o, 'supplier_confirmation_number') }}</p>
      }

      <nz-table #lineTable [nzData]="lines()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>#</th>
            <th>{{ 'SUPPLIER_AREA.DESCRIPTION' | translate }}</th>
            <th>{{ 'SUPPLIER_AREA.ORDERED' | translate }}</th>
            <th>{{ 'SUPPLIER_AREA.RECEIVED' | translate }}</th>
            <th>{{ 'SUPPLIER_AREA.UNIT_PRICE' | translate }}</th>
            <th>{{ 'SUPPLIER_AREA.EXPECTED_DELIVERY' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of lineTable.data; track line['id']) {
            <tr>
              <td>{{ text(line, 'line_number') }}</td>
              <td>{{ text(line, 'description') }}</td>
              <td>{{ text(line, 'quantity_ordered') }} {{ text(line, 'uom') }}</td>
              <td>{{ text(line, 'quantity_received') }}</td>
              <td>{{ text(line, 'unit_price') }}</td>
              <td>{{ text(line, 'expected_delivery_date') }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (canAct()) {
        <div class="actions">
          <label>{{ 'SUPPLIER_AREA.CONFIRMATION_NUMBER' | translate }}<input [formControl]="confirmationNumber" maxlength="100" /></label>
          <button nz-button nzType="primary" [disabled]="busy()" (click)="accept()">{{ 'SUPPLIER_AREA.ACCEPT_ORDER' | translate }}</button>
        </div>
      }
      @if (canPropose()) {
        <button nz-button (click)="openAmendment()">{{ 'SUPPLIER_AREA.PROPOSE_CHANGES' | translate }}</button>
      }

      <nz-card [nzTitle]="'SUPPLIER_AREA.AMENDMENTS' | translate" class="block">
        @for (amendment of amendments(); track amendment.id) {
          <div class="amendment">
            <nz-tag [nzColor]="amendmentStyle(amendment).color">{{ amendmentStyle(amendment).label | translate }}</nz-tag>
            {{ reasonLabel(amendment.reason) | translate }} - {{ amendment.requested_at }}
            @if (amendment.proposed_delivery_date) {
              · {{ 'SUPPLIER_AREA.PROPOSED_DATE' | translate }}: {{ amendment.proposed_delivery_date }}
            }
            @if (amendment.decision_note) {
              <div>{{ amendment.decision_note }}</div>
            }
            @if (amendment.status === 'pending') {
              <button nz-button nzSize="small" nzDanger (click)="withdraw(amendment)">{{ 'SUPPLIER_AREA.WITHDRAW' | translate }}</button>
            }
          </div>
        } @empty {
          <span>{{ 'SUPPLIER_AREA.NO_AMENDMENTS' | translate }}</span>
        }
      </nz-card>
    }

    <nz-modal appModalActions [nzVisible]="modalVisible()" [nzTitle]="'SUPPLIER_AREA.PROPOSE_CHANGES' | translate" (nzOnCancel)="modalVisible.set(false)" (nzOnOk)="propose()" okAction="create">
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label>{{ 'SUPPLIER_AREA.REASON' | translate }}
            <select formControlName="reason">
              @for (reason of reasons; track reason) {
                <option [value]="reason">{{ reasonLabel(reason) | translate }}</option>
              }
            </select>
          </label>
          <label>{{ 'SUPPLIER_AREA.PROPOSED_DATE' | translate }}<input type="date" formControlName="proposed_delivery_date" /></label>
          <label>{{ 'SUPPLIER_AREA.PRICE_NOTE' | translate }}<textarea rows="2" formControlName="price_adjustment_note"></textarea></label>
          <label>{{ 'SUPPLIER_AREA.NOTES' | translate }}<textarea rows="2" formControlName="supplier_note"></textarea></label>
          <div formArrayName="lines">
            @for (line of amendLines.controls; track $index) {
              <fieldset [formGroupName]="$index">
                <legend>{{ lineTitle($index) }}</legend>
                <label>{{ 'SUPPLIER_AREA.QUANTITY' | translate }}<input type="number" min="0" formControlName="proposed_quantity" /></label>
                <label>{{ 'SUPPLIER_AREA.UNIT_PRICE' | translate }}<input type="number" min="0" formControlName="proposed_unit_price" /></label>
                <label>{{ 'SUPPLIER_AREA.PROPOSED_DATE' | translate }}<input type="date" formControlName="proposed_delivery_date" /></label>
              </fieldset>
            }
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin: 16px 0;
    }
    .block {
      margin-top: 16px;
    }
    .form,
    .form fieldset {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .amendment {
      padding: 6px 0;
    }
  `,
})
export class AreaOrderDetailComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly id = signal(this.route.snapshot.paramMap.get('id') ?? '');
  readonly order = signal<AreaRecord | null>(null);
  readonly amendments = signal<SupplierAmendment[]>([]);
  readonly error = signal(false);
  readonly busy = signal(false);
  readonly modalVisible = signal(false);
  readonly text = text;
  readonly reasons = Object.keys(AMENDMENT_REASONS) as SupplierAmendmentReason[];
  readonly confirmationNumber = this.fb.control('');

  readonly lines = computed(() => (this.order()?.['lines'] as AreaRecord[] | undefined) ?? []);
  readonly state = computed(() => statusStyle(CONFIRMATION_STATES, this.order()?.['confirmation_state']));
  readonly canAct = computed(() => ['awaiting_confirmation', 'amendment_rejected'].includes(String(this.order()?.['confirmation_state'])));
  readonly canPropose = computed(() => ['awaiting_confirmation', 'amendment_rejected', 'confirmed'].includes(String(this.order()?.['confirmation_state'])) && this.order()?.['status'] !== 'received' && this.order()?.['status'] !== 'closed');

  readonly form = this.fb.group({
    reason: ['delivery_date' as SupplierAmendmentReason],
    proposed_delivery_date: [''],
    price_adjustment_note: [''],
    supplier_note: [''],
    lines: this.fb.array<FormGroup>([]),
  });

  get amendLines(): FormArray<FormGroup> {
    return this.form.controls.lines;
  }

  amendmentStyle(amendment: SupplierAmendment) {
    return statusStyle(AMENDMENT_STATUSES, amendment.status);
  }

  reasonLabel(reason: string): string {
    return AMENDMENT_REASONS[reason] ?? 'SUPPLIER_AREA.REASON_OTHER';
  }

  lineTitle(index: number): string {
    const line = this.lines()[index];
    return line ? `${text(line, 'line_number')} - ${text(line, 'description')}` : String(index + 1);
  }

  ngOnInit(): void {
    this.reload();
  }

  openAmendment(): void {
    this.amendLines.clear();
    this.lines().forEach(() => this.amendLines.push(this.fb.group({ proposed_quantity: [''], proposed_unit_price: [''], proposed_delivery_date: [''] })));
    this.modalVisible.set(true);
  }

  accept(): void {
    this.busy.set(true);
    this.api
      .acceptPurchaseOrder(this.id(), textOrNull(this.confirmationNumber.value))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(this.translate.instant('SUPPLIER_AREA.ORDER_ACCEPTED'));
          this.reload();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  propose(): void {
    const raw = this.form.getRawValue();
    const lines = raw.lines
      .map((line: Record<string, unknown>, index: number) => ({
        purchase_order_line_id: text(this.lines()[index] ?? {}, 'id'),
        proposed_quantity: numberOrNull(line['proposed_quantity']),
        proposed_unit_price: numberOrNull(line['proposed_unit_price']),
        proposed_delivery_date: textOrNull(line['proposed_delivery_date']),
      }))
      .filter((line: { proposed_quantity: number | null; proposed_unit_price: number | null; proposed_delivery_date: string | null }) => line.proposed_quantity !== null || line.proposed_unit_price !== null || line.proposed_delivery_date !== null);

    this.busy.set(true);
    this.api
      .requestAmendment(this.id(), {
        reason: raw.reason,
        proposed_delivery_date: textOrNull(raw.proposed_delivery_date),
        price_adjustment_note: textOrNull(raw.price_adjustment_note),
        supplier_note: textOrNull(raw.supplier_note),
        lines,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.modalVisible.set(false);
          this.message.success(this.translate.instant('SUPPLIER_AREA.AMENDMENT_SENT'));
          this.reload();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  withdraw(amendment: SupplierAmendment): void {
    this.api
      .withdrawAmendment(amendment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('SUPPLIER_AREA.AMENDMENT_WITHDRAWN_DONE'));
          this.reload();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  private reload(): void {
    this.api
      .getPurchaseOrder(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.order.set(res.data), error: () => this.error.set(true) });
    this.api
      .getAmendments(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.amendments.set(res.data), error: () => this.amendments.set([]) });
  }

  private fail(err: unknown): void {
    this.busy.set(false);
    this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR'));
  }
}
