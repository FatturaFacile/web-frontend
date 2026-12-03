import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Art165Statement } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Read-only view of an Art. 165 TUIR statement: income, franchigia, IRPEF, Swiss tax and the resulting credit. */
@Component({
  selector: 'app-art165-statement-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzDescriptionsModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    @if (statement(); as s) {
      @if (!s.applicable) {
        <nz-alert class="mb-2" nzType="info" nzShowIcon [nzMessage]="'xborder.code.regime_not_applicable' | translate" />
      }
      @for (warning of s.warnings; track warning) {
        <nz-alert class="mb-2" nzType="warning" nzShowIcon [nzMessage]="'xborder.code.' + warning | translate" />
      }
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }" [nzTitle]="'xborder.art165.income' | translate">
        <nz-descriptions-item [nzTitle]="'xborder.art165.grossChf' | translate">{{ s.income.gross_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.grossEur' | translate">{{ s.income.gross_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.socialChf' | translate">{{ s.income.social_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.socialEur' | translate">{{ s.income.social_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.exchangeRate' | translate">
          {{ s.exchange_rate }}
          <nz-tag>{{ 'xborder.art165.rateSource.' + s.exchange_rate_source | translate }}</nz-tag>
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.franchigia' | translate">{{ s.franchigia_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.taxableBase' | translate">{{ s.taxable_base_eur }}</nz-descriptions-item>
      </nz-descriptions>

      <nz-descriptions class="mt-3" nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }" [nzTitle]="'xborder.art165.swissTax' | translate">
        <nz-descriptions-item [nzTitle]="'xborder.art165.theoretical100' | translate">{{ s.swiss_tax.theoretical_100_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.share' | translate">{{ s.swiss_tax.share_percent }}%</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.paidChf' | translate">{{ s.swiss_tax.paid_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.paidEur' | translate">{{ s.swiss_tax.paid_eur }}</nz-descriptions-item>
      </nz-descriptions>

      <h4 class="mt-3">{{ 'xborder.art165.irpef' | translate }}</h4>
      <nz-table #brackets [nzData]="s.irpef.brackets" [nzFrontPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'xborder.art165.bracketFrom' | translate }}</th>
            <th>{{ 'xborder.art165.bracketTo' | translate }}</th>
            <th>{{ 'xborder.art165.bracketRate' | translate }}</th>
            <th>{{ 'xborder.art165.bracketAmount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (b of brackets.data; track b.from) {
            <tr>
              <td>{{ b.from }}</td>
              <td>{{ b.to ?? '∞' }}</td>
              <td>{{ b.rate_percent }}%</td>
              <td>{{ b.amount_eur }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <nz-descriptions class="mt-3" nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }" [nzTitle]="'xborder.art165.result' | translate">
        <nz-descriptions-item [nzTitle]="'xborder.art165.irpefDue' | translate">{{ s.irpef.gross_due_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.irpefAttributable' | translate">{{ s.irpef.attributable_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.credit' | translate">{{ s.credit_art165_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.residual' | translate">{{ s.residual_irpef_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.excess' | translate">{{ s.excess_credit_eur }}</nz-descriptions-item>
      </nz-descriptions>

      @if (s.frozen; as frozen) {
        <nz-alert class="mt-2" nzType="success" nzShowIcon [nzMessage]="'xborder.art165.frozen' | translate" [nzDescription]="frozen.generated_at" />
      }
    }
  `,
})
export class Art165StatementViewComponent {
  readonly statement = input<Art165Statement | null>(null);
}
