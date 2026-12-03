import { Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CertifiedMailMessageDetail, CertifiedMailTemplate, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import { formatBytes } from './certified-mail.util';

/** Certified reply composer: pre-approved template, editable subject and body, attachments, sent through the originating mailbox. */
@Component({
  selector: 'app-cm-reply-modal',
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'certifiedMail.reply.title' | translate"
      [nzWidth]="720"
      [nzFooter]="footer"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'certifiedMail.reply.via' | translate: { account: detail().account_name } }}</p>
        @if (error(); as message) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="message | translate"
            data-testid="cmx-reply-error"
          />
        }
        <div class="cmx-form-grid">
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-reply-template">{{ 'certifiedMail.reply.template' | translate }}</label>
            <nz-select
              nzId="cmx-reply-template"
              nzAllowClear
              [nzPlaceHolder]="'certifiedMail.reply.templatePlaceholder' | translate"
              [ngModel]="templateId()"
              (ngModelChange)="applyTemplate($event)"
              data-testid="cmx-reply-template"
            >
              @for (template of applicable(); track template.id) {
                <nz-option
                  [nzValue]="template.id"
                  [nzLabel]="template.name + ' (' + template.locale + ')'"
                />
              }
            </nz-select>
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-reply-to">{{ 'certifiedMail.reply.to' | translate }}</label>
            <input
              nz-input
              id="cmx-reply-to"
              [ngModel]="to()"
              (ngModelChange)="to.set($event)"
              data-testid="cmx-reply-to"
            />
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-reply-subject">{{ 'certifiedMail.reply.subject' | translate }}</label>
            <input
              nz-input
              id="cmx-reply-subject"
              [ngModel]="subject()"
              (ngModelChange)="subject.set($event)"
              data-testid="cmx-reply-subject"
            />
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-reply-body">{{ 'certifiedMail.reply.body' | translate }}</label>
            <textarea
              nz-input
              id="cmx-reply-body"
              rows="10"
              [ngModel]="body()"
              (ngModelChange)="body.set($event)"
              data-testid="cmx-reply-body"
            ></textarea>
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-reply-files">{{ 'certifiedMail.reply.attachments' | translate }}</label>
            <input
              id="cmx-reply-files"
              type="file"
              multiple
              (change)="onFiles($event)"
              data-testid="cmx-reply-files"
            />
            @for (file of files(); track file.name) {
              <span>{{ file.name }} ({{ size(file) }})</span>
            }
          </div>
        </div>
      </ng-container>
      <ng-template #footer>
        <button nz-button data-testid="cmx-reply-cancel" (click)="open.set(false)">
          {{ 'certifiedMail.reply.cancel' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          [disabled]="!canSend()"
          [nzLoading]="store.saving()"
          data-testid="cmx-reply-send"
          (click)="send()"
        >
          {{ 'certifiedMail.reply.send' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class CmReplyModalComponent {
  readonly detail = input.required<CertifiedMailMessageDetail>();
  readonly open = model(false);

  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly templates = signal<CertifiedMailTemplate[]>([]);
  protected readonly templateId = signal<string | null>(null);
  protected readonly to = signal('');
  protected readonly subject = signal('');
  protected readonly body = signal('');
  protected readonly files = signal<File[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly applicable = computed(() =>
    this.templates().filter(
      (template) =>
        template.is_active &&
        (template.applicable_categories.length === 0 ||
          template.applicable_categories.includes(this.detail().act_category)),
    ),
  );
  protected readonly canSend = computed(
    () => this.subject().trim() !== '' && this.body().trim() !== '' && this.to().trim() !== '',
  );

  constructor() {
    effect(() => {
      if (!this.open()) {
        return;
      }
      const detail = this.detail();
      this.to.set(detail.from_address);
      this.subject.set(
        this.i18n.translate('certifiedMail.reply.subjectPrefix', { subject: detail.subject }),
      );
      this.body.set('');
      this.files.set([]);
      this.templateId.set(null);
      this.error.set(null);
      void this.store.listTemplates().then((templates) => this.templates.set(templates));
    });
  }

  protected size(file: File): string {
    return formatBytes(file.size);
  }

  protected onFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.files.set(Array.from(input.files ?? []));
  }

  protected async applyTemplate(id: string | null): Promise<void> {
    this.templateId.set(id);
    if (id === null) {
      return;
    }
    const rendered = await this.store.renderTemplate(id, this.detail().id);
    if (rendered === null) {
      this.error.set('certifiedMail.error.render');

      return;
    }
    this.error.set(null);
    this.subject.set(rendered.subject);
    this.body.set(rendered.body);
  }

  protected async send(): Promise<void> {
    const recipients = this.to()
      .split(/[;,\s]+/)
      .filter((address) => address !== '');
    const outcome = await this.store.reply(this.detail().id, {
      subject: this.subject().trim(),
      body: this.body(),
      template_id: this.templateId(),
      to_addresses: recipients,
      attachments: this.files(),
    });

    if (outcome.ok) {
      this.message.success(this.i18n.translate('certifiedMail.reply.sent'));
      this.open.set(false);
    } else {
      this.error.set(outcome.error ?? 'certifiedMail.error.generic');
    }
  }
}
