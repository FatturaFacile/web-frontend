import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CommunicationChannelType, CommunicationLivePreviewRequest, CommunicationTemplateResource, I18nService, PermissionsService } from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { debounceTime, Subject } from 'rxjs';
import { CommunicationTemplatesStore } from './communication-templates.store';

export const TEMPLATE_CHANNELS: readonly CommunicationChannelType[] = ['email', 'whatsapp', 'telegram', 'sms'];
export const TEMPLATE_LOCALES: readonly string[] = ['it', 'de', 'fr', 'en', 'it_CH', 'de_CH', 'fr_CH'];

interface TemplateForm {
  id: string | null;
  code: string;
  channel: CommunicationChannelType;
  locale: string;
  subject: string;
  body: string;
  active: boolean;
  /** Invoice whose values fill the preview; null previews with sample data. */
  invoiceId: string | null;
}

const emptyForm = (): TemplateForm => ({
  id: null,
  code: '',
  channel: 'email',
  locale: 'it',
  subject: '',
  body: '',
  active: true,
  invoiceId: null,
});

/** `{{ name }}` as it is written in a template. */
export function placeholderToken(name: string): string {
  return `{{ ${name} }}`;
}

/** The text with a placeholder inserted at the cursor (or appended when there is no cursor). */
export function insertAt(text: string, token: string, position: number | null): string {
  if (position === null || position < 0 || position > text.length) {
    return text + token;
  }
  return text.slice(0, position) + token + text.slice(position);
}

/**
 * Message and letter templates of the company: the list, an editor with the dynamic placeholders ready to click in,
 * a live preview (with sample data or the values of a chosen invoice) and the letter PDF on the company letterhead.
 */
