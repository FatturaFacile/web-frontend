import { ChangeDetectionStrategy, Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { SWISS_CANTONS, SWISS_VAT_METHODS, TaxpayerProfile } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { TaxpayerProfileStore } from './tax-payments.stores';
import { offsetsBlocked } from './tax-payments.util';

/** Fiscal identity of the company: F24 header, INPS / INAIL offices, the overdue tax rolls flag (Art. 37 DL 223/2006) and the Swiss canton, VAT method and debit IBAN. */
@Component({
  selector: 'app-tax-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [TaxpayerProfileStore],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAXPAY_PROFILE' | translate"
      [subtitle]="'TAXPAY.UI.profile_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="save-profile"
        (click)="save()"
      >
        {{ 'TAXPAY.UI.save' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-card nzSize="small" [nzTitle]="'TAXPAY.UI.section_it' | translate">
        <div class="form-grid" data-test="profile-it">
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_fiscal_code' | translate }}</span>
            <input nz-input data-test="fiscal-code" maxlength="16" [(ngModel)]="form.fiscal_code" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_vat_number' | translate }}</span>
            <input nz-input data-test="vat-number" [(ngModel)]="form.vat_number" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_taxpayer_name' | translate }}</span>
            <input nz-input data-test="taxpayer-name" [(ngModel)]="form.taxpayer_name" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_inps_matricola' | translate }}</span>
            <input nz-input [(ngModel)]="form.inps_matricola" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_inps_office' | translate }}</span>
            <input nz-input [(ngModel)]="form.inps_office_code" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_inail_office' | translate }}</span>
            <input nz-input [(ngModel)]="form.inail_office_code" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_inail_position' | translate }}</span>
            <input nz-input [(ngModel)]="form.inail_position" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_overdue_rolls' | translate }}</span>
            <input
              nz-input
              type="number"
              min="0"
              step="0.01"
              data-test="overdue-rolls"
              [(ngModel)]="form.overdue_tax_rolls_amount"
            />
            <span class="hint">{{ 'TAXPAY.UI.f_overdue_rolls_hint' | translate }}</span>
          </label>
        </div>
        @if (blocked()) {
          <nz-alert
            style="margin-top: 12px"
            data-test="rolls-warning"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'TAXPAY.UI.rolls_blocked_notice' | translate"
          ></nz-alert>
        }
      </nz-card>

      <nz-card
        nzSize="small"
        style="margin-top: 16px"
        [nzTitle]="'TAXPAY.UI.section_ch' | translate"
      >
        <div class="form-grid" data-test="profile-ch">
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_canton' | translate }}</span>
            <nz-select nzAllowClear nzShowSearch data-test="canton" [(ngModel)]="form.canton_code">
              @for (canton of cantons; track canton) {
                <nz-option [nzValue]="canton" [nzLabel]="canton"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_vat_method' | translate }}</span>
            <nz-select data-test="vat-method" [(ngModel)]="form.swiss_vat_method">
              @for (method of methods; track method) {
                <nz-option
                  [nzValue]="method"
                  [nzLabel]="'TAXPAY.V.vat.' + method | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_uid' | translate }}</span>
            <input nz-input [(ngModel)]="form.swiss_uid" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_debtor_iban' | translate }}</span>
            <input nz-input data-test="debtor-iban" [(ngModel)]="form.debtor_iban" />
          </label>
        </div>
      </nz-card>
    </nz-spin>
  `,
})
export class TaxProfileComponent implements OnInit {
  protected readonly store = inject(TaxpayerProfileStore);
  protected readonly cantons = SWISS_CANTONS;
  protected readonly methods = SWISS_VAT_METHODS;
  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);

  protected form: Partial<TaxpayerProfile> = {};

  constructor() {
    effect(() => {
      const profile = this.store.profile();
      if (profile) {
        this.form = { ...profile };
      }
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected blocked(): boolean {
    return offsetsBlocked(this.form.overdue_tax_rolls_amount);
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save({
      ...this.form,
      overdue_tax_rolls_amount: this.form.overdue_tax_rolls_amount ?? '0.00',
    });
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.saved', text: null }
        : { type: 'error', key: 'TAXPAY.UI.save_failed', text: outcome.problem?.detail ?? null },
    );
  }
}
