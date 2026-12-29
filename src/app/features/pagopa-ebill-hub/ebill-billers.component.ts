import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EBILL_HUB_FALLBACKS,
  EBILL_HUB_NETWORKS,
  EBILL_HUB_PROVIDERS,
  EbillHubBiller,
  EbillHubBillerPayload,
  PermissionsService,
} from '@core';
import { TranslatePipe } from '@shared';
import { PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { EbillHubLookupStore, EbillHubStore } from './pagopa-ebill.stores';
import { daysUntil, feedbackOf, PAGOPA_EBILL_MODULE, PeFeedback } from './pagopa-ebill.util';

/** Days before the expiry of the signing certificate from which the manager warns. */
export const CERTIFICATE_WARNING_DAYS = 30;

/** Multi-company biller manager: one SIX Paynet / PostFinance biller id per legal entity of the group, with mTLS, standing approval and the QR-Bill fallback. */
@Component({
  selector: 'app-ebill-billers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PeFeedbackComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-pe-feedback [feedback]="feedback()" scope="EBILL_HUB"></app-pe-feedback>
    <div class="toolbar">
      @if (canWrite) {
        <button nz-button nzType="primary" data-test="new-biller" (click)="startNew()">{{ 'EBILL_HUB.BILLERS.new' | translate }}</button>
      }
    </div>

    <nz-table #table [nzData]="store.billers()" [nzShowPagination]="false" nzSize="small" data-test="biller-table">
      <thead>
        <tr>
          <th>{{ 'EBILL_HUB.FIELD.company' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.billerId' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.network' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.mtls' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.standingApproval' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.fallbackChannel' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (biller of table.data; track biller.id) {
          <tr data-test="biller-row">
            <td>{{ biller.company_name }}</td>
            <td>
              <span class="mono">{{ biller.biller_id }}</span><br />
              <span class="hint">{{ biller.biller_name }}</span>
            </td>
            <td>{{ 'EBILL_HUB.V.NETWORK.' + biller.network_partner | translate }}</td>
            <td>
              @if (biller.has_certificate && biller.has_private_key) {
                <nz-tag nzColor="green" data-test="mtls-ok">{{ 'EBILL_HUB.BILLERS.mtlsReady' | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="orange" data-test="mtls-missing">{{ 'EBILL_HUB.BILLERS.mtlsMissing' | translate }}</nz-tag>
              }
              @if (expiry(biller); as days) {
                <nz-tag [nzColor]="days.value < 0 ? 'red' : 'orange'" data-test="cert-expiry">
                  {{ (days.value < 0 ? 'EBILL_HUB.BILLERS.certExpired' : 'EBILL_HUB.BILLERS.certExpires') | translate }}
                  {{ biller.certificate_expires_at | date: 'mediumDate' }}
                </nz-tag>
              }
            </td>
            <td>{{ (biller.standing_approval_enabled ? 'EBILL_HUB.COMMON.yes' : 'EBILL_HUB.COMMON.no') | translate }}</td>
            <td>
              {{ 'EBILL_HUB.V.FALLBACK.' + biller.fallback_channel | translate }}
              <span class="hint">({{ biller.fallback_delay_hours }} h)</span>
            </td>
            <td>
              <div class="row-actions">
                <button nz-button nzSize="small" data-test="test-biller" (click)="test(biller)">{{ 'EBILL_HUB.BUTTON.testConnection' | translate }}</button>
                @if (canWrite) {
                  <button nz-button nzSize="small" data-test="edit-biller" (click)="edit(biller)">{{ 'EBILL_HUB.BUTTON.edit' | translate }}</button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    data-test="delete-biller"
                    [nzPopconfirmTitle]="'EBILL_HUB.BILLERS.confirmDelete' | translate"
                    (nzOnConfirm)="remove(biller)"
                  >
                    {{ 'EBILL_HUB.BUTTON.delete' | translate }}
                  </button>
                }
              </div>
              @if (store.test(); as probe) {
                @if (probe.id === biller.id) {
                  <div class="hint" data-test="test-result">
                    {{ (probe.result.ok ? 'EBILL_HUB.BILLERS.testOk' : 'EBILL_HUB.BILLERS.testFailed') | translate }} — {{ probe.result.message }}
                  </div>
                }
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="7"><nz-empty [nzNotFoundContent]="'EBILL_HUB.BILLERS.empty' | translate"></nz-empty></td></tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [(nzVisible)]="formOpen"
      [nzTitle]="(editingId() ? 'EBILL_HUB.BILLERS.edit' : 'EBILL_HUB.BILLERS.new') | translate"
      [nzFooter]="footer"
      [nzWidth]="760"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="grid-2" data-test="biller-form">
          <div class="field">
            <label for="eb-company">{{ 'EBILL_HUB.FIELD.company' | translate }}</label>
            <nz-select id="eb-company" formControlName="company_id">
              @for (company of companies(); track company.id) {
                <nz-option [nzValue]="company.id" [nzLabel]="company.legal_name"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="eb-biller-id">{{ 'EBILL_HUB.FIELD.billerId' | translate }}</label>
            <input nz-input id="eb-biller-id" formControlName="biller_id" />
          </div>
          <div class="field">
            <label for="eb-biller-name">{{ 'EBILL_HUB.FIELD.billerName' | translate }}</label>
            <input nz-input id="eb-biller-name" formControlName="biller_name" />
          </div>
          <div class="field">
            <label for="eb-uid">{{ 'EBILL_HUB.FIELD.uid' | translate }}</label>
            <input nz-input id="eb-uid" formControlName="uid_che" placeholder="CHE-123.456.789" />
          </div>
          <div class="field">
            <label for="eb-vat">{{ 'EBILL_HUB.FIELD.vatNumber' | translate }}</label>
            <input nz-input id="eb-vat" formControlName="vat_number_che" />
          </div>
          <div class="field">
            <label for="eb-network">{{ 'EBILL_HUB.FIELD.network' | translate }}</label>
            <nz-select id="eb-network" formControlName="network_partner">
              @for (network of networks; track network) {
                <nz-option [nzValue]="network" [nzLabel]="'EBILL_HUB.V.NETWORK.' + network | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="eb-provider">{{ 'EBILL_HUB.FIELD.provider' | translate }}</label>
            <nz-select id="eb-provider" formControlName="provider">
              @for (provider of providers; track provider) {
                <nz-option [nzValue]="provider" [nzLabel]="'EBILL_HUB.V.PROVIDER.' + provider | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="eb-url">{{ 'EBILL_HUB.FIELD.apiBaseUrl' | translate }}</label>
            <input nz-input id="eb-url" type="url" formControlName="api_base_url" />
          </div>
          <div class="field">
            <label for="eb-iban">{{ 'EBILL_HUB.FIELD.defaultIban' | translate }}</label>
            <input nz-input id="eb-iban" formControlName="default_iban" />
          </div>
          <div class="field">
            <label for="eb-qr-iban">{{ 'EBILL_HUB.FIELD.defaultQrIban' | translate }}</label>
            <input nz-input id="eb-qr-iban" formControlName="default_qr_iban" />
          </div>
          <div class="field">
            <label for="eb-fallback">{{ 'EBILL_HUB.FIELD.fallbackChannel' | translate }}</label>
            <nz-select id="eb-fallback" formControlName="fallback_channel">
              @for (channel of fallbacks; track channel) {
                <nz-option [nzValue]="channel" [nzLabel]="'EBILL_HUB.V.FALLBACK.' + channel | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="eb-delay">{{ 'EBILL_HUB.FIELD.fallbackDelay' | translate }}</label>
            <nz-input-number id="eb-delay" formControlName="fallback_delay_hours" [nzMin]="0" [nzMax]="720" [nzStep]="1"></nz-input-number>
          </div>
          <div class="field">
            <span id="eb-standing-label">{{ 'EBILL_HUB.FIELD.standingApproval' | translate }}</span>
            <nz-switch aria-labelledby="eb-standing-label" formControlName="standing_approval_enabled"></nz-switch>
          </div>
          <div class="field">
            <span id="eb-active-label">{{ 'EBILL_HUB.FIELD.active' | translate }}</span>
            <nz-switch aria-labelledby="eb-active-label" formControlName="active"></nz-switch>
          </div>
          <div class="field">
            <label for="eb-client-id">{{ 'EBILL_HUB.FIELD.clientId' | translate }}</label>
            <input nz-input id="eb-client-id" autocomplete="off" formControlName="client_id" />
          </div>
          <div class="field">
            <label for="eb-client-secret">{{ 'EBILL_HUB.FIELD.clientSecret' | translate }}</label>
            <input nz-input id="eb-client-secret" type="password" autocomplete="new-password" formControlName="client_secret" />
          </div>
          <div class="field">
            <label for="eb-cert">{{ 'EBILL_HUB.FIELD.certificate' | translate }}</label>
            <textarea nz-input id="eb-cert" rows="4" class="mono" formControlName="signing_certificate_pem"></textarea>
          </div>
          <div class="field">
            <label for="eb-key">{{ 'EBILL_HUB.FIELD.privateKey' | translate }}</label>
            <textarea nz-input id="eb-key" rows="4" class="mono" autocomplete="off" formControlName="private_key_pem"></textarea>
          </div>
        </form>
        <p class="hint">{{ 'EBILL_HUB.BILLERS.secretHint' | translate }}</p>
      </ng-container>
      <ng-template #footer>
        <button nz-button (click)="formOpen.set(false)">{{ 'EBILL_HUB.BUTTON.cancel' | translate }}</button>
        <button nz-button nzType="primary" data-test="save-biller" [disabled]="form.invalid || store.working()" (click)="save()">
          {{ 'EBILL_HUB.BUTTON.save' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class EbillBillersComponent {
  protected readonly store = inject(EbillHubStore);
  private readonly lookup = inject(EbillHubLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly canWrite = inject(PermissionsService).canWrite(PAGOPA_EBILL_MODULE);

  protected readonly networks = EBILL_HUB_NETWORKS;
  protected readonly providers = EBILL_HUB_PROVIDERS;
  protected readonly fallbacks = EBILL_HUB_FALLBACKS;

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly companies = computed(() => this.lookup.dictionary()?.companies ?? []);

  protected readonly form = this.fb.group({
    company_id: ['', Validators.required],
    biller_id: ['', [Validators.required, Validators.maxLength(40)]],
    biller_name: ['', [Validators.required, Validators.maxLength(160)]],
    uid_che: ['', Validators.pattern(/^(CHE-\d{3}\.\d{3}\.\d{3})?$/)],
    vat_number_che: [''],
    network_partner: ['six_paynet' as (typeof EBILL_HUB_NETWORKS)[number], Validators.required],
    provider: ['sandbox_simulator' as (typeof EBILL_HUB_PROVIDERS)[number], Validators.required],
    api_base_url: [''],
    default_iban: [''],
    default_qr_iban: [''],
    standing_approval_enabled: [false],
    fallback_channel: ['email_qr_bill' as (typeof EBILL_HUB_FALLBACKS)[number], Validators.required],
    fallback_delay_hours: [48, [Validators.required, Validators.min(0)]],
    active: [true],
    client_id: [''],
    client_secret: [''],
    signing_certificate_pem: [''],
    private_key_pem: [''],
  });

  /** The expiry of the certificate when it is past or inside the warning window; null otherwise. */
  protected expiry(biller: EbillHubBiller): { value: number } | null {
    const days = daysUntil(biller.certificate_expires_at);
    return days !== null && days <= CERTIFICATE_WARNING_DAYS ? { value: days } : null;
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.form.reset();
    this.formOpen.set(true);
  }

  protected edit(biller: EbillHubBiller): void {
    this.editingId.set(biller.id);
    this.form.reset({
      company_id: biller.company_id,
      biller_id: biller.biller_id,
      biller_name: biller.biller_name,
      uid_che: biller.uid_che ?? '',
      vat_number_che: biller.vat_number_che ?? '',
      network_partner: biller.network_partner,
      provider: biller.provider,
      api_base_url: biller.api_base_url ?? '',
      default_iban: biller.default_iban ?? '',
      default_qr_iban: biller.default_qr_iban ?? '',
      standing_approval_enabled: biller.standing_approval_enabled,
      fallback_channel: biller.fallback_channel,
      fallback_delay_hours: biller.fallback_delay_hours,
      active: biller.active,
    });
    this.formOpen.set(true);
  }

  /** Empty optional values become null; an empty secret is left out so the stored one stays. */
  protected payload(): EbillHubBillerPayload {
    const value = this.form.getRawValue();
    const text = (input: string): string | null => (input.trim() === '' ? null : input.trim());
    const secret = (input: string): string | undefined => (input.trim() === '' ? undefined : input);

    return {
      company_id: value.company_id,
      biller_id: value.biller_id,
      biller_name: value.biller_name,
      uid_che: text(value.uid_che),
      vat_number_che: text(value.vat_number_che),
      network_partner: value.network_partner,
      provider: value.provider,
      api_base_url: text(value.api_base_url),
      default_iban: text(value.default_iban),
      default_qr_iban: text(value.default_qr_iban),
      standing_approval_enabled: value.standing_approval_enabled,
      fallback_channel: value.fallback_channel,
      fallback_delay_hours: value.fallback_delay_hours,
      active: value.active,
      client_id: secret(value.client_id),
      client_secret: secret(value.client_secret),
      signing_certificate_pem: secret(value.signing_certificate_pem),
      private_key_pem: secret(value.private_key_pem),
    };
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const outcome = await this.store.saveBiller(this.payload(), this.editingId());
    this.feedback.set(feedbackOf(outcome, 'EBILL_HUB.FEEDBACK.billerSaved'));
    if (outcome.ok) {
      this.formOpen.set(false);
    }
  }

  protected async remove(biller: EbillHubBiller): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.removeBiller(biller.id), 'EBILL_HUB.FEEDBACK.billerDeleted'));
  }

  protected async test(biller: EbillHubBiller): Promise<void> {
    const outcome = await this.store.testBiller(biller.id);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
