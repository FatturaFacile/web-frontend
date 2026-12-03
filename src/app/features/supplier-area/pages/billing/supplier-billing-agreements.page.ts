import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { agreementStatusColor, SelfBillingAgreement } from '../../domain/billing.model';
import { BillingStore } from '../../state/rating-billing.stores';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/self-billing/agreements`: the self-billing agreements the buyer opened with the supplier. The supplier
 * reads the terms and accepts them electronically (once only: the time and address of the acceptance are recorded).
 */
@Component({
  selector: 'app-supplier-billing-agreements-page',
  imports: [NzAlertModule, NzButtonModule, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  providers: [BillingStore],
  template: `
    <h1>{{ 'SELF_BILLING.PAGE_TITLE.PORTAL_AGREEMENTS' | st }}</h1>

    <app-supplier-state
      [loading]="store.agreementsLoading()"
      [error]="store.agreementsError()"
      [empty]="store.agreements().length === 0"
      emptyKey="SELF_BILLING.MESSAGE.EMPTY_AGREEMENTS"
      (retry)="store.loadAgreements()"
    >
      @for (agreement of store.agreements(); track agreement.id) {
        <article class="card" [attr.data-agreement]="agreement.agreementNumber">
          <header>
            <h2>{{ agreement.agreementNumber }}</h2>
            <app-supplier-tag
              prefix="SELF_BILLING.AGREEMENT_STATUS"
              [value]="agreement.status"
              [color]="statusColor(agreement.status)"
            />
          </header>
          <dl class="facts">
            <div>
              <dt>{{ 'SELF_BILLING.FIELD.FISCAL_REGIME' | st }}</dt>
              <dd>{{ 'SELF_BILLING.REGIME.' + agreement.fiscalRegime | st }}</dd>
            </div>
            @if (agreement.documentType) {
              <div>
                <dt>{{ 'SELF_BILLING.FIELD.DOCUMENT_TYPE' | st }}</dt>
                <dd>{{ 'SELF_BILLING.DOCUMENT_TYPE.' + agreement.documentType | st }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'SELF_BILLING.FIELD.SOURCE_TYPE' | st }}</dt>
              <dd>{{ 'SELF_BILLING.SOURCE_TYPE.' + agreement.sourceType | st }}</dd>
            </div>
            <div>
              <dt>{{ 'SELF_BILLING.FIELD.FREQUENCY' | st }}</dt>
              <dd>{{ 'SELF_BILLING.FREQUENCY.' + agreement.frequency | st }}</dd>
            </div>
            <div>
              <dt>{{ 'SELF_BILLING.FIELD.EFFECTIVE_FROM' | st }}</dt>
              <dd>{{ fmt.date(agreement.effectiveFrom) }}</dd>
            </div>
            @if (agreement.effectiveTo) {
              <div>
                <dt>{{ 'SELF_BILLING.FIELD.EFFECTIVE_TO' | st }}</dt>
                <dd>{{ fmt.date(agreement.effectiveTo) }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'SELF_BILLING.FIELD.CURRENCY' | st }}</dt>
              <dd>{{ agreement.currency }}</dd>
            </div>
            @if (agreement.paymentTermsDays !== null) {
              <div>
                <dt>{{ 'SELF_BILLING.FIELD.PAYMENT_TERMS_DAYS' | st }}</dt>
                <dd>{{ agreement.paymentTermsDays }}</dd>
              </div>
            }
            @if (agreement.numberingPrefix) {
              <div>
                <dt>{{ 'SELF_BILLING.FIELD.SERIES_PREFIX' | st }}</dt>
                <dd>{{ agreement.numberingPrefix }}</dd>
              </div>
            }
          </dl>

          @if (agreement.isAccepted) {
            <nz-alert
              nzType="success"
              nzShowIcon
              [nzMessage]="'SELF_BILLING.MESSAGE.ACCEPT_DONE' | st"
              [nzDescription]="acceptedText(agreement)"
            />
          } @else if (agreement.canAccept) {
            <div class="accept">
              <input
                type="checkbox"
                [id]="'accept-' + agreement.id"
                [checked]="confirmed() === agreement.id"
                (change)="toggle(agreement.id, $event)"
              />
              <label [for]="'accept-' + agreement.id">{{ 'SELF_BILLING.MESSAGE.ACCEPT_CONFIRM' | st }}</label>
            </div>
            @if (missing() === agreement.id) {
              <div class="field-error" role="alert">{{ 'SELF_BILLING.VALIDATION.ACCEPT_REQUIRED' | st }}</div>
            }
            <button
              nz-button
              nzType="primary"
              type="button"
              [nzLoading]="store.accepting() === agreement.id"
              (click)="accept(agreement)"
            >
              {{ 'SELF_BILLING.ACTION.ACCEPT_ONLINE' | st }}
            </button>
          }
        </article>
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
    .card {
      margin-bottom: 12px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
      display: grid;
      gap: 12px;
    }
    .card header {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .card h2 {
      margin: 0;
      font-size: 18px;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin: 0;
    }
    .facts dt {
      color: #595959;
      font-size: 13px;
    }
    .facts dd {
      margin: 0;
      font-weight: 600;
    }
    .accept {
      display: flex;
      gap: 8px;
      align-items: flex-start;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
  `,
})
export class SupplierBillingAgreementsPageComponent implements OnInit {
  protected readonly store = inject(BillingStore);
  protected readonly fmt = inject(SupplierFormat);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);

  protected readonly statusColor = agreementStatusColor;
  /** Agreement whose acceptance statement the supplier ticked. */
  protected readonly confirmed = signal<string | null>(null);
  /** Agreement the supplier tried to accept without ticking the statement. */
  protected readonly missing = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.loadAgreements();
  }

  protected acceptedText(agreement: SelfBillingAgreement): string {
    const parts: string[] = [];
    if (agreement.acceptedAt) {
      parts.push(`${this.translator.t('SELF_BILLING.FIELD.ACCEPTED_AT')}: ${this.fmt.dateTime(agreement.acceptedAt)}`);
    }
    if (agreement.acceptanceSignedOn) {
      parts.push(
        `${this.translator.t('SELF_BILLING.FIELD.ACCEPTANCE_SIGNED_ON')}: ${this.fmt.date(agreement.acceptanceSignedOn)}`,
      );
    }
    if (agreement.acceptanceReference) {
      parts.push(`${this.translator.t('SELF_BILLING.FIELD.ACCEPTANCE_REFERENCE')}: ${agreement.acceptanceReference}`);
    }
    return parts.join(' - ');
  }

  protected toggle(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.confirmed.set(checked ? id : null);
    if (checked) {
      this.missing.set(null);
    }
  }

  protected async accept(agreement: SelfBillingAgreement): Promise<void> {
    if (this.confirmed() !== agreement.id) {
      this.missing.set(agreement.id);
      return;
    }
    this.missing.set(null);
    const outcome = await this.store.accept(agreement);
    if (outcome.ok) {
      this.confirmed.set(null);
      this.message.success(this.translator.t('SELF_BILLING.MESSAGE.ACCEPT_DONE'));
    } else {
      this.message.error(outcome.message);
    }
  }
}
