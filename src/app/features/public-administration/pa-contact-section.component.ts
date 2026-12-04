import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { NzAutocompleteModule } from 'ng-zorro-antd/auto-complete';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AbstractControl } from '@angular/forms';
import { ContactResource, I18nService, PaIpaStatus } from '@core';
import { TranslatePipe } from '@shared';
import { isValidIpaCode, normalizeCode } from './pa-codes';
import { PaContactControls } from './pa-contact.form';
import { ipaStatusColor } from './nso.util';
import { PaFormStore } from './pa.stores';

/**
 * Public administration section of the customer form (issue #285): the PA and healthcare flags, the Codice Univoco
 * Ufficio of IPA with its autocomplete and verification, and the NSO endpoint. It renders controls owned by the
 * drawer form, so the API errors bound there show up here. Every text is a key of the translation store.
 */
@Component({
  selector: 'app-pa-contact-section',
  imports: [
    DatePipe,
    NzAutocompleteModule,
    NzButtonModule,
    NzCheckboxModule,
    NzFormModule,
    NzInputModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [PaFormStore],
  styles: [
    '.pa-contact { margin: var(--space-3, 12px) 0; padding: var(--space-3, 12px); border: 1px solid var(--border-color, rgba(0, 0, 0, 0.08)); border-radius: 6px; }',
    '.pa-contact legend { padding: 0 var(--space-2, 8px); font-weight: 600; }',
    '.code-row { display: flex; gap: var(--space-2, 8px); align-items: center; flex-wrap: wrap; }',
    '.code-row input { flex: 1 1 12rem; text-transform: uppercase; }',
    '.office { margin-top: var(--space-2, 8px); display: grid; gap: 2px; }',
    '.muted { color: var(--text-secondary, rgba(0, 0, 0, 0.65)); }',
  ],
  template: `
    <fieldset class="pa-contact" data-testid="pa-contact-section">
      <legend>{{ 'PA.UI.contact.section' | translate }}</legend>

      <div>
        <label
          for="pa-contact-is-pa"
          nzId="pa-contact-is-pa"
          nz-checkbox
          [formControl]="controls().is_public_administration"
          data-testid="pa-flag"
        >
          {{ 'PA.UI.contact.is_public_administration' | translate }}
        </label>
      </div>

      @if (isPublicAdministration()) {
        <div>
          <label
            for="pa-contact-is-healthcare"
            nzId="pa-contact-is-healthcare"
            nz-checkbox
            [formControl]="controls().is_healthcare_entity"
            data-testid="healthcare-flag"
          >
            {{ 'PA.UI.contact.is_healthcare_entity' | translate }}
          </label>
        </div>

        <nz-form-item>
          <nz-form-label nzFor="pa-contact-ipa-code">{{
            'PA.UI.contact.ipa_code' | translate
          }}</nz-form-label>
          <nz-form-control
            nzHasFeedback
            [nzValidateStatus]="controls().sdi_code"
            [nzErrorTip]="ipaError()"
          >
            <div class="code-row">
              <input
                nz-input
                id="pa-contact-ipa-code"
                maxlength="6"
                autocomplete="off"
                data-testid="ipa-code"
                [formControl]="controls().sdi_code"
                [nzAutocomplete]="officeAuto"
                [placeholder]="'PA.UI.contact.search_placeholder' | translate"
                [attr.aria-describedby]="'pa-contact-ipa-hint'"
              />
              <button
                nz-button
                nzType="default"
                type="button"
                data-testid="ipa-verify"
                [disabled]="!canVerify()"
                [nzLoading]="store.ipa().loading"
                (click)="verify()"
              >
                {{ 'PA.UI.contact.verify' | translate }}
              </button>
            </div>
            <nz-autocomplete #officeAuto (selectionChange)="useOffice($event.nzValue)">
              @for (office of store.suggestions(); track office.id) {
                <nz-auto-option [nzValue]="office.office_code" [nzLabel]="office.office_code">
                  <strong>{{ office.office_code }}</strong>
                  {{ office.office_name }}
                  @if (office.administration_name) {
                    <small class="muted"> - {{ office.administration_name }}</small>
                  }
                  @if (office.city) {
                    <small class="muted"> ({{ office.city }})</small>
                  }
                </nz-auto-option>
              }
            </nz-autocomplete>
            <small id="pa-contact-ipa-hint" class="muted">{{
              'PA.UI.contact.ipa_code_hint' | translate
            }}</small>
          </nz-form-control>
        </nz-form-item>

        <div class="office" data-testid="ipa-result" aria-live="polite">
          @if (view(); as v) {
            @if (v.status) {
              <span>
                <nz-tag [nzColor]="statusColor(v.status)" data-testid="ipa-status">{{
                  'PA.IPA.STATUS.' + v.status | translate
                }}</nz-tag>
              </span>
            }
            @if (v.officeName) {
              <span>{{ 'PA.UI.contact.office_name' | translate }}: {{ v.officeName }}</span>
            }
            @if (v.administrationName) {
              <span
                >{{ 'PA.UI.contact.administration_name' | translate }}:
                {{ v.administrationName }}</span
              >
            }
            @if (v.verifiedAt) {
              <span class="muted">{{
                'PA.UI.contact.verified_at'
                  | translate: { date: (v.verifiedAt | date: 'mediumDate') ?? '' }
              }}</span>
            } @else if (v.status === null) {
              <span class="muted">{{ 'PA.UI.contact.not_verified' | translate }}</span>
            }
          }
        </div>

        @if (controls().is_healthcare_entity.value) {
          <nz-form-item>
            <nz-form-label nzFor="pa-contact-nso-endpoint">{{
              'PA.UI.contact.nso_endpoint' | translate
            }}</nz-form-label>
            <nz-form-control
              nzHasFeedback
              [nzValidateStatus]="controls().nso_endpoint_id"
              [nzErrorTip]="endpointError()"
            >
              <input
                nz-input
                id="pa-contact-nso-endpoint"
                maxlength="60"
                data-testid="nso-endpoint"
                [formControl]="controls().nso_endpoint_id"
                [attr.aria-describedby]="'pa-contact-nso-hint'"
              />
              <small id="pa-contact-nso-hint" class="muted">{{
                'PA.UI.contact.nso_endpoint_hint' | translate
              }}</small>
            </nz-form-control>
          </nz-form-item>
        }
      }
    </fieldset>
  `,
})
export class PaContactSectionComponent {
  protected readonly store = inject(PaFormStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  /** Controls of the drawer form. */
  readonly controls = input.required<PaContactControls>();
  /** The customer being edited, null for a new one. */
  readonly contact = input<ContactResource | null>(null);

  private readonly code = signal('');
  private readonly publicAdministration = signal(false);

  protected readonly isPublicAdministration = this.publicAdministration.asReadonly();

  /** The code is the one saved with the customer: its stored verification still applies. */
  private readonly savedCodeUnchanged = computed(
    () => normalizeCode(this.code()) === normalizeCode(this.contact()?.sdi_code),
  );

  /** What the card shows: the result of the verification just run, else the one stored with the customer. */
  protected readonly view = computed(() => {
    const ipa = this.store.ipa();
    const saved = this.savedCodeUnchanged() ? this.contact() : null;
    const status = ipa.status ?? saved?.ipa_status ?? null;
    const officeName =
      ipa.office?.office_name ?? (ipa.status ? null : (saved?.ipa_office_name ?? null));
    const administrationName =
      ipa.office?.administration_name ??
      (ipa.status ? null : (saved?.ipa_administration_name ?? null));
    return {
      status,
      officeName,
      administrationName,
      verifiedAt: ipa.verifiedAt ?? (ipa.status ? null : (saved?.ipa_verified_at ?? null)),
    };
  });

  protected readonly canVerify = computed(
    () => isValidIpaCode(this.code()) && !this.store.ipa().loading,
  );

  constructor() {
    effect((onCleanup) => {
      const { sdi_code, is_public_administration } = this.controls();
      this.code.set(sdi_code.value);
      this.publicAdministration.set(is_public_administration.value);

      const codeChanges = sdi_code.valueChanges.subscribe((value) => {
        const upper = value.toUpperCase();
        if (upper !== value) {
          // Codes are stored in capitals.
          sdi_code.setValue(upper, { emitEvent: false });
        }
        this.code.set(upper);
        // The value an office pick wrote keeps the card of that office; any other edit forgets the last check.
        if (this.store.ipa().office?.office_code !== upper) {
          this.store.resetIpa();
          this.store.search(upper);
        }
      });
      const flagChanges = is_public_administration.valueChanges.subscribe((value) =>
        this.publicAdministration.set(value),
      );
      onCleanup(() => {
        codeChanges.unsubscribe();
        flagChanges.unsubscribe();
      });
    });
  }

  protected statusColor(status: PaIpaStatus): string {
    return ipaStatusColor(status);
  }

  protected useOffice(code: string): void {
    const office = this.store.suggestions().find((candidate) => candidate.office_code === code);
    this.store.clearSuggestions();
    if (office) {
      this.store.showIpa(null, office, null);
      if (office.is_healthcare) {
        this.controls().is_healthcare_entity.setValue(true);
      }
    }
  }

  protected async verify(): Promise<void> {
    const outcome = await this.store.verify(this.code(), {
      contactId: this.contact()?.id ?? null,
      savedCode: this.contact()?.sdi_code ?? null,
    });
    if (outcome.ok && outcome.message) {
      this.message.success(outcome.message);
    } else if (outcome.error) {
      this.message.error(outcome.error);
    }
  }

  protected ipaError(): string {
    const control = this.controls().sdi_code;
    if (control.hasError('sdiCode') || control.hasError('paIpaCode')) {
      return this.i18n.translate('PA.ERR.ipa_invalid', { code: control.value });
    }
    return this.serverError(control);
  }

  protected endpointError(): string {
    const control = this.controls().nso_endpoint_id;
    if (control.hasError('paNsoEndpoint')) {
      return this.i18n.translate('PA.ERR.nso_endpoint_invalid', { code: control.value });
    }
    return this.serverError(control);
  }

  private serverError(control: AbstractControl): string {
    const error: unknown = control.errors?.['serverError'];
    return typeof error === 'string' ? error : '';
  }
}
