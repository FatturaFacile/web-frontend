import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NuBillingDocument, NuRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NutritionBillingProfileFormComponent } from './nutrition-billing-profile.component';
import { NutritionInvoiceBuilderComponent } from './nutrition-invoice-builder.component';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionBillingStore } from './nutrition.stores';
import {
  blankToNull,
  canRecordTransmission,
  feedbackOf,
  NuFeedback,
  transmissionColor,
} from './nutrition.util';

/**
 * Tab 5, healthcare billing and fiscal history: the invoice builder with its preview, the documents of the patient with the Sistema TS transmission
 * status (and the modal that records the outcome), the Swiss XML download and the fiscal profile of the practice. The {@link NutritionBillingStore} is
 * provided by the patient page, so the invoice of the quick action shows up here too.
 */
@Component({
  selector: 'app-nutrition-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    NutritionBillingProfileFormComponent,
    NutritionFeedbackComponent,
    NutritionInvoiceBuilderComponent,
    NzButtonModule,
    NzCollapseModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <nz-collapse [nzBordered]="false">
      <nz-collapse-panel
        [nzHeader]="'NUTRITION.BILL.fiscalProfile' | translate"
        [nzActive]="false"
        data-test="profile-panel"
      >
        <app-nutrition-billing-profile-form></app-nutrition-billing-profile-form>
      </nz-collapse-panel>
    </nz-collapse>

    <h3 class="section-title">{{ 'NUTRITION.BILL.newInvoice' | translate }}</h3>
    <app-nutrition-invoice-builder
      [record]="record()"
      [packages]="billablePackages()"
      [packageId]="record().active_package?.id ?? null"
      (created)="onCreated()"
    ></app-nutrition-invoice-builder>

    <h3 class="section-title">{{ 'NUTRITION.BILL.history' | translate }}</h3>
    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="store.documents()"
        [nzShowPagination]="false"
        [nzNoResult]="'NUTRITION.EMPTY.documents' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'NUTRITION.COL.date' | translate }}</th>
            <th>{{ 'NUTRITION.COL.document' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.BILL.net' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.COL.contribution' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.COL.vat' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.BILL.stampDuty' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.BILL.total' | translate }}</th>
            <th>Sistema TS</th>
            <th>{{ 'NUTRITION.COL.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (document of table.data; track document.id) {
            <tr data-test="document-row">
              <td>{{ document.created_at | date: 'medium' }}</td>
              <td>
                {{ 'NUTRITION.V.DOC_KIND.' + document.kind | translate }}
                <nz-tag>{{
                  'NUTRITION.V.JURISDICTION.' + document.jurisdiction | translate
                }}</nz-tag>
              </td>
              <td class="amount">{{ document.net_amount ?? 0 | currency: document.currency }}</td>
              <td class="amount">
                {{ document.social_security_amount ?? 0 | currency: document.currency }}
              </td>
              <td class="amount">{{ document.vat_amount ?? 0 | currency: document.currency }}</td>
              <td class="amount">
                {{ document.stamp_duty_amount ?? 0 | currency: document.currency }}
              </td>
              <td class="amount">{{ document.total_amount ?? 0 | currency: document.currency }}</td>
              <td>
                <nz-tag
                  [nzColor]="statusColor(document)"
                  [attr.data-test]="'transmission-' + document.id"
                >
                  {{
                    'NUTRITION.V.TRANSMISSION_STATUS.' + document.transmission_status | translate
                  }}
                </nz-tag>
                @if (document.transmission_protocol) {
                  <div class="hint">{{ document.transmission_protocol }}</div>
                }
              </td>
              <td>
                @if (canRecord(document)) {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'record-transmission-' + document.id"
                    (click)="openTransmission(document)"
                  >
                    {{ 'NUTRITION.BILL.recordTransmission' | translate }}
                  </button>
                }
                @if (document.has_xml) {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'download-xml-' + document.id"
                    (click)="downloadXml(document)"
                  >
                    {{ 'NUTRITION.BILL.downloadXml' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="transmitting() !== null"
      [nzTitle]="'NUTRITION.BILL.recordTransmission' | translate"
      [nzOkText]="'NUTRITION.BTN.save' | translate"
      [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
      [nzOkDisabled]="accepted() && !protocol().trim()"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="saveTransmission()"
      (nzOnCancel)="transmitting.set(null)"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="modalError()"></app-nutrition-feedback>
        <label class="field inline" for="nu-ts-accepted">
          <nz-switch
            nzId="nu-ts-accepted"
            [ngModel]="accepted()"
            (ngModelChange)="accepted.set($event)"
            data-test="accepted"
          ></nz-switch>
          <span>{{ 'NUTRITION.BILL.accepted' | translate }}</span>
        </label>
        @if (accepted()) {
          <label class="field" for="nu-ts-protocol">
            <span>{{ 'NUTRITION.BILL.protocol' | translate }} *</span>
            <input
              nz-input
              id="nu-ts-protocol"
              maxlength="60"
              [ngModel]="protocol()"
              (ngModelChange)="protocol.set($event)"
            />
          </label>
        } @else {
          <p class="hint">{{ 'NUTRITION.BILL.rejectedHint' | translate }}</p>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class NutritionBillingComponent implements OnInit {
  protected readonly store = inject(NutritionBillingStore);

  readonly record = input.required<NuRecord>();
  /** An invoice was created: the page can refresh its header. */
  readonly changed = output<void>();

  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly modalError = signal<NuFeedback | null>(null);
  protected readonly transmitting = signal<NuBillingDocument | null>(null);
  protected readonly accepted = signal(true);
  protected readonly protocol = signal('');

  protected readonly billablePackages = computed(() => {
    const active = this.record().active_package;
    const fromStore = this.store.packages().filter((item) => item.status === 'active');
    return active && !fromStore.some((item) => item.id === active.id)
      ? [active, ...fromStore]
      : fromStore;
  });

  ngOnInit(): Promise<void> {
    return this.store.loadDocuments(this.record().id);
  }

  protected statusColor(document: NuBillingDocument): string {
    return transmissionColor(document.transmission_status);
  }

  protected canRecord(document: NuBillingDocument): boolean {
    return canRecordTransmission(document);
  }

  protected onCreated(): void {
    this.changed.emit();
  }

  protected openTransmission(document: NuBillingDocument): void {
    this.modalError.set(null);
    this.accepted.set(true);
    this.protocol.set('');
    this.transmitting.set(document);
  }

  protected async saveTransmission(): Promise<void> {
    const document = this.transmitting();
    if (!document) {
      return;
    }
    const outcome = await this.store.recordTransmission(this.record().id, document.id, {
      accepted: this.accepted(),
      transmission_protocol: this.accepted() ? blankToNull(this.protocol()) : null,
    });
    if (!outcome.ok) {
      this.modalError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.transmissionRecorded'));
      return;
    }
    this.transmitting.set(null);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.transmissionRecorded'));
  }

  protected async downloadXml(document: NuBillingDocument): Promise<void> {
    const outcome = await this.store.downloadXml(document);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.xmlDownloaded'));
  }
}
