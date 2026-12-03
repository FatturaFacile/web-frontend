import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  CfDocumentType,
  CfImportResult,
  CfImportStrategy,
  CfPrintTemplate,
  CfTemplateEnvelope,
  CustomFieldsApiService,
  I18nService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { failureOf } from './custom-fields.stores';
import { isDictionaryKey } from './custom-fields.util';

const DOCUMENT_TYPES: readonly CfDocumentType[] = ['invoice', 'quote', 'delivery_note'];

/** The text of a template name or description: a dictionary key for the system templates, free text for the templates of the company. */
export function templateText(i18n: Pick<I18nService, 'translate'>, text: string | null): string {
  return text === null ? '' : isDictionaryKey(text) ? i18n.translate(text) : text;
}

/**
 * Print / PDF templates of the company and the system templates: filter by document type, open the designer, duplicate, make default, delete, export a
 * template as a versioned JSON file and import a file shared by another company (skip, rename or replace on a code conflict, with the list of the
 * custom fields the file reads that this company still has to define).
 */
@Component({
  selector: 'app-print-templates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'CUSTOM_FIELDS.UI.templates_title' | translate"
      [subtitle]="'CUSTOM_FIELDS.UI.templates_subtitle' | translate"
    />

    <div class="toolbar">
      <nz-select
        class="filter"
        nzAllowClear
        [ngModel]="documentType()"
        (ngModelChange)="filter($event)"
        [nzPlaceHolder]="'CUSTOM_FIELDS.FIELD.document_type' | translate"
      >
        @for (type of documentTypes; track type) {
          <nz-option [nzValue]="type" [nzLabel]="'CUSTOM_FIELDS.DOC.' + type | translate" />
        }
      </nz-select>
      <span class="spacer"></span>
      <button nz-button type="button" (click)="fileInput.click()">
        {{ 'CUSTOM_FIELDS.UI.import_json' | translate }}
      </button>
      <input
        #fileInput
        class="hidden"
        type="file"
        accept="application/json,.json"
        (change)="picked($event)"
        [attr.aria-label]="'CUSTOM_FIELDS.UI.import_json' | translate"
      />
      <button nz-button nzType="primary" type="button" (click)="create()">
        {{ 'CUSTOM_FIELDS.UI.new_template' | translate }}
      </button>
    </div>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        [nzType]="feedbackOk() ? 'success' : 'error'"
        [nzMessage]="message"
        nzShowIcon
        nzCloseable
        (nzOnClose)="feedback.set(null)"
      />
    }
    @if (lastImport(); as result) {
      @if (result.warnings.length > 0) {
        <nz-alert
          class="feedback"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'CUSTOM_FIELDS.UI.import_missing_fields' | translate"
          [nzDescription]="warningsText()"
        />
      }
    }

    <nz-table
      #table
      [nzData]="templates()"
      [nzLoading]="loading()"
      [nzShowPagination]="false"
      nzSize="middle"
    >
      <thead>
        <tr>
          <th>{{ 'CUSTOM_FIELDS.FIELD.name' | translate }}</th>
          <th>{{ 'CUSTOM_FIELDS.FIELD.document_type' | translate }}</th>
          <th>{{ 'CUSTOM_FIELDS.FIELD.language' | translate }}</th>
          <th>{{ 'CUSTOM_FIELDS.FIELD.brand' | translate }}</th>
          <th>{{ 'CUSTOM_FIELDS.FIELD.product_line' | translate }}</th>
          <th></th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (template of table.data; track template.id) {
          <tr>
            <td>
              <strong>{{ text(template.name) }}</strong>
              @if (template.description) {
                <div class="sub">{{ text(template.description) }}</div>
              }
            </td>
            <td>{{ 'CUSTOM_FIELDS.DOC.' + template.document_type | translate }}</td>
            <td>{{ template.language ?? '' }}</td>
            <td>{{ template.brand ?? '' }}</td>
            <td>{{ template.product_line ?? '' }}</td>
            <td>
              @if (template.is_default) {
                <nz-tag nzColor="green">{{ 'CUSTOM_FIELDS.FIELD.is_default' | translate }}</nz-tag>
              }
              @if (template.is_system) {
                <nz-tag>{{ 'CUSTOM_FIELDS.UI.system' | translate }}</nz-tag>
              }
            </td>
            <td class="actions">
              <button nz-button nzType="link" nzSize="small" type="button" (click)="open(template)">
                {{
                  template.is_system
                    ? ('CUSTOM_FIELDS.UI.view' | translate)
                    : ('CUSTOM_FIELDS.UI.design' | translate)
                }}
              </button>
              <button
                nz-button
                nzType="link"
                nzSize="small"
                type="button"
                (click)="duplicate(template)"
              >
                {{ 'CUSTOM_FIELDS.UI.duplicate' | translate }}
              </button>
              @if (!template.is_default) {
                <button
                  nz-button
                  nzType="link"
                  nzSize="small"
                  type="button"
                  (click)="makeDefault(template)"
                >
                  {{ 'CUSTOM_FIELDS.UI.make_default' | translate }}
                </button>
              }
              <button
                nz-button
                nzType="link"
                nzSize="small"
                type="button"
                (click)="exportJson(template)"
              >
                {{ 'CUSTOM_FIELDS.UI.export_json' | translate }}
              </button>
              @if (!template.is_system) {
                <button
                  nz-button
                  nzType="link"
                  nzDanger
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'CUSTOM_FIELDS.UI.confirm_delete_template' | translate"
                  (nzOnConfirm)="remove(template)"
                >
                  {{ 'CUSTOM_FIELDS.UI.delete' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="pending() !== null"
      [nzTitle]="'CUSTOM_FIELDS.UI.import_json' | translate"
      [nzOkText]="'CUSTOM_FIELDS.UI.import' | translate"
      [nzCancelText]="'CUSTOM_FIELDS.UI.cancel' | translate"
      (nzOnOk)="confirmImport()"
      (nzOnCancel)="pending.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'CUSTOM_FIELDS.UI.import_strategy_hint' | translate }}</p>
        <nz-select
          class="strategy"
          [ngModel]="strategy()"
          (ngModelChange)="strategy.set($event)"
          [attr.aria-label]="'CUSTOM_FIELDS.FIELD.strategy' | translate"
        >
          <nz-option nzValue="rename" [nzLabel]="'CUSTOM_FIELDS.UI.strategy_rename' | translate" />
          <nz-option nzValue="skip" [nzLabel]="'CUSTOM_FIELDS.UI.strategy_skip' | translate" />
          <nz-option
            nzValue="replace"
            [nzLabel]="'CUSTOM_FIELDS.UI.strategy_replace' | translate"
          />
        </nz-select>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
    }
    .spacer {
      flex: 1;
    }
    .filter {
      min-width: 220px;
    }
    .hidden {
      display: none;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .sub {
      font-size: 12px;
      opacity: 0.7;
    }
    .actions {
      white-space: nowrap;
    }
    .strategy {
      width: 100%;
    }
  `,
})
export class PrintTemplatesComponent implements OnInit {
  private readonly api = inject(CustomFieldsApiService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly documentTypes = DOCUMENT_TYPES;
  protected readonly templates = signal<CfPrintTemplate[]>([]);
  protected readonly documentType = signal<CfDocumentType | null>(null);
  protected readonly loading = signal(false);
  protected readonly feedback = signal<string | null>(null);
  protected readonly feedbackOk = signal(true);
  protected readonly pending = signal<CfTemplateEnvelope | null>(null);
  protected readonly strategy = signal<CfImportStrategy>('rename');
  protected readonly lastImport = signal<CfImportResult | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected text(value: string | null): string {
    return templateText(this.i18n, value);
  }

  protected warningsText(): string {
    return (this.lastImport()?.warnings ?? [])
      .map(
        (warning) =>
          `${this.i18n.translate(`CUSTOM_FIELDS.ENTITY.${warning.entity}`)}: ${warning.key}`,
      )
      .join(', ');
  }

  protected filter(type: CfDocumentType | null): void {
    this.documentType.set(type);
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.templates.set((await firstValueFrom(this.api.listTemplates(this.documentType()))).data);
    } finally {
      this.loading.set(false);
    }
  }

  protected create(): void {
    void this.router.navigate(['/custom-fields/print-templates/new']);
  }

  protected open(template: CfPrintTemplate): void {
    void this.router.navigate(['/custom-fields/print-templates', template.id]);
  }

  protected async duplicate(template: CfPrintTemplate): Promise<void> {
    await this.run(
      () => firstValueFrom(this.api.duplicateTemplate(template.id)),
      'CUSTOM_FIELDS.UI.template_saved',
    );
  }

  protected async makeDefault(template: CfPrintTemplate): Promise<void> {
    await this.run(
      () => firstValueFrom(this.api.setDefaultTemplate(template.id)),
      'CUSTOM_FIELDS.UI.template_default',
    );
  }

  protected async remove(template: CfPrintTemplate): Promise<void> {
    await this.run(
      () => firstValueFrom(this.api.deleteTemplate(template.id)),
      'CUSTOM_FIELDS.UI.template_deleted',
    );
  }

  protected exportJson(template: CfPrintTemplate): void {
    this.api.exportTemplate(template.id).subscribe({
      next: (answer) =>
        downloadBlob(
          new Blob([JSON.stringify(answer.data, null, 2)], { type: 'application/json' }),
          `print-template-${template.code}.json`,
        ),
      error: (error) => this.say(false, failureOf(error).message),
    });
  }

  protected async picked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    try {
      this.pending.set(JSON.parse(await file.text()) as CfTemplateEnvelope);
      this.strategy.set('rename');
    } catch {
      this.say(false, this.i18n.translate('CUSTOM_FIELDS.UI.import_unreadable'));
    }
  }

  protected async confirmImport(): Promise<void> {
    const envelope = this.pending();
    if (!envelope) {
      return;
    }
    this.pending.set(null);
    try {
      const answer = await firstValueFrom(this.api.importTemplate(envelope, this.strategy()));
      this.lastImport.set(answer.data);
      this.say(true, this.i18n.translate(`CUSTOM_FIELDS.UI.import_${answer.data.status}`));
      await this.load();
    } catch (error) {
      this.say(false, failureOf(error).message);
    }
  }

  private async run(action: () => Promise<unknown>, successKey: string): Promise<void> {
    try {
      await action();
      this.say(true, this.i18n.translate(successKey));
      await this.load();
    } catch (error) {
      this.say(false, failureOf(error).message);
    }
  }

  private say(ok: boolean, message: string | null): void {
    this.feedbackOk.set(ok);
    this.feedback.set(message ?? this.i18n.translate('CUSTOM_FIELDS.UI.error_generic'));
  }
}
