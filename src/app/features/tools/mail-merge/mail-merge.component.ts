import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { finalize, Observable, of, switchMap, tap } from 'rxjs';
import {
  CommunicationApiService,
  CommunicationCampaign,
  CommunicationCampaignList,
  CommunicationCampaignListInput,
  CommunicationCampaignMessage,
  CommunicationCampaignPreview,
  CommunicationCampaignPurpose,
  TranslateService,
} from '@core';
import { FileDropzoneComponent, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  apiErrorText,
  isCampaignOpen,
  localDateTimeToIso,
} from '../../communication/communication-inbox.util';
import { decodeText, insertField, mergeFields } from './mail-merge-state';

export interface MailMergeForm {
  name: string;
  purpose: CommunicationCampaignPurpose;
  subject: string;
  body: string;
}

/** What the last action has to say, as a translation key with its values or as the text of the API. */
export interface MailMergeNotice {
  failed: boolean;
  key: string;
  values?: Record<string, string | number>;
  text?: string | null;
}

const PURPOSES: readonly { value: CommunicationCampaignPurpose; key: string }[] = [
  { value: 'service', key: 'TOOLS.MAIL_MERGE.PURPOSE_SERVICE' },
  { value: 'newsletter', key: 'TOOLS.MAIL_MERGE.PURPOSE_NEWSLETTER' },
  { value: 'marketing', key: 'TOOLS.MAIL_MERGE.PURPOSE_MARKETING' },
];

const ISSUE_KEYS: Record<string, string> = {
  missing_email: 'TOOLS.MAIL_MERGE.ISSUE_MISSING_EMAIL',
  invalid_email: 'TOOLS.MAIL_MERGE.ISSUE_INVALID_EMAIL',
  too_many_values: 'TOOLS.MAIL_MERGE.ISSUE_TOO_MANY_VALUES',
  value_too_long: 'TOOLS.MAIL_MERGE.ISSUE_VALUE_TOO_LONG',
};

/** The longest list the API reads, in characters. */
const TEXT_LIMIT = 500_000;

function emptyForm(): MailMergeForm {
  return { name: '', purpose: 'service', subject: '', body: '' };
}

/**
 * Mail merge: an e-mail campaign with its own recipient list. It only uses the campaigns of the communication
 * module, and nothing leaves before the user asks to send or schedule it.
 */
@Component({
  selector: 'app-mail-merge',
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    FileDropzoneComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  templateUrl: './mail-merge.component.html',
  styleUrl: '../tool-page.scss',
})
export class MailMergeComponent implements OnInit {
  private readonly api = inject(CommunicationApiService);
  private readonly translate = inject(TranslateService);
  private readonly bodyField = viewChild<ElementRef<HTMLTextAreaElement>>('bodyField');

  protected readonly purposes = PURPOSES;
  protected readonly textLimit = TEXT_LIMIT;
  protected readonly accept = ['.csv', '.txt', '.tsv'];
  protected readonly maxSize = 2 * 1024 * 1024;

