import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CRM_APPROVER_ROLES,
  CRM_PRICING_RULE_TYPES,
  CrmApiService,
  CrmApproverRole,
  CrmDiscountThreshold,
  CrmExtensionApiService,
  CrmPartner,
  CrmPartnerTier,
  CrmPricingRule,
  CrmPricingRuleType,
  CrmQuoteConfiguration,
  CrmQuoteConfigurationRequest,
  CrmQuotePreview,
  I18nService,
  OpportunityResource,
  PermissionsService,
} from '@core';
import { IconActionDirective, ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';

/** CPQ: quote configurations with the discount approval flow, pricing rules and discount thresholds. */
@Component({
  selector: 'app-crm-cpq',
  imports: [
    FormsModule,
    IconActionDirective,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'CRMEXT.CPQ.TITLE' | translate" [subtitle]="'CRMEXT.CPQ.SUBTITLE' | translate">
      @if (canWrite()) {
        <button nz-button nzType="primary" type="button" appIconAction="create" (click)="openQuoteModal()"></button>
      }
    </app-page-header>

    <nz-card>
      <nz-tabs>
        <nz-tab [nzTitle]="'CRMEXT.CPQ.QUOTES' | translate">
          <nz-table [nzData]="quotes()" [nzLoading]="loading()" [nzFrontPagination]="false" nzSize="middle">
            <thead>
              <tr>
                <th>{{ 'CRMEXT.COMMON.NAME' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.QUANTITY' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.DISCOUNT' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.NET_TOTAL' | translate }}</th>
                <th>{{ 'CRMEXT.COMMON.STATUS' | translate }}</th>
                <th>{{ 'COMMON.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (quote of quotes(); track quote.id) {
                <tr>
                  <td>
                    {{ quote.name }}
                    @if (quote.status === 'rejected' && quote.decision_reason) {
                      <div class="hint">{{ quote.decision_reason }}</div>
                    }
                  </td>
                  <td>{{ quote.quantity }}</td>
                  <td>
                    {{ quote.discount_percent }}%
                    @if (quote.required_approver_role) {
                      <nz-tag nzColor="orange">{{ 'CRMEXT.CPQ.ROLE_' + quote.required_approver_role | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ quote.net_total }} {{ quote.currency }}</td>
                  <td><nz-tag>{{ 'CRMEXT.CPQ.STATUS_' + quote.status | translate }}</nz-tag></td>
                  <td>
                    @if (canWrite()) {
                      @if (quote.status === 'draft' || quote.status === 'rejected') {
                        <button nz-button nzSize="small" type="button" (click)="submitQuote(quote)">{{ 'CRMEXT.CPQ.SUBMIT' | translate }}</button>
                        <button nz-button nzType="text" nzSize="small" type="button" appIconAction="edit" (click)="openQuoteModal(quote)"></button>
                        <button nz-button nzType="text" nzDanger nzSize="small" type="button" appIconAction="delete" nz-popconfirm [nzPopconfirmTitle]="'CRMEXT.COMMON.CONFIRM_DELETE' | translate" (nzOnConfirm)="removeQuote(quote)"></button>
                      }
                      @if (quote.status === 'pending_approval') {
                        <button nz-button nzSize="small" type="button" (click)="approveQuote(quote)">{{ 'CRMEXT.COMMON.APPROVE' | translate }}</button>
                        <button nz-button nzSize="small" nzDanger type="button" (click)="askReject(quote)">{{ 'CRMEXT.COMMON.REJECT' | translate }}</button>
                      }
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'CRMEXT.CPQ.RULES' | translate">
          <div class="inline-form">
            <input nz-input [placeholder]="'CRMEXT.COMMON.NAME' | translate" [(ngModel)]="ruleName" />
            <input nz-input type="number" min="0" [placeholder]="'CRMEXT.CPQ.MIN_QUANTITY' | translate" [(ngModel)]="ruleMinQuantity" />
            <input nz-input type="number" min="0" max="100" [placeholder]="'CRMEXT.CPQ.DISCOUNT' | translate" [attr.aria-label]="'CRMEXT.CPQ.DISCOUNT' | translate" [(ngModel)]="ruleDiscount" />
            <nz-select [attr.aria-label]="'CRMEXT.CPQ.RULE_TYPE' | translate" [(ngModel)]="ruleType">
              @for (type of ruleTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'CRMEXT.CPQ.TYPE_' + type | translate"></nz-option>
              }
            </nz-select>
            <nz-select nzAllowClear [nzPlaceHolder]="'CRMEXT.CPQ.PARTNER_TIER' | translate" [attr.aria-label]="'CRMEXT.CPQ.PARTNER_TIER' | translate" [(ngModel)]="ruleTier">
              @for (tier of tiers(); track tier.id) {
                <nz-option [nzValue]="tier.code" [nzLabel]="tier.name"></nz-option>
              }
            </nz-select>
            <input nz-input type="number" min="1" max="9999" [placeholder]="'CRMEXT.CPQ.PRIORITY' | translate" [attr.aria-label]="'CRMEXT.CPQ.PRIORITY' | translate" [(ngModel)]="rulePriority" />
            <input nz-input type="date" [attr.aria-label]="'CRMEXT.CPQ.VALID_FROM' | translate" [(ngModel)]="ruleValidFrom" />
            <input nz-input type="date" [attr.aria-label]="'CRMEXT.CPQ.VALID_TO' | translate" [(ngModel)]="ruleValidTo" />
            <button nz-button nzType="primary" type="button" [disabled]="!canWrite() || ruleName.trim().length === 0" (click)="addRule()">{{ (ruleEditing() ? 'COMMON.SAVE' : 'CRMEXT.COMMON.ADD') | translate }}</button>
            @if (ruleEditing()) {
              <button nz-button type="button" appIconAction="cancel" (click)="resetRule()"></button>
            }
          </div>
          <nz-table [nzData]="rules()" [nzFrontPagination]="false" nzSize="middle">
            <thead>
              <tr>
                <th>{{ 'CRMEXT.COMMON.NAME' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.MIN_QUANTITY' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.DISCOUNT' | translate }}</th>
                <th>{{ 'COMMON.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (rule of rules(); track rule.id) {
                <tr>
                  <td>
                    {{ rule.name }}
                    <div class="hint">
                      {{ 'CRMEXT.CPQ.TYPE_' + rule.rule_type | translate }}
                      @if (rule.partner_tier_code) {
                        · {{ rule.partner_tier_code }}
                      }
                      @if (rule.valid_from || rule.valid_to) {
                        · {{ rule.valid_from }} – {{ rule.valid_to }}
                      }
                    </div>
                  </td>
                  <td>{{ rule.min_quantity }}</td>
                  <td>{{ rule.discount_percent }}%</td>
                  <td>
                    @if (canWrite()) {
                      <button nz-button nzType="text" nzSize="small" type="button" (click)="toggleRule(rule)">{{ (rule.is_active ? 'CRMEXT.COMMON.ACTIVE' : 'CRMEXT.COMMON.INACTIVE') | translate }}</button>
                      <button nz-button nzType="text" nzSize="small" type="button" appIconAction="edit" (click)="editRule(rule)"></button>
                      <button nz-button nzType="text" nzDanger nzSize="small" type="button" appIconAction="delete" nz-popconfirm [nzPopconfirmTitle]="'CRMEXT.COMMON.CONFIRM_DELETE' | translate" (nzOnConfirm)="removeRule(rule)"></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'CRMEXT.CPQ.THRESHOLDS' | translate">
          <div class="inline-form">
            <input nz-input type="number" min="0" max="100" [placeholder]="'CRMEXT.CPQ.FROM_DISCOUNT' | translate" [(ngModel)]="thresholdFrom" />
            <nz-select [(ngModel)]="thresholdRole">
              @for (role of approverRoles; track role) {
                <nz-option [nzValue]="role" [nzLabel]="'CRMEXT.CPQ.ROLE_' + role | translate"></nz-option>
              }
            </nz-select>
            <button nz-button nzType="primary" type="button" [disabled]="!canWrite() || thresholdFrom === null" (click)="addThreshold()">{{ (thresholdEditing() ? 'COMMON.SAVE' : 'CRMEXT.COMMON.ADD') | translate }}</button>
          </div>
          <nz-table [nzData]="thresholds()" [nzFrontPagination]="false" nzSize="middle">
            <thead>
              <tr>
                <th>{{ 'CRMEXT.CPQ.FROM_DISCOUNT' | translate }}</th>
                <th>{{ 'CRMEXT.CPQ.APPROVER' | translate }}</th>
                <th>{{ 'COMMON.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (threshold of thresholds(); track threshold.id) {
                <tr>
                  <td>{{ threshold.from_discount_percent }}%</td>
                  <td>{{ 'CRMEXT.CPQ.ROLE_' + threshold.approver_role | translate }}</td>
                  <td>
                    @if (canWrite()) {
                      <button nz-button nzType="text" nzSize="small" type="button" appIconAction="edit" (click)="editThreshold(threshold)"></button>
                      <button nz-button nzType="text" nzDanger nzSize="small" type="button" appIconAction="delete" nz-popconfirm [nzPopconfirmTitle]="'CRMEXT.COMMON.CONFIRM_DELETE' | translate" (nzOnConfirm)="removeThreshold(threshold)"></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-card>

    <nz-modal appModalActions okAction="save" [nzVisible]="quoteModalOpen()" [nzTitle]="(quoteEditing() ? 'CRMEXT.CPQ.EDIT_QUOTE' : 'CRMEXT.CPQ.NEW_QUOTE') | translate" [nzOkLoading]="saving()" [nzOkDisabled]="quoteName.trim().length === 0" (nzOnCancel)="quoteModalOpen.set(false)" (nzOnOk)="saveQuote()">
      <ng-container *nzModalContent>
        <label for="quote-name">{{ 'CRMEXT.COMMON.NAME' | translate }}</label>
        <input nz-input id="quote-name" maxlength="200" [(ngModel)]="quoteName" (ngModelChange)="preview()" />
        <label for="quote-quantity">{{ 'CRMEXT.CPQ.QUANTITY' | translate }}</label>
        <input nz-input id="quote-quantity" type="number" min="0" [(ngModel)]="quoteQuantity" (ngModelChange)="preview()" />
        <label for="quote-price">{{ 'CRMEXT.CPQ.UNIT_PRICE' | translate }}</label>
        <input nz-input id="quote-price" type="number" min="0" [(ngModel)]="quoteUnitPrice" (ngModelChange)="preview()" />
        <label for="quote-extra">{{ 'CRMEXT.CPQ.EXTRA_DISCOUNT' | translate }}</label>
        <input nz-input id="quote-extra" type="number" min="0" max="100" [(ngModel)]="quoteExtraDiscount" (ngModelChange)="preview()" />
        <label for="quote-currency">{{ 'CRMEXT.CPQ.CURRENCY' | translate }}</label>
        <input nz-input id="quote-currency" maxlength="3" [(ngModel)]="quoteCurrency" />
        <label for="quote-opportunity">{{ 'CRMEXT.CPQ.OPPORTUNITY' | translate }}</label>
        <nz-select nzId="quote-opportunity" nzShowSearch nzAllowClear [(ngModel)]="quoteOpportunityId">
          @for (opportunity of opportunities(); track opportunity.id) {
            <nz-option [nzValue]="opportunity.id" [nzLabel]="opportunity.name"></nz-option>
          }
        </nz-select>
        <label for="quote-partner">{{ 'CRMEXT.CPQ.PARTNER' | translate }}</label>
        <nz-select nzId="quote-partner" nzShowSearch nzAllowClear [(ngModel)]="quotePartnerId" (ngModelChange)="preview()">
          @for (partner of partners(); track partner.id) {
            <nz-option [nzValue]="partner.id" [nzLabel]="partner.name"></nz-option>
          }
        </nz-select>
        @if (quotePreview(); as p) {
          <p class="hint">
            {{ 'CRMEXT.CPQ.PREVIEW' | translate: { discount: p.discount_percent, net: p.net_total } }}
            @if (p.required_approver_role) {
              ({{ 'CRMEXT.CPQ.NEEDS' | translate }} {{ 'CRMEXT.CPQ.ROLE_' + p.required_approver_role | translate }})
            }
          </p>
        }
      </ng-container>
    </nz-modal>

    <nz-modal appModalActions okAction="save" [nzVisible]="rejecting() !== null" [nzTitle]="'CRMEXT.COMMON.REJECT_REASON' | translate" [nzOkLoading]="saving()" [nzOkDisabled]="reason.trim().length === 0" (nzOnCancel)="rejecting.set(null)" (nzOnOk)="reject()">
      <ng-container *nzModalContent>
        <label for="quote-reason">{{ 'CRMEXT.COMMON.REASON' | translate }}</label>
        <input nz-input id="quote-reason" maxlength="2000" [(ngModel)]="reason" />
      </ng-container>
    </nz-modal>
  `,
})
export class CpqComponent {
  private readonly api = inject(CrmExtensionApiService);
  private readonly crm = inject(CrmApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);
  protected readonly canWrite = computed(() => this.permissions.canWrite('crm'));

  protected readonly quotes = signal<CrmQuoteConfiguration[]>([]);
  protected readonly rules = signal<CrmPricingRule[]>([]);
  protected readonly thresholds = signal<CrmDiscountThreshold[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly quoteModalOpen = signal(false);
  protected readonly quotePreview = signal<CrmQuotePreview | null>(null);
  protected readonly rejecting = signal<CrmQuoteConfiguration | null>(null);
  protected readonly approverRoles = CRM_APPROVER_ROLES;
  protected readonly ruleTypes = CRM_PRICING_RULE_TYPES;
  protected readonly quoteEditing = signal<CrmQuoteConfiguration | null>(null);
  protected readonly ruleEditing = signal<CrmPricingRule | null>(null);
  protected readonly thresholdEditing = signal<CrmDiscountThreshold | null>(null);
  protected readonly tiers = signal<CrmPartnerTier[]>([]);
  protected readonly partners = signal<CrmPartner[]>([]);
  protected readonly opportunities = signal<OpportunityResource[]>([]);
  protected quoteCurrency = 'EUR';
  protected quoteOpportunityId: string | null = null;
  protected quotePartnerId: string | null = null;
  protected ruleType: CrmPricingRuleType = 'volume_discount';
  protected ruleTier: string | null = null;
  protected rulePriority = 100;
  protected ruleValidFrom = '';
  protected ruleValidTo = '';
  protected quoteName = '';
  protected quoteQuantity = 1;
  protected quoteUnitPrice = 0;
  protected quoteExtraDiscount = 0;
  protected ruleName = '';
  protected ruleMinQuantity = 0;
  protected ruleDiscount = 0;
  protected thresholdFrom: number | null = null;
  protected thresholdRole: CrmApproverRole = 'sales_manager';
  protected reason = '';

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getQuoteConfigurations().subscribe({ next: (res) => this.quotes.set(res.data ?? []), error: () => this.loading.set(false) });
    this.api.getPricingRules().subscribe({ next: (res) => this.rules.set(res.data ?? []) });
    this.api.getPartnerTiers().subscribe({ next: (res) => this.tiers.set(res.data ?? []) });
    this.api.getDiscountThresholds().subscribe({
      next: (res) => {
        this.thresholds.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private done(key: string): void {
    this.message.success(this.i18n.translate(key));
    this.load();
  }

  protected openQuoteModal(quote: CrmQuoteConfiguration | null = null): void {
    this.quoteEditing.set(quote);
    this.quoteName = quote?.name ?? '';
    this.quoteQuantity = Number(quote?.quantity ?? 1);
    this.quoteUnitPrice = Number(quote?.unit_price ?? 0);
    this.quoteExtraDiscount = Number(quote?.extra_discount_percent ?? 0);
    this.quoteCurrency = quote?.currency ?? 'EUR';
    this.quoteOpportunityId = quote?.opportunity_id ?? null;
    this.quotePartnerId = quote?.partner_id ?? null;
    this.quotePreview.set(null);
    this.quoteModalOpen.set(true);
    this.api.getPartners('active').subscribe({ next: (res) => this.partners.set(res.data ?? []) });
    this.crm.getOpportunities({ per_page: 100 }).subscribe({ next: (res) => this.opportunities.set(res.data ?? []) });
  }

  protected removeQuote(quote: CrmQuoteConfiguration): void {
    this.api.deleteQuoteConfiguration(quote.id).subscribe({ next: () => this.done('CRMEXT.COMMON.DELETED') });
  }

  private quotePayload(): CrmQuoteConfigurationRequest {
    const currency = this.quoteCurrency.trim().toUpperCase();
    return {
      name: this.quoteName.trim() || '-',
      quantity: Number(this.quoteQuantity) || 1,
      unit_price: Number(this.quoteUnitPrice) || 0,
      extra_discount_percent: Number(this.quoteExtraDiscount) || 0,
      ...(currency.length === 3 && currency !== (this.quoteEditing()?.currency ?? 'EUR') ? { currency } : {}),
      ...(this.quoteOpportunityId ? { opportunity_id: this.quoteOpportunityId } : {}),
      ...(this.quotePartnerId ? { partner_id: this.quotePartnerId } : {}),
    };
  }

  /** The API computes the rule discount, the total and the required approver; the form only shows it. */
  protected preview(): void {
    this.api.previewQuoteConfiguration(this.quotePayload()).subscribe({ next: (res) => this.quotePreview.set(res.data) });
  }

  protected saveQuote(): void {
    this.saving.set(true);
    const editing = this.quoteEditing();
    const request = editing ? this.api.updateQuoteConfiguration(editing.id, this.quotePayload()) : this.api.createQuoteConfiguration(this.quotePayload());
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.quoteModalOpen.set(false);
        this.done('CRMEXT.COMMON.SAVED');
      },
      error: () => this.saving.set(false),
    });
  }

  protected submitQuote(quote: CrmQuoteConfiguration): void {
    this.api.submitQuoteConfiguration(quote.id).subscribe({ next: () => this.done('CRMEXT.COMMON.DONE') });
  }

  protected approveQuote(quote: CrmQuoteConfiguration): void {
    this.api.approveQuoteConfiguration(quote.id).subscribe({ next: () => this.done('CRMEXT.COMMON.DONE') });
  }

  protected askReject(quote: CrmQuoteConfiguration): void {
    this.reason = '';
    this.rejecting.set(quote);
  }

  protected reject(): void {
    const quote = this.rejecting();
    if (quote === null) {
      return;
    }

    this.saving.set(true);
    this.api.rejectQuoteConfiguration(quote.id, this.reason.trim()).subscribe({
      next: () => {
        this.saving.set(false);
        this.rejecting.set(null);
        this.done('CRMEXT.COMMON.DONE');
      },
      error: () => this.saving.set(false),
    });
  }

  protected addRule(): void {
    const editing = this.ruleEditing();
    const payload = {
      name: this.ruleName.trim(),
      rule_type: this.ruleType,
      min_quantity: Number(this.ruleMinQuantity) || 0,
      discount_percent: Number(this.ruleDiscount) || 0,
      priority: Number(this.rulePriority) || 100,
      partner_tier_code: this.ruleTier,
      valid_from: this.ruleValidFrom || null,
      valid_to: this.ruleValidTo || null,
    };
    const request = editing ? this.api.updatePricingRule(editing.id, payload) : this.api.createPricingRule(payload);
    request.subscribe({
      next: () => {
        this.resetRule();
        this.done('CRMEXT.COMMON.SAVED');
      },
    });
  }

  protected editRule(rule: CrmPricingRule): void {
    this.ruleEditing.set(rule);
    this.ruleName = rule.name;
    this.ruleType = rule.rule_type;
    this.ruleMinQuantity = Number(rule.min_quantity);
    this.ruleDiscount = Number(rule.discount_percent);
    this.rulePriority = rule.priority;
    this.ruleTier = rule.partner_tier_code;
    this.ruleValidFrom = rule.valid_from ?? '';
    this.ruleValidTo = rule.valid_to ?? '';
  }

  protected resetRule(): void {
    this.ruleEditing.set(null);
    this.ruleName = '';
    this.ruleType = 'volume_discount';
    this.ruleMinQuantity = 0;
    this.ruleDiscount = 0;
    this.rulePriority = 100;
    this.ruleTier = null;
    this.ruleValidFrom = '';
    this.ruleValidTo = '';
  }

  protected toggleRule(rule: CrmPricingRule): void {
    this.api.updatePricingRule(rule.id, { is_active: !rule.is_active }).subscribe({ next: () => this.done('CRMEXT.COMMON.SAVED') });
  }

  protected removeRule(rule: CrmPricingRule): void {
    this.api.deletePricingRule(rule.id).subscribe({ next: () => this.done('CRMEXT.COMMON.DELETED') });
  }

  protected addThreshold(): void {
    if (this.thresholdFrom === null) {
      return;
    }

    const editing = this.thresholdEditing();
    const payload = { from_discount_percent: Number(this.thresholdFrom), approver_role: this.thresholdRole };
    const request = editing ? this.api.updateDiscountThreshold(editing.id, payload) : this.api.createDiscountThreshold(payload);
    request.subscribe({
      next: () => {
        this.thresholdEditing.set(null);
        this.thresholdFrom = null;
        this.done('CRMEXT.COMMON.SAVED');
      },
    });
  }

  protected editThreshold(threshold: CrmDiscountThreshold): void {
    this.thresholdEditing.set(threshold);
    this.thresholdFrom = Number(threshold.from_discount_percent);
    this.thresholdRole = threshold.approver_role;
  }

  protected removeThreshold(threshold: CrmDiscountThreshold): void {
    this.api.deleteDiscountThreshold(threshold.id).subscribe({ next: () => this.done('CRMEXT.COMMON.DELETED') });
  }
}