@Component({
  selector: 'app-communication-templates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CommunicationTemplatesStore],
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'COMM_TEMPLATES.TITLE' | translate" [subtitle]="'COMM_TEMPLATES.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">
            {{ 'COMM_TEMPLATES.NEW' | translate }}
          </button>
        }
      </ng-container>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.templates().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'COMM_TEMPLATES.EMPTY' | translate"></nz-empty>
      } @else {
        <nz-table #table [nzData]="store.templates()" [nzShowPagination]="false" nzSize="middle">
          <thead>
            <tr>
              <th>{{ 'COMM_TEMPLATES.COL_CODE' | translate }}</th>
              <th>{{ 'COMM_TEMPLATES.COL_CHANNEL' | translate }}</th>
              <th>{{ 'COMM_TEMPLATES.COL_LOCALE' | translate }}</th>
              <th>{{ 'COMM_TEMPLATES.COL_SUBJECT' | translate }}</th>
              <th>{{ 'COMM_TEMPLATES.COL_STATE' | translate }}</th>
              <th>{{ 'COMM_TEMPLATES.COL_ACTIONS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>
                  <code>{{ row.code }}</code>
                </td>
                <td>{{ row.channel }}</td>
                <td>{{ row.locale }}</td>
                <td>{{ row.subject }}</td>
                <td>
                  <nz-tag [nzColor]="row.is_active ? 'green' : 'default'">
                    {{ (row.is_active ? 'COMM_TEMPLATES.ACTIVE' : 'COMM_TEMPLATES.INACTIVE') | translate }}
                  </nz-tag>
                </td>
                <td>
                  <button nz-button nzSize="small" type="button" (click)="openEdit(row)">
                    {{ (canWrite() ? 'COMM_TEMPLATES.EDIT' : 'COMM_TEMPLATES.VIEW') | translate }}
                  </button>
                  @if (canWrite()) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'COMM_TEMPLATES.CONFIRM_DELETE' | translate"
                      (nzOnConfirm)="remove(row)"
                    >
                      {{ 'COMM_TEMPLATES.DELETE' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="960"
      [nzTitle]="(form().id ? 'COMM_TEMPLATES.EDIT_TITLE' : 'COMM_TEMPLATES.NEW') | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <div class="editor">
          <section class="pane">
            <div class="field">
              <label for="tpl-code">{{ 'COMM_TEMPLATES.FIELD_CODE' | translate }}</label>
              <input
                id="tpl-code"
                nz-input
                [disabled]="!canWrite()"
                [ngModel]="form().code"
                (ngModelChange)="patch({ code: $event })"
              />
            </div>
            <div class="row">
              <div class="field">
                <span class="label">{{ 'COMM_TEMPLATES.FIELD_CHANNEL' | translate }}</span>
                <nz-select
                  class="full"
                  [nzDisabled]="!canWrite()"
                  [ngModel]="form().channel"
                  (ngModelChange)="patch({ channel: $event })"
                >
                  @for (channel of channels; track channel) {
                    <nz-option [nzValue]="channel" [nzLabel]="channel"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <span class="label">{{ 'COMM_TEMPLATES.FIELD_LOCALE' | translate }}</span>
                <nz-select
                  class="full"
                  [nzDisabled]="!canWrite()"
                  [ngModel]="form().locale"
                  (ngModelChange)="patch({ locale: $event })"
                >
                  @for (locale of locales; track locale) {
                    <nz-option [nzValue]="locale" [nzLabel]="locale"></nz-option>
                  }
                </nz-select>
              </div>
            </div>
            <div class="field">
              <label for="tpl-subject">{{ 'COMM_TEMPLATES.FIELD_SUBJECT' | translate }}</label>
              <input
                id="tpl-subject"
                nz-input
                maxlength="255"
                [disabled]="!canWrite()"
                [ngModel]="form().subject"
                (ngModelChange)="patch({ subject: $event })"
              />
            </div>
            <div class="field">
              <label for="tpl-body">{{ 'COMM_TEMPLATES.FIELD_BODY' | translate }}</label>
              <textarea
                #bodyInput
                id="tpl-body"
                nz-input
                rows="10"
                [disabled]="!canWrite()"
                [ngModel]="form().body"
                (ngModelChange)="patch({ body: $event })"
              ></textarea>
            </div>
            <div class="field">
              <span class="label">{{ 'COMM_TEMPLATES.PLACEHOLDERS' | translate }}</span>
              <p class="hint">{{ 'COMM_TEMPLATES.PLACEHOLDERS_HINT' | translate }}</p>
              <div class="chips">
                @for (placeholder of usablePlaceholders(); track placeholder.name) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="!canWrite()"
                    [title]="placeholder.description"
                    (click)="insertPlaceholder(placeholder.name)"
                  >
                    {{ placeholder.name }}
                  </button>
                }
              </div>
            </div>
            <div class="field switch">
              <nz-switch
                [ngModel]="form().active"
                [nzDisabled]="!canWrite()"
                (ngModelChange)="patch({ active: $event })"
              ></nz-switch>
              <span>{{ 'COMM_TEMPLATES.FIELD_ACTIVE' | translate }}</span>
            </div>
          </section>

          <section class="pane">
            <h3>{{ 'COMM_TEMPLATES.PREVIEW' | translate }}</h3>
            <div class="field">
              <span class="label">{{ 'COMM_TEMPLATES.PREVIEW_WITH' | translate }}</span>
              <nz-select
                class="full"
                nzShowSearch
                nzServerSearch
                nzAllowClear
                [nzPlaceHolder]="'COMM_TEMPLATES.SAMPLE_DATA' | translate"
                [ngModel]="form().invoiceId"
                (nzOnSearch)="store.searchInvoices($event)"
                (ngModelChange)="patch({ invoiceId: $event })"
              >
                @for (invoice of store.invoices(); track invoice.id) {
                  <nz-option [nzValue]="invoice.id" [nzLabel]="invoice.invoice_number"></nz-option>
                }
              </nz-select>
            </div>
            <nz-spin [nzSpinning]="store.previewing()">
              @if (store.preview(); as preview) {
                @if (preview.unresolved.length > 0) {
                  <nz-alert
                    nzType="warning"
                    nzShowIcon
                    [nzMessage]="'COMM_TEMPLATES.UNRESOLVED' | translate"
                    [nzDescription]="unresolvedText(preview.unresolved)"
                  ></nz-alert>
                }
                @if (preview.uses_sample_data) {
                  <p class="hint">{{ 'COMM_TEMPLATES.SAMPLE_NOTE' | translate }}</p>
                }
                @if (preview.subject) {
                  <p class="subject">{{ preview.subject }}</p>
                }
                <div class="rendered">{{ preview.body }}</div>
              } @else {
                <p class="hint">{{ 'COMM_TEMPLATES.PREVIEW_EMPTY' | translate }}</p>
              }
            </nz-spin>
            <button
              nz-button
              type="button"
              class="pdf"
              [disabled]="form().body.trim() === ''"
              (click)="downloadLetter()"
            >
              {{ 'COMM_TEMPLATES.DOWNLOAD_LETTER' | translate }}
            </button>
          </section>
        </div>
        @if (canWrite()) {
          <div class="footer">
            <button nz-button type="button" (click)="drawerOpen.set(false)">{{ 'COMM_TEMPLATES.CANCEL' | translate }}</button>
            <button nz-button nzType="primary" type="button" [nzLoading]="store.saving()" (click)="save()">
              {{ 'COMM_TEMPLATES.SAVE' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .editor {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .full {
      width: 100%;
    }
    .field {
      margin-bottom: 16px;
    }
    .field > label,
    .field > .label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .field.switch {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .hint {
      opacity: 0.7;
      margin: 0 0 8px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .subject {
      font-weight: 600;
      margin: 12px 0 8px;
    }
    .rendered {
      white-space: pre-wrap;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      padding: 12px;
      min-height: 120px;
    }
    .pdf {
      margin-top: 12px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class CommunicationTemplatesComponent implements OnInit {
  protected readonly store = inject(CommunicationTemplatesStore);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly bodyInput = viewChild<ElementRef<HTMLTextAreaElement>>('bodyInput');
  private readonly refreshPreview$ = new Subject<void>();

  protected readonly channels = TEMPLATE_CHANNELS;
  protected readonly locales = TEMPLATE_LOCALES;
  protected readonly canWrite = computed(() => this.permissions.canWrite('communication'));
  protected readonly drawerOpen = signal(false);
  protected readonly form = signal<TemplateForm>(emptyForm());
  /** Placeholders worth offering: the legacy aliases stay usable but are not proposed. */
  protected readonly usablePlaceholders = computed(() => this.store.placeholders().filter((p) => p.group !== 'legacy'));

  constructor() {
    this.refreshPreview$.pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.form().body.trim() === '') {
        this.store.clearPreview();
        return;
      }
      void this.store.renderPreview(this.previewRequest());
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected patch(change: Partial<TemplateForm>): void {
    this.form.update((current) => ({ ...current, ...change }));
    this.refreshPreview$.next();
  }

  protected openCreate(): void {
    this.form.set(emptyForm());
    this.store.clearPreview();
    this.drawerOpen.set(true);
    this.refreshPreview$.next();
  }

  protected openEdit(row: CommunicationTemplateResource): void {
    this.form.set({
      id: row.id,
      code: row.code,
      channel: row.channel,
      locale: row.locale,
      subject: row.subject ?? '',
      body: row.body,
      active: row.is_active,
      invoiceId: null,
    });
    this.store.clearPreview();
    this.drawerOpen.set(true);
    this.refreshPreview$.next();
  }

  /** Inserts `{{ name }}` where the cursor is in the body. */
  protected insertPlaceholder(name: string): void {
    const field = this.bodyInput()?.nativeElement;
    const position = field ? field.selectionStart : null;
    this.patch({ body: insertAt(this.form().body, placeholderToken(name), position) });
  }

  protected unresolvedText(names: string[]): string {
    return names.map(placeholderToken).join(', ');
  }

  protected async save(): Promise<void> {
    const f = this.form();
    const ok = await this.store.save(f.id, {
      code: f.code,
      channel: f.channel,
      locale: f.locale,
      subject: f.subject === '' ? null : f.subject,
      body: f.body,
      is_active: f.active,
    });
    if (ok) {
      this.drawerOpen.set(false);
      this.toast.success(this.i18n.translate('COMM_TEMPLATES.SAVED'));
    }
  }

  protected async remove(row: CommunicationTemplateResource): Promise<void> {
    if (await this.store.remove(row.id)) {
      this.toast.success(this.i18n.translate('COMM_TEMPLATES.DELETED'));
    }
  }

  protected async downloadLetter(): Promise<void> {
    const blob = await this.store.letterPdf(this.previewRequest());
    if (blob) {
      downloadBlob(blob, `${this.form().code || 'letter'}.pdf`);
    }
  }

  private previewRequest(): CommunicationLivePreviewRequest {
    const f = this.form();
    return {
      subject: f.subject === '' ? null : f.subject,
      body: f.body,
      document_type: f.invoiceId ? 'invoice' : null,
      document_id: f.invoiceId,
    };
  }
}
