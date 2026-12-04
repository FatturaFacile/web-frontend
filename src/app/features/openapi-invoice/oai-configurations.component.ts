import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OAI_CONFIGURABLE_COUNTRIES,
  OaiAddress,
  OaiAnnuairePayload,
  OaiConfigurableCountry,
  OaiConfiguration,
  OaiConfigurationPayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiConfigurationsStore } from './oai-configurations.store';
import { OaiOutcome, OPENAPI_INVOICE_MODULE, prettyJson } from './openapi-invoice.util';

interface CreateForm {
  country: OaiConfigurableCountry;
  fiscal_id: string;
  vat_id: string;
  name: string;
  email: string;
  customer_invoice: boolean;
  supplier_invoice: boolean;
  receipts: boolean;
  e_receipts: boolean;
  legal_storage: boolean;
  street_address: string;
  street_number: string;
  zip_code: string;
  city: string;
  province: string;
  address_country: string;
  tax_code: string;
  password: string;
  pin: string;
  stores: string;
  bind_callbacks: boolean;
}

const BLANK_CREATE: CreateForm = {
  country: 'IT',
  fiscal_id: '',
  vat_id: '',
  name: '',
  email: '',
  customer_invoice: true,
  supplier_invoice: true,
  receipts: false,
  e_receipts: false,
  legal_storage: false,
  street_address: '',
  street_number: '',
  zip_code: '',
  city: '',
  province: '',
  address_country: '',
  tax_code: '',
  password: '',
  pin: '',
  stores: '',
  bind_callbacks: true,
};

interface AnnuaireForm {
  company_name: string;
  legal_form: string;
  registered_address: string;
  signatory_name: string;
  signatory_surname: string;
  signatory_title: string;
  signatory_email: string;
  place: string;
  start_date: string;
  proof: string;
  previous_name: string;
  previous_siren: string;
}

const BLANK_ANNUAIRE: AnnuaireForm = {
  company_name: '',
  legal_form: '',
  registered_address: '',
  signatory_name: '',
  signatory_surname: '',
  signatory_title: '',
  signatory_email: '',
  place: '',
  start_date: '',
  proof: '',
  previous_name: '',
  previous_siren: '',
};

