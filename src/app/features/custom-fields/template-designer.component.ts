import { NgTemplateOutlet } from '@angular/common';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  CfBlock,
  CfBlockType,
  CfDocumentType,
  CfPrintTemplate,
  CfPrintTemplatePayload,
  CfRuleGroup,
  CustomFieldsApiService,
  I18nService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  CfOutcome,
  CustomFieldsFormStore,
  CustomFieldsLookupStore,
  failureOf,
} from './custom-fields.stores';
import { blockId, emptyRule, normalizeRule } from './custom-fields.util';
import { CfFieldChoice, RuleBuilderComponent } from './rule-builder.component';
import { templateText } from './print-templates.component';

const LANGUAGES = ['it', 'de', 'fr', 'en'] as const;
const FONT_SIZES = [8, 9, 9.5, 10, 11, 12];
const META_FIELDS = ['number', 'date', 'due_date', 'valid_until', 'reference'];
const LINE_COLUMNS = [
  'description',
  'quantity',
  'unit_price',
  'discount_percentage',
  'tax_rate',
  'line_total',
];
const TOTAL_ROWS = ['net', 'tax', 'gross', 'due', 'fund', 'paid', 'balance'];
const FOOTER_TEXTS = ['footer_thanks', 'footer_quote_validity', 'footer_delivery_note'];

interface DesignerState {
  id: string | null;
  is_system: boolean;
  is_default: boolean;
  document_type: CfDocumentType;
  name: string;
  description: string;
  language: string | null;
  brand: string;
  product_line: string;
  page_format: string;
  orientation: 'portrait' | 'landscape';
  margins: { top: number; right: number; bottom: number; left: number };
  fonts: { body: string; heading: string; size: number; source: 'system' | 'google' };
  palette: { primary: string; secondary: string; accent: string };
  blocks: CfBlock[];
  custom_css: string;
}

function blank(documentType: CfDocumentType): DesignerState {
  return {
    id: null,
    is_system: false,
    is_default: false,
    document_type: documentType,
    name: '',
    description: '',
    language: null,
    brand: '',
    product_line: '',
    page_format: 'A4',
    orientation: 'portrait',
    margins: { top: 15, right: 15, bottom: 18, left: 15 },
    fonts: { body: 'Helvetica', heading: 'Helvetica', size: 9.5, source: 'system' },
    palette: { primary: '#1d4ed8', secondary: '#cbd5e1', accent: '#0f172a' },
    blocks: [],
    custom_css: '',
  };
}

function stateOf(template: CfPrintTemplate, name: string, description: string): DesignerState {
  const base = blank(template.document_type);
  return {
    ...base,
    id: template.id,
    is_system: template.is_system,
    is_default: template.is_default,
    name,
    description,
    language: template.language,
    brand: template.brand ?? '',
    product_line: template.product_line ?? '',
    page_format: template.page_format,
    orientation: template.orientation,
    margins: { ...base.margins, ...template.margins },
    fonts: { ...base.fonts, ...template.fonts },
    palette: { ...base.palette, ...template.palette },
    blocks: structuredClone(template.blocks ?? []),
    custom_css: template.custom_css ?? '',
  };
}

/** The payload the API stores (and the preview renders) for the state of the designer. */
export function payloadOf(state: DesignerState): CfPrintTemplatePayload {
  return {
    document_type: state.document_type,
    name: state.name.trim(),
    description: state.description.trim() === '' ? null : state.description.trim(),
    language: state.language,
    brand: state.brand.trim() === '' ? null : state.brand.trim(),
    product_line: state.product_line.trim() === '' ? null : state.product_line.trim(),
    page_format: state.page_format,
    orientation: state.orientation,
    margins: state.margins,
    fonts: state.fonts,
    palette: state.palette,
    blocks: state.blocks.map((block) => ({
      ...block,
      visibility: normalizeRule(block.visibility ?? null),
    })),
    custom_css: state.custom_css.trim() === '' ? null : state.custom_css,
  };
}

/**
 * Visual print / PDF template designer, three panes: the palette of ready-to-use blocks (company header, customer details, document data, line items,
 * VAT summary, pension fund and withholding tax, Swiss QR-bill, bank details, free text, custom HTML, divider, spacer, footer), the canvas with drag and
 * drop ordering and inline editing of the text blocks, and the inspector (block properties, typography, brand colours, padding and borders, visibility
 * condition, field picker with the custom fields). The live preview renders the unsaved template through the API PDF engine with sample data or a real
 * document. Templates can be exported as JSON from the list.
 */
