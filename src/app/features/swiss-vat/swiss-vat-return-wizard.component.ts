import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  I18nService,
  PermissionsService,
  SwissVatApiService,
  SwissVatFrequency,
  SwissVatMethod,
  SwissVatReturn,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { downloadBlob } from '../accounting/tax/tax-report.utils';
import { SwissVatStore } from './swiss-vat.store';
import {
  canAdvanceFromValidation,
  maxPeriodNumber,
  SWISS_VAT_WIZARD_STEPS,
  wizardStepForStatus,
} from './swiss-vat.util';

/**
 * Swiss VAT return wizard: period selection, calculation, validation (quadratura and SuisseTax XSD), finalisation and
 * SuisseTax XML export. Uses the shared {@link SwissVatStore}; the host page provides it.
 */
@Component({
  selector: 'app-swiss-vat-return-wizard',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzStepsModule,
    NzTagModule,
    MoneyPipe,
    TranslatePipe,
  ],
  template: `
    <nz-card [nzTitle]="'swissVat.wizard.title' | translate" class="mb-4" data-testid="ch-vat-wizard">
      <nz-steps class="mb-4" nzSize="small" [nzCurrent]="step()">
        @for (name of stepNames; track name) {
          <nz-step [nzTitle]="('swissVat.wizard.step.' + name) | translate" />
        }
      </nz-steps>

      @switch (step()) {
        @case (0) {
          <p class="mb-3 opacity-80">{{ 'swissVat.wizard.periodHint' | translate }}</p>
          <div class="flex flex-wrap items-end gap-4">
            <label for="swiss-vat-returns-ctl-1" class="flex flex-col gap-1">
              <span>{{ 'swissVat.field.year' | translate }}</span>
              <nz-input-number
                nzId="swiss-vat-returns-ctl-1"
                data-testid="ch-vat-year"
                [nzMin]="2018"
                [nzMax]="2100"
                [ngModel]="year()"
                (ngModelChange)="year.set($event ?? year())"
              />
            </label>

            <label for="swiss-vat-returns-ctl-2" class="flex flex-col gap-1">
              <span>{{ 'swissVat.field.frequency' | translate }}</span>
              <nz-select
                nzId="swiss-vat-returns-ctl-2"
                data-testid="ch-vat-frequency"
                class="w-40"
                [ngModel]="periodType()"
                (ngModelChange)="onFrequencyChange($event)"
              >
                <nz-option nzValue="quarterly" [nzLabel]="'swissVat.freq.quarterly' | translate" />
                <nz-option nzValue="semiannual" [nzLabel]="'swissVat.freq.semiannual' | translate" />
                <nz-option nzValue="monthly" [nzLabel]="'swissVat.freq.monthly' | translate" />
              </nz-select>
            </label>

            <label for="swiss-vat-returns-ctl-3" class="flex flex-col gap-1">
              <span>{{ 'swissVat.field.period' | translate }}</span>
              <nz-input-number
                nzId="swiss-vat-returns-ctl-3"
                data-testid="ch-vat-period"
                [nzMin]="1"
                [nzMax]="maxPeriod()"
                [ngModel]="periodNumber()"
                (ngModelChange)="periodNumber.set($event ?? 1)"
              />
            </label>

            <label for="swiss-vat-returns-ctl-4" class="flex flex-col gap-1">
              <span>{{ 'swissVat.field.method' | translate }}</span>
              <nz-select
                nzId="swiss-vat-returns-ctl-4"
                data-testid="ch-vat-method"
                class="w-60"
                [ngModel]="method()"
                (ngModelChange)="method.set($event)"
              >
                <nz-option nzValue="effective" [nzLabel]="'swissVat.method.effective' | translate" />
                <nz-option nzValue="saldosteuersatz" [nzLabel]="'swissVat.method.saldosteuersatz' | translate" />
              </nz-select>
            </label>

            <button nz-button nzType="primary" type="button" data-testid="ch-vat-wizard-next" (click)="goTo(1)">
              {{ 'COMMON.NEXT' | translate }}
            </button>
          </div>
        }
        @case (1) {
          <p class="mb-3 opacity-80">{{ 'swissVat.wizard.calculateHint' | translate }}</p>
          <div class="flex flex-wrap gap-2">
            <button nz-button type="button" (click)="goTo(0)">{{ 'COMMON.BACK' | translate }}</button>
            @if (canWrite()) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="ch-vat-calculate-btn"
                [nzLoading]="store.saving()"
                (click)="calculate()"
              >
                {{ 'swissVat.action.calculate' | translate }}
              </button>
            } @else {
              <nz-alert nzType="info" nzShowIcon [nzMessage]="'swissVat.wizard.readOnly' | translate" />
            }
          </div>
        }
        @case (2) {
          @if (returnRow(); as ret) {
            <div class="mb-3 flex flex-wrap items-center gap-3" data-testid="ch-vat-wizard-summary">
              <strong>{{ ret.period_label }}</strong>
              <nz-tag>{{ ('swissVat.status.' + ret.status) | translate }}</nz-tag>
              <span>{{ 'swissVat.kpi.payable' | translate }}:</span>
              <strong>{{ ret.box_500_payable_amount | money: ret.currency }}</strong>
            </div>
          }
          <p class="mb-3 opacity-80">{{ 'swissVat.wizard.validateHint' | translate }}</p>
          @if (store.reconciliation(); as recon) {
            <nz-alert
              class="mb-3"
              nzShowIcon
              [nzType]="recon.quadratura_passed ? 'success' : 'error'"
              [nzMessage]="(recon.quadratura_passed ? 'swissVat.quadratura.passed' : 'swissVat.quadratura.failed') | translate"
            />
          }
          @if (store.xmlValidation(); as val) {
            <nz-alert
              class="mb-3"
              nzShowIcon
              [nzType]="val.valid ? 'success' : 'error'"
              [nzMessage]="(val.valid ? 'swissVat.xsd.valid' : 'swissVat.xsd.invalid') | translate"
              [nzDescription]="val.errors.join(' | ')"
            />
          }
          <div class="flex flex-wrap gap-2">
            <button nz-button type="button" (click)="restart()">{{ 'swissVat.wizard.restart' | translate }}</button>
            @if (returnRow(); as ret) {
              <a nz-button [routerLink]="['/swiss-vat/reconciliation', ret.id]">{{ 'swissVat.action.openReconciliation' | translate }}</a>
            }
            <button
              nz-button
              type="button"
              data-testid="ch-validate-xsd-btn"
              [nzLoading]="store.saving()"
              (click)="validate()"
            >
              {{ 'swissVat.action.validateXsd' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="ch-vat-wizard-to-finalize"
              [disabled]="!canAdvance()"
              (click)="goTo(3)"
            >
              {{ 'COMMON.NEXT' | translate }}
            </button>
          </div>
          @if (!canAdvance()) {
            <p class="mt-2 text-xs opacity-70">{{ 'swissVat.wizard.validateBlocked' | translate }}</p>
          }
        }
        @case (3) {
          <p class="mb-3 opacity-80">{{ 'swissVat.wizard.finalizeHint' | translate }}</p>
          <div class="flex flex-wrap gap-2">
            <button nz-button type="button" (click)="goTo(2)">{{ 'COMMON.BACK' | translate }}</button>
            @if (canWrite()) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="ch-vat-wizard-finalize"
                nz-popconfirm
                [nzPopconfirmTitle]="'swissVat.action.finalize' | translate"
                [nzLoading]="store.saving()"
                (nzOnConfirm)="finalize()"
              >
                {{ 'swissVat.action.finalize' | translate }}
              </button>
            }
          </div>
        }
        @case (4) {
          <p class="mb-3 opacity-80">{{ 'swissVat.wizard.exportHint' | translate }}</p>
          <div class="flex flex-wrap gap-2">
            <button nz-button type="button" (click)="restart()">{{ 'swissVat.wizard.restart' | translate }}</button>
            @if (canWrite()) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="ch-vat-wizard-export"
                [nzLoading]="store.saving()"
                (click)="exportXml()"
              >
                {{ 'swissVat.action.exportXml' | translate }}
              </button>
            }
          </div>
        }
      }
    </nz-card>
  `,
})
export class SwissVatReturnWizardComponent {
  readonly store = inject(SwissVatStore);
  private readonly api = inject(SwissVatApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);

