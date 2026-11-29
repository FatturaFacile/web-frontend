import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NuBill, NuItalianBill, NuSwissBill } from '@core';
import { TranslatePipe } from '@shared';
import { centsToAmount, isItalianBill, isSwissBill } from './nutrition.util';

/** Code of the contribution line of the API (its description is a code, the text comes from the dictionary). */
const CONTRIBUTION_LINE = 'social_security_contribution';

/**
 * Breakdown of an invoice preview. Italy: net fees, the integrative contribution of the fund (ENPAB 4 %, ENPAM 2 %), VAT (exempt under art. 10 no. 18 with
 * nature N4 for healthcare services), stamp duty and the total, with the Sistema TS applicability. Switzerland: the tariff 590 services with tax points,
 * the tax point value, VAT exemption and the total.
 */
@Component({
  selector: 'app-nutrition-billing-breakdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, NzTagModule, TranslatePipe],
  styleUrl: './nutrition.scss',
  template: `
    @if (italian(); as bill) {
      <table class="breakdown" data-test="breakdown-it">
        <thead>
          <tr>
            <th scope="col">{{ 'NUTRITION.BILL.description' | translate }}</th>
            <th scope="col" class="amount">{{ 'NUTRITION.BILL.amount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of bill.lines; track $index) {
            <tr>
              <td>
                @if (line.code === contributionCode) {
                  {{
                    'NUTRITION.BILL.contributionLine'
                      | translate
                        : { fund: bill.social_security_fund ?? '', rate: bill.social_security_rate }
                  }}
                } @else {
                  {{ line.description }}
                }
              </td>
              <td class="amount">{{ amount(line.amount_cents) | currency: bill.currency }}</td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr data-test="row-net">
            <th scope="row">{{ 'NUTRITION.BILL.net' | translate }}</th>
            <td class="amount">{{ amount(bill.net_cents) | currency: bill.currency }}</td>
          </tr>
          <tr data-test="row-contribution">
            <th scope="row">
              {{
                'NUTRITION.BILL.contribution'
                  | translate
                    : { fund: bill.social_security_fund ?? '—', rate: bill.social_security_rate }
              }}
            </th>
            <td class="amount">
              {{ amount(bill.social_security_cents) | currency: bill.currency }}
            </td>
          </tr>
          <tr data-test="row-vat">
            <th scope="row">
              @if (bill.vat_nature) {
                {{ 'NUTRITION.BILL.vatExempt' | translate: { nature: bill.vat_nature } }}
              } @else {
                {{ 'NUTRITION.BILL.vat' | translate: { rate: bill.vat_rate } }}
              }
            </th>
            <td class="amount">{{ amount(bill.vat_cents) | currency: bill.currency }}</td>
          </tr>
          <tr data-test="row-stamp">
            <th scope="row">{{ 'NUTRITION.BILL.stampDuty' | translate }}</th>
            <td class="amount">
              {{ amount(bill.stamp_duty_cents) | currency: bill.currency }}
              @if (bill.stamp_duty_cents > 0 && !bill.stamp_duty_charged) {
                <span class="hint">({{ 'NUTRITION.BILL.stampOnPractice' | translate }})</span>
              }
            </td>
          </tr>
          <tr class="total-row" data-test="row-total">
            <th scope="row">{{ 'NUTRITION.BILL.total' | translate }}</th>
            <td class="amount">{{ amount(bill.total_cents) | currency: bill.currency }}</td>
          </tr>
        </tfoot>
      </table>
      @if (bill.legal_reference) {
        <p class="hint" data-test="legal-reference">{{ bill.legal_reference }}</p>
      }
      <div class="tag-row">
        <nz-tag>{{ 'NUTRITION.V.SERVICE_KIND.' + bill.service_kind | translate }}</nz-tag>
        @if (bill.sistema_ts.applicable) {
          <nz-tag [nzColor]="bill.sistema_ts.opposition ? 'purple' : 'blue'" data-test="sistema-ts">
            {{
              (bill.sistema_ts.opposition
                ? 'NUTRITION.BILL.sistemaTsOpposed'
                : 'NUTRITION.BILL.sistemaTsApplies'
              ) | translate: { type: bill.sistema_ts.expense_type }
            }}
          </nz-tag>
        } @else {
          <nz-tag data-test="sistema-ts">{{ 'NUTRITION.BILL.sistemaTsNone' | translate }}</nz-tag>
        }
      </div>
    }

    @if (swiss(); as bill) {
      <table class="breakdown" data-test="breakdown-ch">
        <thead>
          <tr>
            <th scope="col">{{ 'NUTRITION.BILL.tariffCode' | translate }}</th>
            <th scope="col">{{ 'NUTRITION.BILL.description' | translate }}</th>
            <th scope="col" class="amount">{{ 'NUTRITION.BILL.units' | translate }}</th>
            <th scope="col" class="amount">{{ 'NUTRITION.BILL.quantity' | translate }}</th>
            <th scope="col" class="amount">{{ 'NUTRITION.BILL.taxPoints' | translate }}</th>
            <th scope="col" class="amount">{{ 'NUTRITION.BILL.amount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of bill.lines; track $index) {
            <tr>
              <td>{{ line.code }}</td>
              <td>{{ line.description }}</td>
              <td class="amount">{{ line.units }}</td>
              <td class="amount">{{ line.quantity }}</td>
              <td class="amount">{{ line.tax_points }}</td>
              <td class="amount">{{ amount(line.amount_cents) | currency: bill.currency }}</td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr data-test="row-point-value">
            <th scope="row" colspan="5">{{ 'NUTRITION.BILL.taxPointValue' | translate }}</th>
            <td class="amount">{{ bill.tax_point_value | number: '1.2-4' }}</td>
          </tr>
          <tr data-test="row-vat">
            <th scope="row" colspan="5">{{ 'NUTRITION.BILL.vatExemptCh' | translate }}</th>
            <td class="amount">{{ amount(bill.vat_cents) | currency: bill.currency }}</td>
          </tr>
          <tr class="total-row" data-test="row-total">
            <th scope="row" colspan="5">{{ 'NUTRITION.BILL.total' | translate }}</th>
            <td class="amount">{{ amount(bill.total_cents) | currency: bill.currency }}</td>
          </tr>
        </tfoot>
      </table>
    }
  `,
})
export class NutritionBillingBreakdownComponent {
  readonly bill = input.required<NuBill>();

  protected readonly contributionCode = CONTRIBUTION_LINE;
  protected readonly italian = computed<NuItalianBill | null>(() => {
    const bill = this.bill();
    return isItalianBill(bill) ? bill : null;
  });
  protected readonly swiss = computed<NuSwissBill | null>(() => {
    const bill = this.bill();
    return isSwissBill(bill) ? bill : null;
  });

  protected amount(cents: number): number {
    return centsToAmount(cents);
  }
}
