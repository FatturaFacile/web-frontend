import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { CpqApiService, CpqQuoteWithLines } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Lines of a quote with their optional flag; the cost columns appear only when the API sends the costs. */
@Component({
  selector: 'app-cpq-quote-lines',
  imports: [NzAlertModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    @if (failed()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'RES.ERR.REQUEST_FAILED' | translate" />
    }
    <nz-table
      #table
      [nzData]="lines()"
      [nzLoading]="loading()"
      [nzFrontPagination]="false"
      nzSize="small"
    >
      <thead>
        <tr>
          <th>{{ 'RES.F.description' | translate }}</th>
          <th>{{ 'RES.F.quantity' | translate }}</th>
          <th>{{ 'RES.F.unit_price' | translate }}</th>
          <th>{{ 'RES.F.discount_percentage' | translate }}</th>
          <th>{{ 'RES.F.line_total' | translate }}</th>
          @if (showCosts()) {
            <th>{{ 'RES.F.cost_price' | translate }}</th>
            <th>{{ 'RES.F.labor_cost' | translate }}</th>
            <th>{{ 'CPQ.MARGIN.MARGIN_PERCENT' | translate }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (line of table.data; track line.id) {
          <tr data-test="quote-line">
            <td>
              {{ line.description }}
              @if (line.is_optional) {
                <nz-tag [nzColor]="line.is_selected ? 'green' : 'default'">{{
                  'CPQ.BUILDER.OPTIONAL_LINE' | translate
                }}</nz-tag>
              }
            </td>
            <td>{{ line.quantity }} {{ line.uom }}</td>
            <td>{{ line.unit_price }}</td>
            <td>{{ line.discount_percentage }}</td>
            <td>{{ line.line_total }} {{ quote()?.currency }}</td>
            @if (showCosts()) {
              <td>{{ line.cost_price ?? '-' }}</td>
              <td>{{ line.labor_cost ?? '-' }}</td>
              <td>{{ line.margin_percentage ?? '-' }}</td>
            }
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class CpqQuoteLinesComponent {
  private readonly api = inject(CpqApiService);

  readonly quoteId = input.required<string>();

  protected readonly quote = signal<CpqQuoteWithLines | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly lines = computed(() => this.quote()?.items ?? []);
  protected readonly showCosts = computed(() =>
    this.lines().some(
      (line) => line.cost_price !== undefined || line.margin_percentage !== undefined,
    ),
  );

  constructor() {
    effect((onCleanup) => {
      const id = this.quoteId();
      this.loading.set(true);
      this.failed.set(false);
      const subscription = this.api.getQuote(id).subscribe({
        next: (res) => {
          this.quote.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }
}