  protected readonly stepNames = SWISS_VAT_WIZARD_STEPS;
  readonly step = signal(0);
  readonly returnRow = signal<SwissVatReturn | null>(null);
  readonly year = signal(new Date().getFullYear());
  readonly periodType = signal<SwissVatFrequency>('quarterly');
  readonly periodNumber = signal(1);
  readonly method = signal<SwissVatMethod>('effective');
  readonly maxPeriod = computed(() => maxPeriodNumber(this.periodType()));
  readonly canWrite = computed(() => this.permissions.hasAccess('swiss_vat', 'write'));
  readonly canAdvance = computed(() =>
    canAdvanceFromValidation(this.store.reconciliation()?.quadratura_report, this.store.xmlValidation()),
  );

  /** Pre-selects frequency and method from the VAT configuration. */
  applyConfig(frequency: SwissVatFrequency, method: SwissVatMethod): void {
    this.periodType.set(frequency);
    this.method.set(method);
  }

  onFrequencyChange(freq: SwissVatFrequency): void {
    this.periodType.set(freq);
    const max = maxPeriodNumber(freq);
    if (this.periodNumber() > max) {
      this.periodNumber.set(max);
    }
  }

  goTo(index: number): void {
    this.step.set(index);
  }

  restart(): void {
    this.returnRow.set(null);
    this.step.set(0);
  }

