import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtAmlPayload, NtBeneficialOwner, NtDossierDetail } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore } from './notary.stores';
import { blankToNull, feedbackOf, NtFeedback, riskColor, toNumber } from './notary.util';

/** Editable copy of the due diligence. */
export interface AmlDraft {
  pep: boolean;
  high_risk_country: boolean;
  complex_structure: boolean;
  identity_verified: boolean;
  cash_amount: number | null;
  beneficial_owners: NtBeneficialOwner[];
  sos_flagged: boolean;
  sos_note: string;
}

export function draftOfAml(dossier: NtDossierDetail): AmlDraft {
  const aml = dossier.aml;

  return {
    pep: aml.pep,
    high_risk_country: aml.high_risk_country,
    complex_structure: aml.complex_structure,
    identity_verified: aml.identity_verified,
    cash_amount: toNumber(aml.cash_amount),
    beneficial_owners: aml.beneficial_owners.map((owner) => ({ ...owner })),
    sos_flagged: aml.sos_flagged,
    sos_note: aml.sos_note ?? '',
  };
}

export function amlPayload(draft: AmlDraft): NtAmlPayload {
  return {
    pep: draft.pep,
    high_risk_country: draft.high_risk_country,
    complex_structure: draft.complex_structure,
    identity_verified: draft.identity_verified,
    cash_amount: toNumber(draft.cash_amount),
    beneficial_owners: draft.beneficial_owners
      .filter((owner) => owner.name.trim() !== '')
      .map((owner) => ({
        name: owner.name.trim(),
        fiscal_code: blankToNull(owner.fiscal_code),
        ownership_percentage:
          owner.ownership_percentage === null || owner.ownership_percentage === undefined
            ? null
            : toNumber(owner.ownership_percentage),
      })),
    sos_flagged: draft.sos_flagged,
    sos_note: draft.sos_flagged ? blankToNull(draft.sos_note) : null,
  };
}