/** Company configurations at OpenAPI.com: registration per country, flags, callbacks, Italian stores and cash registers, French Annuaire. */
@Component({
  selector: 'app-oai-configurations',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiConfigurationsStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_CONFIGURATIONS' | translate"
      [subtitle]="'openapiInvoice.hint.configurations' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="oai-c-country">
        <span>{{ 'openapiInvoice.filter.country' | translate }}</span>
        <nz-select
          nzId="oai-c-country"
          nzAllowClear
          [ngModel]="store.country()"
          (ngModelChange)="store.load($event)"
        >
          @for (country of countries; track country) {
            <nz-option
              [nzValue]="country"
              [nzLabel]="'openapiInvoice.country.' + country | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button
        nz-button
        type="button"
        data-test="sync"
        [nzLoading]="store.busy()"
        [disabled]="!canWrite"
        (click)="sync()"
      >
        {{ 'openapiInvoice.action.sync' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="create"
        [disabled]="!canWrite"
        (click)="openCreate()"
      >
        {{ 'openapiInvoice.action.registerCompany' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #list
        nzSize="small"
        [nzData]="store.configurations()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '960px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'openapiInvoice.column.country' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.company' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.fiscalId' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.services' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.callbacks' | translate }}</th>
            <th scope="col">{{ 'openapiInvoice.column.synced' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>
                <nz-tag>{{ row.country }}</nz-tag>
              </td>
              <td>
                {{ row.name }}<br /><span class="hint">{{ row.email }}</span>
              </td>
              <td class="mono">{{ row.fiscal_id }}</td>
              <td>
                @for (flag of flagsOf(row); track flag[0]) {
                  <nz-tag [nzColor]="flag[1] ? 'green' : 'default'">
                    {{ 'openapiInvoice.flag.' + flag[0] | translate }}
                  </nz-tag>
                }
                @if (!row.active) {
                  <nz-tag nzColor="red">{{ 'openapiInvoice.flag.inactive' | translate }}</nz-tag>
                }
              </td>
              <td>
                @if (row.webhooks_registered_at) {
                  <nz-tag nzColor="green">{{ row.api_configurations.length }}</nz-tag>
                  <span class="hint">{{ row.webhooks_registered_at | date: 'short' }}</span>
                } @else {
                  <nz-tag nzColor="gold">{{
                    'openapiInvoice.callbacks.notBound' | translate
                  }}</nz-tag>
                }
              </td>
              <td>{{ row.last_synced_at | date: 'short' }}</td>
              <td>
                <div class="inline">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="refresh"
                    (click)="refresh(row)"
                  >
                    {{ 'openapiInvoice.action.refresh' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="callbacks"
                    [disabled]="!canWrite"
                    (click)="bindCallbacks(row)"
                  >
                    {{ 'openapiInvoice.action.bindCallbacks' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit"
                    [disabled]="!canWrite"
                    (click)="openEdit(row)"
                  >
                    {{ 'openapiInvoice.action.edit' | translate }}
                  </button>
                  @if (row.country === 'IT') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="stores"
                      (click)="stores.set(row)"
                    >
                      {{ 'openapiInvoice.action.stores' | translate }}
                    </button>
                  }
                  @if (row.country === 'FR') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="annuaire"
                      (click)="openAnnuaire(row)"
                    >
                      {{ 'openapiInvoice.action.annuaire' | translate }}
                    </button>
                  }
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'openapiInvoice.confirm.deleteConfiguration' | translate"
                    [disabled]="!canWrite"
                    (nzOnConfirm)="remove(row)"
                  >
                    {{ 'openapiInvoice.action.delete' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <nz-empty
                  [nzNotFoundContent]="'openapiInvoice.empty.configurations' | translate"
                ></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="createOpen()"
      [nzTitle]="'openapiInvoice.title.registerCompany' | translate"
      [nzOkText]="'openapiInvoice.action.register' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="720"
      (nzOnCancel)="createOpen.set(false)"
      (nzOnOk)="create()"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <label class="field" for="oai-n-country">
            <span>{{ 'openapiInvoice.field.country' | translate }}</span>
            <nz-select
              nzId="oai-n-country"
              [ngModel]="createForm().country"
              (ngModelChange)="patchCreate({ country: $event })"
            >
              @for (country of countries; track country) {
                <nz-option
                  [nzValue]="country"
                  [nzLabel]="'openapiInvoice.country.' + country | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="oai-n-fiscal">
            <span>{{ 'openapiInvoice.field.fiscalId' | translate }}</span>
            <input
              nz-input
              id="oai-n-fiscal"
              [ngModel]="createForm().fiscal_id"
              (ngModelChange)="patchCreate({ fiscal_id: $event })"
            />
          </label>
          @if (createForm().country === 'FR' || createForm().country === 'BE') {
            <label class="field" for="oai-n-vat">
              <span>{{ 'openapiInvoice.field.vatId' | translate }}</span>
              <input
                nz-input
                id="oai-n-vat"
                [ngModel]="createForm().vat_id"
                (ngModelChange)="patchCreate({ vat_id: $event })"
              />
            </label>
          }
          <label class="field" for="oai-n-name">
            <span>{{ 'openapiInvoice.field.companyName' | translate }}</span>
            <input
              nz-input
              id="oai-n-name"
              [ngModel]="createForm().name"
              (ngModelChange)="patchCreate({ name: $event })"
            />
          </label>
          <label class="field" for="oai-n-email">
            <span>{{ 'openapiInvoice.field.email' | translate }}</span>
            <input
              nz-input
              id="oai-n-email"
              type="email"
              [ngModel]="createForm().email"
              (ngModelChange)="patchCreate({ email: $event })"
            />
          </label>
          <label class="field" for="oai-n-street">
            <span>{{ 'openapiInvoice.field.streetAddress' | translate }}</span>
            <input
              nz-input
              id="oai-n-street"
              [ngModel]="createForm().street_address"
              (ngModelChange)="patchCreate({ street_address: $event })"
            />
          </label>
          @if (createForm().country === 'IT') {
            <label class="field" for="oai-n-number">
              <span>{{ 'openapiInvoice.field.streetNumber' | translate }}</span>
              <input
                nz-input
                id="oai-n-number"
                [ngModel]="createForm().street_number"
                (ngModelChange)="patchCreate({ street_number: $event })"
              />
            </label>
          }
          <label class="field" for="oai-n-zip">
            <span>{{ 'openapiInvoice.field.zipCode' | translate }}</span>
            <input
              nz-input
              id="oai-n-zip"
              [ngModel]="createForm().zip_code"
              (ngModelChange)="patchCreate({ zip_code: $event })"
            />
          </label>
          <label class="field" for="oai-n-city">
            <span>{{ 'openapiInvoice.field.city' | translate }}</span>
            <input
              nz-input
              id="oai-n-city"
              [ngModel]="createForm().city"
              (ngModelChange)="patchCreate({ city: $event })"
            />
          </label>
          @if (createForm().country === 'IT') {
            <label class="field" for="oai-n-province">
              <span>{{ 'openapiInvoice.field.province' | translate }}</span>
              <input
                nz-input
                id="oai-n-province"
                maxlength="2"
                [ngModel]="createForm().province"
                (ngModelChange)="patchCreate({ province: $event })"
              />
            </label>
          }
          <label class="field switch" for="oai-n-customer">
            <span>{{ 'openapiInvoice.flag.customer_invoice' | translate }}</span>
            <nz-switch
              nzId="oai-n-customer"
              [ngModel]="createForm().customer_invoice"
              (ngModelChange)="patchCreate({ customer_invoice: $event })"
            ></nz-switch>
          </label>
          <label class="field switch" for="oai-n-supplier">
            <span>{{ 'openapiInvoice.flag.supplier_invoice' | translate }}</span>
            <nz-switch
              nzId="oai-n-supplier"
              [ngModel]="createForm().supplier_invoice"
              (ngModelChange)="patchCreate({ supplier_invoice: $event })"
            ></nz-switch>
          </label>
          @if (createForm().country === 'IT') {
            <label class="field switch" for="oai-n-receipts">
              <span>{{ 'openapiInvoice.flag.receipts' | translate }}</span>
              <nz-switch
                nzId="oai-n-receipts"
                [ngModel]="createForm().receipts"
                (ngModelChange)="patchCreate({ receipts: $event })"
              ></nz-switch>
            </label>
            <label class="field switch" for="oai-n-ereceipts">
              <span>{{ 'openapiInvoice.flag.e_receipts' | translate }}</span>
              <nz-switch
                nzId="oai-n-ereceipts"
                [ngModel]="createForm().e_receipts"
                (ngModelChange)="patchCreate({ e_receipts: $event })"
              ></nz-switch>
            </label>
            <label class="field switch" for="oai-n-legal">
              <span>{{ 'openapiInvoice.flag.legal_storage' | translate }}</span>
              <nz-switch
                nzId="oai-n-legal"
                [ngModel]="createForm().legal_storage"
                (ngModelChange)="patchCreate({ legal_storage: $event })"
              ></nz-switch>
            </label>
          }
          <label class="field switch" for="oai-n-bind">
            <span>{{ 'openapiInvoice.field.bindCallbacks' | translate }}</span>
            <nz-switch
              nzId="oai-n-bind"
              [ngModel]="createForm().bind_callbacks"
              (ngModelChange)="patchCreate({ bind_callbacks: $event })"
            ></nz-switch>
          </label>
        </div>
        @if (createForm().country === 'IT') {
          <h4>{{ 'openapiInvoice.section.receiptsAuthentication' | translate }}</h4>
          <p class="hint">{{ 'openapiInvoice.hint.receiptsAuthentication' | translate }}</p>
          <div class="grid">
            <label class="field" for="oai-n-taxcode">
              <span>{{ 'openapiInvoice.field.taxCode' | translate }}</span>
              <input
                nz-input
                id="oai-n-taxcode"
                maxlength="16"
                [ngModel]="createForm().tax_code"
                (ngModelChange)="patchCreate({ tax_code: $event })"
              />
            </label>
            <label class="field" for="oai-n-password">
              <span>{{ 'openapiInvoice.field.fisconlinePassword' | translate }}</span>
              <input
                nz-input
                id="oai-n-password"
                type="password"
                autocomplete="off"
                [ngModel]="createForm().password"
                (ngModelChange)="patchCreate({ password: $event })"
              />
            </label>
            <label class="field" for="oai-n-pin">
              <span>{{ 'openapiInvoice.field.fisconlinePin' | translate }}</span>
              <input
                nz-input
                id="oai-n-pin"
                type="password"
                autocomplete="off"
                [ngModel]="createForm().pin"
                (ngModelChange)="patchCreate({ pin: $event })"
              />
            </label>
            <label class="field wide" for="oai-n-stores">
              <span>{{ 'openapiInvoice.field.storeLabels' | translate }}</span>
              <input
                nz-input
                id="oai-n-stores"
                [ngModel]="createForm().stores"
                (ngModelChange)="patchCreate({ stores: $event })"
              />
              <span class="hint">{{ 'openapiInvoice.hint.storeLabels' | translate }}</span>
            </label>
          </div>
        }
        @if (formError(); as formError) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="editing() !== null"
      [nzTitle]="'openapiInvoice.title.editConfiguration' | translate"
      [nzOkText]="'openapiInvoice.action.save' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="editing.set(null)"
      (nzOnOk)="saveEdit()"
    >
      <ng-container *nzModalContent>
        @if (editing(); as row) {
          <div class="stack">
            <label class="field switch" for="oai-e-customer">
              <span>{{ 'openapiInvoice.flag.customer_invoice' | translate }}</span>
              <nz-switch
                nzId="oai-e-customer"
                [ngModel]="editFlags()['customer_invoice'] ?? false"
                (ngModelChange)="patchEdit('customer_invoice', $event)"
              ></nz-switch>
            </label>
            <label class="field switch" for="oai-e-supplier">
              <span>{{ 'openapiInvoice.flag.supplier_invoice' | translate }}</span>
              <nz-switch
                nzId="oai-e-supplier"
                [ngModel]="editFlags()['supplier_invoice'] ?? false"
                (ngModelChange)="patchEdit('supplier_invoice', $event)"
              ></nz-switch>
            </label>
            @if (row.country === 'IT') {
              <label class="field switch" for="oai-e-receipts">
                <span>{{ 'openapiInvoice.flag.receipts' | translate }}</span>
                <nz-switch
                  nzId="oai-e-receipts"
                  [ngModel]="editFlags()['receipts'] ?? false"
                  (ngModelChange)="patchEdit('receipts', $event)"
                ></nz-switch>
              </label>
              <label class="field switch" for="oai-e-ereceipts">
                <span>{{ 'openapiInvoice.flag.e_receipts' | translate }}</span>
                <nz-switch
                  nzId="oai-e-ereceipts"
                  [ngModel]="editFlags()['e_receipts'] ?? false"
                  (ngModelChange)="patchEdit('e_receipts', $event)"
                ></nz-switch>
              </label>
              <label class="field switch" for="oai-e-legal">
                <span>{{ 'openapiInvoice.flag.legal_storage' | translate }}</span>
                <nz-switch
                  nzId="oai-e-legal"
                  [ngModel]="editFlags()['legal_storage'] ?? false"
                  (ngModelChange)="patchEdit('legal_storage', $event)"
                ></nz-switch>
              </label>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="stores() !== null"
      nzWidth="560"
      [nzTitle]="'openapiInvoice.title.stores' | translate"
      (nzOnClose)="stores.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (storesOf(); as items) {
          @for (item of items; track item.store_id ?? item.label) {
            <section class="panel" data-test="store">
              <h3>{{ item.label }}</h3>
              <dl class="meta">
                <dt>{{ 'openapiInvoice.field.storeId' | translate }}</dt>
                <dd class="mono">{{ item.store_id }}</dd>
                <dt>{{ 'openapiInvoice.field.status' | translate }}</dt>
                <dd>{{ item.status }} / {{ item.operational_status }}</dd>
                <dt>{{ 'openapiInvoice.field.pemSerial' | translate }}</dt>
                <dd class="mono">{{ item.pem_serial }}</dd>
              </dl>
              @for (register of item.cash_registers ?? []; track register.cr_id ?? register.label) {
                <div class="inline">
                  <nz-tag>{{ register.status }}</nz-tag>
                  <input
                    nz-input
                    [ngModel]="registerLabel(item.store_id, register.cr_id, register.label)"
                    (ngModelChange)="setRegisterLabel(item.store_id, register.cr_id, $event)"
                    [disabled]="!canWrite"
                  />
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="!canWrite || !register.cr_id"
                    (click)="renameRegister(item.store_id, register.cr_id, register.label)"
                  >
                    {{ 'openapiInvoice.action.rename' | translate }}
                  </button>
                </div>
              }
              <div class="inline">
                <input
                  nz-input
                  [placeholder]="'openapiInvoice.field.newCashRegister' | translate"
                  [ngModel]="newRegister()[item.store_id ?? ''] ?? ''"
                  (ngModelChange)="setNewRegister(item.store_id, $event)"
                  [disabled]="!canWrite"
                />
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="!canWrite"
                  (click)="addRegister(item.store_id, item.cash_registers ?? [])"
                >
                  {{ 'openapiInvoice.action.addCashRegister' | translate }}
                </button>
              </div>
            </section>
          } @empty {
            <nz-empty [nzNotFoundContent]="'openapiInvoice.empty.stores' | translate"></nz-empty>
          }
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="annuaireRow() !== null"
      [nzTitle]="'openapiInvoice.title.annuaire' | translate"
      [nzOkText]="'openapiInvoice.action.submitAnnuaire' | translate"
      [nzCancelText]="'openapiInvoice.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzWidth="720"
      (nzOnCancel)="annuaireRow.set(null)"
      (nzOnOk)="saveAnnuaire()"
    >
      <ng-container *nzModalContent>
        @if (annuaireCurrent(); as current) {
          <pre class="json" data-test="annuaire-current">{{ pretty(current) }}</pre>
        }
        <div class="grid">
          <label class="field" for="oai-a-company">
            <span>{{ 'openapiInvoice.field.companyName' | translate }}</span>
            <input
              nz-input
              id="oai-a-company"
              [ngModel]="annuaireForm().company_name"
              (ngModelChange)="patchAnnuaire({ company_name: $event })"
            />
          </label>
          <label class="field" for="oai-a-form">
            <span>{{ 'openapiInvoice.field.legalForm' | translate }}</span>
            <input
              nz-input
              id="oai-a-form"
              [ngModel]="annuaireForm().legal_form"
              (ngModelChange)="patchAnnuaire({ legal_form: $event })"
            />
          </label>
          <label class="field wide" for="oai-a-address">
            <span>{{ 'openapiInvoice.field.registeredAddress' | translate }}</span>
            <input
              nz-input
              id="oai-a-address"
              [ngModel]="annuaireForm().registered_address"
              (ngModelChange)="patchAnnuaire({ registered_address: $event })"
            />
          </label>
          <label class="field" for="oai-a-sname">
            <span>{{ 'openapiInvoice.field.signatoryName' | translate }}</span>
            <input
              nz-input
              id="oai-a-sname"
              [ngModel]="annuaireForm().signatory_name"
              (ngModelChange)="patchAnnuaire({ signatory_name: $event })"
            />
          </label>
          <label class="field" for="oai-a-ssurname">
            <span>{{ 'openapiInvoice.field.signatorySurname' | translate }}</span>
            <input
              nz-input
              id="oai-a-ssurname"
              [ngModel]="annuaireForm().signatory_surname"
              (ngModelChange)="patchAnnuaire({ signatory_surname: $event })"
            />
          </label>
          <label class="field" for="oai-a-stitle">
            <span>{{ 'openapiInvoice.field.signatoryTitle' | translate }}</span>
            <input
              nz-input
              id="oai-a-stitle"
              [ngModel]="annuaireForm().signatory_title"
              (ngModelChange)="patchAnnuaire({ signatory_title: $event })"
            />
          </label>
          <label class="field" for="oai-a-semail">
            <span>{{ 'openapiInvoice.field.signatoryEmail' | translate }}</span>
            <input
              nz-input
              id="oai-a-semail"
              type="email"
              [ngModel]="annuaireForm().signatory_email"
              (ngModelChange)="patchAnnuaire({ signatory_email: $event })"
            />
          </label>
          <label class="field" for="oai-a-place">
            <span>{{ 'openapiInvoice.field.place' | translate }}</span>
            <input
              nz-input
              id="oai-a-place"
              [ngModel]="annuaireForm().place"
              (ngModelChange)="patchAnnuaire({ place: $event })"
            />
          </label>
          <label class="field" for="oai-a-start">
            <span>{{ 'openapiInvoice.field.startDate' | translate }}</span>
            <input
              nz-input
              id="oai-a-start"
              type="date"
              [ngModel]="annuaireForm().start_date"
              (ngModelChange)="patchAnnuaire({ start_date: $event })"
            />
          </label>
          <label class="field" for="oai-a-previous">
            <span>{{ 'openapiInvoice.field.previousPlatform' | translate }}</span>
            <input
              nz-input
              id="oai-a-previous"
              [ngModel]="annuaireForm().previous_name"
              (ngModelChange)="patchAnnuaire({ previous_name: $event })"
            />
          </label>
          <label class="field" for="oai-a-siren">
            <span>{{ 'openapiInvoice.field.previousSiren' | translate }}</span>
            <input
              nz-input
              id="oai-a-siren"
              [ngModel]="annuaireForm().previous_siren"
              (ngModelChange)="patchAnnuaire({ previous_siren: $event })"
            />
          </label>
          <label class="field wide" for="oai-a-proof">
            <span>{{ 'openapiInvoice.field.proofOfAuthority' | translate }}</span>
            <input id="oai-a-proof" type="file" data-test="proof" (change)="pickProof($event)" />
          </label>
        </div>
        <div class="actions">
          <button
            nz-button
            nzDanger
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'openapiInvoice.confirm.withdrawAnnuaire' | translate"
            [disabled]="!canWrite"
            (nzOnConfirm)="withdrawAnnuaire()"
          >
            {{ 'openapiInvoice.action.withdrawAnnuaire' | translate }}
          </button>
        </div>
        @if (formError(); as formError) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="formError | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class OaiConfigurationsComponent implements OnInit {
  protected readonly store = inject(OaiConfigurationsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly countries = OAI_CONFIGURABLE_COUNTRIES;
  protected readonly pretty = prettyJson;

  protected readonly createOpen = signal(false);
  protected readonly createForm = signal<CreateForm>({ ...BLANK_CREATE });
  protected readonly formError = signal<string | null>(null);
  protected readonly editing = signal<OaiConfiguration | null>(null);
  protected readonly editFlags = signal<Record<string, boolean>>({});
  protected readonly stores = signal<OaiConfiguration | null>(null);
  protected readonly newRegister = signal<Record<string, string>>({});
  protected readonly registerLabels = signal<Record<string, string>>({});
  protected readonly annuaireRow = signal<OaiConfiguration | null>(null);
  protected readonly annuaireCurrent = signal<Record<string, unknown> | null>(null);
  protected readonly annuaireForm = signal<AnnuaireForm>({ ...BLANK_ANNUAIRE });

  ngOnInit(): void {
    void this.store.load(null);
  }

  /** The row of the store in the drawer, kept fresh from the store after every write. */
  protected storesOf(): OaiConfiguration['stores'] | null {
    const open = this.stores();
    if (open === null) {
      return null;
    }
    return this.store.configurations().find((row) => row.id === open.id)?.stores ?? open.stores;
  }

  protected flagsOf(row: OaiConfiguration): [string, boolean][] {
    return Object.entries(row.flags);
  }

  protected async sync(): Promise<void> {
    this.report(await this.store.sync(), 'openapiInvoice.toast.synced');
  }

  protected async refresh(row: OaiConfiguration): Promise<void> {
    this.report(await this.store.refresh(row.id), 'openapiInvoice.toast.refreshed');
  }

  protected async bindCallbacks(row: OaiConfiguration): Promise<void> {
    this.report(await this.store.registerCallbacks(row.id), 'openapiInvoice.toast.callbacksBound');
  }

  protected async remove(row: OaiConfiguration): Promise<void> {
    this.report(await this.store.remove(row.id), 'openapiInvoice.toast.configurationDeleted');
  }

  // --- Registration ---

  protected openCreate(): void {
    this.createForm.set({ ...BLANK_CREATE });
    this.formError.set(null);
    this.createOpen.set(true);
  }

  protected patchCreate(change: Partial<CreateForm>): void {
    this.createForm.update((current) => ({ ...current, ...change }));
  }

  protected async create(): Promise<void> {
    const form = this.createForm();
    if (form.fiscal_id.trim() === '' || form.name.trim() === '' || form.email.trim() === '') {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.formError.set(null);
    const outcome = await this.store.create(this.payloadOf(form));
    if (outcome.ok) {
      this.createOpen.set(false);
    }
    this.report(outcome, 'openapiInvoice.toast.configurationCreated');
  }

  private payloadOf(form: CreateForm): OaiConfigurationPayload {
    const address: OaiAddress = {
      street_address: form.street_address.trim(),
      zip_code: form.zip_code.trim(),
      city: form.city.trim(),
    };
    const payload: OaiConfigurationPayload = {
      country: form.country,
      fiscal_id: form.fiscal_id.trim(),
      name: form.name.trim(),
      email: form.email.trim(),
      customer_invoice: form.customer_invoice,
      supplier_invoice: form.supplier_invoice,
      bind_callbacks: form.bind_callbacks,
    };
    if (form.vat_id.trim() !== '' && (form.country === 'FR' || form.country === 'BE')) {
      payload.vat_id = form.vat_id.trim();
    }
    if (form.country === 'IT') {
      payload.receipts = form.receipts;
      payload.e_receipts = form.e_receipts;
      payload.legal_storage = form.legal_storage;
      if (address.street_address !== '') {
        payload.merchant_address = {
          ...address,
          street_number: form.street_number.trim(),
          province: form.province.trim().toUpperCase(),
        };
      }
      if (form.tax_code.trim() !== '' && form.password !== '' && form.pin !== '') {
        payload.receipts_authentication = {
          taxCode: form.tax_code.trim(),
          password: form.password,
          pin: form.pin,
        };
      }
      const labels = form.stores
        .split(',')
        .map((label) => label.trim())
        .filter((label) => label !== '');
      if (labels.length > 0) {
        payload.stores = labels.map((label) => ({ label }));
      }
    } else {
      payload.address =
        form.address_country.trim() === ''
          ? address
          : { ...address, country: form.address_country.trim().toUpperCase() };
    }
    return payload;
  }

  // --- Flags ---

  protected openEdit(row: OaiConfiguration): void {
    this.editFlags.set({ ...row.flags });
    this.editing.set(row);
  }

  protected patchEdit(flag: string, value: boolean): void {
    this.editFlags.update((current) => ({ ...current, [flag]: value }));
  }

  protected async saveEdit(): Promise<void> {
    const row = this.editing();
    if (!row) {
      return;
    }
    const flags = this.editFlags();
    const outcome = await this.store.update(row.id, flags);
    if (outcome.ok) {
      this.editing.set(null);
    }
    this.report(outcome, 'openapiInvoice.toast.saved');
  }

  // --- Stores and cash registers (IT) ---

  protected registerLabel(
    storeId: string | undefined,
    registerId: string | undefined,
    current: string,
  ): string {
    return this.registerLabels()[`${storeId}:${registerId}`] ?? current;
  }

  protected setRegisterLabel(
    storeId: string | undefined,
    registerId: string | undefined,
    label: string,
  ): void {
    this.registerLabels.update((labels) => ({ ...labels, [`${storeId}:${registerId}`]: label }));
  }

  protected setNewRegister(storeId: string | undefined, label: string): void {
    this.newRegister.update((labels) => ({ ...labels, [storeId ?? '']: label }));
  }

  protected async renameRegister(
    storeId: string | undefined,
    registerId: string | undefined,
    current: string,
  ): Promise<void> {
    const row = this.stores();
    if (!row || !storeId || !registerId) {
      return;
    }
    const label = this.registerLabel(storeId, registerId, current).trim();
    this.report(
      await this.store.renameCashRegister(row.id, storeId, registerId, label),
      'openapiInvoice.toast.saved',
    );
  }

  protected async addRegister(
    storeId: string | undefined,
    registers: { cr_id?: string; label: string }[],
  ): Promise<void> {
    const row = this.stores();
    const label = (this.newRegister()[storeId ?? ''] ?? '').trim();
    if (!row || !storeId || label === '') {
      return;
    }
    const outcome = await this.store.setCashRegisters(row.id, storeId, [
      ...registers.map((register) => ({ cr_id: register.cr_id, label: register.label })),
      { label },
    ]);
    if (outcome.ok) {
      this.setNewRegister(storeId, '');
    }
    this.report(outcome, 'openapiInvoice.toast.saved');
  }

  // --- Annuaire (FR) ---

  protected async openAnnuaire(row: OaiConfiguration): Promise<void> {
    this.annuaireForm.set({ ...BLANK_ANNUAIRE, company_name: row.name });
    this.formError.set(null);
    this.annuaireRow.set(row);
    this.annuaireCurrent.set(await this.store.loadAnnuaire(row.id));
  }

  protected patchAnnuaire(change: Partial<AnnuaireForm>): void {
    this.annuaireForm.update((current) => ({ ...current, ...change }));
  }

  protected async pickProof(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    this.patchAnnuaire({ proof: btoa(binary) });
  }

  protected async saveAnnuaire(): Promise<void> {
    const row = this.annuaireRow();
    const form = this.annuaireForm();
    if (!row) {
      return;
    }
    const required = [
      form.company_name,
      form.legal_form,
      form.registered_address,
      form.signatory_name,
      form.signatory_surname,
      form.signatory_title,
      form.signatory_email,
      form.proof,
    ];
    if (required.some((value) => value.trim() === '')) {
      this.formError.set('openapiInvoice.error.requiredFields');
      return;
    }
    this.formError.set(null);
    const payload: OaiAnnuairePayload = {
      company: {
        name: form.company_name,
        legal_form: form.legal_form,
        registered_address: form.registered_address,
      },
      signatory: {
        name: form.signatory_name,
        surname: form.signatory_surname,
        title: form.signatory_title,
        email: form.signatory_email,
      },
      proof_of_authority: form.proof,
    };
    if (form.place.trim() !== '') {
      payload.place = form.place.trim();
    }
    if (form.start_date !== '') {
      payload.start_date = form.start_date;
    }
    if (form.previous_name.trim() !== '' && form.previous_siren.trim() !== '') {
      payload.previous_platform = {
        name: form.previous_name.trim(),
        siren: form.previous_siren.trim(),
      };
    }
    const outcome = await this.store.saveAnnuaire(row.id, payload);
    if (outcome.ok) {
      this.annuaireRow.set(null);
    }
    this.report(outcome, 'openapiInvoice.toast.annuaireSaved');
  }

  protected async withdrawAnnuaire(): Promise<void> {
    const row = this.annuaireRow();
    if (!row) {
      return;
    }
    const outcome = await this.store.removeAnnuaire(row.id);
    if (outcome.ok) {
      this.annuaireRow.set(null);
    }
    this.report(outcome, 'openapiInvoice.toast.annuaireWithdrawn');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
