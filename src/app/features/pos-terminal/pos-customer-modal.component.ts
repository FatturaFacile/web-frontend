import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { PosOfflineDbService } from './pos-offline-db.service';
import { errorMessageOf, PosTerminalFacade } from './pos-terminal.facade';
import { PosCustomer } from './pos-terminal.models';
import { PosCustomerFormError, validateCustomerForm } from './pos-util';

/** Offline customer search plus the quick-create form (IT: P.IVA, CF, SDI/PEC; CH: UID/MWST and address). */
@Component({
  selector: 'app-pos-customer-modal',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.customer.title' | translate"
      [nzFooter]="null"
      nzWidth="640px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (!creating()) {
          <input
            nz-input
            nzSize="large"
            type="search"
            id="pos-customer-search"
            data-testid="customer-search"
            [placeholder]="'POSTERMINAL.UI.customer.search' | translate"
            [attr.aria-label]="'POSTERMINAL.UI.customer.search' | translate"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
          />
          <ul class="results" data-testid="customer-results">
            @for (customer of results(); track customer.id) {
              <li>
                <button
                  type="button"
                  class="result"
                  data-testid="customer-result"
                  (click)="pick(customer)"
                >
                  <strong>{{ customer.display_name }}</strong>
                  <span class="muted">{{ identifier(customer) }}</span>
                  @if (customer.pending) {
                    <nz-tag nzColor="orange">{{
                      'POSTERMINAL.UI.cart.offlineCustomer' | translate
                    }}</nz-tag>
                  }
                </button>
              </li>
            } @empty {
              <li class="muted empty">{{ 'POSTERMINAL.UI.customer.noResults' | translate }}</li>
            }
          </ul>
          <button
            nz-button
            nzType="primary"
            nzSize="large"
            type="button"
            data-testid="new-customer"
            (click)="startCreate()"
          >
            {{ 'POSTERMINAL.UI.customer.new' | translate }}
          </button>
        } @else {
          <form [formGroup]="form" class="form" (ngSubmit)="save()" data-testid="customer-form">
            <div class="kind">
              <button
                nz-button
                type="button"
                [nzType]="form.controls.isCompany.value ? 'primary' : 'default'"
                (click)="form.controls.isCompany.setValue(true)"
              >
                {{ 'POSTERMINAL.UI.customer.company' | translate }}
              </button>
              <button
                nz-button
                type="button"
                [nzType]="form.controls.isCompany.value ? 'default' : 'primary'"
                (click)="form.controls.isCompany.setValue(false)"
              >
                {{ 'POSTERMINAL.UI.customer.person' | translate }}
              </button>
            </div>

            @if (form.controls.isCompany.value) {
              <div class="field">
                <label for="pos-c-company">{{
                  'POSTERMINAL.UI.customer.companyName' | translate
                }}</label>
                <input nz-input id="pos-c-company" formControlName="company_name" />
              </div>
            } @else {
              <div class="two">
                <div class="field">
                  <label for="pos-c-first">{{
                    'POSTERMINAL.UI.customer.firstName' | translate
                  }}</label>
                  <input nz-input id="pos-c-first" formControlName="first_name" />
                </div>
                <div class="field">
                  <label for="pos-c-last">{{
                    'POSTERMINAL.UI.customer.lastName' | translate
                  }}</label>
                  <input nz-input id="pos-c-last" formControlName="last_name" />
                </div>
              </div>
            }

            @if (facade.jurisdiction() === 'IT') {
              <div class="two">
                <div class="field">
                  <label for="pos-c-vat">{{
                    'POSTERMINAL.UI.customer.vatNumber' | translate
                  }}</label>
                  <input nz-input id="pos-c-vat" formControlName="vat_number" />
                </div>
                <div class="field">
                  <label for="pos-c-cf">{{
                    'POSTERMINAL.UI.customer.fiscalCode' | translate
                  }}</label>
                  <input nz-input id="pos-c-cf" formControlName="fiscal_code" />
                </div>
              </div>
              <div class="two">
                <div class="field">
                  <label for="pos-c-sdi">{{ 'POSTERMINAL.UI.customer.sdiCode' | translate }}</label>
                  <input nz-input id="pos-c-sdi" formControlName="sdi_code" />
                </div>
                <div class="field">
                  <label for="pos-c-pec">{{ 'POSTERMINAL.UI.customer.pec' | translate }}</label>
                  <input nz-input id="pos-c-pec" formControlName="pec" />
                </div>
              </div>
            } @else {
              <div class="field">
                <label for="pos-c-uid">{{ 'POSTERMINAL.UI.customer.uidNumber' | translate }}</label>
                <input nz-input id="pos-c-uid" formControlName="uid_number" />
              </div>
              <div class="field">
                <label for="pos-c-address">{{
                  'POSTERMINAL.UI.customer.address' | translate
                }}</label>
                <input nz-input id="pos-c-address" formControlName="address" />
              </div>
            }

            <div class="field">
              <label for="pos-c-email">{{ 'POSTERMINAL.UI.customer.email' | translate }}</label>
              <input nz-input id="pos-c-email" type="email" formControlName="email" />
            </div>

            @for (error of errors(); track error) {
              <nz-alert
                nzType="error"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.customer.err.' + error | translate"
                data-testid="customer-error"
              />
            }
            @if (!facade.online()) {
              <nz-alert
                nzType="info"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.customer.offlineNote' | translate"
              />
            }

            <div class="actions">
              <button nz-button type="button" (click)="creating.set(false)">
                {{ 'POSTERMINAL.UI.customer.back' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="submit"
                [disabled]="saving()"
                data-testid="save-customer"
              >
                {{ 'POSTERMINAL.UI.customer.save' | translate }}
              </button>
            </div>
          </form>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .results {
      margin: 12px 0;
      padding: 0;
      list-style: none;
      max-height: 40vh;
      overflow-y: auto;
    }
    .result {
      width: 100%;
      display: flex;
      gap: 12px;
      align-items: center;
      min-height: 52px;
      padding: 8px 12px;
      text-align: left;
      cursor: pointer;
      color: inherit;
      border: 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      background: transparent;
    }
    .result:hover,
    .result:focus-visible {
      background: var(--ant-color-primary-bg, #e6f4ff);
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .empty {
      padding: 16px;
      text-align: center;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .two {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .kind,
    .actions {
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
  `,
})
export class PosCustomerModalComponent {
  protected readonly facade = inject(PosTerminalFacade);
  private readonly db = inject(PosOfflineDbService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly open = input(false);
  readonly selected = output<PosCustomer>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly errors = signal<PosCustomerFormError[]>([]);

  protected readonly results = computed(() => {
    this.facade.catalog();
    return this.db.searchCustomers(this.query());
  });

  protected readonly form = this.fb.group({
    isCompany: this.fb.control(true),
    company_name: this.fb.control(''),
    first_name: this.fb.control(''),
    last_name: this.fb.control(''),
    vat_number: this.fb.control(''),
    fiscal_code: this.fb.control(''),
    sdi_code: this.fb.control(''),
    pec: this.fb.control(''),
    uid_number: this.fb.control(''),
    address: this.fb.control(''),
    email: this.fb.control(''),
  });

  private readonly resetOnOpen = effect(() => {
    if (this.open()) {
      this.query.set('');
      this.creating.set(false);
      this.errors.set([]);
    }
  });

  protected identifier(customer: PosCustomer): string {
    return [customer.vat_number, customer.fiscal_code, customer.uid_number]
      .filter(Boolean)
      .join(' · ');
  }

  protected pick(customer: PosCustomer): void {
    this.selected.emit(customer);
  }

  protected startCreate(): void {
    this.form.reset({ isCompany: true });
    this.errors.set([]);
    this.creating.set(true);
  }

  protected async save(): Promise<void> {
    const values = this.form.getRawValue();
    const errors = validateCustomerForm(values, this.facade.jurisdiction());
    this.errors.set(errors);
    if (errors.length > 0) {
      return;
    }

    this.saving.set(true);
    try {
      const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());
      const customer = await this.facade.createCustomer({
        isCompany: values.isCompany,
        company_name: orNull(values.company_name),
        first_name: orNull(values.first_name),
        last_name: orNull(values.last_name),
        vat_number: orNull(values.vat_number),
        fiscal_code: orNull(values.fiscal_code),
        sdi_code: orNull(values.sdi_code),
        pec: orNull(values.pec),
        uid_number: orNull(values.uid_number),
        address: orNull(values.address),
        email: orNull(values.email),
        country: this.facade.jurisdiction(),
      });
      this.selected.emit(customer);
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.customer.saveFailed'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