  /** The campaigns with a list that can still be changed. */
  protected readonly campaigns = signal<CommunicationCampaign[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly form = signal<MailMergeForm>(emptyForm());
  private readonly saved = signal<MailMergeForm | null>(null);
  protected readonly listText = signal('');
  protected readonly emailColumn = signal('');
  protected readonly parsed = signal<CommunicationCampaignList | null>(null);
  protected readonly stored = signal<CommunicationCampaignList | null>(null);
  protected readonly message = signal<CommunicationCampaignMessage | null>(null);
  protected readonly audience = signal<CommunicationCampaignPreview | null>(null);
  protected readonly scheduleAt = signal('');
  protected readonly busy = signal(false);
  protected readonly notice = signal<MailMergeNotice | null>(null);
  /** Set once the campaign was sent or scheduled. */
  protected readonly finished = signal(false);

  /** The list on screen: the one just read, else the stored one. */
  protected readonly list = computed(() => this.parsed() ?? this.stored());
  protected readonly fields = computed(() => mergeFields(this.list()));

  protected readonly canSave = computed(() => {
    const form = this.form();
    return (
      !this.busy() &&
      form.name.trim() !== '' &&
      form.body.trim() !== '' &&
      (this.listText().trim() !== '' || this.stored() !== null)
    );
  });

  /** True when what is on screen is what the API would send. */
  protected readonly ready = computed(() => {
    const saved = this.saved();
    const form = this.form();
    return (
      saved !== null &&
      this.stored() !== null &&
      this.listText().trim() === '' &&
      (Object.keys(form) as (keyof MailMergeForm)[]).every((key) => form[key] === saved[key])
    );
  });

  ngOnInit(): void {
    this.loadCampaigns();
  }

  protected patch(change: Partial<MailMergeForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
    this.forget();
  }

  protected setListText(text: string): void {
    this.listText.set(text);
    this.parsed.set(null);
    this.forget();
  }

  protected setEmailColumn(column: string): void {
    this.emailColumn.set(column);
    this.parsed.set(null);
  }

  protected select(id: string | null): void {
    const campaign = this.campaigns().find((item) => item.id === id) ?? null;
    const form = campaign
      ? {
          name: campaign.name,
          purpose: campaign.purpose,
          subject: campaign.subject ?? '',
          body: campaign.body,
        }
      : emptyForm();
    this.selected.set(campaign?.id ?? null);
    this.form.set(form);
    this.saved.set(campaign ? form : null);
    this.stored.set(null);
    this.listText.set('');
    this.emailColumn.set('');
    this.parsed.set(null);
    this.scheduleAt.set('');
    this.finished.set(false);
    this.forget();
    if (campaign) {
      this.api.getCampaignList(campaign.id).subscribe({
        next: (response) => {
          if (this.selected() === campaign.id) {
            this.stored.set(response.data);
          }
        },
        error: (error: unknown) => this.fail(error),
      });
    }
  }

  protected insert(field: string): void {
    const element = this.bodyField()?.nativeElement;
    const body = this.form().body;
    const change = insertField(
      body,
      field,
      element?.selectionStart ?? body.length,
      element?.selectionEnd ?? body.length,
    );
    this.patch({ body: change.text });
    if (element) {
      element.value = change.text;
      element.focus();
      element.setSelectionRange(change.caret, change.caret);
    }
  }

  protected loadFile(files: File[]): void {
    const [file] = files;
    if (!file) {
      return;
    }
    file
      .arrayBuffer()
      .then((buffer) => {
        this.setListText(decodeText(buffer));
        this.readList();
      })
      .catch(() => this.notice.set({ failed: true, key: 'TOOLS.MAIL_MERGE.FILE_ERROR' }));
  }

  protected readList(): void {
    if (this.listText().trim() === '') {
      return;
    }
    this.run(this.api.parseCampaignList(this.listInput()), (response) =>
      this.parsed.set(response.data),
    );
  }

  /** Creates or updates the campaign, then stores the new list if one was entered. */
  protected save(): void {
    if (!this.canSave()) {
      return;
    }
    const form = this.form();
    const payload = {
      name: form.name.trim(),
      channel: 'email' as const,
      purpose: form.purpose,
      subject: form.subject.trim() || null,
      body: form.body,
    };
    const id = this.selected();
    const request = (
      id ? this.api.updateCampaign(id, payload) : this.api.createCampaign(payload)
    ).pipe(
      // Kept even if the list is refused, so the next save updates this campaign.
      tap((response) => this.selected.set(response.data.id)),
      switchMap((response) =>
        this.listText().trim() === ''
          ? of(null)
          : this.api.saveCampaignList(response.data.id, this.listInput()),
      ),
    );
    this.run(request, (list) => {
      this.saved.set(form);
      if (list) {
        this.stored.set(list.data);
        this.listText.set('');
        this.parsed.set(null);
      }
      this.notice.set({ failed: false, key: 'TOOLS.MAIL_MERGE.SAVED' });
      this.loadCampaigns();
    });
  }

  protected preview(position: number): void {
    this.onSaved(
      (id) => this.api.getCampaignMessage(id, position),
      (response) => this.message.set(response.data),
    );
  }

  protected test(): void {
    this.onSaved(
      (id) => this.api.testCampaign(id, this.message()?.position ?? 0),
      ({ data }) =>
        this.notice.set(
          data.status === 'failed'
            ? {
                failed: true,
                key: 'TOOLS.MAIL_MERGE.TEST_FAILED',
                values: { reason: data.error ?? '' },
              }
            : {
                failed: false,
                key: 'TOOLS.MAIL_MERGE.TEST_SENT',
                values: { address: data.recipient },
              },
        ),
    );
  }

  protected checkAudience(): void {
    this.onSaved(
      (id) => this.api.previewCampaign(id),
      (response) => this.audience.set(response.data),
    );
  }

  protected send(): void {
    this.onSaved(
      (id) => this.api.sendCampaign(id),
      ({ data }) =>
        this.finish({
          failed: false,
          key: 'TOOLS.MAIL_MERGE.SENT_RESULT',
          values: {
            sent: data.sent_count,
            failed: data.failed_count,
            suppressed: data.suppressed_count,
          },
        }),
    );
  }

  protected schedule(): void {
    const at = this.scheduleAt();
    if (!at) {
      return;
    }
    this.onSaved(
      (id) => this.api.scheduleCampaign(id, localDateTimeToIso(at)),
      () => this.finish({ failed: false, key: 'TOOLS.MAIL_MERGE.SCHEDULED' }),
    );
  }

  protected reasonLabel(reason: string): string {
    return this.translate.instant(`COMMUNICATION.SUPPRESSION_${reason.toUpperCase()}`);
  }

  protected issueKey(reason: string): string {
    return ISSUE_KEYS[reason] ?? reason;
  }

  protected suppressionReasons(audience: CommunicationCampaignPreview): string[] {
    return Object.keys(audience.suppressed);
  }

  private finish(notice: MailMergeNotice): void {
    this.finished.set(true);
    this.notice.set(notice);
    this.loadCampaigns();
  }

  private listInput(): CommunicationCampaignListInput {
    return { text: this.listText(), email_column: this.emailColumn() || null };
  }

  /** What was previewed or checked no longer answers what is on screen. */
  private forget(): void {
    this.message.set(null);
    this.audience.set(null);
    this.notice.set(null);
  }

  private loadCampaigns(): void {
    this.api.getCampaigns({ per_page: 100 }).subscribe({
      next: (response) =>
        this.campaigns.set(
          response.data.filter(
            (campaign) => campaign.audience_source === 'list' && isCampaignOpen(campaign.status),
          ),
        ),
      error: () => this.notice.set({ failed: true, key: 'TOOLS.MAIL_MERGE.LOAD_ERROR' }),
    });
  }

  /** Runs an action on the saved campaign, only while the screen matches it. */
  private onSaved<T>(action: (id: string) => Observable<T>, done: (value: T) => void): void {
    const id = this.selected();
    if (id === null || !this.ready() || this.busy()) {
      return;
    }
    this.run(action(id), done);
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.busy.set(true);
    this.notice.set(null);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: done,
      error: (error: unknown) => this.fail(error),
    });
  }

  private fail(error: unknown): void {
    this.notice.set({
      failed: true,
      key: 'TOOLS.MAIL_MERGE.ACTION_ERROR',
      text: apiErrorText(error),
    });
  }
}
