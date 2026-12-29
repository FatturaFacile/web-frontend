import { computed, Service, signal } from '@angular/core';
import {
  BASELINE,
  changedValues,
  clampStart,
  DEFAULT_TEXT_SIZE,
  EditorItem,
  EditorTool,
  FieldValue,
  FieldValues,
  FieldWidget,
  movedTo,
  PdfPage,
  PendingImage,
  placedBox,
  Point,
  resized,
  TEXT_INSET,
  TextItem,
  TextRun,
  textSize,
} from './editor-model';

/**
 * Everything that is being edited. It lives in memory only and is shared by the editor and its pages: provide it on
 * the editor component.
 */
@Service()
export class PdfEditorStore {
  private nextId = 1;
  private readonly initial = signal<FieldValues>({});
  private readonly revision = signal(0);
  private readonly savedRevision = signal(0);

  readonly pages = signal<readonly PdfPage[]>([]);
  readonly widgets = signal<readonly FieldWidget[]>([]);
  readonly values = signal<FieldValues>({});
  readonly items = signal<readonly EditorItem[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly tool = signal<EditorTool>('select');
  readonly image = signal<PendingImage | null>(null);
  /** The text placed by the date and personal data tools. */
  readonly prefill = signal('');

  readonly fieldCount = computed(() => new Set(this.widgets().map((widget) => widget.name)).size);
  readonly changed = computed(() => changedValues(this.initial(), this.values()));
  /** True when there is something that has not been downloaded yet. */
  readonly dirty = computed(
    () =>
      this.revision() !== this.savedRevision() &&
      (this.items().length > 0 || Object.keys(this.changed()).length > 0),
  );

  /** Starts over with a document, or with none. */
  reset(
    pages: readonly PdfPage[] = [],
    widgets: readonly FieldWidget[] = [],
    values: FieldValues = {},
  ): void {
    this.pages.set(pages);
    this.widgets.set(widgets);
    this.initial.set(values);
    this.values.set(values);
    this.items.set([]);
    this.selectedId.set(null);
    this.tool.set('select');
    this.image.set(null);
    this.prefill.set('');
    this.savedRevision.set(this.revision());
  }

  /** Choosing the active tool again goes back to the selection. */
  choose(tool: EditorTool): void {
    this.tool.set(this.tool() === tool ? 'select' : tool);
    this.selectedId.set(null);
  }

  /** Puts the item of the active tool where the page was clicked. */
  place(pageIndex: number, point: Point): void {
    const page = this.pages()[pageIndex];
    const tool = this.tool();
    if (page === undefined || tool === 'edit-text' || tool === 'select') {
      this.selectedId.set(null);
      return;
    }
    const id = this.nextId++;
    if (tool === 'text' || tool === 'date' || tool === 'data') {
      const size = DEFAULT_TEXT_SIZE;
      const corner = clampStart({ x: point.x - TEXT_INSET, y: point.y - size * BASELINE }, page);
      this.add({
        kind: 'text',
        id,
        page: pageIndex,
        ...corner,
        size,
        color: '#000000',
        family: 'sans',
        bold: false,
        italic: false,
        text: tool === 'text' ? '' : this.prefill(),
        cover: null,
        run: null,
      });
      this.tool.set('select');
      return;
    }
    if (tool === 'check' || tool === 'cross') {
      // Ticking a form takes many marks in a row, so the tool stays.
      this.add({ kind: tool, id, page: pageIndex, ...placedBox(tool, point, page) });
      return;
    }
    if (tool === 'cover') {
      this.add({ kind: 'cover', id, page: pageIndex, ...placedBox('cover', point, page) });
      this.tool.set('select');
      return;
    }
    const image = this.image();
    if (image !== null) {
      this.add({
        kind: 'image',
        id,
        page: pageIndex,
        src: image.src,
        ...placedBox('image', point, page, image),
      });
      this.tool.set('select');
    }
  }

  /** Covers a piece of the original page and puts an editable copy of its text on top. */
  rewrite(run: TextRun, background: string, color: string): void {
    this.add({
      kind: 'text',
      id: this.nextId++,
      page: run.page,
      x: run.left - TEXT_INSET,
      y: run.baseline - run.size * BASELINE,
      size: Math.round(run.size * 10) / 10,
      color,
      family: run.family,
      bold: run.bold,
      italic: run.italic,
      text: run.text,
      cover: { x: run.x, y: run.y, width: run.width, height: run.height, color: background },
      run: run.id,
    });
  }

  setText(id: number, text: string): void {
    this.change(id, (item) => (item.kind === 'text' ? { ...item, text } : item));
  }

  /** A text left empty disappears, unless it hides original text: then it stays to keep it hidden. */
  leaveText(id: number): void {
    const item = this.items().find((candidate) => candidate.id === id);
    if (item?.kind === 'text' && item.cover === null && item.text.trim() === '') {
      this.remove(id);
    }
  }

  move(id: number, point: Point): void {
    this.change(id, (item) => ({ ...item, ...movedTo(item, point, this.pages()[item.page]) }));
  }

  resize(id: number, width: number, height: number): void {
    this.change(id, (item) =>
      item.kind === 'text' ? item : { ...item, ...resized(item, width, height) },
    );
  }

  grow(id: number, delta: number): void {
    this.change(id, (item) =>
      item.kind === 'text' ? { ...item, size: textSize(item.size, delta) } : item,
    );
  }

  remove(id: number): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
    if (this.selectedId() === id) {
      this.selectedId.set(null);
    }
    this.touch();
  }

  setValue(name: string, value: FieldValue): void {
    this.values.update((values) => ({ ...values, [name]: value }));
    this.touch();
  }

  /** The number of the current state, to mark exactly what was downloaded. */
  snapshot(): number {
    return this.revision();
  }

  markSaved(revision: number): void {
    this.savedRevision.set(revision);
  }

  textItem(id: number): TextItem | null {
    const item = this.items().find((candidate) => candidate.id === id);
    return item?.kind === 'text' ? item : null;
  }

  private add(item: EditorItem): void {
    this.items.update((items) => [...items, item]);
    this.selectedId.set(item.id);
    this.touch();
  }

  private change(id: number, next: (item: EditorItem) => EditorItem): void {
    this.items.update((items) => items.map((item) => (item.id === id ? next(item) : item)));
    this.touch();
  }

  private touch(): void {
    this.revision.update((revision) => revision + 1);
  }
}
