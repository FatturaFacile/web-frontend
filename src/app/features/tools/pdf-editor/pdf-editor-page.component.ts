import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { CSS_FONTS } from './editor-images';
import {
  Box,
  EditorItem,
  FieldWidget,
  LINE_HEIGHT,
  PdfPage,
  TEXT_INSET,
  TextItem,
  TextRun,
} from './editor-model';
import { PdfEditorStore } from './editor-store';
import { PdfEditorDocument } from './pdf-editor-document.service';
import { sampleColors } from './text-runs';

/** The pages drawn as soon as they are shown; the others wait until they come near the screen. */
const EAGER_PAGES = 2;
const NEAR = '600px';
/** The ring around a piece of text that tells its background. */
const RING = 2;

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const ITEM_KEYS: Record<EditorItem['kind'], string> = {
  text: 'TOOLS.PDF_EDITOR.ITEM_TEXT',
  check: 'TOOLS.PDF_EDITOR.ITEM_CHECK',
  cross: 'TOOLS.PDF_EDITOR.ITEM_CROSS',
  cover: 'TOOLS.PDF_EDITOR.ITEM_COVER',
  image: 'TOOLS.PDF_EDITOR.ITEM_IMAGE',
};

interface Drag {
  id: number;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  box: Box;
}

/** One page of the open document with everything that is being added to it. */
@Component({
  selector: 'app-pdf-editor-page',
  imports: [TranslatePipe],
  templateUrl: './pdf-editor-page.component.html',
  styleUrl: './pdf-editor-page.component.scss',
})
export class PdfEditorPageComponent {
  private readonly renderer = inject(PdfEditorDocument);
  protected readonly store = inject(PdfEditorStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly page = input.required<PdfPage>();

  private readonly sheet = viewChild.required<ElementRef<HTMLElement>>('sheet');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly textBoxes = viewChildren<ElementRef<HTMLTextAreaElement>>('textBox');

  protected readonly itemKeys = ITEM_KEYS;
  protected readonly fonts = CSS_FONTS;
  protected readonly inset = TEXT_INSET;
  protected readonly lineHeight = LINE_HEIGHT;
  protected readonly failed = signal(false);
  private readonly rendered = signal(false);
  private readonly found = signal<readonly TextRun[]>([]);
  private drag: Drag | null = null;
  /** The text item that was last given the focus. */
  private focused: number | null = null;

  protected readonly widgets = computed(() =>
    this.store.widgets().filter((widget) => widget.page === this.page().index),
  );
  protected readonly items = computed(() =>
    this.store.items().filter((item) => item.page === this.page().index),
  );
  /** The covers lie under every item, as they do in the downloaded file. */
  protected readonly covers = computed(() =>
    this.items().flatMap((item) =>
      item.kind === 'text' && item.cover !== null ? [{ id: item.id, ...item.cover }] : [],
    ),
  );
  /** The pieces of text that can still be rewritten. */
  protected readonly runs = computed(() => {
    if (this.store.tool() !== 'edit-text') {
      return [];
    }
    const taken = new Set(this.items().map((item) => (item.kind === 'text' ? item.run : null)));
    return this.found().filter((run) => !taken.has(run.id));
  });
  /** While something is being placed, clicks go through the fields and items to the page. */
  protected readonly passive = computed(() => {
    const tool = this.store.tool();
    return tool !== 'select' && tool !== 'edit-text';
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => this.drawWhenNear(destroyRef));

    effect(() => {
      if (this.store.tool() === 'edit-text' && this.rendered()) {
        untracked(() => void this.findRuns());
      }
    });

    // A text that was just added, or that just replaced a line, is ready to be typed in.
    effect(() => {
      const selected = this.store.selectedId();
      const box = this.textBoxes().find(
        (candidate) => candidate.nativeElement.dataset['item'] === String(selected),
      );
      if (selected !== this.focused && box !== undefined) {
        box.nativeElement.focus();
      }
      if (selected === null || box !== undefined) {
        this.focused = selected;
      }
    });
  }

  protected percent(value: number, whole: number): string {
    return `${(value / whole) * 100}%`;
  }

  /** A size in page units, relative to the width the page is shown at. */
  protected scaled(size: number): string {
    return `${(size / this.page().width) * 100}cqw`;
  }

  protected rows(item: TextItem): number {
    return item.text.split('\n').length;
  }

  protected columns(item: TextItem): number {
    return Math.max(4, ...item.text.split('\n').map((line) => line.length + 1));
  }

  protected text(name: string): string {
    const value = this.store.values()[name];
    return typeof value === 'string' ? value : '';
  }

  protected chosen(name: string, option: string): boolean {
    const value = this.store.values()[name];
    return Array.isArray(value) ? value.includes(option) : value === option;
  }

  protected ticked(name: string): boolean {
    return this.store.values()[name] === true;
  }

  protected type(name: string, event: Event): void {
    this.store.setValue(name, (event.target as HTMLInputElement).value);
  }

  protected select(widget: FieldWidget, event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.store.setValue(
      widget.name,
      widget.multiple ? Array.from(select.selectedOptions, (option) => option.value) : select.value,
    );
  }

  protected tick(name: string, event: Event): void {
    this.store.setValue(name, (event.target as HTMLInputElement).checked);
  }

  /** Clicking the chosen radio button clears the group. */
  protected pick(widget: FieldWidget): void {
    const chosen = this.store.values()[widget.name] === widget.onValue;
    this.store.setValue(widget.name, chosen ? '' : widget.onValue);
  }

  /** A click on the page places the active item; from the keyboard it goes to the middle. */
  protected clickPage(event: MouseEvent): void {
    const bounds = this.sheet().nativeElement.getBoundingClientRect();
    const { width, height, index } = this.page();
    const point =
      event.detail === 0 || bounds.width === 0
        ? { x: width / 2, y: height / 2 }
        : {
            x: ((event.clientX - bounds.left) / bounds.width) * width,
            y: ((event.clientY - bounds.top) / bounds.height) * height,
          };
    this.store.place(index, point);
  }

  protected rewrite(run: TextRun): void {
    const canvas = this.canvas().nativeElement;
    const scale = canvas.width / this.page().width;
    const box = {
      x: run.x * scale,
      y: run.y * scale,
      width: run.width * scale,
      height: run.height * scale,
    };
    const left = Math.max(0, Math.floor(box.x) - RING);
    const top = Math.max(0, Math.floor(box.y) - RING);
    const width = Math.min(canvas.width, Math.ceil(box.x + box.width) + RING) - left;
    const height = Math.min(canvas.height, Math.ceil(box.y + box.height) + RING) - top;
    const context = canvas.getContext('2d');
    const colors =
      context === null || width <= 0 || height <= 0
        ? { background: '#ffffff', color: '#000000' }
        : sampleColors(context.getImageData(left, top, width, height), {
            ...box,
            x: box.x - left,
            y: box.y - top,
          });
    this.store.rewrite(run, colors.background, colors.color);
  }

  protected startDrag(event: PointerEvent, item: EditorItem, mode: 'move' | 'resize'): void {
    event.preventDefault();
    event.stopPropagation();
    this.store.selectedId.set(item.id);
    this.drag = {
      id: item.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      box: {
        x: item.x,
        y: item.y,
        width: item.kind === 'text' ? 0 : item.width,
        height: item.kind === 'text' ? 0 : item.height,
      },
    };
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
  }

  protected dragTo(event: PointerEvent): void {
    const drag = this.drag;
    const shown = this.sheet().nativeElement.clientWidth;
    if (drag === null || shown === 0) {
      return;
    }
    const scale = this.page().width / shown;
    const dx = (event.clientX - drag.startX) * scale;
    const dy = (event.clientY - drag.startY) * scale;
    if (drag.mode === 'move') {
      this.store.move(drag.id, { x: drag.box.x + dx, y: drag.box.y + dy });
    } else {
      this.store.resize(drag.id, drag.box.width + dx, drag.box.height + dy);
    }
  }

  protected endDrag(): void {
    this.drag = null;
  }

  /** The arrows move an item by one unit, or by ten with Shift. */
  protected nudge(event: KeyboardEvent, item: EditorItem): void {
    const direction = ARROWS[event.key];
    if (direction === undefined) {
      return;
    }
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const { x, y } = this.current(item);
    this.store.move(item.id, {
      x: x + direction[0] * step,
      y: y + direction[1] * step,
    });
  }

  /** The same for the size of a picture, mark or cover. */
  protected stretch(event: KeyboardEvent, item: EditorItem): void {
    const direction = ARROWS[event.key];
    if (direction === undefined || item.kind === 'text') {
      return;
    }
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const { width, height } = this.current(item) as typeof item;
    this.store.resize(item.id, width + direction[0] * step, height + direction[1] * step);
  }

  /** The item as it is now: a key can repeat before the view has caught up with the previous one. */
  private current(item: EditorItem): EditorItem {
    return this.store.items().find((candidate) => candidate.id === item.id) ?? item;
  }

  private drawWhenNear(destroyRef: DestroyRef): void {
    if (this.page().index < EAGER_PAGES || typeof IntersectionObserver === 'undefined') {
      void this.draw();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          void this.draw();
        }
      },
      { rootMargin: NEAR },
    );
    observer.observe(this.host.nativeElement);
    destroyRef.onDestroy(() => observer.disconnect());
  }

  private async draw(): Promise<void> {
    try {
      await this.renderer.render(this.page().index, this.canvas().nativeElement);
      this.rendered.set(true);
    } catch {
      this.failed.set(true);
    }
  }

  private async findRuns(): Promise<void> {
    try {
      this.found.set(await this.renderer.textRuns(this.page().index));
    } catch {
      this.found.set([]);
    }
  }
}