/** Anti money laundering (D.Lgs. 231/2007, LRD): customer due diligence, beneficial owners (titolare effettivo), PEP, risk score and the SOS flag (UIF / MROS). */
@Component({
  selector: 'app-notary-aml',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.aml.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="aml-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }

      @if (store.dossier(); as dossier) {
        <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 3 }">
          <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.risk' | translate">
            <nz-tag data-test="risk-level" [nzColor]="risk(dossier.aml.risk_level)">{{
              'NOTARY.V.' + dossier.aml.risk_level | translate
            }}</nz-tag>
            ({{ dossier.aml.score }}/100)
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.dueDiligence' | translate">
            <span data-test="aml-status">{{ 'NOTARY.V.' + dossier.aml.status | translate }}</span>
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'NOTARY.UI.aml.reasons' | translate">
            @for (reason of dossier.aml.reasons; track reason) {
              <nz-tag data-test="aml-reason">{{ 'NOTARY.AML.' + reason | translate }}</nz-tag>
            } @empty {
              —
            }
          </nz-descriptions-item>
        </nz-descriptions>
        @if (dossier.aml.status === 'enhanced_required') {
          <nz-alert
            class="feedback"
            data-test="enhanced-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'NOTARY.UI.aml.enhancedBanner' | translate"
          ></nz-alert>
        }
      }

      <div class="form-grid">
        <label class="field" for="nt-aml-identity">
          <span>{{ 'NOTARY.UI.aml.identityVerified' | translate }}</span>
          <nz-switch
            nzId="nt-aml-identity"
            [ngModel]="draft().identity_verified"
            (ngModelChange)="patch({ identity_verified: $event })"
          ></nz-switch>
        </label>
        <label class="field" for="nt-aml-pep">
          <span>{{ 'NOTARY.UI.aml.pep' | translate }}</span>
          <nz-switch
            nzId="nt-aml-pep"
            [ngModel]="draft().pep"
            (ngModelChange)="patch({ pep: $event })"
          ></nz-switch>
        </label>
        <label class="field" for="nt-aml-country">
          <span>{{ 'NOTARY.UI.aml.highRiskCountry' | translate }}</span>
          <nz-switch
            nzId="nt-aml-country"
            [ngModel]="draft().high_risk_country"
            (ngModelChange)="patch({ high_risk_country: $event })"
          ></nz-switch>
        </label>
        <label class="field" for="nt-aml-complex">
          <span>{{ 'NOTARY.UI.aml.complexStructure' | translate }}</span>
          <nz-switch
            nzId="nt-aml-complex"
            [ngModel]="draft().complex_structure"
            (ngModelChange)="patch({ complex_structure: $event })"
          ></nz-switch>
        </label>
        <label class="field" for="nt-aml-cash">
          <span>{{ 'NOTARY.UI.aml.cashAmount' | translate }}</span>
          <nz-input-number
            nzId="nt-aml-cash"
            [nzMin]="0"
            [ngModel]="draft().cash_amount"
            (ngModelChange)="patch({ cash_amount: $event })"
          ></nz-input-number>
        </label>
      </div>

      <h4 class="section-title">{{ 'NOTARY.UI.aml.beneficialOwners' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="draft().beneficial_owners" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.parties.name' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.fiscalCode' | translate }}</th>
            <th>{{ 'NOTARY.UI.aml.ownership' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (owner of draft().beneficial_owners; track $index) {
            <tr data-test="owner-row">
              <td>
                <input
                  nz-input
                  maxlength="200"
                  [attr.aria-label]="'NOTARY.UI.parties.name' | translate"
                  [ngModel]="owner.name"
                  (ngModelChange)="patchOwner($index, { name: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  maxlength="40"
                  [attr.aria-label]="'NOTARY.UI.parties.fiscalCode' | translate"
                  [ngModel]="owner.fiscal_code"
                  (ngModelChange)="patchOwner($index, { fiscal_code: $event })"
                />
              </td>
              <td>
                <nz-input-number
                  [nzMin]="0"
                  [nzMax]="100"
                  [ngModel]="owner.ownership_percentage"
                  (ngModelChange)="patchOwner($index, { ownership_percentage: $event })"
                ></nz-input-number>
              </td>
              <td>
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  data-test="remove-owner"
                  (click)="removeOwner($index)"
                >
                  {{ 'NOTARY.UI.action.remove' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <div class="row-actions">
        <button nz-button data-test="add-owner" (click)="addOwner()">
          {{ 'NOTARY.UI.aml.addOwner' | translate }}
        </button>
      </div>

      <h4 class="section-title">{{ 'NOTARY.UI.aml.sos' | translate }}</h4>
      <div class="form-grid single">
        <label class="field" for="nt-aml-sos">
          <span>{{ 'NOTARY.UI.aml.sosFlag' | translate }}</span>
          <nz-switch
            nzId="nt-aml-sos"
            [ngModel]="draft().sos_flagged"
            (ngModelChange)="patch({ sos_flagged: $event })"
          ></nz-switch>
        </label>
        @if (draft().sos_flagged) {
          <label class="field" for="nt-aml-sos-note">
            <span>{{ 'NOTARY.UI.aml.sosNote' | translate }}</span>
            <textarea
              nz-input
              id="nt-aml-sos-note"
              rows="3"
              maxlength="5000"
              [ngModel]="draft().sos_note"
              (ngModelChange)="patch({ sos_note: $event })"
            ></textarea>
          </label>
          @if (store.dossier()?.aml?.sos_channel; as channel) {
            <p class="hint" data-test="sos-channel">
              {{ 'NOTARY.UI.aml.sosChannel' | translate }}: {{ 'NOTARY.V.' + channel | translate }}
            </p>
          }
        }
      </div>

      <div class="row-actions">
        <button
          nz-button
          nzType="primary"
          data-test="save-aml"
          [nzLoading]="store.busy()"
          (click)="save()"
        >
          {{ 'NOTARY.UI.aml.assess' | translate }}
        </button>
      </div>
    </nz-card>
  `,
})
export class NotaryAmlComponent {
  protected readonly store = inject(NotaryDossierStore);

  protected readonly draft = signal<AmlDraft>({
    pep: false,
    high_risk_country: false,
    complex_structure: false,
    identity_verified: false,
    cash_amount: 0,
    beneficial_owners: [],
    sos_flagged: false,
    sos_note: '',
  });
  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly hasOwners = computed(() => this.draft().beneficial_owners.length > 0);

  constructor() {
    effect(() => {
      const dossier = this.store.dossier();
      if (dossier) {
        this.draft.set(draftOfAml(dossier));
      }
    });
  }

  protected risk(level: NtDossierDetail['aml']['risk_level']): string {
    return riskColor(level);
  }

  protected patch(change: Partial<AmlDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected addOwner(): void {
    this.patch({
      beneficial_owners: [
        ...this.draft().beneficial_owners,
        { name: '', fiscal_code: null, ownership_percentage: null },
      ],
    });
  }

  protected removeOwner(index: number): void {
    this.patch({
      beneficial_owners: this.draft().beneficial_owners.filter((_, position) => position !== index),
    });
  }

  protected patchOwner(index: number, change: Partial<NtBeneficialOwner>): void {
    this.patch({
      beneficial_owners: this.draft().beneficial_owners.map((owner, position) =>
        position === index ? { ...owner, ...change } : owner,
      ),
    });
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveAml(amlPayload(this.draft()));
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.amlSaved'));
  }
}
