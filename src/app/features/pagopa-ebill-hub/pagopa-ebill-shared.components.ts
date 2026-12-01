import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { ContactResource, contactDisplayName, CrmApiService, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import {
  centsToAmount,
  errorText,
  fdrColor,
  gpdColor,
  paymentColor,
  PeFeedback,
  PeScope,
  reconColor,
  subscriptionColor,
  txColor,
} from './pagopa-ebill.util';

/** Success or refusal of a write: the refusal is the dictionary text of the API code (`<scope>.ERR.<code>`). */
@Component({
  selector: 'app-pe-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule],
  template: `
    @if (feedback(); as item) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="item.type"
        [nzMessage]="text(item)"
      ></nz-alert>
    }
  `,
  styles: [':host{display:block}.feedback{margin-bottom:16px}'],
})
export class PeFeedbackComponent {
  private readonly i18n = inject(I18nService);

  readonly feedback = input<PeFeedback | null>(null);
  readonly scope = input<PeScope>('PAGOPA');

  protected text(item: PeFeedback): string {
    return item.type === 'success'
      ? this.i18n.translate(item.key)
      : errorText(item.outcome, (key, params) => this.i18n.translate(key, params), this.scope());
  }
}

export type PeBadgeKind =
  | 'gpd'
  | 'payment'
  | 'fdr'
  | 'recon'
  | 'tx'
  | 'subscription';

/** A status tag: always the dictionary label of the value, the colour is only a second signal. */
@Component({
  selector: 'app-pe-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, TranslatePipe],
  template: `
    <nz-tag [nzColor]="color()" [attr.data-test]="'badge-' + kind()">{{ labelKey() | translate }}</nz-tag>
  `,
})
export class PeBadgeComponent {
  readonly kind = input.required<PeBadgeKind>();
  readonly value = input.required<string>();

  protected readonly labelKey = computed(() => {
    const value = this.value();
    switch (this.kind()) {
      case 'gpd':
        return `PAGOPA.V.GPD_STATUS.${value}`;
      case 'payment':
        return `PAGOPA.V.PAYMENT_STATUS.${value}`;
      case 'fdr':
        return `PAGOPA.V.FDR_STATUS.${value}`;
      case 'recon':
        return `PAGOPA.V.RECON_STATE.${value}`;
      case 'tx':
        return `EBILL_HUB.V.TX_STATUS.${value}`;
      default:
        return `EBILL_HUB.V.SUB_STATUS.${value}`;
    }
  });

  // The value is validated by the API; the helpers fall back to the neutral colour for an unknown one.
  protected readonly color = computed(() => {
    const value = this.value();
    switch (this.kind()) {
      case 'gpd':
        return gpdColor(value as Parameters<typeof gpdColor>[0]);
      case 'payment':
        return paymentColor(value as Parameters<typeof paymentColor>[0]);
      case 'fdr':
        return fdrColor(value as Parameters<typeof fdrColor>[0]);
      case 'recon':
        return reconColor(value as Parameters<typeof reconColor>[0]);
      case 'tx':
        return txColor(value as Parameters<typeof txColor>[0]);
      default:
        return subscriptionColor(value as Parameters<typeof subscriptionColor>[0]);
    }
  });
}

/** An amount given in cents, shown in the currency of the document. */
@Component({
  selector: 'app-pe-amount',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe],
  template: `{{ amount() | currency: currency() }}`,
})
export class PeAmountComponent {
  readonly cents = input.required<number>();
  readonly currency = input('EUR');

  protected readonly amount = computed(() => centsToAmount(this.cents()));
}

/** Contact picker (server side search over the CRM contacts): the debtor of an eBill is a customer. */
@Component({
  selector: 'app-pe-contact-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="contact-select"
      [nzId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.contact-select{width:100%;min-width:220px}'],
})
export class PeContactSelectComponent {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('pe-contact');

  protected readonly contacts = signal<ContactResource[]>([]);

  constructor() {
    void this.search('');
  }

  protected label(contact: ContactResource): string {
    return contactDisplayName(contact);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getContacts({ search: term, per_page: 20 }));
      this.contacts.set(page.data);
    } catch {
      this.contacts.set([]);
    }
  }
}
