import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BP_EFFECT_TYPES,
  BpAccountDefault,
  BpCastelletto,
  BpStampRule,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import { blankToNull, progressColor, toNumber } from './bills-portfolio.util';
import { SettingsStore } from './settings.store';

/**
 * Configuration of the portfolio (Mod 229): the castelletto ceiling of every bank, the stamp duty rules (the global ones are read-only, a company rule
 * overrides them) and the ledger accounts of the postings.
 */
@Component({
  selector: 'app-bp-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [SettingsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BILLS_PORTFOLIO_SETTINGS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'portfolio.settings.castelletto' | translate">
          <nz-table
            #banks
            [nzData]="store.castelletto()"
            nzSize="small"
            [nzFrontPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'portfolio.field.bank' | translate }}</th>
                <th scope="col">{{ 'portfolio.kpi.ceiling' | translate }}</th>
                <th scope="col">{{ 'portfolio.kpi.used' | translate }}</th>
                <th scope="col">{{ 'portfolio.kpi.castelletto' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (bank of banks.data; track bank.bank_account_id) {
                <tr [attr.data-bank]="bank.bank_account_id">
                  <td>
                    {{ bank.bank_name }}
                    <div class="sub">{{ bank.iban }}</div>
                  </td>
                  <td>
                    <nz-input-number
                      [ngModel]="ceilingOf(bank)"
                      (ngModelChange)="setCeilingInput(bank.bank_account_id, $event)"
                      [nzMin]="0"
                      [nzStep]="1000"
                      [nzPrecision]="2"
                      [attr.aria-label]="'portfolio.kpi.ceiling' | translate"
                    ></nz-input-number>
                  </td>
                  <td>
                    {{ bank.used_amount | money: bank.currency }}
                    <nz-progress
                      [nzPercent]="bank.utilization_percentage"
                      [nzStrokeColor]="stroke(bank.traffic_light)"
                      nzSize="small"
                    ></nz-progress>
                  </td>
                  <td>{{ bank.available_amount | money: bank.currency }}</td>
                  <td>
                    <button
                      nz-button
                      nzType="primary"
                      type="button"
                      data-test="save-ceiling"
                      [nzLoading]="store.saving()"
                      (click)="saveCeiling(bank)"
                    >
                      {{ 'portfolio.action.save' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'portfolio.settings.stamp' | translate">
          <div class="toolbar">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="new-rule"
              (click)="openRule(null)"
            >
              {{ 'portfolio.action.newRule' | translate }}
            </button>
          </div>
          <nz-table #rules [nzData]="store.stampRules()" nzSize="small" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'portfolio.field.country' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.type' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.stampRate' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.roundingUnit' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.validFrom' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.status' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (rule of rules.data; track rule.id) {
                <tr>
                  <td>{{ rule.country }}</td>
                  <td>{{ 'portfolio.effectType.' + rule.effect_type | translate }}</td>
                  <td>{{ rule.rate_per_mille }}‰</td>
                  <td>{{ rule.rounding_unit }}</td>
                  <td>{{ rule.valid_from }}</td>
                  <td>
                    @if (rule.is_global) {
                      <nz-tag>{{ 'portfolio.settings.global' | translate }}</nz-tag>
                    }
                    <nz-tag [nzColor]="rule.is_active ? 'green' : 'default'">{{
                      (rule.is_active ? 'portfolio.settings.active' : 'portfolio.settings.inactive')
                        | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <a
                      role="button"
                      tabindex="0"
                      (click)="openRule(rule)"
                      (keydown.enter)="openRule(rule)"
                    >
                      {{
                        (rule.is_global ? 'portfolio.action.override' : 'portfolio.action.edit')
                          | translate
                      }}
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'portfolio.settings.accounts' | translate">
          <nz-table
            #accounts
            [nzData]="store.accounts()"
            nzSize="small"
            [nzFrontPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'portfolio.field.role' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.accountCode' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.accountName' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.accountType' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (account of accounts.data; track account.role) {
                <tr [attr.data-role]="account.role">
                  <td>{{ 'portfolio.role.' + account.role | translate }}</td>
                  <td>{{ account.account_code }}</td>
                  <td>{{ account.account_name }}</td>
                  <td>
                    {{ 'portfolio.accountType.' + account.account_type | translate }} ·
                    {{ 'portfolio.normalBalance.' + account.normal_balance | translate }}
                  </td>
                  <td>
                    <a
                      role="button"
                      tabindex="0"
                      (click)="openAccount(account)"
                      (keydown.enter)="openAccount(account)"
                      >{{ 'portfolio.action.edit' | translate }}</a
                    >
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <!-- Stamp rule -->
    <nz-drawer
      [nzVisible]="ruleOpen()"
      [nzWidth]="480"
      [nzTitle]="'portfolio.settings.stamp' | translate"
      (nzOnClose)="ruleOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="ruleForm" class="grid" (submit)="$event.preventDefault()">
          <label class="field" for="bps-r-country">
            <span>{{ 'portfolio.field.country' | translate }}</span>
            <input id="bps-r-country" nz-input maxlength="2" formControlName="country" />
          </label>
          <label class="field" for="bps-r-type">
            <span>{{ 'portfolio.field.type' | translate }}</span>
            <nz-select nzId="bps-r-type" formControlName="effect_type">
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.effectType.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bps-r-rate">
            <span>{{ 'portfolio.field.stampRate' | translate }}</span>
            <nz-input-number
              nzId="bps-r-rate"
              formControlName="rate_per_mille"
              [nzMin]="0"
              [nzMax]="1000"
              [nzStep]="0.5"
              [nzPrecision]="4"
            ></nz-input-number>
          </label>
          <label class="field" for="bps-r-round">
            <span>{{ 'portfolio.field.roundingUnit' | translate }}</span>
            <nz-input-number
              nzId="bps-r-round"
              formControlName="rounding_unit"
              [nzMin]="0"
              [nzStep]="1"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bps-r-from">
            <span>{{ 'portfolio.field.validFrom' | translate }}</span>
            <input id="bps-r-from" nz-input type="date" formControlName="valid_from" />
          </label>
          <label class="field" for="bps-r-to">
            <span>{{ 'portfolio.field.validTo' | translate }}</span>
            <input id="bps-r-to" nz-input type="date" formControlName="valid_to" />
          </label>
          <label class="field wide" for="bps-r-ref">
            <span>{{ 'portfolio.field.legalReference' | translate }}</span>
            <input id="bps-r-ref" nz-input formControlName="legal_reference" />
          </label>
          <label class="field" for="bps-r-active">
            <span>{{ 'portfolio.settings.active' | translate }}</span>
            <nz-switch nzId="bps-r-active" formControlName="is_active"></nz-switch>
          </label>
        </form>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save-rule"
          [disabled]="ruleForm.invalid"
          [nzLoading]="store.saving()"
          (click)="saveRule()"
        >
          {{ 'portfolio.action.save' | translate }}
        </button>
      </ng-container>
    </nz-drawer>

    <!-- Account -->
    <nz-drawer
      [nzVisible]="accountOpen()"
      [nzWidth]="480"
      [nzTitle]="'portfolio.settings.accounts' | translate"
      (nzOnClose)="accountOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="accountForm" class="grid" (submit)="$event.preventDefault()">
          <label class="field wide" for="bps-a-role">
            <span>{{ 'portfolio.field.role' | translate }}</span>
            <input
              id="bps-a-role"
              nz-input
              readonly
              [value]="accountRole() ? ('portfolio.role.' + accountRole() | translate) : ''"
            />
          </label>
          <label class="field" for="bps-a-code">
            <span>{{ 'portfolio.field.accountCode' | translate }}</span>
            <input id="bps-a-code" nz-input formControlName="account_code" />
          </label>
          <label class="field" for="bps-a-name">
            <span>{{ 'portfolio.field.accountName' | translate }}</span>
            <input id="bps-a-name" nz-input formControlName="account_name" />
          </label>
          <label class="field" for="bps-a-type">
            <span>{{ 'portfolio.field.accountType' | translate }}</span>
            <nz-select nzId="bps-a-type" formControlName="account_type">
              @for (value of accountTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.accountType.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bps-a-balance">
            <span>{{ 'portfolio.field.normalBalance' | translate }}</span>
            <nz-select nzId="bps-a-balance" formControlName="normal_balance">
              @for (value of balances; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.normalBalance.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </form>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save-account"
          [disabled]="accountForm.invalid"
          [nzLoading]="store.saving()"
          (click)="saveAccount()"
        >
          {{ 'portfolio.action.save' | translate }}
        </button>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      margin-bottom: 12px;
    }
    .sub {
      color: #8c8c8c;
      font-size: 0.85em;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .wide {
      grid-column: 1 / -1;
    }
  `,
})
export class SettingsComponent implements OnInit {
  protected readonly store = inject(SettingsStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly types = BP_EFFECT_TYPES;
  protected readonly accountTypes: BpAccountDefault['account_type'][] = [
    'asset',
    'liability',
    'expense',
    'revenue',
  ];
  protected readonly balances: BpAccountDefault['normal_balance'][] = ['debit', 'credit'];
  protected readonly stroke = progressColor;
  protected readonly toNumber = toNumber;

  protected readonly ceilings = signal<Record<string, number>>({});
  protected readonly ruleOpen = signal(false);
  protected readonly accountOpen = signal(false);
  protected readonly accountRole = signal<string | null>(null);
  private editingRule: BpStampRule | null = null;

  protected readonly ruleForm = this.fb.group({
    country: ['IT', [Validators.required, Validators.minLength(2), Validators.maxLength(2)]],
    effect_type: ['PAGHERO' as (typeof BP_EFFECT_TYPES)[number], Validators.required],
    rate_per_mille: [0, Validators.required],
    rounding_unit: [100],
    valid_from: [''],
    valid_to: [''],
    legal_reference: [''],
    is_active: [true],
  });

  protected readonly accountForm = this.fb.group({
    account_code: ['', Validators.required],
    account_name: ['', Validators.required],
    account_type: ['asset' as BpAccountDefault['account_type'], Validators.required],
    normal_balance: ['debit' as BpAccountDefault['normal_balance'], Validators.required],
  });

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected ceilingOf(bank: BpCastelletto): number {
    return this.ceilings()[bank.bank_account_id] ?? toNumber(bank.ceiling_amount);
  }

  protected setCeilingInput(bankId: string, value: number | null): void {
    this.ceilings.update((current) => ({ ...current, [bankId]: value ?? 0 }));
  }

  protected async saveCeiling(bank: BpCastelletto): Promise<void> {
    const outcome = await this.store.setCeiling(bank.bank_account_id, this.ceilingOf(bank));
    reportOutcome(this.message, this.translate, outcome, 'portfolio.message.ceilingSaved');
  }

  protected openRule(rule: BpStampRule | null): void {
    this.editingRule = rule !== null && !rule.is_global ? rule : null;
    this.ruleForm.reset({
      country: rule?.country ?? 'IT',
      effect_type: rule?.effect_type ?? 'PAGHERO',
      rate_per_mille: toNumber(rule?.rate_per_mille),
      rounding_unit: toNumber(rule?.rounding_unit ?? 100),
      valid_from: rule?.valid_from ?? '',
      valid_to: rule?.valid_to ?? '',
      legal_reference: rule?.legal_reference ?? '',
      is_active: rule?.is_active ?? true,
    });
    this.ruleOpen.set(true);
  }

  protected async saveRule(): Promise<void> {
    const value = this.ruleForm.getRawValue();
    const outcome = await this.store.saveStampRule(this.editingRule?.id ?? null, {
      country: value.country.toUpperCase(),
      effect_type: value.effect_type,
      rate_per_mille: value.rate_per_mille,
      rounding_unit: value.rounding_unit,
      valid_from: blankToNull(value.valid_from),
      valid_to: blankToNull(value.valid_to),
      legal_reference: blankToNull(value.legal_reference),
      is_active: value.is_active,
    });
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.ruleSaved')) {
      this.ruleOpen.set(false);
    }
  }

  protected openAccount(account: BpAccountDefault): void {
    this.accountRole.set(account.role);
    this.accountForm.reset({
      account_code: account.account_code,
      account_name: account.account_name,
      account_type: account.account_type,
      normal_balance: account.normal_balance,
    });
    this.accountOpen.set(true);
  }

  protected async saveAccount(): Promise<void> {
    const role = this.accountRole();
    if (role === null) {
      return;
    }
    const outcome = await this.store.saveAccount(role, this.accountForm.getRawValue());
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.accountSaved')) {
      this.accountOpen.set(false);
    }
  }
}
