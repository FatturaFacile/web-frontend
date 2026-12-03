import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CertifiedMailTemplate,
  CertifiedMailTemplatePayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CertifiedMailConfigStore } from './certified-mail-config.store';
import {
  CERTIFIED_MAIL_MODULE,
  CM_ACT_CATEGORIES,
  CM_JURISDICTIONS,
  CM_LANGUAGES,
  CM_TEMPLATE_PLACEHOLDERS,
} from './certified-mail.util';

const EMPTY_TEMPLATE: CertifiedMailTemplatePayload = {
  code: '',
  jurisdiction: 'IT',
  locale: 'it',
  name: '',
  subject_template: '',
  body_template: '',
  applicable_categories: [],
  variables: [],
  is_active: true,
};

/** Pre-approved certified reply templates (Mod 306): system templates are read-only, the company adds its own. */
@Component({
  selector: 'app-cm-templates',
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <app-page-header
      [title]="'certifiedMail.templates.title' | translate"
      [subtitle]="'certifiedMail.templates.subtitle' | translate"
    />

    <div class="cmx-toolbar">
      <span class="cmx-spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" data-testid="cmx-template-new" (click)="edit(null)">
          {{ 'certifiedMail.templates.new' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert class="cmx-banner" nzType="error" nzShowIcon [nzMessage]="error | translate" />
      }
      <nz-table
        #table
        [nzData]="store.templates()"
        [nzShowPagination]="false"
        data-testid="cmx-template-table"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'certifiedMail.templates.name' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.templates.code' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.templates.jurisdiction' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.templates.locale' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.templates.categories' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (template of table.data; track template.id) {
            <tr [attr.data-testid]="'cmx-template-row-' + template.id">
              <td>
                {{ template.name }}
                @if (template.is_system) {
                  <nz-tag nzColor="blue">{{ 'certifiedMail.templates.system' | translate }}</nz-tag>
                }
                @if (!template.is_active) {
                  <nz-tag>{{ 'certifiedMail.accounts.inactive' | translate }}</nz-tag>
                }
              </td>
              <td>{{ template.code }}</td>
              <td>{{ 'certifiedMail.jurisdiction.' + template.jurisdiction | translate }}</td>
              <td>{{ 'certifiedMail.language.' + template.locale | translate }}</td>
              <td>
                @for (category of template.applicable_categories; track category) {
                  <nz-tag>{{ 'certifiedMail.actCategory.' + category | translate }}</nz-tag>
                }
              </td>
              <td>
                <button nz-button nzSize="small" (click)="edit(template)">
                  {{
                    (template.is_system || !canWrite
                      ? 'certifiedMail.templates.view'
                      : 'certifiedMail.accounts.edit'
                    ) | translate
                  }}
                </button>
                @if (canWrite && !template.is_system) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.data-testid]="'cmx-template-delete-' + template.id"
                    (click)="confirmDelete(template)"
                  >
                    {{ 'certifiedMail.accounts.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6">{{ 'certifiedMail.templates.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="editorOpen()"
      [nzTitle]="'certifiedMail.templates.editor' | translate"
      [nzWidth]="760"
      [nzFooter]="footer"
      (nzOnCancel)="editorOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (readOnly()) {
          <nz-alert
            nzType="info"
            nzShowIcon
            [nzMessage]="'certifiedMail.templates.readOnly' | translate"
          />
        }
        @if (error(); as message) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="message | translate"
            data-testid="cmx-template-error"
          />
        }
        <div class="cmx-form-grid">
          <div class="cmx-field">
            <label for="cmx-tpl-name">{{ 'certifiedMail.templates.name' | translate }}</label>
            <input
              nz-input
              id="cmx-tpl-name"
              [disabled]="readOnly()"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
              data-testid="cmx-tpl-name"
            />
          </div>
          <div class="cmx-field">
            <label for="cmx-tpl-code">{{ 'certifiedMail.templates.code' | translate }}</label>
            <input
              nz-input
              id="cmx-tpl-code"
              [disabled]="readOnly()"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
              data-testid="cmx-tpl-code"
            />
          </div>
          <div class="cmx-field">
            <label for="cmx-tpl-jur">{{
              'certifiedMail.templates.jurisdiction' | translate
            }}</label>
            <nz-select
              nzId="cmx-tpl-jur"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().jurisdiction"
              (ngModelChange)="patch({ jurisdiction: $event })"
            >
              @for (jurisdiction of jurisdictions; track jurisdiction) {
                <nz-option
                  [nzValue]="jurisdiction"
                  [nzLabel]="'certifiedMail.jurisdiction.' + jurisdiction | translate"
                />
              }
            </nz-select>
          </div>
          <div class="cmx-field">
            <label for="cmx-tpl-locale">{{ 'certifiedMail.templates.locale' | translate }}</label>
            <nz-select
              nzId="cmx-tpl-locale"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().locale"
              (ngModelChange)="patch({ locale: $event })"
            >
              @for (language of languages; track language) {
                <nz-option
                  [nzValue]="language"
                  [nzLabel]="'certifiedMail.language.' + language | translate"
                />
              }
            </nz-select>
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-tpl-cats">{{ 'certifiedMail.templates.categories' | translate }}</label>
            <nz-select
              nzId="cmx-tpl-cats"
              nzMode="multiple"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().applicable_categories"
              (ngModelChange)="patch({ applicable_categories: $event })"
            >
              @for (category of categories; track category) {
                <nz-option
                  [nzValue]="category"
                  [nzLabel]="'certifiedMail.actCategory.' + category | translate"
                />
              }
            </nz-select>
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-tpl-subject">{{ 'certifiedMail.reply.subject' | translate }}</label>
            <input
              nz-input
              id="cmx-tpl-subject"
              [disabled]="readOnly()"
              [ngModel]="draft().subject_template"
              (ngModelChange)="patch({ subject_template: $event })"
              data-testid="cmx-tpl-subject"
            />
          </div>
          <div class="cmx-field cmx-field-wide">
            <label for="cmx-tpl-body">{{ 'certifiedMail.reply.body' | translate }}</label>
            <textarea
              nz-input
              id="cmx-tpl-body"
              rows="10"
              [disabled]="readOnly()"
              [ngModel]="draft().body_template"
              (ngModelChange)="patch({ body_template: $event })"
              data-testid="cmx-tpl-body"
            ></textarea>
            <small
              >{{ 'certifiedMail.templates.placeholders' | translate }}:
              {{ placeholderList }}</small
            >
          </div>
          <div class="cmx-field">
            <label for="cmx-tpl-active">{{ 'certifiedMail.accounts.active' | translate }}</label>
            <nz-switch
              nzId="cmx-tpl-active"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            />
          </div>
        </div>
      </ng-container>
      <ng-template #footer>
        <button nz-button (click)="editorOpen.set(false)">
          {{ 'certifiedMail.reply.cancel' | translate }}
        </button>
        @if (!readOnly()) {
          <button
            nz-button
            nzType="primary"
            [disabled]="!valid()"
            [nzLoading]="store.saving()"
            data-testid="cmx-template-save"
            (click)="save()"
          >
            {{ 'certifiedMail.accounts.save' | translate }}
          </button>
        }
      </ng-template>
    </nz-modal>
  `,
})
export class CmTemplatesComponent implements OnInit {
  protected readonly store = inject(CertifiedMailConfigStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(CERTIFIED_MAIL_MODULE);

  protected readonly jurisdictions = CM_JURISDICTIONS;
  protected readonly languages = CM_LANGUAGES;
  protected readonly categories = CM_ACT_CATEGORIES;
  protected readonly placeholderList = CM_TEMPLATE_PLACEHOLDERS.map((name) => `{{${name}}}`).join(
    ' ',
  );

  protected readonly editorOpen = signal(false);
  protected readonly editing = signal<CertifiedMailTemplate | null>(null);
  protected readonly draft = signal<CertifiedMailTemplatePayload>({ ...EMPTY_TEMPLATE });
  protected readonly error = signal<string | null>(null);

  protected readonly readOnly = computed(
    () => !this.canWrite || (this.editing()?.is_system ?? false),
  );
  protected readonly valid = computed(() => {
    const draft = this.draft();

    return (
      draft.code.trim() !== '' &&
      draft.name.trim() !== '' &&
      draft.subject_template.trim() !== '' &&
      draft.body_template.trim() !== ''
    );
  });

  ngOnInit(): void {
    void this.store.loadTemplates();
  }

  protected edit(template: CertifiedMailTemplate | null): void {
    this.editing.set(template);
    this.error.set(null);
    this.draft.set(
      template === null
        ? { ...EMPTY_TEMPLATE }
        : {
            code: template.code,
            jurisdiction: template.jurisdiction,
            locale: template.locale,
            name: template.name,
            subject_template: template.subject_template,
            body_template: template.body_template,
            applicable_categories: [...template.applicable_categories],
            variables: [...template.variables],
            is_active: template.is_active,
          },
    );
    this.editorOpen.set(true);
  }

  protected patch(change: Partial<CertifiedMailTemplatePayload>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected async save(): Promise<void> {
    const body = this.draft().body_template + ' ' + this.draft().subject_template;
    const variables = CM_TEMPLATE_PLACEHOLDERS.filter((name) => body.includes(`{{${name}}}`));
    this.draft.update((draft) => ({ ...draft, variables: [...variables] }));
    const outcome = await this.store.saveTemplate(this.editing()?.id ?? null, this.draft());
    if (outcome.ok) {
      this.message.success(this.i18n.translate('certifiedMail.templates.saved'));
      this.editorOpen.set(false);
    } else {
      this.error.set(outcome.error ?? 'certifiedMail.error.generic');
    }
  }

  protected confirmDelete(template: CertifiedMailTemplate): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('certifiedMail.templates.deleteTitle', { name: template.name }),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('certifiedMail.accounts.delete'),
      nzCancelText: this.i18n.translate('certifiedMail.reply.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.deleteTemplate(template.id);
        if (!outcome.ok) {
          this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
        }
      },
    });
  }
}