@Component({
  selector: 'app-template-designer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    FormsModule,
    NgTemplateOutlet,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RuleBuilderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="
        (state().id
          ? 'CUSTOM_FIELDS.UI.designer_title_edit'
          : 'CUSTOM_FIELDS.UI.designer_title_new'
        ) | translate
      "
      [subtitle]="'CUSTOM_FIELDS.UI.designer_subtitle' | translate"
    />

    <div class="toolbar">
      <button nz-button type="button" (click)="back()">
        {{ 'CUSTOM_FIELDS.UI.back' | translate }}
      </button>
      <span class="spacer"></span>
      <label class="live"
        >{{ 'CUSTOM_FIELDS.UI.live_preview' | translate }}
        <nz-switch [ngModel]="live()" (ngModelChange)="live.set($event)"
      /></label>
      <button nz-button type="button" (click)="refreshPreview(true)" [nzLoading]="previewing()">
        {{ 'CUSTOM_FIELDS.UI.preview_pdf' | translate }}
      </button>
      @if (state().id) {
        <button nz-button type="button" (click)="exportJson()">
          {{ 'CUSTOM_FIELDS.UI.export_json' | translate }}
        </button>
      }
      @if (state().is_system) {
        <button nz-button nzType="primary" type="button" (click)="duplicate()">
          {{ 'CUSTOM_FIELDS.UI.duplicate_to_edit' | translate }}
        </button>
      } @else {
        <button
          nz-button
          nzType="primary"
          type="button"
          (click)="save()"
          [disabled]="state().name.trim() === '' || saving()"
          [nzLoading]="saving()"
        >
          {{ 'CUSTOM_FIELDS.UI.save' | translate }}
        </button>
      }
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
    @if (state().is_system) {
      <nz-alert
        class="feedback"
        nzType="info"
        nzShowIcon
        [nzMessage]="'CUSTOM_FIELDS.UI.system_readonly' | translate"
      />
    }

    <div class="designer" [class.with-preview]="live()">
      <!-- Left palette -->
      <nz-card class="pane palette" [nzTitle]="'CUSTOM_FIELDS.UI.palette' | translate">
        <div
          cdkDropList
          id="td-palette"
          [cdkDropListData]="'palette'"
          [cdkDropListConnectedTo]="['td-canvas']"
          [cdkDropListSortingDisabled]="true"
          [cdkDropListEnterPredicate]="never"
        >
          @for (type of availableBlocks(); track type) {
            <div
              class="palette-item"
              cdkDrag
              [cdkDragData]="type"
              tabindex="0"
              role="button"
              (click)="add(type)"
              (keydown.enter)="add(type)"
            >
              {{ 'CUSTOM_FIELDS.BLOCK.' + type | translate }}
            </div>
          }
        </div>
        <p class="hint">{{ 'CUSTOM_FIELDS.UI.palette_blocks_hint' | translate }}</p>
      </nz-card>

      <!-- Center canvas -->
      <div
        class="pane canvas"
        [style.--primary]="state().palette.primary"
        [style.--secondary]="state().palette.secondary"
        [style.--accent]="state().palette.accent"
        [style.font-family]="state().fonts.body"
      >
        <div
          cdkDropList
          id="td-canvas"
          class="page"
          [class.landscape]="state().orientation === 'landscape'"
          [cdkDropListData]="'canvas'"
          [cdkDropListConnectedTo]="['td-palette']"
          (cdkDropListDropped)="dropped($event)"
        >
          @for (block of state().blocks; track block.id) {
            <div
              class="block"
              cdkDrag
              [cdkDragData]="block.id"
              [class.selected]="block.id === selectedId()"
              (click)="select(block.id)"
              (keydown.enter)="select(block.id)"
              tabindex="0"
              role="button"
            >
              <div class="block-bar">
                <span class="handle" cdkDragHandle aria-hidden="true">⠿</span>
                <strong>{{ 'CUSTOM_FIELDS.BLOCK.' + block.type | translate }}</strong>
                @if (block.visibility && block.visibility.conditions.length > 0) {
                  <nz-tag nzColor="gold">{{ 'CUSTOM_FIELDS.UI.conditional' | translate }}</nz-tag>
                }
                <span class="spacer"></span>
                <button
                  nz-button
                  nzType="text"
                  nzDanger
                  nzSize="small"
                  type="button"
                  (click)="remove(block.id); $event.stopPropagation()"
                >
                  {{ 'CUSTOM_FIELDS.UI.delete' | translate }}
                </button>
              </div>
              <div
                class="block-body"
                [style.padding.mm]="numberStyle(block, 'padding')"
                [style.text-align]="textStyle(block, 'align')"
                [style.color]="textStyle(block, 'color')"
                [style.background]="textStyle(block, 'background')"
                [style.font-weight]="textStyle(block, 'font_weight')"
              >
                @switch (block.type) {
                  @case ('company_header') {
                    <div class="sample-header">
                      <span class="logo">LOGO</span
                      ><span>Acme SA<br />Via Esempio 1, 6900 Lugano</span>
                    </div>
                  }
                  @case ('customer_details') {
                    <div class="sample-box">
                      <small>{{
                        'CUSTOM_FIELDS.LBL.' + (propText(block, 'title_key') || 'bill_to')
                          | translate
                      }}</small
                      ><br /><strong>Rossi &amp; Müller GmbH</strong><br />Musterstrasse 12, 8000
                      Zürich
                    </div>
                  }
                  @case ('document_meta') {
                    @for (field of propList(block, 'fields'); track field) {
                      <div class="meta-row">
                        <small>{{ 'CUSTOM_FIELDS.LBL.meta_' + field | translate }}</small
                        ><strong>…</strong>
                      </div>
                    }
                  }
                  @case ('line_items') {
                    <div class="sample-table">
                      <div class="row head">
                        @for (column of propList(block, 'columns'); track column) {
                          <span>{{ 'CUSTOM_FIELDS.LBL.col_' + column | translate }}</span>
                        }
                      </div>
                      <div class="row">
                        @for (column of propList(block, 'columns'); track column) {
                          <span>…</span>
                        }
                      </div>
                      <div class="row alt">
                        @for (column of propList(block, 'columns'); track column) {
                          <span>…</span>
                        }
                      </div>
                    </div>
                  }
                  @case ('totals') {
                    @for (row of propList(block, 'rows'); track row) {
                      <div class="meta-row">
                        <small>{{ 'CUSTOM_FIELDS.LBL.total_' + row | translate }}</small
                        ><strong>0.00</strong>
                      </div>
                    }
                  }
                  @case ('vat_summary') {
                    <div class="sample-table">
                      <div class="row head">
                        <span>{{ 'CUSTOM_FIELDS.LBL.vat_rate' | translate }}</span
                        ><span>{{ 'CUSTOM_FIELDS.LBL.vat_base' | translate }}</span
                        ><span>{{ 'CUSTOM_FIELDS.LBL.vat_amount' | translate }}</span>
                      </div>
                    </div>
                  }
                  @case ('pension_withholding') {
                    <div class="meta-row">
                      <small
                        >{{ 'CUSTOM_FIELDS.LBL.fund' | translate }} /
                        {{ 'CUSTOM_FIELDS.LBL.withholding_tax' | translate }}</small
                      ><strong>…</strong>
                    </div>
                  }
                  @case ('bank_details') {
                    <div class="sample-box">
                      <small>{{ 'CUSTOM_FIELDS.LBL.bank_details' | translate }}</small
                      ><br /><strong>CH44 3199 9123 0008 8901 2</strong>
                    </div>
                  }
                  @case ('swiss_qr_bill') {
                    <div class="qr-sample">
                      <span class="scissors">✂ - - - - - - - - - - - - - - - - - -</span>
                      <div class="qr-boxes">
                        <div class="qr-receipt">
                          {{ 'CUSTOM_FIELDS.LBL.qr_receipt' | translate }}
                        </div>
                        <div class="qr-part">
                          <div class="qr-code"></div>
                          {{ 'CUSTOM_FIELDS.LBL.qr_payment_part' | translate }}
                        </div>
                      </div>
                    </div>
                  }
                  @case ('rich_text') {
                    <textarea
                      nz-input
                      class="inline-text"
                      rows="3"
                      [ngModel]="propText(block, 'html')"
                      (ngModelChange)="setProp(block.id, 'html', $event)"
                      (click)="$event.stopPropagation()"
                      [placeholder]="'CUSTOM_FIELDS.UI.rich_text_placeholder' | translate"
                      [attr.aria-label]="'CUSTOM_FIELDS.BLOCK.rich_text' | translate"
                    ></textarea>
                  }
                  @case ('custom_html') {
                    <textarea
                      nz-input
                      class="inline-text code"
                      rows="4"
                      [ngModel]="propText(block, 'html')"
                      (ngModelChange)="setProp(block.id, 'html', $event)"
                      (click)="$event.stopPropagation()"
                      [attr.aria-label]="'CUSTOM_FIELDS.BLOCK.custom_html' | translate"
                    ></textarea>
                  }
                  @case ('divider') {
                    <hr [style.border-top-width.px]="propNumber(block, 'thickness')" />
                  }
                  @case ('spacer') {
                    <div
                      class="spacer-sample"
                      [style.height.mm]="propNumber(block, 'height')"
                    ></div>
                  }
                  @case ('footer') {
                    <div class="footer-sample">
                      {{
                        propText(block, 'text_key')
                          ? ('CUSTOM_FIELDS.LBL.' + propText(block, 'text_key') | translate)
                          : ''
                      }}
                      @if (propBool(block, 'page_numbers')) {
                        <small>1 / 1</small>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          } @empty {
            <div class="empty-canvas">{{ 'CUSTOM_FIELDS.UI.drop_blocks_here' | translate }}</div>
          }
        </div>
      </div>

      <!-- Right inspector -->
      <nz-card class="pane inspector">
        <nz-tabs>
          <nz-tab [nzTitle]="'CUSTOM_FIELDS.UI.inspector_block' | translate">
            @if (selected(); as block) {
              <ng-container *ngTemplateOutlet="blockInspector; context: { $implicit: block }" />
            } @else {
              <p class="hint">{{ 'CUSTOM_FIELDS.UI.select_block' | translate }}</p>
            }
          </nz-tab>
          <nz-tab [nzTitle]="'CUSTOM_FIELDS.UI.inspector_page' | translate">
            <ng-container *ngTemplateOutlet="pageInspector" />
          </nz-tab>
          <nz-tab [nzTitle]="'CUSTOM_FIELDS.UI.inspector_template' | translate">
            <ng-container *ngTemplateOutlet="templateInspector" />
          </nz-tab>
        </nz-tabs>
      </nz-card>

      @if (live()) {
        <nz-card class="pane preview" [nzTitle]="'CUSTOM_FIELDS.UI.live_preview' | translate">
          @if (previewUrl(); as url) {
            <iframe
              class="preview-frame"
              [src]="url"
              [title]="'CUSTOM_FIELDS.UI.live_preview' | translate"
            ></iframe>
          } @else {
            <p class="hint">{{ 'CUSTOM_FIELDS.UI.preview_loading' | translate }}</p>
          }
        </nz-card>
      }
    </div>

    <!-- PDF preview modal (with sample data or a real document) -->
    <nz-modal
      [nzVisible]="modalOpen()"
      [nzTitle]="'CUSTOM_FIELDS.UI.preview_pdf' | translate"
      nzWidth="900px"
      [nzFooter]="null"
      (nzOnCancel)="modalOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="modal-tools">
          <input
            nz-input
            class="document-id"
            [ngModel]="documentId()"
            (ngModelChange)="documentId.set($event)"
            [placeholder]="'CUSTOM_FIELDS.UI.preview_document_id' | translate"
          />
          <button nz-button type="button" (click)="refreshPreview(true)" [nzLoading]="previewing()">
            {{ 'CUSTOM_FIELDS.UI.refresh' | translate }}
          </button>
        </div>
        @if (previewUrl(); as url) {
          <iframe
            class="modal-frame"
            [src]="url"
            [title]="'CUSTOM_FIELDS.UI.preview_pdf' | translate"
          ></iframe>
        }
      </ng-container>
    </nz-modal>

    <ng-template #blockInspector let-block>
      <div class="inspector-form">
        @switch (block.type) {
          @case ('company_header') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_logo' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_logo')"
                (ngModelChange)="setProp(block.id, 'show_logo', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.logo_height' | translate }}
              <nz-input-number
                [nzMin]="5"
                [nzMax]="60"
                [ngModel]="propNumber(block, 'logo_height')"
                (ngModelChange)="setProp(block.id, 'logo_height', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_vat' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_vat')"
                (ngModelChange)="setProp(block.id, 'show_vat', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_contacts' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_contacts')"
                (ngModelChange)="setProp(block.id, 'show_contacts', $event)"
            /></label>
          }
          @case ('customer_details') {
            <label
              >{{ 'CUSTOM_FIELDS.FIELD.name' | translate }}
              <nz-select
                [ngModel]="propText(block, 'title_key') || 'bill_to'"
                (ngModelChange)="setProp(block.id, 'title_key', $event)"
              >
                <nz-option nzValue="bill_to" [nzLabel]="'CUSTOM_FIELDS.LBL.bill_to' | translate" />
                <nz-option nzValue="ship_to" [nzLabel]="'CUSTOM_FIELDS.LBL.ship_to' | translate" />
              </nz-select>
            </label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_vat' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_vat')"
                (ngModelChange)="setProp(block.id, 'show_vat', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_fiscal_code' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_fiscal_code')"
                (ngModelChange)="setProp(block.id, 'show_fiscal_code', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.customer_custom_fields' | translate }}
              <nz-select
                nzMode="multiple"
                [ngModel]="propList(block, 'custom_fields')"
                (ngModelChange)="setProp(block.id, 'custom_fields', $event)"
              >
                @for (field of customerFields(); track field.value) {
                  <nz-option [nzValue]="field.value" [nzLabel]="field.label" />
                }
              </nz-select>
            </label>
          }
          @case ('document_meta') {
            <label
              >{{ 'CUSTOM_FIELDS.FIELD.items' | translate }}
              <nz-select
                nzMode="multiple"
                [ngModel]="propList(block, 'fields')"
                (ngModelChange)="setProp(block.id, 'fields', $event)"
              >
                @for (field of metaFields; track field) {
                  <nz-option
                    [nzValue]="field"
                    [nzLabel]="'CUSTOM_FIELDS.LBL.meta_' + field | translate"
                  />
                }
              </nz-select>
            </label>
          }
          @case ('line_items') {
            <label
              >{{ 'CUSTOM_FIELDS.FIELD.columns' | translate }}
              <nz-select
                nzMode="multiple"
                [ngModel]="propList(block, 'columns')"
                (ngModelChange)="setProp(block.id, 'columns', $event)"
              >
                @for (column of lineColumns; track column) {
                  <nz-option
                    [nzValue]="column"
                    [nzLabel]="'CUSTOM_FIELDS.LBL.col_' + column | translate"
                  />
                }
              </nz-select>
            </label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_subtotal' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_subtotal')"
                (ngModelChange)="setProp(block.id, 'show_subtotal', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.zebra' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'zebra')"
                (ngModelChange)="setProp(block.id, 'zebra', $event)"
            /></label>
          }
          @case ('totals') {
            <label
              >{{ 'CUSTOM_FIELDS.FIELD.items' | translate }}
              <nz-select
                nzMode="multiple"
                [ngModel]="propList(block, 'rows')"
                (ngModelChange)="setProp(block.id, 'rows', $event)"
              >
                @for (row of totalRows; track row) {
                  <nz-option
                    [nzValue]="row"
                    [nzLabel]="'CUSTOM_FIELDS.LBL.total_' + row | translate"
                  />
                }
              </nz-select>
            </label>
          }
          @case ('bank_details') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_method' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_method')"
                (ngModelChange)="setProp(block.id, 'show_method', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_terms' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_terms')"
                (ngModelChange)="setProp(block.id, 'show_terms', $event)"
            /></label>
          }
          @case ('swiss_qr_bill') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.show_scissors' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'show_scissors')"
                (ngModelChange)="setProp(block.id, 'show_scissors', $event)"
            /></label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.page_break_before' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'page_break_before')"
                (ngModelChange)="setProp(block.id, 'page_break_before', $event)"
            /></label>
          }
          @case ('rich_text') {
            <ng-container *ngTemplateOutlet="fieldPicker; context: { $implicit: block }" />
          }
          @case ('custom_html') {
            <ng-container *ngTemplateOutlet="fieldPicker; context: { $implicit: block }" />
          }
          @case ('divider') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.thickness' | translate }}
              <nz-input-number
                [nzMin]="1"
                [nzMax]="10"
                [ngModel]="propNumber(block, 'thickness')"
                (ngModelChange)="setProp(block.id, 'thickness', $event)"
            /></label>
          }
          @case ('spacer') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.height_mm' | translate }}
              <nz-input-number
                [nzMin]="1"
                [nzMax]="100"
                [ngModel]="propNumber(block, 'height')"
                (ngModelChange)="setProp(block.id, 'height', $event)"
            /></label>
          }
          @case ('footer') {
            <label
              >{{ 'CUSTOM_FIELDS.UI.footer_text' | translate }}
              <nz-select
                nzAllowClear
                [ngModel]="propText(block, 'text_key') || null"
                (ngModelChange)="setProp(block.id, 'text_key', $event ?? '')"
              >
                @for (key of footerTexts; track key) {
                  <nz-option [nzValue]="key" [nzLabel]="'CUSTOM_FIELDS.LBL.' + key | translate" />
                }
              </nz-select>
            </label>
            <label
              >{{ 'CUSTOM_FIELDS.UI.page_numbers' | translate }}
              <nz-switch
                [ngModel]="propBool(block, 'page_numbers')"
                (ngModelChange)="setProp(block.id, 'page_numbers', $event)"
            /></label>
            <ng-container *ngTemplateOutlet="fieldPicker; context: { $implicit: block }" />
          }
        }

        <h4>{{ 'CUSTOM_FIELDS.UI.typography' | translate }}</h4>
        <label
          >{{ 'CUSTOM_FIELDS.UI.font_size' | translate }}
          <nz-input-number
            [nzMin]="6"
            [nzMax]="24"
            [nzStep]="0.5"
            [ngModel]="styleNumber(block, 'font_size')"
            (ngModelChange)="setStyle(block.id, 'font_size', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.font_weight' | translate }}
          <nz-select
            nzAllowClear
            [ngModel]="styleText(block, 'font_weight') || null"
            (ngModelChange)="setStyle(block.id, 'font_weight', $event)"
          >
            <nz-option nzValue="400" [nzLabel]="'CUSTOM_FIELDS.UI.weight_normal' | translate" />
            <nz-option nzValue="600" [nzLabel]="'CUSTOM_FIELDS.UI.weight_semibold' | translate" />
            <nz-option nzValue="700" [nzLabel]="'CUSTOM_FIELDS.UI.weight_bold' | translate" />
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.align' | translate }}
          <nz-select
            nzAllowClear
            [ngModel]="styleText(block, 'align') || null"
            (ngModelChange)="setStyle(block.id, 'align', $event)"
          >
            <nz-option nzValue="left" [nzLabel]="'CUSTOM_FIELDS.UI.align_left' | translate" />
            <nz-option nzValue="center" [nzLabel]="'CUSTOM_FIELDS.UI.align_center' | translate" />
            <nz-option nzValue="right" [nzLabel]="'CUSTOM_FIELDS.UI.align_right' | translate" />
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.text_colour' | translate }}
          <input
            type="color"
            [ngModel]="styleText(block, 'color') || state().palette.accent"
            (ngModelChange)="setStyle(block.id, 'color', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.background' | translate }}
          <input
            type="color"
            [ngModel]="styleText(block, 'background') || '#ffffff'"
            (ngModelChange)="setStyle(block.id, 'background', $event)"
        /></label>

        <h4>{{ 'CUSTOM_FIELDS.UI.spacing_borders' | translate }}</h4>
        <label
          >{{ 'CUSTOM_FIELDS.UI.padding_mm' | translate }}
          <nz-input-number
            [nzMin]="0"
            [nzMax]="40"
            [ngModel]="styleNumber(block, 'padding')"
            (ngModelChange)="setStyle(block.id, 'padding', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.margin_mm' | translate }}
          <nz-input-number
            [nzMin]="0"
            [nzMax]="40"
            [ngModel]="styleNumber(block, 'margin')"
            (ngModelChange)="setStyle(block.id, 'margin', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.border_width' | translate }}
          <nz-input-number
            [nzMin]="0"
            [nzMax]="6"
            [ngModel]="styleNumber(block, 'border_width')"
            (ngModelChange)="setStyle(block.id, 'border_width', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.border_colour' | translate }}
          <input
            type="color"
            [ngModel]="styleText(block, 'border_color') || state().palette.secondary"
            (ngModelChange)="setStyle(block.id, 'border_color', $event)"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.UI.border_radius' | translate }}
          <nz-input-number
            [nzMin]="0"
            [nzMax]="20"
            [ngModel]="styleNumber(block, 'border_radius')"
            (ngModelChange)="setStyle(block.id, 'border_radius', $event)"
        /></label>

        <h4>{{ 'CUSTOM_FIELDS.FIELD.visibility' | translate }}</h4>
        <p class="hint">{{ 'CUSTOM_FIELDS.UI.block_visibility_hint' | translate }}</p>
        <app-cf-rule-builder
          [rule]="block.visibility ?? emptyRule()"
          (ruleChange)="setVisibility(block.id, $event)"
          [fields]="visibilityFields()"
        />
      </div>
    </ng-template>

    <ng-template #fieldPicker let-block>
      <label
        >{{ 'CUSTOM_FIELDS.UI.insert_field' | translate }}
        <nz-select
          nzShowSearch
          nzAllowClear
          [ngModel]="null"
          (ngModelChange)="insertVariable(block.id, $event)"
          [nzPlaceHolder]="'CUSTOM_FIELDS.UI.insert_field' | translate"
        >
          @for (variable of variableChoices(); track variable.value) {
            <nz-option [nzValue]="variable.value" [nzLabel]="variable.label" />
          }
        </nz-select>
      </label>
      <label
        >{{ 'CUSTOM_FIELDS.UI.free_text' | translate }}
        <textarea
          nz-input
          rows="5"
          [ngModel]="propText(block, 'html')"
          (ngModelChange)="setProp(block.id, 'html', $event)"
        ></textarea>
      </label>
    </ng-template>

    <ng-template #pageInspector>
      <div class="inspector-form">
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.page_format' | translate }}
          <nz-select
            [ngModel]="state().page_format"
            (ngModelChange)="patch({ page_format: $event })"
          >
            @for (format of pageFormats(); track format) {
              <nz-option [nzValue]="format" [nzLabel]="format" />
            }
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.orientation' | translate }}
          <nz-select
            [ngModel]="state().orientation"
            (ngModelChange)="patch({ orientation: $event })"
          >
            <nz-option nzValue="portrait" [nzLabel]="'CUSTOM_FIELDS.UI.portrait' | translate" />
            <nz-option nzValue="landscape" [nzLabel]="'CUSTOM_FIELDS.UI.landscape' | translate" />
          </nz-select>
        </label>
        <h4>{{ 'CUSTOM_FIELDS.FIELD.margins' | translate }} (mm)</h4>
        @for (side of sides; track side) {
          <label
            >{{ 'CUSTOM_FIELDS.FIELD.' + side | translate }}
            <nz-input-number
              [nzMin]="0"
              [nzMax]="80"
              [ngModel]="state().margins[side]"
              (ngModelChange)="patchMargin(side, $event)"
          /></label>
        }
        <h4>{{ 'CUSTOM_FIELDS.FIELD.fonts' | translate }}</h4>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.source' | translate }}
          <nz-select
            [ngModel]="state().fonts.source"
            (ngModelChange)="patchFonts({ source: $event })"
          >
            <nz-option nzValue="system" [nzLabel]="'CUSTOM_FIELDS.UI.font_system' | translate" />
            <nz-option nzValue="google" [nzLabel]="'CUSTOM_FIELDS.UI.font_google' | translate" />
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.body' | translate }}
          <input
            nz-input
            [ngModel]="state().fonts.body"
            (ngModelChange)="patchFonts({ body: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.heading' | translate }}
          <input
            nz-input
            [ngModel]="state().fonts.heading"
            (ngModelChange)="patchFonts({ heading: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.size' | translate }}
          <nz-select [ngModel]="state().fonts.size" (ngModelChange)="patchFonts({ size: $event })">
            @for (size of fontSizes; track size) {
              <nz-option [nzValue]="size" [nzLabel]="size + ' pt'" />
            }
          </nz-select>
        </label>
        <h4>{{ 'CUSTOM_FIELDS.FIELD.palette' | translate }}</h4>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.primary' | translate }}
          <input
            type="color"
            [ngModel]="state().palette.primary"
            (ngModelChange)="patchPalette({ primary: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.secondary' | translate }}
          <input
            type="color"
            [ngModel]="state().palette.secondary"
            (ngModelChange)="patchPalette({ secondary: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.accent' | translate }}
          <input
            type="color"
            [ngModel]="state().palette.accent"
            (ngModelChange)="patchPalette({ accent: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.custom_css' | translate }}
          <textarea
            nz-input
            rows="5"
            class="code"
            [ngModel]="state().custom_css"
            (ngModelChange)="patch({ custom_css: $event })"
          ></textarea>
        </label>
      </div>
    </ng-template>

    <ng-template #templateInspector>
      <div class="inspector-form">
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.name' | translate }}
          <input
            nz-input
            [ngModel]="state().name"
            (ngModelChange)="patch({ name: $event })"
            [disabled]="state().is_system"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.description' | translate }}
          <textarea
            nz-input
            rows="3"
            [ngModel]="state().description"
            (ngModelChange)="patch({ description: $event })"
            [disabled]="state().is_system"
          ></textarea>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.document_type' | translate }}
          <nz-select
            [ngModel]="state().document_type"
            (ngModelChange)="patch({ document_type: $event })"
            [nzDisabled]="!!state().id"
          >
            @for (type of documentTypes; track type) {
              <nz-option [nzValue]="type" [nzLabel]="'CUSTOM_FIELDS.DOC.' + type | translate" />
            }
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.language' | translate }}
          <nz-select
            nzAllowClear
            [ngModel]="state().language"
            (ngModelChange)="patch({ language: $event ?? null })"
          >
            @for (language of languages; track language) {
              <nz-option [nzValue]="language" [nzLabel]="language.toUpperCase()" />
            }
          </nz-select>
        </label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.brand' | translate }}
          <input nz-input [ngModel]="state().brand" (ngModelChange)="patch({ brand: $event })"
        /></label>
        <label
          >{{ 'CUSTOM_FIELDS.FIELD.product_line' | translate }}
          <input
            nz-input
            [ngModel]="state().product_line"
            (ngModelChange)="patch({ product_line: $event })"
        /></label>
        <p class="hint">{{ 'CUSTOM_FIELDS.UI.template_scope_hint' | translate }}</p>
      </div>
    </ng-template>
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
    }
    .spacer {
      flex: 1;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .designer {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr) 340px;
      gap: 12px;
      align-items: start;
    }
    .designer.with-preview {
      grid-template-columns: 200px minmax(0, 1fr) 320px minmax(320px, 1fr);
    }
    @media (max-width: 1200px) {
      .designer,
      .designer.with-preview {
        grid-template-columns: 1fr;
      }
    }
    .palette-item {
      padding: 8px 12px;
      margin-bottom: 8px;
      border: 1px dashed rgba(0, 0, 0, 0.3);
      border-radius: 6px;
      cursor: grab;
      background: #fff;
    }
    .canvas {
      background: #e8eaee;
      padding: 16px;
      border-radius: 8px;
      overflow: auto;
    }
    .page {
      width: 100%;
      max-width: 794px;
      min-height: 560px;
      margin: 0 auto;
      padding: 24px;
      background: #fff;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
    }
    .page.landscape {
      max-width: 1000px;
    }
    .block {
      border: 1px solid transparent;
      border-radius: 6px;
      margin-bottom: 6px;
      cursor: pointer;
    }
    .block:hover,
    .block.selected {
      border-color: var(--primary, #1d4ed8);
    }
    .block-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 6px;
      font-size: 11px;
      background: rgba(0, 0, 0, 0.04);
    }
    .handle {
      cursor: grab;
    }
    .block-body {
      padding: 6px;
    }
    .sample-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .logo {
      padding: 8px 16px;
      background: var(--primary);
      color: #fff;
      font-weight: 700;
    }
    .sample-box {
      border: 1px solid var(--secondary);
      border-radius: 4px;
      padding: 8px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      padding: 1px 0;
    }
    .sample-table .row {
      display: flex;
      gap: 8px;
      padding: 3px 4px;
      border-bottom: 1px solid var(--secondary);
    }
    .sample-table .row > span {
      flex: 1;
    }
    .sample-table .head {
      background: var(--primary);
      color: #fff;
      font-size: 10px;
      text-transform: uppercase;
    }
    .sample-table .alt {
      background: #f8fafc;
    }
    .qr-sample .scissors {
      display: block;
      text-align: center;
      font-size: 10px;
    }
    .qr-boxes {
      display: flex;
      border-top: 1px dashed #000;
      height: 90px;
    }
    .qr-receipt {
      width: 30%;
      border-right: 1px dashed #000;
      padding: 4px;
    }
    .qr-part {
      flex: 1;
      padding: 4px;
    }
    .qr-code {
      float: left;
      width: 56px;
      height: 56px;
      margin-right: 8px;
      background: repeating-conic-gradient(#000 0% 25%, #fff 0% 50%) 50% / 12px 12px;
    }
    .inline-text {
      width: 100%;
    }
    .code {
      font-family: ui-monospace, monospace;
    }
    .spacer-sample {
      background: repeating-linear-gradient(
        45deg,
        transparent,
        transparent 4px,
        rgba(0, 0, 0, 0.05) 4px,
        rgba(0, 0, 0, 0.05) 8px
      );
    }
    .footer-sample {
      text-align: center;
      font-size: 11px;
      opacity: 0.8;
    }
    .empty-canvas {
      padding: 48px;
      text-align: center;
      border: 2px dashed rgba(0, 0, 0, 0.2);
      border-radius: 8px;
    }
    .inspector-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .inspector-form label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .hint {
      font-size: 12px;
      opacity: 0.7;
    }
    .preview-frame {
      width: 100%;
      height: 70vh;
      border: 0;
    }
    .modal-frame {
      width: 100%;
      height: 70vh;
      border: 0;
    }
    .modal-tools {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
    }
    .document-id {
      max-width: 360px;
    }
    .live {
      display: inline-flex;
      gap: 6px;
      align-items: center;
    }
  `,
})
export class TemplateDesignerComponent implements OnInit {
  private readonly lists = new WeakMap<object, string[]>();
  private readonly emptyList: string[] = [];
  private readonly api = inject(CustomFieldsApiService);
  private readonly lookup = inject(CustomFieldsLookupStore);
  private readonly forms = inject(CustomFieldsFormStore);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly i18n = inject(I18nService);

  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  /** Route param: the id of the template, or `new`. */
  protected readonly id = computed(() => this.params()?.get('id') ?? 'new');

  protected readonly documentTypes: CfDocumentType[] = ['invoice', 'quote', 'delivery_note'];
  protected readonly languages = LANGUAGES;
  protected readonly fontSizes = FONT_SIZES;
  protected readonly metaFields = META_FIELDS;
  protected readonly lineColumns = LINE_COLUMNS;
  protected readonly totalRows = TOTAL_ROWS;
  protected readonly footerTexts = FOOTER_TEXTS;
  protected readonly sides = ['top', 'right', 'bottom', 'left'] as const;
  protected readonly emptyRule = emptyRule;

  protected readonly state = signal<DesignerState>(blank('invoice'));
  protected readonly selectedId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<string | null>(null);
  protected readonly feedbackOk = signal(true);
  protected readonly live = signal(false);
  protected readonly modalOpen = signal(false);
  protected readonly previewing = signal(false);
  protected readonly previewUrl = signal<SafeResourceUrl | null>(null);
  protected readonly documentId = signal('');
  private rawPreviewUrl: string | null = null;

  protected readonly selected = computed(
    () => this.state().blocks.find((block) => block.id === this.selectedId()) ?? null,
  );
  protected readonly availableBlocks = computed<CfBlockType[]>(() => {
    const catalog = this.lookup.catalogs()?.blocks;
    return catalog
      ? (Object.keys(catalog) as CfBlockType[]).filter((type) =>
          catalog[type].documents.includes(this.state().document_type),
        )
      : [];
  });
  protected readonly pageFormats = computed(() => this.lookup.catalogs()?.page_formats ?? ['A4']);
  protected readonly customerFields = computed<CfFieldChoice[]>(() =>
    (this.forms.forms().customer?.fields ?? []).map((field) => ({
      value: field.key,
      label: field.label,
    })),
  );
  protected readonly variableChoices = computed<CfFieldChoice[]>(() => {
    const variables = this.lookup.catalogs()?.variables ?? {};
    const choices: CfFieldChoice[] = Object.entries(variables).flatMap(([group, fields]) =>
      fields.map((field) => ({ value: `${group}.${field}`, label: `${group}.${field}` })),
    );
    const own = this.forms.forms()[this.state().document_type]?.fields ?? [];
    return [
      ...choices,
      ...own.map((field) => ({
        value: `custom.${field.key}`,
        label: `${field.label} (custom.${field.key})`,
      })),
      ...this.customerFields().map((field) => ({
        value: `customer.custom_fields.${field.value}`,
        label: `${field.label} (customer.custom_fields.${field.value})`,
      })),
    ];
  });
  protected readonly visibilityFields = computed<CfFieldChoice[]>(() =>
    this.variableChoices().filter((choice) => !choice.value.startsWith('line.')),
  );
  /** Nothing is dropped on the palette. */
  protected readonly never = (): boolean => false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
    effect((onCleanup) => {
      if (!this.live()) {
        return;
      }
      // Live preview: render again one second after the last change.
      void JSON.stringify(payloadOf(this.state()));
      const timer = setTimeout(() => this.refreshPreview(false), 1000);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      const id = this.id();
      if (id === 'new') {
        this.state.set(blank('invoice'));
        this.selectedId.set(null);
      } else if (id !== this.state().id) {
        void this.load(id);
      }
    });
    effect(() => {
      void this.forms.load('customer');
      void this.forms.load(this.state().document_type);
    });
  }

  ngOnInit(): void {
    void this.lookup.load();
  }

  private async load(id: string): Promise<void> {
    try {
      const template = (await firstValueFrom(this.api.getTemplate(id))).data;
      this.state.set(stateOf(template, template.name, template.description ?? ''));
      // System templates carry dictionary keys: show the translated text to edit a copy of it.
      this.state.update((current) => ({
        ...current,
        name: templateText(this.i18n, template.name),
        description: templateText(this.i18n, template.description),
      }));
    } catch (error) {
      this.say(false, failureOf(error).message);
    }
  }

  protected patch(change: Partial<DesignerState>): void {
    this.state.update((current) => ({ ...current, ...change }));
  }

  protected patchMargin(side: 'top' | 'right' | 'bottom' | 'left', value: number | null): void {
    this.state.update((current) => ({
      ...current,
      margins: { ...current.margins, [side]: value ?? 0 },
    }));
  }

  protected patchFonts(change: Partial<DesignerState['fonts']>): void {
    this.state.update((current) => ({ ...current, fonts: { ...current.fonts, ...change } }));
  }

  protected patchPalette(change: Partial<DesignerState['palette']>): void {
    this.state.update((current) => ({ ...current, palette: { ...current.palette, ...change } }));
  }

  // --- Blocks ---

  protected select(id: string): void {
    this.selectedId.set(id);
  }

  protected add(type: CfBlockType, index?: number): void {
    const blocks = [...this.state().blocks];
    const defaults = structuredClone(this.lookup.catalogs()?.blocks[type]?.props ?? {});
    const block: CfBlock = {
      id: blockId(type, blocks),
      type,
      props: defaults,
      style: {},
      visibility: null,
    };
    blocks.splice(index ?? blocks.length, 0, block);
    this.patch({ blocks });
    this.selectedId.set(block.id);
  }

  protected remove(id: string): void {
    this.patch({ blocks: this.state().blocks.filter((block) => block.id !== id) });
    if (this.selectedId() === id) {
      this.selectedId.set(null);
    }
  }

  protected dropped(event: CdkDragDrop<string>): void {
    if (event.previousContainer.data === 'palette') {
      this.add(event.item.data as CfBlockType, event.currentIndex);
      return;
    }
    const blocks = [...this.state().blocks];
    moveItemInArray(blocks, event.previousIndex, event.currentIndex);
    this.patch({ blocks });
  }

  private updateBlock(id: string, change: (block: CfBlock) => CfBlock): void {
    this.patch({
      blocks: this.state().blocks.map((block) => (block.id === id ? change({ ...block }) : block)),
    });
  }

  protected setProp(id: string, key: string, value: unknown): void {
    this.updateBlock(id, (block) => ({
      ...block,
      props: { ...(block.props ?? {}), [key]: value },
    }));
  }

  protected setStyle(id: string, key: string, value: unknown): void {
    this.updateBlock(id, (block) => {
      const style = { ...(block.style ?? {}) };
      if (value === null || value === undefined || value === '') {
        delete style[key];
      } else {
        style[key] = value;
      }
      return { ...block, style };
    });
  }

  protected setVisibility(id: string, rule: CfRuleGroup): void {
    this.updateBlock(id, (block) => ({ ...block, visibility: rule }));
  }

  protected insertVariable(id: string, variable: string | null): void {
    if (!variable) {
      return;
    }
    const block = this.state().blocks.find((candidate) => candidate.id === id);
    const html = String(block?.props?.['html'] ?? '');
    this.setProp(
      id,
      'html',
      `${html}${html === '' || html.endsWith(' ') ? '' : ' '}{{ ${variable} }}`,
    );
  }

  protected propText(block: CfBlock, key: string): string {
    const value = block.props?.[key];
    return typeof value === 'string' ? value : '';
  }

  protected propNumber(block: CfBlock, key: string): number {
    const value = Number(block.props?.[key]);
    return Number.isFinite(value) ? value : 0;
  }

  protected propBool(block: CfBlock, key: string): boolean {
    return block.props?.[key] === true;
  }

  protected propList(block: CfBlock, key: string): string[] {
    const value = block.props?.[key];
    if (!Array.isArray(value)) {
      return this.emptyList;
    }
    // One array per stored value: a multiple select given a new array on each check never settles.
    const list = this.lists.get(value) ?? value.map(String);
    this.lists.set(value, list);
    return list;
  }

  protected styleText(block: CfBlock, key: string): string {
    const value = block.style?.[key];
    return typeof value === 'string' ? value : '';
  }

  protected styleNumber(block: CfBlock, key: string): number | null {
    const value = block.style?.[key];
    return typeof value === 'number' ? value : null;
  }

  protected numberStyle(block: CfBlock, key: string): number | null {
    return this.styleNumber(block, key);
  }

  protected textStyle(block: CfBlock, key: string): string | null {
    return this.styleText(block, key) || null;
  }

  // --- Save, preview, export ---

  protected back(): void {
    void this.router.navigate(['/custom-fields/print-templates']);
  }

  protected async save(): Promise<void> {
    const state = this.state();
    this.saving.set(true);
    try {
      const payload = payloadOf(state);
      const saved = (
        state.id
          ? await firstValueFrom(this.api.updateTemplate(state.id, payload))
          : await firstValueFrom(this.api.createTemplate(payload))
      ).data;
      this.say(true, this.i18n.translate('CUSTOM_FIELDS.UI.template_saved'));
      if (!state.id) {
        await this.router.navigate(['/custom-fields/print-templates', saved.id], {
          replaceUrl: true,
        });
      } else {
        this.state.update((current) => ({
          ...current,
          id: saved.id,
          is_default: saved.is_default,
        }));
      }
    } catch (error) {
      this.say(false, this.errorText(failureOf(error)));
    } finally {
      this.saving.set(false);
    }
  }

  protected async duplicate(): Promise<void> {
    const id = this.state().id;
    if (!id) {
      return;
    }
    try {
      const copy = (await firstValueFrom(this.api.duplicateTemplate(id))).data;
      await this.router.navigate(['/custom-fields/print-templates', copy.id]);
    } catch (error) {
      this.say(false, this.errorText(failureOf(error)));
    }
  }

  protected exportJson(): void {
    const id = this.state().id;
    if (!id) {
      return;
    }
    this.api.exportTemplate(id).subscribe({
      next: (answer) =>
        downloadBlob(
          new Blob([JSON.stringify(answer.data, null, 2)], { type: 'application/json' }),
          `print-template-${answer.data.template.code ?? id}.json`,
        ),
      error: (error) => this.say(false, this.errorText(failureOf(error))),
    });
  }

  protected refreshPreview(openModal: boolean): void {
    if (openModal) {
      this.modalOpen.set(true);
    }
    const state = this.state();
    this.previewing.set(true);
    this.api
      .previewTemplate({
        document_type: state.document_type,
        template: payloadOf(state),
        document_id: this.documentId().trim() === '' ? null : this.documentId().trim(),
        locale: state.language,
        format: 'pdf',
      })
      .subscribe({
        next: (blob) => {
          this.revoke();
          this.rawPreviewUrl = URL.createObjectURL(blob);
          this.previewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPreviewUrl));
          this.previewing.set(false);
        },
        error: (error) => {
          this.previewing.set(false);
          this.say(false, this.i18n.translate('CUSTOM_FIELDS.UI.preview_failed'));
          void error;
        },
      });
  }

  private revoke(): void {
    if (this.rawPreviewUrl) {
      URL.revokeObjectURL(this.rawPreviewUrl);
      this.rawPreviewUrl = null;
    }
  }

  private errorText(outcome: CfOutcome): string {
    return outcome.message ?? this.i18n.translate('CUSTOM_FIELDS.UI.error_generic');
  }

  private say(ok: boolean, message: string | null): void {
    this.feedbackOk.set(ok);
    this.feedback.set(message);
  }
}
