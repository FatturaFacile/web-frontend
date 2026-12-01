import { Component, inject, input } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { CertifiedMailAttachment, CertifiedMailMessageDetail, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import { formatBytes, saveBlob, shortHash } from './certified-mail.util';

/** Attachments tab: file list with the extracted text preview and the download. */
@Component({
  selector: 'app-cm-attachments-tab',
  imports: [TranslatePipe, NzButtonModule],
  styleUrl: './certified-mail.scss',
  template: `
    @for (attachment of detail().attachments; track attachment.id) {
      <article class="cmx-deadline" [attr.data-testid]="'cmx-attachment-' + attachment.id">
        <p>
          <strong>{{ attachment.file_name }}</strong>
          <span> - {{ attachment.mime_type }} - {{ size(attachment) }}</span>
        </p>
        @if (attachment.sha256) {
          <p class="cmx-hash">SHA-256: {{ short(attachment.sha256) }}</p>
        }
        <button
          nz-button
          nzSize="small"
          [attr.data-testid]="'cmx-attachment-download-' + attachment.id"
          (click)="download(attachment)"
        >
          {{ 'certifiedMail.proof.download' | translate }}
        </button>
        @if (attachment.extracted_text_preview) {
          <p>{{ 'certifiedMail.attachments.textPreview' | translate }}</p>
          <pre class="cmx-text-preview" tabindex="0">{{ attachment.extracted_text_preview }}</pre>
        } @else {
          <p>{{ 'certifiedMail.attachments.noText' | translate }}</p>
        }
      </article>
    } @empty {
      <p>{{ 'certifiedMail.attachments.none' | translate }}</p>
    }
    @if (detail().body_text) {
      <section class="cmx-section">
        <h4>{{ 'certifiedMail.attachments.body' | translate }}</h4>
        <pre class="cmx-text-preview" tabindex="0">{{ detail().body_text }}</pre>
      </section>
    }
  `,
})
export class CmAttachmentsTabComponent {
  readonly detail = input.required<CertifiedMailMessageDetail>();

  private readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected size(attachment: CertifiedMailAttachment): string {
    return formatBytes(attachment.size_bytes);
  }

  protected short(hash: string): string {
    return shortHash(hash);
  }

  protected async download(attachment: CertifiedMailAttachment): Promise<void> {
    const result = await this.store.downloadAttachment(
      this.detail().id,
      attachment.id,
      attachment.file_name,
    );
    if (result.ok && result.blob !== null) {
      saveBlob(result.blob, attachment.file_name);
    } else {
      this.message.error(this.i18n.translate(result.error ?? 'certifiedMail.error.generic'));
    }
  }
}
