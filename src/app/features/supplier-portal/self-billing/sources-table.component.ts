import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SourceGroup, SourceItem } from '@domain/supplier-portal/self-billing.models';
import { DateFormatPipe, DecimalFormatPipe, MoneyPipe, TranslatePipe } from '@shared';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzTableModule } from 'ng-zorro-antd/table';

/** Items of the unbilled sources of an agreement (approved receipt lines or certified SAL), optionally selectable. */
@Component({
  selector: 'app-sources-table',
  imports: [DateFormatPipe, DecimalFormatPipe, FormsModule, MoneyPipe, NzCheckboxModule, NzTableModule, TranslatePipe],
  template: `
    <nz-table #table nzSize="small" [nzData]="items()" [nzShowPagination]="false">
      <thead>
        <tr>
          @if (selectable()) {
            <th class="check">
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-checkbox [ngModel]="allSelected()" (ngModelChange)="toggleAll($event)" [attr.aria-label]="'SELF_BILLING.FIELD.SELECT_SOURCES' | translate" data-testid="select-all"></label>
            </th>
          }
          <th>{{ 'SELF_BILLING.FIELD.REFERENCE' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.DESCRIPTION' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.PERFORMANCE_DATE' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.QUANTITY' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.UNIT_PRICE' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.NET_AMOUNT' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.VAT_RATE' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (item of table.data; track item.sourceId) {
          <tr data-testid="source-row">
            @if (selectable()) {
              <td class="check">
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-checkbox [ngModel]="isSelected(item)" (ngModelChange)="toggle(item, $event)" [attr.aria-label]="item.reference ?? item.sourceId"></label>
              </td>
            }
            <td>{{ item.reference }}</td>
            <td>{{ item.description }}</td>
            <td>{{ item.performanceDate | appDate: 'shortDate' }}</td>
            <td>{{ item.quantity | appDecimal: 4 }} {{ item.uom }}</td>
            <td>{{ item.unitPrice | money: item.currency }}</td>
            <td>{{ item.netAmount | money: item.currency }}</td>
            <td>{{ item.vatRate | appDecimal: 2 }} % {{ item.vatNature }}</td>
          </tr>
        } @empty {
          <tr>
            <td [attr.colspan]="selectable() ? 8 : 7" class="empty" data-testid="sources-empty">{{ 'SELF_BILLING.MESSAGE.EMPTY_SOURCES' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .check {
      width: 40px;
    }
    .empty {
      text-align: center;
    }
  `,
})
export class SourcesTableComponent {
  readonly groups = input.required<readonly SourceGroup[]>();
  readonly selectable = input(false);
  /** Ids of the selected items (two-way when selectable). */
  readonly selection = input<readonly string[]>([]);
  readonly selectionChange = output<string[]>();

  readonly items = computed<SourceItem[]>(() => this.groups().flatMap((group) => group.items));
  readonly allSelected = computed(() => this.items().length > 0 && this.items().every((item) => this.selection().includes(item.sourceId)));

  isSelected(item: SourceItem): boolean {
    return this.selection().includes(item.sourceId);
  }

  toggle(item: SourceItem, checked: boolean): void {
    const rest = this.selection().filter((id) => id !== item.sourceId);
    this.selectionChange.emit(checked ? [...rest, item.sourceId] : rest);
  }

  toggleAll(checked: boolean): void {
    this.selectionChange.emit(checked ? this.items().map((item) => item.sourceId) : []);
  }
}