  /** Continues an existing return at the step that matches its status. */
  async resume(row: SwissVatReturn): Promise<void> {
    this.returnRow.set(row);
    await this.store.loadReconciliationWorkspace(row.id);
    this.step.set(wizardStepForStatus(row.status));
  }

  async calculate(): Promise<void> {
    try {
      const created = await this.store.calculateReturn({
        fiscal_year: this.year(),
        period_type: this.periodType(),
        period_number: this.periodNumber(),
        accounting_method: this.method(),
      });
      this.message.success(`${created.period_label} — ${this.i18n.translate('swissVat.status.' + created.status)}`);
      await this.resume(created);
      this.step.set(2);
    } catch {
      this.message.error(this.i18n.translate('swissVat.quadratura.failed'));
    }
  }

  async validate(): Promise<void> {
    const ret = this.returnRow();
    if (!ret) {
      return;
    }
    try {
      const res = await this.store.validateXml(ret.id);
      this.message[res.valid ? 'success' : 'error'](this.i18n.translate(res.valid ? 'swissVat.xsd.valid' : 'swissVat.xsd.invalid'));
    } catch {
      this.message.error(this.i18n.translate('swissVat.xsd.invalid'));
    }
  }

  async finalize(): Promise<void> {
    const ret = this.returnRow();
    if (!ret) {
      return;
    }
    try {
      const done = await this.store.finalizeReturn(ret.id);
      this.returnRow.set(done);
      this.message.success(this.i18n.translate('swissVat.status.finalized'));
      this.step.set(4);
    } catch {
      this.message.error(this.i18n.translate('swissVat.wizard.finalizeFailed'));
    }
  }

  async exportXml(): Promise<void> {
    const ret = this.returnRow();
    if (!ret) {
      return;
    }
    try {
      const exp = await this.store.exportXml(ret.id);
      const blob = await firstValueFrom(this.api.downloadExportXml(exp.id));
      downloadBlob(blob, exp.file_name);
      this.message.success(this.i18n.translate('swissVat.wizard.exported'));
    } catch {
      this.message.error(this.i18n.translate('swissVat.wizard.exportFailed'));
    }
  }
}
