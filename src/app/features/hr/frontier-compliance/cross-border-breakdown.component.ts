import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CrossBorderBreakdown, FrontierCrossBorderApiService, I18nService, PayslipRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../shared/hr-http.util';

/** Payslip of a frontier worker: Swiss gross, social deductions, theoretical 100% tax against the tax withheld, net pay and EUR values. */
@Component({
  selector: 'app-cross-border-breakdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzDescriptionsModule, NzInputNumberModule, NzSelectModule, NzTagModule, TranslatePipe],
  template: `
    <div class="flex gap-2 flex-wrap items-end mb-3">
      <div>
        <label for="xb-payslip">{{ 'xborder.field.payslip' | translate }}</label><br />
        <nz-select id="xb-payslip" class="w-field-lg" [ngModel]="payslipId()" (ngModelChange)="payslipId.set($event)">
          @for (p of payslips(); track p.id) {
            <nz-option [nzValue]="p.id" [nzLabel]="p.year + '-' + p.month" />
          }
        </nz-select>
      </div>
      <div>
        <label for="xb-rate">{{ 'xborder.field.exchangeRate' | translate }}</label><br />
        <nz-input-number id="xb-rate" [nzMin]="0" [nzStep]="0.0001" [ngModel]="rate()" (ngModelChange)="rate.set($event)" />
      </div>
      <button nz-button nzType="primary" [disabled]="!payslipId()" (click)="load()">{{ 'xborder.breakdown.load' | translate }}</button>
    </div>

    @if (breakdown(); as b) {
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }" [nzTitle]="'xborder.breakdown.title' | translate">
        <nz-descriptions-item [nzTitle]="'xborder.col.regime' | translate">
          @if (b.regime) {
            <nz-tag>{{ 'xborder.code.' + b.regime | translate }}</nz-tag>
          }
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.art165.exchangeRate' | translate">{{ b.exchange_rate }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.grossChf' | translate">{{ b.gross_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.grossEur' | translate">{{ b.gross_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.avs' | translate">{{ b.social.avs }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.alv' | translate">{{ b.social.alv }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.nbu' | translate">{{ b.social.nbu }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.ijm' | translate">{{ b.social.ijm }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.bvg' | translate">{{ b.social.bvg }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.socialTotal' | translate">{{ b.social.total }} / {{ b.social_total_eur }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.theoreticalTax' | translate">{{ b.theoretical_tax_100_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.withheldTax' | translate">
          {{ b.withheld_tax_chf }} ({{ b.swiss_share_percent }}%) / {{ b.withheld_tax_eur }}
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.netChf' | translate">{{ b.net_chf }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'xborder.breakdown.netEur' | translate">{{ b.net_eur }}</nz-descriptions-item>
      </nz-descriptions>
    }
  `,
})
export class CrossBorderBreakdownComponent {
  readonly employeeId = input.required<string>();
  readonly payslips = input<PayslipRecord[]>([]);

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly payslipId = signal<string | null>(null);
  protected readonly rate = signal<number | null>(null);
  protected readonly breakdown = signal<CrossBorderBreakdown | null>(null);

  protected load(): void {
    const payslip = this.payslipId();
    if (!payslip) {
      return;
    }
    this.api.getBreakdown(this.employeeId(), payslip, this.rate()).subscribe({
      next: (res) => this.breakdown.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }
}
