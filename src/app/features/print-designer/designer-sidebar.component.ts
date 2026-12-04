import { CdkDragMove, DragDropModule } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTreeModule, NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import { PdElementType } from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@shared';
import { PdCanvasBridge } from './designer-bridge';
import { PdDragPayload } from './designer-canvas.component';
import { PdDesignerStore } from './pd.stores';

export const PD_PALETTE: readonly { type: PdElementType; icon: string }[] = [
  { type: 'text', icon: 'fa-solid fa-font' },
  { type: 'rich_text', icon: 'fa-solid fa-align-left' },
  { type: 'field', icon: 'fa-solid fa-code' },
  { type: 'table', icon: 'fa-solid fa-table' },
  { type: 'image', icon: 'fa-solid fa-image' },
  { type: 'barcode', icon: 'fa-solid fa-barcode' },
  { type: 'qr_code', icon: 'fa-solid fa-qrcode' },
  { type: 'container', icon: 'fa-solid fa-eye' },
  { type: 'divider', icon: 'fa-solid fa-minus' },
  { type: 'page_number', icon: 'fa-solid fa-hashtag' },
  { type: 'signature_box', icon: 'fa-solid fa-signature' },
  { type: 'legal_footer', icon: 'fa-solid fa-scale-balanced' },
];

/** The searchable tree of binding fields and the palette of structural blocks; both are drag sources of the canvas. */
@Component({
  selector: 'app-pd-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DragDropModule, FormsModule, NzInputModule, NzTreeModule, TranslatePipe],
  styleUrl: './print-designer.scss',
  template: `
    <section class="pd-panel">
      <h3>{{ 'PRINTD.UI.sidebar.palette' | translate }}</h3>
      <div
        class="pd-palette"
        id="pd-palette"
        cdkDropList
        cdkDropListSortingDisabled
        [cdkDropListConnectedTo]="['pd-canvas']"
      >
        @for (item of palette; track item.type) {
          <div
            class="pd-palette-item"
            cdkDrag
            [cdkDragData]="payload(item.type)"
            (cdkDragMoved)="onMoved($event, item.type)"
            (cdkDragEnded)="bridge.clear()"
          >
            <i [class]="item.icon" aria-hidden="true"></i>
            <span>{{ 'PRINTD.ELEMENT.' + item.type | translate }}</span>
          </div>
        }
      </div>
    </section>

    <section class="pd-panel">
      <h3>{{ 'PRINTD.UI.sidebar.fields' | translate }}</h3>
      <input
        nz-input
        type="search"
        [ngModel]="search()"
        (ngModelChange)="search.set($event)"
        [placeholder]="'PRINTD.UI.sidebar.searchFields' | translate"
        [attr.aria-label]="'PRINTD.UI.sidebar.searchFields' | translate"
      />
      <div
        class="pd-fields"
        id="pd-fields"
        cdkDropList
        cdkDropListSortingDisabled
        [cdkDropListConnectedTo]="['pd-canvas']"
      >
        <nz-tree
          [nzData]="nodes()"
          [nzSearchValue]="search()"
          [nzTreeTemplate]="nodeTemplate"
          nzBlockNode
        ></nz-tree>
        <ng-template #nodeTemplate let-node>
          @if (node.isLeaf) {
            <span
              class="pd-field-node"
              cdkDrag
              [cdkDragData]="fieldPayload(node.origin.path)"
              (cdkDragMoved)="onMoved($event, 'field')"
              (cdkDragEnded)="bridge.clear()"
              >{{ node.title }}</span
            >
          } @else {
            <span class="pd-category-node">{{ node.title }}</span>
          }
        </ng-template>
      </div>
    </section>
  `,
})
export class DesignerSidebarComponent {
  protected readonly store = inject(PdDesignerStore);
  protected readonly bridge = inject(PdCanvasBridge);
  private readonly i18n = inject(I18nService);

  protected readonly palette = PD_PALETTE;
  protected readonly search = signal('');

  /** The tree: categories with their fields, labelled with the dictionary text of the translation keys. */
  readonly nodes = computed<NzTreeNodeOptions[]>(() =>
    this.store.bindings().map((category) => ({
      key: `cat-${category.key}`,
      title: this.i18n.translate(category.translation_key),
      expanded: true,
      selectable: false,
      children: category.children.map((field) => ({
        key: field.id,
        title: this.i18n.translate(field.translation_key),
        isLeaf: true,
        path: field.path,
      })),
    })),
  );

  protected payload(type: PdElementType): PdDragPayload {
    return { type };
  }

  protected fieldPayload(path: string): PdDragPayload {
    return { type: 'field', binding: path };
  }

  protected onMoved(event: CdkDragMove, type: PdElementType): void {
    this.bridge.track(type, event.pointerPosition.x, event.pointerPosition.y);
  }
}
