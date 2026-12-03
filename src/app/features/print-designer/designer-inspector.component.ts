import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  PD_DOCUMENT_TYPES,
  PD_ORIENTATIONS,
  PD_PAGE_SIZES,
  PdElement,
  PdFormat,
  PdStyle,
} from '@core';
import { TranslatePipe } from '@shared';
import { allowedFonts, rectOf } from './designer-geometry';
import {
  buildExpression,
  EXPRESSION_OPERATORS,
  ExpressionRule,
  isPlausibleExpression,
  parseExpression,
} from './expression-builder';
import { PdDesignerStore } from './pd.stores';

const FORMAT_TYPES = ['text', 'currency', 'date', 'number'] as const;

/** Properties of the selected element (position in mm, typography, visibility, format) or, with nothing selected, of the page. */
@Component({
  selector: 'app-pd-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    @if (store.selected(); as element) {
      <section class="pd-panel" data-testid="element-inspector">
        <h3>{{ 'PRINTD.ELEMENT.' + element.type | translate }}</h3>
        <div class="pd-grid-2">
          @for (field of geometryFields; track field) {
            <label>
              <span>{{ 'PRINTD.UI.inspector.' + field | translate }} (mm)</span>
              <nz-input-number
                [ngModel]="element[field]"
                [nzStep]="0.5"
                [nzMin]="0"
                [nzPrecision]="2"
                [nzDisabled]="element.type === 'swiss_qr_bill'"
                (ngModelChange)="setGeometry(element, field, $event)"
              ></nz-input-number>
            </label>
          }
        </div>

        <h4>{{ 'PRINTD.UI.inspector.typography' | translate }}</h4>
        <label>
          <span>{{ 'PRINTD.UI.inspector.fontFamily' | translate }}</span>
          <nz-select
            [ngModel]="element.style?.font_family ?? 'Arial'"
            (ngModelChange)="setStyle(element, { font_family: $event })"
          >
            @for (font of fonts(element); track font) {
              <nz-option [nzValue]="font" [nzLabel]="font"></nz-option>
            }
          </nz-select>
        </label>
        <div class="pd-grid-2">
          <label>
            <span>{{ 'PRINTD.UI.inspector.fontSize' | translate }} (pt)</span>
            <nz-input-number
              [ngModel]="element.style?.font_size_pt ?? 10"
              [nzMin]="4"
              [nzMax]="96"
              [nzStep]="0.5"
              (ngModelChange)="setStyle(element, { font_size_pt: $event })"
            ></nz-input-number>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.inspector.lineHeight' | translate }}</span>
            <nz-input-number
              [ngModel]="element.style?.line_height ?? 1.2"
              [nzMin]="0.8"
              [nzMax]="3"
              [nzStep]="0.1"
              (ngModelChange)="setStyle(element, { line_height: $event })"
            ></nz-input-number>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.inspector.fontWeight' | translate }}</span>
            <nz-select
              [ngModel]="element.style?.font_weight ?? 'normal'"
              (ngModelChange)="setStyle(element, { font_weight: $event })"
            >
              <nz-option
                nzValue="normal"
                [nzLabel]="'PRINTD.UI.inspector.weightNormal' | translate"
              ></nz-option>
              <nz-option
                nzValue="bold"
                [nzLabel]="'PRINTD.UI.inspector.weightBold' | translate"
              ></nz-option>
            </nz-select>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.inspector.alignment' | translate }}</span>
            <nz-select
              [ngModel]="element.style?.text_align ?? 'left'"
              (ngModelChange)="setStyle(element, { text_align: $event })"
            >
              @for (align of aligns; track align) {
                <nz-option
                  [nzValue]="align"
                  [nzLabel]="'PRINTD.UI.inspector.align_' + align | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <label>
          <span>{{ 'PRINTD.UI.inspector.color' | translate }}</span>
          <input
            type="color"
            [ngModel]="element.style?.color ?? '#000000'"
            (ngModelChange)="setStyle(element, { color: $event })"
          />
        </label>

        @if (element.type === 'text' || element.type === 'rich_text') {
          <label>
            <span>{{ 'PRINTD.UI.inspector.content' | translate }}</span>
            <textarea
              nz-input
              rows="4"
              [ngModel]="element.content ?? ''"
              (ngModelChange)="store.updateElement(element.id, { content: $event })"
            ></textarea>
          </label>
        }
        @if (element.type === 'field') {
          <label>
            <span>{{ 'PRINTD.UI.inspector.binding' | translate }}</span>
            <nz-select
              nzShowSearch
              [ngModel]="element.binding ?? null"
              (ngModelChange)="store.updateElement(element.id, { binding: $event })"
            >
              @for (path of paths(); track path) {
                <nz-option [nzValue]="path" [nzLabel]="path"></nz-option>
              }
            </nz-select>
          </label>
        }

        <h4>{{ 'PRINTD.UI.inspector.format' | translate }}</h4>
        <div class="pd-grid-2">
          <label>
            <span>{{ 'PRINTD.UI.inspector.formatType' | translate }}</span>
            <nz-select
              [ngModel]="element.format?.type ?? 'text'"
              (ngModelChange)="setFormat(element, { type: $event })"
            >
              @for (kind of formatTypes; track kind) {
                <nz-option
                  [nzValue]="kind"
                  [nzLabel]="'PRINTD.UI.inspector.format_' + kind | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.inspector.decimals' | translate }}</span>
            <nz-input-number
              [ngModel]="element.format?.decimals ?? 2"
              [nzMin]="0"
              [nzMax]="6"
              (ngModelChange)="setFormat(element, { decimals: $event })"
            ></nz-input-number>
          </label>
        </div>

        <h4>{{ 'PRINTD.UI.inspector.visibility' | translate }}</h4>
        @if (rules(element); as current) {
          @for (rule of current; track $index) {
            <div class="pd-rule">
              <nz-select
                nzShowSearch
                [ngModel]="rule.path"
                (ngModelChange)="editRule(element, $index, { path: $event })"
              >
                @for (path of paths(); track path) {
                  <nz-option [nzValue]="path" [nzLabel]="path"></nz-option>
                }
              </nz-select>
              <nz-select
                [ngModel]="rule.operator"
                (ngModelChange)="editRule(element, $index, { operator: $event })"
              >
                @for (operator of operators; track operator) {
                  <nz-option [nzValue]="operator" [nzLabel]="operator"></nz-option>
                }
              </nz-select>
              <input
                nz-input
                [ngModel]="rule.value"
                [attr.aria-label]="'PRINTD.UI.inspector.ruleValue' | translate"
                (ngModelChange)="editRule(element, $index, { value: $event })"
              />
              <button
                nz-button
                nzSize="small"
                type="button"
                [attr.aria-label]="'PRINTD.UI.inspector.removeRule' | translate"
                (click)="removeRule(element, $index)"
              >
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>
          }
          <button nz-button nzSize="small" type="button" (click)="addRule(element)">
            {{ 'PRINTD.UI.inspector.addRule' | translate }}
          </button>
        } @else {
          <p class="pd-hint">{{ 'PRINTD.UI.inspector.complexExpression' | translate }}</p>
        }
        <label>
          <span>{{ 'PRINTD.UI.inspector.rawExpression' | translate }}</span>
          <input
            nz-input
            [ngModel]="element.visible_if ?? ''"
            [class.pd-invalid]="!plausible(element.visible_if)"
            (ngModelChange)="setVisibility(element, $event)"
          />
        </label>
        @if (!plausible(element.visible_if)) {
          <p class="pd-error" role="alert">
            {{ 'PRINTD.UI.inspector.expressionInvalid' | translate }}
          </p>
        }

        @if (element.type === 'swiss_qr_bill') {
          <p class="pd-hint">{{ 'PRINTD.UI.inspector.lockedElement' | translate }}</p>
        } @else {
          <button nz-button nzDanger type="button" (click)="store.removeElement(element.id)">
            {{ 'PRINTD.UI.inspector.remove' | translate }}
          </button>
        }
      </section>
    } @else {
      <section class="pd-panel" data-testid="page-inspector">
        <h3>{{ 'PRINTD.UI.inspector.page' | translate }}</h3>
        <label>
          <span>{{ 'PRINTD.UI.inspector.name' | translate }}</span>
          <input
            nz-input
            [ngModel]="store.draft().name"
            (ngModelChange)="store.setMeta({ name: $event })"
          />
        </label>
        <label>
          <span>{{ 'PRINTD.UI.inspector.description' | translate }}</span>
          <textarea
            nz-input
            rows="2"
            [ngModel]="store.draft().description ?? ''"
            (ngModelChange)="store.setMeta({ description: $event })"
          ></textarea>
        </label>
        <label>
          <span>{{ 'PRINTD.UI.inspector.documentType' | translate }}</span>
          <nz-select
            [ngModel]="store.draft().document_type"
            [nzDisabled]="store.templateId() !== null"
            (ngModelChange)="store.setMeta({ document_type: $event })"
          >
            @for (type of documentTypes; track type) {
              <nz-option
                [nzValue]="type"
                [nzLabel]="'PRINTD.DOCTYPE.' + type | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <div class="pd-grid-2">
          <label>
            <span>{{ 'PRINTD.UI.inspector.pageSize' | translate }}</span>
            <nz-select
              [ngModel]="store.draft().page_size"
              (ngModelChange)="store.setMeta({ page_size: $event })"
            >
              @for (size of pageSizes; track size) {
                <nz-option
                  [nzValue]="size"
                  [nzLabel]="'PRINTD.PAGESIZE.' + size | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.inspector.orientation' | translate }}</span>
            <nz-select
              [ngModel]="store.draft().orientation"
              (ngModelChange)="store.setMeta({ orientation: $event })"
            >
              @for (orientation of orientations; track orientation) {
                <nz-option
                  [nzValue]="orientation"
                  [nzLabel]="'PRINTD.ORIENTATION.' + orientation | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
        @if (
          store.draft().page_size === 'custom_label' || store.draft().page_size === 'thermal_80mm'
        ) {
          <div class="pd-grid-2">
            @if (store.draft().page_size === 'custom_label') {
              <label>
                <span>{{ 'PRINTD.UI.inspector.width' | translate }} (mm)</span>
                <nz-input-number
                  [ngModel]="store.draft().custom_width_mm"
                  [nzMin]="20"
                  [nzMax]="500"
                  (ngModelChange)="store.setMeta({ custom_width_mm: $event })"
                ></nz-input-number>
              </label>
            }
            <label>
              <span>{{ 'PRINTD.UI.inspector.height' | translate }} (mm)</span>
              <nz-input-number
                [ngModel]="store.draft().custom_height_mm"
                [nzMin]="20"
                [nzMax]="2000"
                (ngModelChange)="store.setMeta({ custom_height_mm: $event })"
              ></nz-input-number>
            </label>
          </div>
        }

        <h4>{{ 'PRINTD.UI.inspector.zones' | translate }}</h4>
        <label class="pd-switch">
          <nz-switch
            [ngModel]="store.swissZone() !== null"
            (ngModelChange)="store.setZone('swiss_qr_bill_bottom_105mm', $event)"
          ></nz-switch>
          <span>{{ 'PRINTD.ZONE.swiss_qr_bill_bottom_105mm' | translate }}</span>
        </label>
        @if (store.swissZone(); as swiss) {
          <label class="pd-switch">
            <nz-switch
              [ngModel]="swiss.perforation_scissors_line_enabled"
              (ngModelChange)="store.setScissors($event)"
            ></nz-switch>
            <span>{{ 'PRINTD.UI.inspector.scissors' | translate }}</span>
          </label>
        }
        <label class="pd-switch">
          <nz-switch
            [ngModel]="store.italianZone() !== null"
            (ngModelChange)="store.setZone('italian_fattura_pa_courtesy_footer', $event)"
          ></nz-switch>
          <span>{{ 'PRINTD.ZONE.italian_fattura_pa_courtesy_footer' | translate }}</span>
        </label>

        <label class="pd-switch">
          <nz-switch
            [ngModel]="store.draft().is_default_for_tenant"
            (ngModelChange)="store.setMeta({ is_default_for_tenant: $event })"
          ></nz-switch>
          <span>{{ 'PRINTD.UI.inspector.isDefault' | translate }}</span>
        </label>
        <label>
          <span>{{ 'PRINTD.UI.inspector.css' | translate }}</span>
          <textarea
            nz-input
            rows="4"
            [ngModel]="store.draft().css_print_styles ?? ''"
            (ngModelChange)="store.setMeta({ css_print_styles: $event })"
          ></textarea>
        </label>
      </section>
    }
  `,
})
export class DesignerInspectorComponent {
  protected readonly store = inject(PdDesignerStore);

  protected readonly geometryFields = ['x', 'y', 'width', 'height'] as const;
  protected readonly aligns = ['left', 'center', 'right', 'justify'] as const;
  protected readonly formatTypes = FORMAT_TYPES;
  protected readonly operators = EXPRESSION_OPERATORS;
  protected readonly documentTypes = PD_DOCUMENT_TYPES;
  protected readonly pageSizes = PD_PAGE_SIZES;
  protected readonly orientations = PD_ORIENTATIONS;

  /** Every binding path of the catalog, for the field and rule selectors. */
  protected readonly paths = computed(() =>
    this.store.bindings().flatMap((category) => category.children.map((field) => field.path)),
  );

  /** Font families of the element: inside a Swiss QR bill zone only the SIX certified ones. */
  protected fonts(element: PdElement): readonly string[] {
    return allowedFonts(rectOf(element), this.store.draft().zones, this.store.page());
  }

  protected setGeometry(
    element: PdElement,
    key: 'x' | 'y' | 'width' | 'height',
    value: number | null,
  ): void {
    if (value === null) {
      return;
    }
    this.store.updateElement(element.id, { [key]: value });
  }

  protected setStyle(element: PdElement, patch: Partial<PdStyle>): void {
    this.store.updateElement(element.id, { style: { ...element.style, ...patch } });
  }

  protected setFormat(element: PdElement, patch: Partial<PdFormat>): void {
    this.store.updateElement(element.id, { format: { ...element.format, ...patch } });
  }

  /** Rules of the visual builder, or null when the expression is too complex for it (the raw input still edits it). */
  protected rules(element: PdElement): ExpressionRule[] | null {
    return parseExpression(element.visible_if ?? '')?.rules ?? null;
  }

  protected plausible(expression: string | null | undefined): boolean {
    return isPlausibleExpression(expression ?? '');
  }

  protected setVisibility(element: PdElement, expression: string): void {
    this.store.updateElement(element.id, {
      visible_if: expression.trim() === '' ? null : expression,
    });
  }

  protected addRule(element: PdElement): void {
    const rules = this.rules(element) ?? [];
    const first = this.paths()[0] ?? 'Document.Currency';
    this.applyRules(element, [
      ...rules,
      { path: first, operator: '==', value: '', valueType: 'string' },
    ]);
  }

  protected editRule(element: PdElement, index: number, patch: Partial<ExpressionRule>): void {
    const rules = (this.rules(element) ?? []).map((rule, i) => {
      if (i !== index) {
        return rule;
      }
      const merged = { ...rule, ...patch };
      return { ...merged, valueType: valueTypeOf(merged.value) };
    });
    this.applyRules(element, rules);
  }

  protected removeRule(element: PdElement, index: number): void {
    this.applyRules(
      element,
      (this.rules(element) ?? []).filter((_, i) => i !== index),
    );
  }

  private applyRules(element: PdElement, rules: ExpressionRule[]): void {
    const joiner = parseExpression(element.visible_if ?? '')?.joiner ?? 'and';
    const expression = buildExpression(rules, joiner);
    this.store.updateElement(element.id, { visible_if: expression === '' ? null : expression });
  }
}

function valueTypeOf(value: string): ExpressionRule['valueType'] {
  if (value === 'true' || value === 'false') {
    return 'boolean';
  }
  return value !== '' && !Number.isNaN(Number(value)) ? 'number' : 'string';
}
