import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FiscalEngineStore } from './fiscal-engine.store';

/** Country fiscal engine workspace: VAT rates, stamp duty, and withholding tax lookups by supply date. */
@Component({
  selector: 'app-fiscal-engine-overview',
  styleUrl: './fiscal-engine.scss',
  providers: [FiscalEngineStore],
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'FISCAL_ENGINE.TITLE' | translate"
      [subtitle]="'FISCAL_ENGINE.SUBTITLE' | translate"
    >
      <ng-container ngProjectAs="[header-actions]">
        <a nz-button routerLink="/fiscal-engine/xml-check">
          {{ 'NAV.FISCAL_ENGINE_XML_CHECK' | translate }}
        </a>
        <a nz-button nzType="primary" routerLink="/fiscal-engine/rules">
          {{ 'NAV.FISCAL_ENGINE_RULES' | translate }}
        </a>
      </ng-container>
    </app-page-header>

    @if (store.error(); as errorKey) {
      <nz-alert
        class="fiscal-alert"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="errorKey | translate"
        (nzOnClose)="store.clearError()"
      />
    }

    <nz-card>
      <div class="fiscal-filters">
        <div class="fiscal-field">
          <label for="fe-country">{{ 'FISCAL_ENGINE.FIELDS.COUNTRY' | translate }}</label>
          <nz-select
            nzId="fe-country"
            [ngModel]="store.selectedCountry()"
            (ngModelChange)="onCountryChange($event)"
            [nzPlaceHolder]="'FISCAL_ENGINE.FIELDS.COUNTRY' | translate"
          >
            @for (code of store.countries(); track code) {
              <nz-option [nzValue]="code" [nzLabel]="code" />
            }
          </nz-select>
        </div>

        <div class="fiscal-field">
          <label for="fe-supply-date">{{ 'FISCAL_ENGINE.FIELDS.SUPPLY_DATE' | translate }}</label>
          <input
            id="fe-supply-date"
            nz-input
            type="date"
            [ngModel]="supplyDate()"
            (ngModelChange)="supplyDate.set($event)"
          />
        </div>

        <button
          nz-button
          nzType="primary"
          [disabled]="!store.selectedCountry()"
          [nzLoading]="store.loading()"
          (click)="loadVatRates()"
        >
          {{ 'FISCAL_ENGINE.ACTIONS.LOAD_VAT_RATES' | translate }}
        </button>
      </div>
    </nz-card>

    <div class="fiscal-grid">
      <nz-card [nzTitle]="'FISCAL_ENGINE.VAT.TITLE' | translate">
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.vatRates(); as vat) {
            <nz-table
              [nzData]="store.vatRateEntries()"
              [nzShowPagination]="false"
              nzSize="small"
            >
              <thead>
                <tr>
                  <th>{{ 'FISCAL_ENGINE.VAT.CODE' | translate }}</th>
                  <th>{{ 'FISCAL_ENGINE.VAT.RATE' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of store.vatRateEntries(); track entry.code) {
                  <tr>
                    <td><nz-tag>{{ entry.code }}</nz-tag></td>
                    <td>{{ entry.rate }}%</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <p class="fiscal-result">{{ vat.country }} — {{ vat.on }}</p>
          } @else {
            <nz-empty [nzNotFoundContent]="'FISCAL_ENGINE.EMPTY.VAT_RATES' | translate" />
          }
        </nz-spin>
      </nz-card>

      <nz-card [nzTitle]="'FISCAL_ENGINE.STAMP_DUTY.TITLE' | translate">
        <div class="fiscal-field">
          <label for="fe-stamp-amount">{{ 'FISCAL_ENGINE.FIELDS.AMOUNT' | translate }}</label>
          <input
            id="fe-stamp-amount"
            nz-input
            type="text"
            [ngModel]="stampAmount()"
            (ngModelChange)="stampAmount.set($event)"
            placeholder="0.00"
          />
        </div>
        <div class="fiscal-actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="!store.selectedCountry() || !stampAmount().trim()"
            [nzLoading]="store.loading()"
            (click)="calculateStampDuty()"
          >
            {{ 'FISCAL_ENGINE.ACTIONS.CALCULATE' | translate }}
          </button>
        </div>

        @if (store.stampDuty(); as duty) {
          <nz-descriptions class="fiscal-result" nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.STAMP_DUTY.DUE' | translate">
              <nz-tag [nzColor]="duty.due ? 'orange' : 'green'">
                {{ (duty.due ? 'FISCAL_ENGINE.COMMON.YES' : 'FISCAL_ENGINE.COMMON.NO') | translate }}
              </nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.FIELDS.AMOUNT' | translate">
              {{ duty.amount }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.STAMP_DUTY.THRESHOLD' | translate">
              {{ duty.threshold ?? '-' }}
            </nz-descriptions-item>
          </nz-descriptions>
        }
      </nz-card>

      <nz-card [nzTitle]="'FISCAL_ENGINE.WITHHOLDING.TITLE' | translate">
        <div class="fiscal-field">
          <label for="fe-wh-code">{{ 'FISCAL_ENGINE.FIELDS.RULE_CODE' | translate }}</label>
          <input
            id="fe-wh-code"
            nz-input
            type="text"
            [ngModel]="withholdingCode()"
            (ngModelChange)="withholdingCode.set($event)"
          />
        </div>
        <div class="fiscal-field">
          <label for="fe-wh-amount">{{ 'FISCAL_ENGINE.FIELDS.GROSS_AMOUNT' | translate }}</label>
          <input
            id="fe-wh-amount"
            nz-input
            type="text"
            [ngModel]="withholdingAmount()"
            (ngModelChange)="withholdingAmount.set($event)"
            placeholder="0.00"
          />
        </div>
        <div class="fiscal-actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="!store.selectedCountry() || !withholdingAmount().trim() || !withholdingCode().trim()"
            [nzLoading]="store.loading()"
            (click)="calculateWithholding()"
          >
            {{ 'FISCAL_ENGINE.ACTIONS.CALCULATE' | translate }}
          </button>
        </div>

        @if (store.withholding(); as wh) {
          <nz-descriptions class="fiscal-result" nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.WITHHOLDING.RATE' | translate">
              {{ wh.rate }}%
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.WITHHOLDING.WITHHELD' | translate">
              {{ wh.withheld }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.WITHHOLDING.NET' | translate">
              {{ wh.net }}
            </nz-descriptions-item>
          </nz-descriptions>
        }
      </nz-card>
    </div>
  `,
})
export class FiscalEngineOverviewComponent implements OnInit {
  protected readonly store = inject(FiscalEngineStore);
  protected readonly supplyDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly stampAmount = signal('');
  protected readonly withholdingCode = signal('');
  protected readonly withholdingAmount = signal('');

  ngOnInit(): void {
    void this.store.loadCountries().then(() => {
      const country = this.store.selectedCountry();
      if (country) {
        void this.store.loadVatRates(country, { on: this.supplyDate() });
      }
    });
  }

  onCountryChange(country: string): void {
    this.store.selectCountry(country);
    if (country) {
      void this.store.loadVatRates(country, { on: this.supplyDate() });
    }
  }

  loadVatRates(): void {
    const country = this.store.selectedCountry();
    if (!country) {
      return;
    }
    void this.store.loadVatRates(country, { on: this.supplyDate() });
  }

  calculateStampDuty(): void {
    const country = this.store.selectedCountry();
    if (!country || !this.stampAmount().trim()) {
      return;
    }
    void this.store.calculateStampDuty(country, {
      on: this.supplyDate(),
      amount: this.stampAmount().trim(),
    });
  }

  calculateWithholding(): void {
    const country = this.store.selectedCountry();
    if (!country || !this.withholdingAmount().trim() || !this.withholdingCode().trim()) {
      return;
    }
    void this.store.calculateWithholding(country, {
      on: this.supplyDate(),
      amount: this.withholdingAmount().trim(),
      code: this.withholdingCode().trim(),
    });
  }
}
