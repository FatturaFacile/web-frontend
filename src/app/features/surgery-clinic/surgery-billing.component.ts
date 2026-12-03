import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { CrmApiService, I18nService, ScExportFile, ScFlowType, ScPayerInput } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryBillingStore, SurgeryLookupStore } from './surgery-clinic.stores';
import {
  ScOutcome,
  claimsNeedingContact,
  downloadAs,
  errorText,
  formatMoney,
  sharePercent,
} from './surgery-clinic.util';
import {
  ScFeedback,
  SurgeryFeedbackComponent,
  SurgeryStatusTagComponent,
} from './surgery-shared.components';

interface ScPayerDraft extends ScPayerInput {
  convention_code: string;
}

interface ScContactOption {
  id: string;
  label: string;
}

/** Wait after the last change of the payers before the breakdown is asked from the API. */
const PREVIEW_DEBOUNCE_MS = 350;

/**
 * Multi-payer billing and regulatory export center of one episode: the live breakdown between the insurers (covered quota, deductible, co-pay, excess
 * over the ceiling) and the patient, the draft claims, the invoices, and the MediData XML (TARMED / TARDOC / SwissDRG), Sistema TS and SDO / ASA flows.
 */
@Component({
  selector: 'app-surgery-billing',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    SurgeryFeedbackComponent,
    SurgeryStatusTagComponent,
    TranslatePipe,
  ],
  providers: [SurgeryBillingStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_BILLING' | translate"
      [subtitle]="store.procedure()?.procedure_code ?? ''"
    ></app-page-header>

    <app-surgery-feedback [feedback]="feedback()" />
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.procedure(); as procedure) {
        <div class="toolbar" data-test="summary">
          <span>
            <strong>{{ procedure.procedure_name }}</strong> — {{ procedure.patient_reference }} ·
            {{ 'SURGERY.UI.billing.total' | translate }}: {{ money(procedure.billable_amount) }}
          </span>
          <app-surgery-status-tag enumName="PROCEDURE_STATUS" [value]="procedure.status" />
          <span class="spacer"></span>
          <button nz-button class="touch" data-test="calculate-fees" (click)="calculateFees()">
            {{ 'SURGERY.UI.billing.calculateFees' | translate }}
          </button>
          <a nz-button class="touch" routerLink="/surgery-clinic/fees">{{
            'NAV.SURGERY_FEES' | translate
          }}</a>
        </div>

        <nz-card [nzTitle]="'SURGERY.UI.billing.configurator' | translate" data-test="configurator">
          @for (payer of payers(); track $index) {
            <div class="split-row" [attr.data-test]="'payer-' + $index">
              <label class="field" [attr.for]="'sc-bill-conv-' + $index">
                <span>{{ 'SURGERY.UI.billing.payer' | translate: { n: $index + 1 } }}</span>
                <nz-select
                  [nzId]="'sc-bill-conv-' + $index"
                  [ngModel]="payer.convention_code"
                  (ngModelChange)="patch($index, { convention_code: $event })"
                >
                  @for (convention of conventions(); track convention.code) {
                    <nz-option
                      [nzValue]="convention.code"
                      [nzLabel]="
                        convention.name +
                        ' (' +
                        ('SURGERY.V.PAYER_TYPE.' + convention.payer_type | translate) +
                        ')'
                      "
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" [attr.for]="'sc-bill-cov-' + $index">
                <span>{{ 'SURGERY.UI.billing.coveragePercent' | translate }}</span>
                <nz-input-number
                  [nzId]="'sc-bill-cov-' + $index"
                  [nzMin]="0"
                  [nzMax]="100"
                  [ngModel]="payer.coverage_percent"
                  (ngModelChange)="patch($index, { coverage_percent: $event })"
                ></nz-input-number>
              </label>
              <label class="field" [attr.for]="'sc-bill-ded-' + $index">
                <span>{{ 'SURGERY.UI.billing.deductible' | translate }}</span>
                <nz-input-number
                  [nzId]="'sc-bill-ded-' + $index"
                  [nzMin]="0"
                  [ngModel]="payer.deductible_remaining"
                  (ngModelChange)="patch($index, { deductible_remaining: $event })"
                ></nz-input-number>
              </label>
              <label class="field" [attr.for]="'sc-bill-cop-' + $index">
                <span>{{ 'SURGERY.UI.billing.copayPercent' | translate }}</span>
                <nz-input-number
                  [nzId]="'sc-bill-cop-' + $index"
                  [nzMin]="0"
                  [nzMax]="100"
                  [ngModel]="payer.copay_percent"
                  (ngModelChange)="patch($index, { copay_percent: $event })"
                ></nz-input-number>
              </label>
              <label class="field" [attr.for]="'sc-bill-ceil-' + $index">
                <span>{{ 'SURGERY.UI.billing.ceiling' | translate }}</span>
                <nz-input-number
                  [nzId]="'sc-bill-ceil-' + $index"
                  [nzMin]="0"
                  [ngModel]="payer.ceiling_remaining"
                  (ngModelChange)="patch($index, { ceiling_remaining: $event })"
                ></nz-input-number>
              </label>
              <div class="field">
                <span>&nbsp;</span>
                <button
                  nz-button
                  class="touch"
                  [attr.data-test]="'remove-payer-' + $index"
                  (click)="removePayer($index)"
                >
                  {{ 'SURGERY.UI.btn.remove' | translate }}
                </button>
              </div>
            </div>
          }
          <div class="toolbar">
            <button
              nz-button
              class="touch"
              data-test="add-payer"
              [disabled]="payers().length >= 6 || conventions().length === 0"
              (click)="addPayer()"
            >
              {{ 'SURGERY.UI.billing.addPayer' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              class="touch"
              data-test="save-split"
              [disabled]="store.busy() || !store.preview()"
              (click)="saveSplit()"
            >
              {{ 'SURGERY.UI.billing.saveSplit' | translate }}
            </button>
          </div>

          @if (store.preview(); as preview) {
            <nz-table
              #previewTable
              [nzData]="preview.claims"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="breakdown"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.billing.payerName' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.billing.covered' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.billing.deductibleShort' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.billing.copay' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.billing.excess' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.billing.patient' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (claim of previewTable.data; track claim.sequence) {
                  <tr>
                    <td>
                      {{
                        claim.payer_type === 'self_pay'
                          ? ('SURGERY.V.PAYER_TYPE.self_pay' | translate)
                          : claim.payer_name
                      }}
                    </td>
                    <td class="amount">{{ money(claim.covered_amount) }}</td>
                    <td class="amount">{{ money(claim.deductible_amount) }}</td>
                    <td class="amount">{{ money(claim.copay_amount) }}</td>
                    <td class="amount">{{ money(claim.excess_amount) }}</td>
                    <td class="amount">{{ money(claim.patient_amount) }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <div class="kpi-grid" style="margin-top: 12px">
              <div data-test="insurer-total">
                <div class="hint">{{ 'SURGERY.UI.billing.insurerTotal' | translate }}</div>
                <strong>{{ money(preview.insurer_total) }}</strong>
                <nz-progress
                  [nzPercent]="share(preview.insurer_total, preview.total)"
                  nzSize="small"
                ></nz-progress>
              </div>
              <div data-test="patient-total">
                <div class="hint">{{ 'SURGERY.UI.billing.patientBalance' | translate }}</div>
                <strong>{{ money(preview.patient_total) }}</strong>
                <nz-progress
                  [nzPercent]="share(preview.patient_total, preview.total)"
                  nzSize="small"
                  nzStatus="exception"
                ></nz-progress>
              </div>
            </div>
          }
        </nz-card>

        <h3 class="section-title">{{ 'SURGERY.UI.billing.claims' | translate }}</h3>
        <nz-table
          #claimsTable
          [nzData]="store.claims()"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="claims"
        >
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'SURGERY.UI.billing.payerName' | translate }}</th>
              <th class="amount">{{ 'SURGERY.UI.billing.covered' | translate }}</th>
              <th class="amount">{{ 'SURGERY.UI.billing.patient' | translate }}</th>
              <th>{{ 'SURGERY.UI.billing.status' | translate }}</th>
              <th>{{ 'SURGERY.UI.billing.contact' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (claim of claimsTable.data; track claim.id) {
              <tr>
                <td>{{ claim.sequence }}</td>
                <td>
                  {{
                    claim.payer_type === 'self_pay'
                      ? ('SURGERY.V.PAYER_TYPE.self_pay' | translate)
                      : claim.payer_name
                  }}
                </td>
                <td class="amount">{{ money(claim.covered_amount) }}</td>
                <td class="amount">{{ money(claim.patient_amount) }}</td>
                <td><app-surgery-status-tag enumName="CLAIM_STATUS" [value]="claim.status" /></td>
                <td>
                  @if (needsContact(claim.sequence)) {
                    <nz-select
                      nzShowSearch
                      nzServerSearch
                      style="min-width: 200px"
                      [attr.data-test]="'contact-' + claim.sequence"
                      [nzPlaceHolder]="'SURGERY.UI.billing.contactPlaceholder' | translate"
                      [ngModel]="contacts()[claim.sequence] ?? null"
                      (ngModelChange)="pickContact(claim.sequence, $event)"
                      (nzOnSearch)="searchContacts($event)"
                    >
                      @for (option of contactOptions(); track option.id) {
                        <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                      }
                    </nz-select>
                  }
                </td>
                <td>
                  @if (claim.has_payload) {
                    <button
                      nz-button
                      nzSize="small"
                      [attr.data-test]="'download-' + claim.sequence"
                      (click)="downloadClaim(claim.id, claim.sequence)"
                    >
                      {{ 'SURGERY.UI.billing.download' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="toolbar" style="margin-top: 12px">
          <button
            nz-button
            nzType="primary"
            class="touch"
            data-test="invoice"
            [disabled]="store.busy() || !canInvoice()"
            (click)="invoice()"
          >
            {{ 'SURGERY.UI.billing.invoice' | translate }}
          </button>
          @if (procedure.status !== 'completed') {
            <span class="hint" data-test="invoice-hint">{{
              'SURGERY.UI.billing.invoiceHint' | translate
            }}</span>
          }
        </div>

        <h3 class="section-title">{{ 'SURGERY.UI.billing.exportCenter' | translate }}</h3>
        <div class="form-grid" data-test="export">
          <label class="field" for="sc-exp-flow">
            <span>{{ 'SURGERY.UI.billing.flow' | translate }}</span>
            <nz-select nzId="sc-exp-flow" [ngModel]="flow()" (ngModelChange)="flow.set($event)">
              @for (item of flows(); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'SURGERY.V.FLOW_TYPE.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (flow() === 'sdo_asa') {
            <label class="field" for="sc-exp-period">
              <span>{{ 'SURGERY.UI.billing.period' | translate }}</span>
              <input
                nz-input
                id="sc-exp-period"
                type="month"
                [ngModel]="period()"
                (ngModelChange)="period.set($event)"
              />
            </label>
          }
          @if (flow() === 'sistema_ts') {
            <label class="field inline" for="sc-exp-traceable">
              <nz-switch
                nzId="sc-exp-traceable"
                [ngModel]="traceable()"
                (ngModelChange)="traceable.set($event)"
              ></nz-switch>
              <span>{{ 'SURGERY.UI.billing.paymentTraceable' | translate }}</span>
            </label>
            <label class="field inline" for="sc-exp-opposition">
              <nz-switch
                nzId="sc-exp-opposition"
                [ngModel]="opposition()"
                (ngModelChange)="opposition.set($event)"
              ></nz-switch>
              <span>{{ 'SURGERY.UI.billing.patientOpposition' | translate }}</span>
            </label>
          }
          <div class="field">
            <span>&nbsp;</span>
            <button
              nz-button
              nzType="primary"
              class="touch"
              data-test="generate"
              [disabled]="store.busy()"
              (click)="generate()"
            >
              {{ 'SURGERY.UI.billing.generate' | translate }}
            </button>
          </div>
        </div>

        @for (file of store.files(); track file.filename) {
          <nz-card
            class="export-file"
            [nzTitle]="file.filename"
            [attr.data-test]="'file-' + file.flow"
          >
            <div class="hint">
              {{ 'SURGERY.UI.billing.checksum' | translate }}: {{ file.checksum }}
            </div>
            <pre class="payload" data-test="payload">{{ file.payload }}</pre>
            <button nz-button class="touch" data-test="download-file" (click)="downloadFile(file)">
              {{ 'SURGERY.UI.billing.download' | translate }}
            </button>
          </nz-card>
        }

        <h3 class="section-title">{{ 'SURGERY.UI.billing.profile' | translate }}</h3>
        <form
          [formGroup]="profileForm"
          class="form-grid"
          data-test="profile"
          (ngSubmit)="saveProfile()"
        >
          <label class="field" for="sc-prof-zsr">
            <span>{{ 'SURGERY.UI.field.zsrNumber' | translate }}</span>
            <input nz-input id="sc-prof-zsr" maxlength="20" formControlName="zsr_number" />
          </label>
          <label class="field" for="sc-prof-gln">
            <span>{{ 'SURGERY.UI.field.gln' | translate }}</span>
            <input nz-input id="sc-prof-gln" maxlength="20" formControlName="gln" />
          </label>
          <label class="field" for="sc-prof-canton">
            <span>{{ 'SURGERY.UI.field.canton' | translate }}</span>
            <input nz-input id="sc-prof-canton" maxlength="2" formControlName="canton" />
          </label>
          <label class="field" for="sc-prof-structure">
            <span>{{ 'SURGERY.UI.field.structureCode' | translate }}</span>
            <input
              nz-input
              id="sc-prof-structure"
              maxlength="20"
              formControlName="structure_code"
            />
          </label>
          <div class="field">
            <span>&nbsp;</span>
            <button nz-button class="touch" type="submit" data-test="save-profile">
              {{ 'SURGERY.UI.btn.save' | translate }}
            </button>
          </div>
        </form>
      }
    </nz-spin>
  `,
})
export class SurgeryBillingComponent implements OnInit {
  protected readonly store = inject(SurgeryBillingStore);
  private readonly lookups = inject(SurgeryLookupStore);
  private readonly route = inject(ActivatedRoute);
  private readonly crm = inject(CrmApiService);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);

  protected readonly feedback = signal<ScFeedback | null>(null);
  protected readonly payers = signal<ScPayerDraft[]>([]);
  protected readonly contacts = signal<Record<number, string>>({});
  protected readonly contactOptions = signal<ScContactOption[]>([]);
  protected readonly flow = signal<ScFlowType>('medidata');
  protected readonly period = signal('');
  protected readonly traceable = signal(true);
  protected readonly opposition = signal(false);

  protected readonly profileForm = this.fb.nonNullable.group({
    zsr_number: this.fb.nonNullable.control<string | null>(null),
    gln: this.fb.nonNullable.control<string | null>(null),
    canton: this.fb.nonNullable.control<string | null>(null),
    structure_code: this.fb.nonNullable.control<string | null>(null),
  });

  protected readonly conventions = computed(() => {
    const jurisdiction = this.store.procedure()?.jurisdiction;

    return (this.lookups.catalogs()?.payer_conventions ?? []).filter(
      (convention) =>
        convention.payer_type !== 'self_pay' &&
        (!jurisdiction || convention.jurisdiction === jurisdiction),
    );
  });
  protected readonly flows = computed<ScFlowType[]>(() =>
    this.store.procedure()?.jurisdiction === 'IT' ? ['sistema_ts', 'sdo_asa'] : ['medidata'],
  );
  protected readonly loadError = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly canInvoice = computed(
    () =>
      this.store.procedure()?.status === 'completed' &&
      this.store.claims().some((claim) => claim.status === 'draft') &&
      claimsNeedingContact(this.store.claims()).every((sequence) => !!this.contacts()[sequence]),
  );

  constructor() {
    // Live breakdown: the API calculates it, the screen asks again shortly after the last change.
    effect((onCleanup) => {
      const payers = this.payers();
      if (!this.store.procedure()) {
        return;
      }
      const timer = setTimeout(
        () => void this.store.previewSplit(payers.map((payer) => this.payload(payer))),
        PREVIEW_DEBOUNCE_MS,
      );
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      const profile = this.store.profile();
      if (profile) {
        this.profileForm.patchValue(profile);
      }
    });
    effect(() => {
      const first = this.flows()[0];
      if (!this.flows().includes(this.flow())) {
        this.flow.set(first);
      }
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.store.load(id);
    }
  }

  protected money(amount: number): string {
    return formatMoney(
      amount,
      this.store.procedure()?.currency ?? 'CHF',
      this.i18n.currentLanguage(),
    );
  }

  protected share(part: number, total: number): number {
    return sharePercent(part, total);
  }

  private payload(payer: ScPayerDraft): ScPayerInput {
    return {
      convention_code: payer.convention_code,
      coverage_percent: payer.coverage_percent ?? undefined,
      deductible_remaining: payer.deductible_remaining ?? undefined,
      copay_percent: payer.copay_percent ?? undefined,
      ceiling_remaining: payer.ceiling_remaining ?? undefined,
    };
  }

  protected addPayer(): void {
    const first = this.conventions()[0];
    if (first) {
      this.payers.update((list) => [
        ...list,
        {
          convention_code: first.code,
          coverage_percent: first.coverage_percent,
          deductible_remaining: first.deductible_amount,
          copay_percent: first.copay_percent,
          ceiling_remaining: first.ceiling_amount,
        },
      ]);
    }
  }

  protected removePayer(index: number): void {
    this.payers.update((list) => list.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<ScPayerDraft>): void {
    this.payers.update((list) =>
      list.map((payer, position) => {
        if (position !== index) {
          return payer;
        }
        // A new convention brings its own default rules.
        const convention = change.convention_code
          ? this.conventions().find((item) => item.code === change.convention_code)
          : undefined;

        return convention
          ? {
              ...payer,
              convention_code: convention.code,
              coverage_percent: convention.coverage_percent,
              deductible_remaining: convention.deductible_amount,
              copay_percent: convention.copay_percent,
              ceiling_remaining: convention.ceiling_amount,
            }
          : { ...payer, ...change };
      }),
    );
  }

  protected needsContact(sequence: number): boolean {
    return claimsNeedingContact(this.store.claims()).includes(sequence);
  }

  protected pickContact(sequence: number, id: string | null): void {
    this.contacts.update((current) => {
      const next = { ...current };
      if (id) {
        next[sequence] = id;
      } else {
        delete next[sequence];
      }

      return next;
    });
  }

  protected async searchContacts(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.crm.getContacts({ search: term, per_page: 20 }));
      this.contactOptions.set(
        page.data.map((contact) => ({
          id: contact.id,
          label:
            contact.company_name ??
            [contact.first_name, contact.last_name].filter(Boolean).join(' '),
        })),
      );
    } catch {
      this.contactOptions.set([]);
    }
  }

  private async report(work: Promise<ScOutcome>, successKey: string): Promise<void> {
    this.feedback.set({ outcome: await work, successKey });
  }

  protected saveSplit(): Promise<void> {
    return this.report(
      this.store.saveSplit(this.payers().map((payer) => this.payload(payer))),
      'SURGERY.MSG.claims_split',
    );
  }

  protected invoice(): Promise<void> {
    const contacts: Record<string, string> = {};
    for (const [sequence, id] of Object.entries(this.contacts())) {
      contacts[sequence] = id;
    }

    return this.report(this.store.invoice(contacts), 'SURGERY.MSG.claims_invoiced');
  }

  protected generate(): Promise<void> {
    return this.report(
      this.store.generate(this.flow(), {
        period: this.flow() === 'sdo_asa' && this.period() ? this.period() : null,
        payment_traceable: this.flow() === 'sistema_ts' ? this.traceable() : null,
        patient_opposition: this.flow() === 'sistema_ts' ? this.opposition() : null,
      }),
      'SURGERY.MSG.export_generated',
    );
  }

  protected calculateFees(): Promise<void> {
    return this.report(this.store.calculateFees(), 'SURGERY.MSG.fees_calculated');
  }

  protected saveProfile(): Promise<void> {
    return this.report(
      this.store.saveProfile(this.profileForm.getRawValue()),
      'SURGERY.MSG.profile_saved',
    );
  }

  protected downloadFile(file: ScExportFile): void {
    downloadAs(file.payload, file.filename, file.content_type);
  }

  protected async downloadClaim(claimId: string, sequence: number): Promise<void> {
    const blob = await firstValueFrom(this.store.downloadPayload(claimId));
    downloadAs(blob, `claim-${sequence}.xml`);
  }
}
