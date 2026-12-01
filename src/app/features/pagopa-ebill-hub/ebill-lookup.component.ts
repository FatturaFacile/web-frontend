import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { EbillHubLookupPayload } from '@core';
import { TranslatePipe } from '@shared';
import { PeBadgeComponent, PeContactSelectComponent, PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { EbillHubStore } from './pagopa-ebill.stores';
import { feedbackOf, PeFeedback } from './pagopa-ebill.util';

export type EbillLookupMode = 'customer' | 'email' | 'uid' | 'ebill_account_id';

/** Swiss UID in the printed form `CHE-123.456.789`. */
export const UID_PATTERN = /^CHE-\d{3}\.\d{3}\.\d{3}$/;

/** The request of the lookup widget: one criterion (customer, e-mail, UID or eBill account id) against one biller. */
export function lookupPayloadOf(
  mode: EbillLookupMode,
  value: string,
  billerId: string,
): EbillHubLookupPayload | null {
  const text = value.trim();
  if (!billerId || !text) {
    return null;
  }
  switch (mode) {
    case 'customer':
      return { biller_profile_id: billerId, customer_id: text };
    case 'email':
      return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text) ? { biller_profile_id: billerId, email: text } : null;
    case 'uid':
      return UID_PATTERN.test(text.toUpperCase())
        ? { biller_profile_id: billerId, uid: text.toUpperCase() }
        : null;
    default:
      return { biller_profile_id: billerId, ebill_account_id: text };
  }
}

/** Recipient discovery: asks the SIX Paynet directory (through the API) whether a customer can receive eBills, and lists the cached answers. */
@Component({
  selector: 'app-ebill-lookup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzRadioModule,
    NzSelectModule,
    NzTableModule,
    PeBadgeComponent,
    PeContactSelectComponent,
    PeFeedbackComponent,
    TranslatePipe,
  ],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-pe-feedback [feedback]="feedback()" scope="EBILL_HUB"></app-pe-feedback>
    <nz-card [nzTitle]="'EBILL_HUB.LOOKUP.title' | translate">
      <div class="toolbar" data-test="lookup-form">
        <div class="field">
          <label for="el-biller">{{ 'EBILL_HUB.FIELD.biller' | translate }}</label>
          <nz-select id="el-biller" data-test="lookup-biller" [ngModel]="billerId()" (ngModelChange)="billerId.set($event)">
            @for (biller of store.billers(); track biller.id) {
              <nz-option [nzValue]="biller.id" [nzLabel]="biller.biller_name + ' · ' + biller.biller_id"></nz-option>
            }
          </nz-select>
        </div>
        <nz-radio-group [ngModel]="mode()" (ngModelChange)="setMode($event)" [attr.aria-label]="'EBILL_HUB.LOOKUP.mode' | translate">
          <span nz-radio nzValue="customer">{{ 'EBILL_HUB.LOOKUP.byCustomer' | translate }}</span>
          <span nz-radio nzValue="email">{{ 'EBILL_HUB.LOOKUP.byEmail' | translate }}</span>
          <span nz-radio nzValue="uid">{{ 'EBILL_HUB.LOOKUP.byUid' | translate }}</span>
          <span nz-radio nzValue="ebill_account_id">{{ 'EBILL_HUB.LOOKUP.byAccount' | translate }}</span>
        </nz-radio-group>
        <div class="field">
          <label for="el-value">{{ ('EBILL_HUB.LOOKUP.mode_' + mode()) | translate }}</label>
          @if (mode() === 'customer') {
            <app-pe-contact-select inputId="el-value" [value]="value() || null" (valueChange)="value.set($event ?? '')"></app-pe-contact-select>
          } @else {
            <input nz-input id="el-value" data-test="lookup-value" [ngModel]="value()" (ngModelChange)="value.set($event)" />
          }
        </div>
        <button nz-button nzType="primary" data-test="lookup" [disabled]="!payload() || store.working()" [nzLoading]="store.working()" (click)="run()">
          {{ 'EBILL_HUB.BUTTON.lookup' | translate }}
        </button>
      </div>
      @if (mode() === 'uid' && value() && !payload()) {
        <p class="hint" data-test="uid-hint">{{ 'EBILL_HUB.LOOKUP.uidFormat' | translate }}</p>
      }

      @if (store.lookupResult(); as result) {
        <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="lookup-result">
          <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.subscription' | translate">
            <app-pe-badge kind="subscription" [value]="result.subscription_status"></app-pe-badge>
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.ebillAccount' | translate">{{ result.ebill_account_id || '-' }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.standingApproval' | translate">
            {{ (result.standing_approval_active ? 'EBILL_HUB.COMMON.yes' : 'EBILL_HUB.COMMON.no') | translate }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.lastVerified' | translate">{{ result.last_verified_at | date: 'medium' }}</nz-descriptions-item>
        </nz-descriptions>
      }
    </nz-card>

    <nz-table #table class="section-title" [nzData]="store.subscriptions()" nzSize="small" [nzPageSize]="10" data-test="subscription-table">
      <thead>
        <tr>
          <th>{{ 'EBILL_HUB.FIELD.ebillAccount' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.email' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.uid' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.subscription' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.lastVerified' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr>
            <td class="mono">{{ row.ebill_account_id || '-' }}</td>
            <td>{{ row.lookup_email }}</td>
            <td>{{ row.lookup_uid }}</td>
            <td><app-pe-badge kind="subscription" [value]="row.subscription_status"></app-pe-badge></td>
            <td>{{ row.last_verified_at | date: 'medium' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class EbillLookupComponent {
  protected readonly store = inject(EbillHubStore);

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly mode = signal<EbillLookupMode>('email');
  protected readonly value = signal('');
  protected readonly billerId = signal('');

  protected readonly payload = computed(() => lookupPayloadOf(this.mode(), this.value(), this.billerId()));

  protected setMode(mode: EbillLookupMode): void {
    this.mode.set(mode);
    this.value.set('');
  }

  protected async run(): Promise<void> {
    const payload = this.payload();
    if (!payload) {
      return;
    }
    this.feedback.set(feedbackOf(await this.store.lookup(payload), 'EBILL_HUB.FEEDBACK.lookupDone'));
  }
}
