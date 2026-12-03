import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import {
  OMNICHANNEL_APPROVAL_STATUSES,
  OMNICHANNEL_BUTTON_IDS,
  OMNICHANNEL_CATEGORIES,
  OMNICHANNEL_HEADER_MEDIA_TYPES,
  OMNICHANNEL_LOCALES,
  OmnichannelAccount,
  OmnichannelApprovalStatus,
  OmnichannelButton,
  OmnichannelButtonType,
  OmnichannelHeaderMediaType,
  OmnichannelLocale,
  OmnichannelPlaceholder,
  OmnichannelTemplate,
  OmnichannelTemplateCategory,
  OmnichannelTemplatePayload,
} from '../models/omnichannel.models';
import { apiErrorText, placeholderIndexes, renderBody } from '../omnichannel.util';

function buttonGroup(fb: NonNullableFormBuilder, button?: OmnichannelButton) {
  return fb.group({
    id: fb.control(button?.id ?? ''),
    type: fb.control<OmnichannelButtonType>(button?.type ?? 'quick_reply'),
    label: fb.control(button?.label ?? '', [Validators.required, Validators.maxLength(25)]),
    url: fb.control(button?.url ?? ''),
  });
}

type ButtonGroup = ReturnType<typeof buttonGroup>;

/** Approved message templates: per locale body with {{n}} placeholders, header media, placeholder mapping and quick reply buttons, with a live phone preview. */
@Component({
  selector: 'app-omnichannel-templates-panel',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      <nz-select class="filter" nzAllowClear [ngModel]="localeFilter()" (ngModelChange)="setLocaleFilter($event)" [nzPlaceHolder]="'OMNICHANNEL.TEMPLATE.LOCALE' | translate" data-testid="template-locale-filter">
        @for (locale of locales; track locale) {
          <nz-option [nzValue]="locale" [nzLabel]="locale"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" type="button" (click)="openCreate()" [disabled]="accounts().length === 0" data-testid="template-add">
        {{ 'OMNICHANNEL.TEMPLATE.ADD' | translate }}
      </button>
    </div>
    <nz-table #table [nzData]="templates()" [nzLoading]="loading()" [nzFrontPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'OMNICHANNEL.TEMPLATE.CODE' | translate }}</th>
          <th>{{ 'OMNICHANNEL.TEMPLATE.CATEGORY' | translate }}</th>
          <th>{{ 'OMNICHANNEL.TEMPLATE.LOCALE' | translate }}</th>
          <th>{{ 'OMNICHANNEL.TEMPLATE.APPROVAL' | translate }}</th>
          <th>{{ 'OMNICHANNEL.SETTINGS.ACTIONS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (tpl of table.data; track tpl.id) {
          <tr data-testid="template-row">
            <td>{{ tpl.template_code }}</td>
            <td>{{ 'OMNICHANNEL.TEMPLATE.CATEGORY_' + tpl.category.toUpperCase() | translate }}</td>
            <td>{{ tpl.locale_code }}</td>
            <td><nz-tag [nzColor]="approvalColor(tpl.approval_status)">{{ 'OMNICHANNEL.TEMPLATE.APPROVAL_' + tpl.approval_status.toUpperCase() | translate }}</nz-tag></td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="openEdit(tpl)" data-testid="template-edit">{{ 'OMNICHANNEL.SETTINGS.EDIT' | translate }}</button>
              <button nz-button nzSize="small" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'OMNICHANNEL.SETTINGS.CONFIRM_DELETE' | translate" (nzOnConfirm)="remove(tpl)">{{ 'OMNICHANNEL.SETTINGS.DELETE' | translate }}</button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal [nzVisible]="modalOpen()" [nzTitle]="'OMNICHANNEL.TEMPLATE.FORM' | translate" [nzOkText]="'OMNICHANNEL.SETTINGS.SAVE' | translate" [nzCancelText]="'OMNICHANNEL.SETTINGS.CANCEL' | translate" [nzOkLoading]="saving()" [nzOkDisabled]="form.invalid" nzWidth="960px" (nzOnOk)="save()" (nzOnCancel)="modalOpen.set(false)">
      <ng-container *nzModalContent>
        <div class="editor">
          <form nz-form nzLayout="vertical" [formGroup]="form" class="editor-form">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'OMNICHANNEL.TEMPLATE.ACCOUNT' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="account_id" data-testid="template-account">
                  @for (account of accounts(); track account.id) {
                    <nz-option [nzValue]="account.id" [nzLabel]="account.display_name"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'OMNICHANNEL.TEMPLATE.CODE' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="template_code" data-testid="template-code" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.TEMPLATE.EXTERNAL_NAME' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="external_template_name" /></nz-form-control>
            </nz-form-item>
            <div class="row">
              <nz-form-item>
                <nz-form-label>{{ 'OMNICHANNEL.TEMPLATE.CATEGORY' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="category">
                    @for (category of categories; track category) {
                      <nz-option [nzValue]="category" [nzLabel]="('OMNICHANNEL.TEMPLATE.CATEGORY_' + category.toUpperCase()) | translate"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'OMNICHANNEL.TEMPLATE.LOCALE' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="locale_code" data-testid="template-locale">
                    @for (locale of locales; track locale) {
                      <nz-option [nzValue]="locale" [nzLabel]="locale"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            </div>
            <div class="row">
              <nz-form-item>
                <nz-form-label>{{ 'OMNICHANNEL.TEMPLATE.HEADER_MEDIA' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="header_media_type">
                    @for (media of mediaTypes; track media) {
                      <nz-option [nzValue]="media" [nzLabel]="('OMNICHANNEL.TEMPLATE.MEDIA_' + media.toUpperCase()) | translate"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'OMNICHANNEL.TEMPLATE.APPROVAL' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="approval_status">
                    @for (status of approvalStatuses; track status) {
                      <nz-option [nzValue]="status" [nzLabel]="('OMNICHANNEL.TEMPLATE.APPROVAL_' + status.toUpperCase()) | translate"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            </div>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'OMNICHANNEL.TEMPLATE.BODY' | translate }}</nz-form-label>
              <nz-form-control [nzExtra]="'OMNICHANNEL.TEMPLATE.BODY_HINT' | translate">
                <textarea nz-input rows="5" formControlName="body_text" data-testid="template-body"></textarea>
              </nz-form-control>
            </nz-form-item>

            @if (indexes().length > 0) {
              <h5>{{ 'OMNICHANNEL.TEMPLATE.PLACEHOLDER_MAPPING' | translate }}</h5>
              @for (row of mappingRows(); track row.index) {
                <div class="mapping" data-testid="mapping-row">
                  <code>#{{ row.index }}</code>
                  <input nz-input [ngModel]="row.label" (ngModelChange)="setMapping(row.index, 'label', $event)" [placeholder]="'OMNICHANNEL.TEMPLATE.PLACEHOLDER_LABEL' | translate" />
                  <input nz-input [ngModel]="row.source" (ngModelChange)="setMapping(row.index, 'source', $event)" [placeholder]="'OMNICHANNEL.TEMPLATE.PLACEHOLDER_SOURCE' | translate" />
                </div>
              }
            }

            <h5>{{ 'OMNICHANNEL.TEMPLATE.BUTTONS' | translate }}</h5>
            @for (button of buttons.controls; track $index) {
              <div class="button-row" [formGroup]="button" data-testid="button-row">
                <input nz-input class="button-id" formControlName="id" list="omnichannel-button-ids" [placeholder]="'OMNICHANNEL.TEMPLATE.BUTTON_ID' | translate" data-testid="button-id" />
                <nz-select formControlName="type" class="button-type">
                  <nz-option nzValue="quick_reply" [nzLabel]="'OMNICHANNEL.TEMPLATE.BUTTON_QUICK_REPLY' | translate"></nz-option>
                  <nz-option nzValue="url" [nzLabel]="'OMNICHANNEL.TEMPLATE.BUTTON_URL' | translate"></nz-option>
                </nz-select>
                <input nz-input formControlName="label" [placeholder]="'OMNICHANNEL.TEMPLATE.BUTTON_LABEL' | translate" />
                @if (button.controls.type.value === 'url') {
                  <input nz-input formControlName="url" [placeholder]="'OMNICHANNEL.TEMPLATE.BUTTON_URL_PLACEHOLDER' | translate" />
                }
                <button nz-button nzSize="small" nzDanger type="button" (click)="removeButton($index)" [attr.aria-label]="'OMNICHANNEL.SETTINGS.DELETE' | translate">
                  <i class="fa-solid fa-trash" aria-hidden="true"></i>
                </button>
              </div>
            }
            <datalist id="omnichannel-button-ids">
              @for (id of buttonIds; track id) {
                <option [value]="id"></option>
              }
            </datalist>
            <button nz-button nzSize="small" type="button" (click)="addButton()" [disabled]="buttons.length >= 3" data-testid="button-add">
              {{ 'OMNICHANNEL.TEMPLATE.ADD_BUTTON' | translate }}
            </button>
            <nz-form-item class="active">
              <nz-form-control><label><nz-switch formControlName="is_active"></nz-switch> {{ 'OMNICHANNEL.SETTINGS.ACTIVE' | translate }}</label></nz-form-control>
            </nz-form-item>
          </form>

          <aside class="phone" data-testid="phone-preview" [attr.aria-label]="'OMNICHANNEL.TEMPLATE.PREVIEW' | translate">
            <div class="phone-title">{{ 'OMNICHANNEL.TEMPLATE.PREVIEW' | translate }}</div>
            <div class="phone-bubble">
              @if (headerMedia() !== 'none') {
                <div class="phone-media"><i class="fa-solid" [class.fa-file-pdf]="headerMedia() === 'document_pdf'" [class.fa-image]="headerMedia() === 'image'" aria-hidden="true"></i></div>
              }
              <div class="phone-body" data-testid="phone-body">{{ preview() }}</div>
            </div>
            @for (button of previewButtons(); track $index) {
              <div class="phone-button">{{ button.label }}</div>
            }
          </aside>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .filter {
      min-width: 160px;
    }
    .editor {
      display: grid;
      grid-template-columns: 1fr 280px;
      gap: 20px;
    }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .mapping,
    .button-row {
      display: flex;
      gap: 6px;
      margin-bottom: 6px;
      align-items: center;
    }
    .button-id {
      min-width: 170px;
    }
    .button-type {
      min-width: 130px;
    }
    .phone {
      background: #e5ddd5;
      border-radius: 24px;
      padding: 16px;
      align-self: start;
      min-height: 320px;
    }
    .phone-title {
      font-size: 12px;
      opacity: 0.7;
      margin-bottom: 8px;
    }
    .phone-bubble {
      background: #fff;
      border-radius: 8px;
      padding: 8px 10px;
      color: #111;
    }
    .phone-body {
      white-space: pre-wrap;
      word-break: break-word;
    }
    .phone-media {
      background: #f0f0f0;
      text-align: center;
      padding: 18px;
      margin-bottom: 6px;
      border-radius: 6px;
      font-size: 28px;
    }
    .phone-button {
      background: #fff;
      color: #1677ff;
      text-align: center;
      margin-top: 4px;
      padding: 6px;
      border-radius: 8px;
    }
    td button + button {
      margin-left: 4px;
    }
  `,
})
export class OmnichannelTemplatesPanelComponent implements OnInit {
  private readonly api = inject(OmnichannelApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly locales = OMNICHANNEL_LOCALES;
  protected readonly categories = OMNICHANNEL_CATEGORIES;
  protected readonly mediaTypes = OMNICHANNEL_HEADER_MEDIA_TYPES;
  protected readonly approvalStatuses = OMNICHANNEL_APPROVAL_STATUSES;
  protected readonly buttonIds = OMNICHANNEL_BUTTON_IDS;

  protected readonly templates = signal<OmnichannelTemplate[]>([]);
  protected readonly accounts = signal<OmnichannelAccount[]>([]);
  protected readonly localeFilter = signal<OmnichannelLocale | null>(null);
  protected readonly loading = signal(false);
  protected readonly modalOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly editing = signal<OmnichannelTemplate | null>(null);
  protected readonly mapping = signal<Record<number, { label: string; source: string }>>({});

  protected readonly form = this.fb.group({
    account_id: this.fb.control('', Validators.required),
    template_code: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    external_template_name: this.fb.control(''),
    category: this.fb.control<OmnichannelTemplateCategory>('utility'),
    locale_code: this.fb.control<OmnichannelLocale>('it-CH'),
    header_media_type: this.fb.control<OmnichannelHeaderMediaType>('none'),
    approval_status: this.fb.control<OmnichannelApprovalStatus>('draft'),
    body_text: this.fb.control('', [Validators.required, Validators.maxLength(1024)]),
    is_active: this.fb.control(true),
    interactive_buttons: this.fb.array<ButtonGroup>([]),
  });

  protected get buttons(): FormArray<ButtonGroup> {
    return this.form.controls.interactive_buttons;
  }

  private readonly bodyValue = toSignal(this.form.controls.body_text.valueChanges, { initialValue: '' });
  private readonly headerValue = toSignal(this.form.controls.header_media_type.valueChanges, { initialValue: 'none' as OmnichannelHeaderMediaType });
  private readonly buttonsValue = toSignal(this.form.controls.interactive_buttons.valueChanges, { initialValue: [] });

  protected readonly headerMedia = computed(() => this.headerValue());
  protected readonly indexes = computed(() => placeholderIndexes(this.bodyValue()));
  protected readonly mappingRows = computed(() =>
    this.indexes().map((index) => ({ index, label: this.mapping()[index]?.label ?? '', source: this.mapping()[index]?.source ?? '' })),
  );
  /** Sample values for the preview: the label of each placeholder, else its number. */
  protected readonly preview = computed(() => {
    const samples: Record<string, string> = {};
    for (const row of this.mappingRows()) {
      samples[String(row.index)] = row.label !== '' ? `[${row.label}]` : '';
    }
    return renderBody(this.bodyValue(), samples);
  });
  protected readonly previewButtons = computed(() => this.buttonsValue().filter((button) => (button.label ?? '') !== ''));

  ngOnInit(): void {
    this.api.getAccounts().subscribe({ next: (response) => this.accounts.set(response.data), error: () => undefined });
    this.load();
  }

  protected setLocaleFilter(locale: OmnichannelLocale | null): void {
    this.localeFilter.set(locale);
    this.load();
  }

  protected approvalColor(status: OmnichannelApprovalStatus): string {
    switch (status) {
      case 'approved':
        return 'green';
      case 'rejected':
        return 'red';
      case 'pending_approval':
        return 'gold';
      default:
        return 'default';
    }
  }

  protected setMapping(index: number, field: 'label' | 'source', value: string): void {
    this.mapping.update((current) => ({
      ...current,
      [index]: { label: current[index]?.label ?? '', source: current[index]?.source ?? '', [field]: value },
    }));
  }

  protected addButton(): void {
    this.buttons.push(buttonGroup(this.fb));
  }

  protected removeButton(index: number): void {
    this.buttons.removeAt(index);
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.buttons.clear();
    this.mapping.set({});
    this.form.controls.account_id.setValue(this.accounts()[0]?.id ?? '');
    this.modalOpen.set(true);
  }

  protected openEdit(tpl: OmnichannelTemplate): void {
    this.editing.set(tpl);
    this.buttons.clear();
    for (const button of tpl.interactive_buttons) {
      this.buttons.push(buttonGroup(this.fb, button));
    }
    this.form.patchValue({
      account_id: tpl.account_id,
      template_code: tpl.template_code,
      external_template_name: tpl.external_template_name ?? '',
      category: tpl.category,
      locale_code: tpl.locale_code,
      header_media_type: tpl.header_media_type,
      approval_status: tpl.approval_status,
      body_text: tpl.body_text,
      is_active: tpl.is_active,
    });
    const mapped: Record<number, { label: string; source: string }> = {};
    for (const entry of tpl.body_placeholders_schema) {
      mapped[entry.index] = { label: entry.label, source: entry.source };
    }
    this.mapping.set(mapped);
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const schema: OmnichannelPlaceholder[] = this.indexes().map((index) => ({
      index,
      key: `var_${index}`,
      label: this.mapping()[index]?.label ?? '',
      source: this.mapping()[index]?.source ?? '',
    }));
    const interactive: OmnichannelButton[] = value.interactive_buttons.map((button) => ({
      id: button.id,
      type: button.type,
      label: button.label,
      ...(button.type === 'url' ? { url: button.url } : {}),
    }));
    const payload: OmnichannelTemplatePayload = {
      account_id: value.account_id,
      template_code: value.template_code,
      external_template_name: value.external_template_name || null,
      category: value.category,
      locale_code: value.locale_code,
      header_media_type: value.header_media_type,
      body_text: value.body_text,
      body_placeholders_schema: schema,
      interactive_buttons: interactive,
      approval_status: value.approval_status,
      is_active: value.is_active,
    };
    const current = this.editing();
    this.saving.set(true);
    const request = current === null ? this.api.createTemplate(payload) : this.api.updateTemplate(current.id, payload);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.modalOpen.set(false);
        this.toast.success(this.i18n.instant('OMNICHANNEL.SETTINGS.SAVED'));
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.SAVE_ERROR')));
      },
    });
  }

  protected remove(tpl: OmnichannelTemplate): void {
    this.api.deleteTemplate(tpl.id).subscribe({
      next: () => {
        this.toast.success(this.i18n.instant('OMNICHANNEL.SETTINGS.DELETED'));
        this.load();
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.SAVE_ERROR'))),
    });
  }

  private load(): void {
    this.loading.set(true);
    const locale = this.localeFilter();
    this.api.getTemplates(locale === null ? { per_page: 100 } : { per_page: 100, locale_code: locale }).subscribe({
      next: (response) => {
        this.templates.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.LOAD_ERROR')));
      },
    });
  }
}
