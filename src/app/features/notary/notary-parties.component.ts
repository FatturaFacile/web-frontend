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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NtDossierDetail, NtParty } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore, NotaryLookupStore } from './notary.stores';
import { blankToNull, feedbackOf, NtFeedback } from './notary.util';

export function blankParty(): NtParty {
  return {
    role: 'buyer',
    name: '',
    fiscal_code: null,
    uid: null,
    is_company: false,
    civil_status: null,
    marital_regime: 'not_applicable',
    is_pep: false,
  };
}

/** Cleaned copy of the parties for the API: blank texts become null and a company has no marital regime. */
export function partiesPayload(parties: NtParty[]): NtParty[] {
  return parties
    .filter((party) => party.name.trim() !== '')
    .map((party) => ({
      role: party.role,
      name: party.name.trim(),
      fiscal_code: blankToNull(party.fiscal_code),
      uid: blankToNull(party.uid),
      is_company: party.is_company,
      civil_status: party.is_company ? null : blankToNull(party.civil_status),
      marital_regime: party.is_company ? 'not_applicable' : party.marital_regime,
      is_pep: party.is_pep,
    }));
}

/** Appearing parties (comparenti): role, fiscal code or UID, civil status and marital property regime. */
@Component({
  selector: 'app-notary-parties',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.parties.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="parties-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }
      <nz-table nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.parties.role' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.name' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.fiscalCode' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.uid' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.company' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.civilStatus' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.regime' | translate }}</th>
            <th>{{ 'NOTARY.UI.parties.pep' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (party of rows(); track $index) {
            <tr data-test="party-row">
              <td>
                <nz-select
                  [nzDisabled]="frozen()"
                  [ngModel]="party.role"
                  (ngModelChange)="patch($index, { role: $event })"
                >
                  @for (role of roles(); track role) {
                    <nz-option [nzValue]="role" [nzLabel]="'NOTARY.V.' + role | translate"></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <input
                  nz-input
                  maxlength="200"
                  [attr.aria-label]="'NOTARY.UI.parties.name' | translate"
                  [disabled]="frozen()"
                  [ngModel]="party.name"
                  (ngModelChange)="patch($index, { name: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  maxlength="40"
                  [attr.aria-label]="'NOTARY.UI.parties.fiscalCode' | translate"
                  [disabled]="frozen()"
                  [ngModel]="party.fiscal_code"
                  (ngModelChange)="patch($index, { fiscal_code: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  maxlength="40"
                  [attr.aria-label]="'NOTARY.UI.parties.uid' | translate"
                  [disabled]="frozen()"
                  [ngModel]="party.uid"
                  (ngModelChange)="patch($index, { uid: $event })"
                />
              </td>
              <td>
                <nz-switch
                  [nzDisabled]="frozen()"
                  [ngModel]="party.is_company"
                  (ngModelChange)="patch($index, { is_company: $event })"
                ></nz-switch>
              </td>
              <td>
                <input
                  nz-input
                  maxlength="40"
                  [attr.aria-label]="'NOTARY.UI.parties.civilStatus' | translate"
                  [disabled]="frozen() || party.is_company"
                  [ngModel]="party.civil_status"
                  (ngModelChange)="patch($index, { civil_status: $event })"
                />
              </td>
              <td>
                <nz-select
                  [nzDisabled]="frozen() || party.is_company"
                  [ngModel]="party.marital_regime"
                  (ngModelChange)="patch($index, { marital_regime: $event })"
                >
                  @for (regime of regimes(); track regime) {
                    <nz-option
                      [nzValue]="regime"
                      [nzLabel]="'NOTARY.V.' + regime | translate"
                    ></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <nz-switch
                  [nzDisabled]="frozen()"
                  [ngModel]="party.is_pep"
                  (ngModelChange)="patch($index, { is_pep: $event })"
                ></nz-switch>
              </td>
              <td>
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  data-test="remove-party"
                  [disabled]="frozen()"
                  (click)="remove($index)"
                >
                  {{ 'NOTARY.UI.action.remove' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <div class="row-actions">
        <button nz-button data-test="add-party" [disabled]="frozen()" (click)="add()">
          {{ 'NOTARY.UI.parties.add' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="save-parties"
          [nzLoading]="store.busy()"
          [disabled]="frozen() || !hasParties()"
          (click)="save()"
        >
          {{ 'NOTARY.UI.action.save' | translate }}
        </button>
      </div>
    </nz-card>
  `,
})
export class NotaryPartiesComponent {
  protected readonly store = inject(NotaryDossierStore);
  private readonly lookup = inject(NotaryLookupStore);

  protected readonly frozen = this.store.stipulated;
  protected readonly rows = signal<NtParty[]>([]);
  protected readonly feedback = signal<NtFeedback | null>(null);

  protected readonly roles = computed(() => this.lookup.catalogs()?.party_roles ?? []);
  protected readonly regimes = computed(() => this.lookup.catalogs()?.marital_regimes ?? []);
  protected readonly hasParties = computed(() => this.rows().some((row) => row.name.trim() !== ''));

  constructor() {
    effect(() => {
      const dossier: NtDossierDetail | null = this.store.dossier();
      this.rows.set(dossier ? dossier.parties.map((party) => ({ ...party })) : []);
    });
  }

  protected add(): void {
    this.rows.update((rows) => [...rows, blankParty()]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<NtParty>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveParties(partiesPayload(this.rows()));
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.partiesSaved'));
  }
}
