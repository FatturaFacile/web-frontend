import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { CertifiedMailDownloadKind, CertifiedMailMessageDetail } from '@core';
import { TranslatePipe } from '@shared';
import { CM_DOWNLOAD_KINDS, receiptTone } from './certified-mail.util';

/** Legal and cryptographic proof tab: signature certificate, SHA-256 hashes, receipts timeline and the evidence downloads. */
@Component({
  selector: 'app-cm-proof-tab',
  imports: [DatePipe, TranslatePipe, NzButtonModule, NzTagModule, NzTimelineModule],
  styleUrl: './certified-mail.scss',
  template: `
    <section class="cmx-section" data-testid="cmx-proof-signature">
      <h4>{{ 'certifiedMail.proof.signature' | translate }}</h4>
      <dl class="cmx-facts">
        <dt>{{ 'certifiedMail.proof.status' | translate }}</dt>
        <dd>{{ 'certifiedMail.signatureStatus.' + detail().signature.status | translate }}</dd>
        <dt>{{ 'certifiedMail.proof.signer' | translate }}</dt>
        <dd>{{ detail().signature.signer_dn ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.proof.issuer' | translate }}</dt>
        <dd>{{ detail().signature.issuer_dn ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.proof.serial' | translate }}</dt>
        <dd class="cmx-hash">{{ detail().signature.serial_number ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.proof.validity' | translate }}</dt>
        <dd>
          {{ detail().signature.valid_from | date: 'dd/MM/yyyy' }} -
          {{ detail().signature.valid_to | date: 'dd/MM/yyyy' }}
        </dd>
        <dt>{{ 'certifiedMail.proof.verifiedAt' | translate }}</dt>
        <dd>{{ detail().signature.verified_at | date: 'dd/MM/yyyy HH:mm' }}</dd>
        @if (detail().signature.error) {
          <dt>{{ 'certifiedMail.proof.error' | translate }}</dt>
          <dd>{{ detail().signature.error }}</dd>
        }
      </dl>
    </section>

    <section class="cmx-section" data-testid="cmx-proof-hashes">
      <h4>{{ 'certifiedMail.proof.hashes' | translate }}</h4>
      <dl class="cmx-facts">
        @for (kind of kinds; track kind) {
          <dt>{{ 'certifiedMail.proof.part.' + kind | translate }}</dt>
          <dd>
            <span class="cmx-hash">{{ detail().hashes[kind] ?? '-' }}</span>
            @if (detail().hashes[kind]) {
              <button
                nz-button
                nzSize="small"
                [attr.data-testid]="'cmx-download-' + kind"
                (click)="download.emit(kind)"
              >
                {{ 'certifiedMail.proof.download' | translate }}
              </button>
            }
          </dd>
        }
      </dl>
    </section>

    @if (detail().daticert; as daticert) {
      <section class="cmx-section" data-testid="cmx-proof-daticert">
        <h4>{{ 'certifiedMail.proof.daticert' | translate }}</h4>
        <dl class="cmx-facts">
          <dt>{{ 'certifiedMail.proof.identifier' | translate }}</dt>
          <dd class="cmx-hash">{{ daticert.identificativo ?? '-' }}</dd>
          <dt>{{ 'certifiedMail.proof.type' | translate }}</dt>
          <dd>{{ daticert.tipo ?? '-' }}</dd>
          <dt>{{ 'certifiedMail.proof.issuingProvider' | translate }}</dt>
          <dd>{{ daticert.gestore_emittente ?? '-' }}</dd>
          <dt>{{ 'certifiedMail.proof.dateTime' | translate }}</dt>
          <dd>{{ daticert.data ?? '-' }} {{ daticert.ora ?? '' }}</dd>
          <dt>{{ 'certifiedMail.proof.sender' | translate }}</dt>
          <dd>{{ daticert.mittente ?? '-' }}</dd>
          <dt>{{ 'certifiedMail.proof.recipients' | translate }}</dt>
          <dd>{{ (daticert.destinatari ?? []).join(', ') || '-' }}</dd>
          @if (daticert.errore && daticert.errore !== 'nessuno') {
            <dt>{{ 'certifiedMail.proof.error' | translate }}</dt>
            <dd>{{ daticert.errore }}</dd>
          }
        </dl>
      </section>
    }

    <section class="cmx-section" data-testid="cmx-proof-timeline">
      <h4>{{ 'certifiedMail.proof.timeline' | translate }}</h4>
      <div class="cmx-timeline" aria-live="polite">
        <nz-timeline>
          @for (step of detail().timeline; track step.key) {
            <nz-timeline-item
              [nzColor]="step.key === 'failed' ? 'red' : step.at ? 'green' : 'gray'"
            >
              <strong>{{ 'certifiedMail.timeline.' + step.key | translate }}</strong>
              {{ step.at | date: 'dd/MM/yyyy HH:mm' }}
            </nz-timeline-item>
          }
        </nz-timeline>
      </div>
    </section>

    <section class="cmx-section" data-testid="cmx-proof-receipts">
      <h4>{{ 'certifiedMail.proof.receipts' | translate }}</h4>
      @for (receipt of detail().receipts; track receipt.id) {
        <p>
          <nz-tag [nzColor]="tone(receipt.receipt_type)">{{
            'certifiedMail.receiptType.' + receipt.receipt_type | translate
          }}</nz-tag>
          {{ receipt.issued_at | date: 'dd/MM/yyyy HH:mm' }}
          @if (receipt.delivery_mode) {
            <span>({{ receipt.delivery_mode }})</span>
          }
          @if (receipt.issuer) {
            <span> - {{ receipt.issuer }}</span>
          }
          @if (receipt.proof_token) {
            <span class="cmx-hash"> {{ receipt.proof_token }}</span>
          }
          @if (receipt.error_code) {
            <span> - {{ receipt.error_code }}</span>
          }
        </p>
      } @empty {
        <p>{{ 'certifiedMail.proof.noReceipts' | translate }}</p>
      }
    </section>
  `,
})
export class CmProofTabComponent {
  readonly detail = input.required<CertifiedMailMessageDetail>();
  readonly download = output<CertifiedMailDownloadKind>();

  protected readonly kinds = CM_DOWNLOAD_KINDS;

  protected tone(type: Parameters<typeof receiptTone>[0]): string {
    return receiptTone(type);
  }
}
