import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { FpVatLine } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';

/** VAT breakdown of a receipt or a closure: Italian departments (rate + nature) or Swiss MWST rates. */
@Component({
  selector: 'app-fp-vat-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, NzTableModule, TranslatePipe],
  template: `
    <nz-table #table [nzData]="lines()" nzSize="small" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'FISCAL_PRINTERS.VATTABLE.rate' | translate }}</th>
          <th>{{ 'FISCAL_PRINTERS.VATTABLE.department' | translate }}</th>
          <th>{{ 'FISCAL_PRINTERS.VATTABLE.net' | translate }}</th>
          <th>{{ 'FISCAL_PRINTERS.VATTABLE.vat' | translate }}</th>
          <th>{{ 'FISCAL_PRINTERS.VATTABLE.gross' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (line of table.data; track $index) {
          <tr>
            <td>{{ line.rate }}%{{ line.nature ? ' ' + line.nature : '' }}</td>
            <td>{{ line.department ?? '–' }}</td>
            <td>{{ line.net | money: currency() }}</td>
            <td>{{ line.vat | money: currency() }}</td>
            <td>{{ line.gross | money: currency() }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <th colspan="2">{{ 'FISCAL_PRINTERS.VATTABLE.total' | translate }}</th>
          <th>{{ totals().net | money: currency() }}</th>
          <th>{{ totals().vat | money: currency() }}</th>
          <th>{{ totals().gross | money: currency() }}</th>
        </tr>
      </tfoot>
    </nz-table>
  `,
})
export class FpVatTableComponent {
  readonly lines = input<FpVatLine[]>([]);
  readonly currency = input('EUR');

  readonly totals = computed(() => {
    const sum = (field: 'net' | 'vat' | 'gross'): number =>
      this.lines().reduce((total, line) => total + Math.round(Number(line[field]) * 100), 0) / 100;

    return { net: sum('net'), vat: sum('vat'), gross: sum('gross') };
  });
}

/** Raw request / response inspector: the XML, JSON or base64 ESC/POS payload as sent to the device. */
@Component({
  selector: 'app-fp-payload-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTabsModule, TranslatePipe],
  template: `
    <nz-tabs nzSize="small">
      <nz-tab [nzTitle]="'FISCAL_PRINTERS.INSPECTOR.request' | translate">
        <pre class="fp-payload">{{
          request() || ('FISCAL_PRINTERS.INSPECTOR.empty' | translate)
        }}</pre>
      </nz-tab>
      @if (response() !== null) {
        <nz-tab [nzTitle]="'FISCAL_PRINTERS.INSPECTOR.response' | translate">
          <pre class="fp-payload">{{
            response() || ('FISCAL_PRINTERS.INSPECTOR.empty' | translate)
          }}</pre>
        </nz-tab>
      }
    </nz-tabs>
    @if (formatKey(); as key) {
      <small>{{ 'FISCAL_PRINTERS.INSPECTOR.format' | translate }}: {{ key | translate }}</small>
    }
  `,
  styles: `
    .fp-payload {
      max-height: 280px;
      overflow: auto;
      background: rgba(0, 0, 0, 0.04);
      padding: 8px;
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-all;
    }
  `,
})
export class FpPayloadInspectorComponent {
  readonly request = input<string | null>(null);
  readonly response = input<string | null>(null);
  readonly format = input<'xml' | 'json' | 'escpos-base64' | null>(null);

  readonly formatKey = computed(() => {
    const format = this.format();

    return format === null
      ? null
      : `FISCAL_PRINTERS.V.format_${format === 'escpos-base64' ? 'escpos_base64' : format}`;
  });
}
