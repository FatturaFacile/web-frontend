import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldWidget, PdfPage, TextItem, TextRun } from './editor-model';
import { PdfEditorStore } from './editor-store';
import { PdfEditorDocument } from './pdf-editor-document.service';
import { PdfEditorPageComponent } from './pdf-editor-page.component';

const sheet: PdfPage = { index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };

const widget = (over: Partial<FieldWidget>): FieldWidget => ({
  id: over.name ?? 'w',
  name: 'w',
  page: 0,
  box: { x: 10, y: 10, width: 100, height: 20 },
  kind: 'text',
  readOnly: false,
  multiline: false,
  multiple: false,
  password: false,
  maxLength: null,
  fontSize: null,
  options: [],
  onValue: '',
  ...over,
});

const run: TextRun = {
  id: '0:0',
  page: 0,
  x: 99,
  y: 90,
  width: 52,
  height: 14,
  baseline: 100,
  left: 100,
  size: 10,
  text: 'Total',
  family: 'sans',
  bold: false,
  italic: false,
};

describe('PdfEditorPageComponent', () => {
  let fixture: ComponentFixture<PdfEditorPageComponent>;
  let component: PdfEditorPageComponent;
  let store: PdfEditorStore;
  let renderer: { render: ReturnType<typeof vi.fn>; textRuns: ReturnType<typeof vi.fn> };

  const element = () => fixture.nativeElement as HTMLElement;
  const one = <T extends HTMLElement = HTMLElement>(id: string) =>
    element().querySelector<T>(`[data-testid="${id}"]`) as T;
  const all = (id: string) => element().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`);
  const stable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const place = async (tool: 'text' | 'check' | 'cover') => {
    store.choose(tool);
    store.place(0, { x: 100, y: 100 });
    store.tool.set('select');
    await stable();
  };
  const key = (target: Element, name: string, shiftKey = false) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true }));
  const pointer = (target: Element, type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
  };

  beforeEach(async () => {
    renderer = {
      render: vi.fn(() => Promise.resolve()),
      textRuns: vi.fn(() => Promise.resolve([run])),
    };
    TestBed.configureTestingModule({
      providers: [PdfEditorStore, { provide: PdfEditorDocument, useValue: renderer }],
    });
    store = TestBed.inject(PdfEditorStore);
    store.reset(
      [sheet],
      [
        widget({ name: 'text' }),
        widget({ name: 'long', multiline: true }),
        widget({
          name: 'one',
          kind: 'choice',
          options: [{ value: 'a', label: 'A' }],
        }),
        widget({
          name: 'many',
          kind: 'choice',
          multiple: true,
          options: [{ value: 'a', label: 'A' }],
        }),
        widget({ name: 'ok', kind: 'checkbox' }),
        widget({ name: 'pay', kind: 'radio', onValue: 'card' }),
        widget({ name: 'elsewhere', page: 1 }),
      ],
      {},
    );
    fixture = TestBed.createComponent(PdfEditorPageComponent);
    component = fixture.componentInstance;
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput('page', sheet);
    await stable();
  });

  afterEach(() => {
    element().remove();
    vi.restoreAllMocks();
  });

  it('draws the page and shows its own fields', () => {
    expect(renderer.render).toHaveBeenCalledWith(0, expect.any(HTMLCanvasElement));
    expect(all('pdf-field')).toHaveLength(6);
  });

  it('says when the page cannot be drawn', async () => {
    renderer.render.mockImplementation(() => Promise.reject(new Error('broken')));
    const other = TestBed.createComponent(PdfEditorPageComponent);
    other.componentRef.setInput('page', sheet);
    other.detectChanges();
    await other.whenStable();
    other.detectChanges();

    expect((other.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
  });

  it('writes what is typed and chosen in the fields', () => {
    const [text, long, one, many, ok, pay] = Array.from(all('pdf-field')) as [
      HTMLInputElement,
      HTMLTextAreaElement,
      HTMLSelectElement,
      HTMLSelectElement,
      HTMLInputElement,
      HTMLInputElement,
    ];
    text.value = 'Ada';
    text.dispatchEvent(new Event('input'));
    long.value = 'a\nb';
    long.dispatchEvent(new Event('input'));
    one.value = 'a';
    one.dispatchEvent(new Event('change'));
    many.options[0].selected = true;
    many.dispatchEvent(new Event('change'));
    ok.checked = true;
    ok.dispatchEvent(new Event('change'));
    pay.click();

    expect(store.values()).toEqual({
      text: 'Ada',
      long: 'a\nb',
      one: 'a',
      many: ['a'],
      ok: true,
      pay: 'card',
    });

    fixture.detectChanges();
    pay.click();
    expect(store.values()['pay']).toBe('');
  });

  it('places the active item where the page is clicked', () => {
    store.choose('check');
    fixture.detectChanges();
    vi.spyOn(element().querySelector('.sheet') as Element, 'getBoundingClientRect').mockReturnValue(
      {
        left: 0,
        top: 0,
        width: 300,
        height: 400,
      } as DOMRect,
    );

    one('pdf-surface').dispatchEvent(
      new MouseEvent('click', { clientX: 150, clientY: 200, detail: 1 }),
    );
    // From the keyboard there is no position: the item goes to the middle.
    one('pdf-surface').click();

    expect(store.items()).toMatchObject([
      { x: 294, y: 394 },
      { x: 294, y: 394 },
    ]);
  });

  it('types in a new text at once', async () => {
    await place('text');
    const box = element().querySelector('.item textarea') as HTMLTextAreaElement;

    box.value = 'Hello';
    box.dispatchEvent(new Event('input'));

    expect((store.items()[0] as TextItem).text).toBe('Hello');
  });

  it('removes a text left empty', async () => {
    await place('text');

    (element().querySelector('.item textarea') as HTMLTextAreaElement).dispatchEvent(
      new FocusEvent('blur'),
    );

    expect(store.items()).toEqual([]);
  });

  it('changes the size of a text and deletes it from the toolbar', async () => {
    await place('text');
    store.setText(store.items()[0].id, 'x');
    await stable();

    one('pdf-larger').click();
    expect(store.items()[0]).toMatchObject({ size: 12 });
    one('pdf-smaller').click();
    expect(store.items()[0]).toMatchObject({ size: 11 });
    one('pdf-delete').click();
    expect(store.items()).toEqual([]);
  });

  it('moves and resizes with the arrows', async () => {
    await place('cover');
    const move = one('pdf-move');
    const resize = one('pdf-resize');

    key(move, 'ArrowRight');
    key(move, 'ArrowDown', true);
    key(move, 'a');
    key(resize, 'ArrowRight', true);
    key(resize, 'Enter');

    expect(store.items()[0]).toMatchObject({ x: 101, y: 101, width: 130, height: 18 });
  });

  it('moves and resizes by dragging', async () => {
    await place('cover');
    Object.defineProperty(element().querySelector('.sheet'), 'clientWidth', { value: 300 });
    const body = element().querySelector('.item .body') as HTMLElement;

    pointer(body, 'pointermove', 5, 5);
    pointer(body, 'pointerdown', 10, 10);
    pointer(body, 'pointermove', 20, 15);
    pointer(body, 'pointerup', 20, 15);
    expect(store.items()[0]).toMatchObject({ x: 120, y: 101 });

    fixture.detectChanges();
    const resize = one('pdf-resize');
    pointer(resize, 'pointerdown', 0, 0);
    pointer(resize, 'pointermove', 5, 5);
    pointer(resize, 'pointercancel', 5, 5);
    expect(store.items()[0]).toMatchObject({ width: 130, height: 28 });
  });

  it('offers the lines of text and covers the one that is chosen', async () => {
    store.choose('edit-text');
    await stable();
    expect(all('pdf-run')).toHaveLength(1);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const canvas = element().querySelector('canvas') as HTMLCanvasElement;
    canvas.width = 900;
    canvas.height = 1200;

    one('pdf-run').click();
    await stable();

    expect(store.items()[0]).toMatchObject({
      run: '0:0',
      color: '#000000',
      cover: { color: '#ffffff' },
    });
    expect(all('pdf-run')).toHaveLength(0);
    expect(all('pdf-run-cover')).toHaveLength(1);
    // The new text can be typed in without leaving the mode.
    expect(document.activeElement).toBe(element().querySelector('.item textarea'));
    expect(store.tool()).toBe('edit-text');
  });

  it('samples the colours of the line from the drawn page', async () => {
    store.choose('edit-text');
    await stable();
    const getImageData = vi.fn((x: number, y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(200),
    }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ getImageData } as never);
    const canvas = element().querySelector('canvas') as HTMLCanvasElement;
    canvas.width = 600;
    canvas.height = 800;

    one('pdf-run').click();

    expect(getImageData).toHaveBeenCalledWith(97, 88, 56, 18);
    expect(store.items()[0]).toMatchObject({ cover: { color: '#c8c8c8' } });
  });

  it('shows no lines when they cannot be read', async () => {
    renderer.textRuns.mockImplementation(() => Promise.reject(new Error('broken')));
    store.choose('edit-text');
    await stable();

    expect(all('pdf-run')).toHaveLength(0);
    expect(component).toBeDefined();
  });

  it('waits for a later page to come near the screen', async () => {
    let seen: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof seen) {
          seen = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    renderer.render.mockClear();
    const later = TestBed.createComponent(PdfEditorPageComponent);
    later.componentRef.setInput('page', { ...sheet, index: 5 });
    later.detectChanges();
    await later.whenStable();

    seen([{ isIntersecting: false }]);
    expect(renderer.render).not.toHaveBeenCalled();
    seen([{ isIntersecting: true }]);
    expect(renderer.render).toHaveBeenCalledWith(5, expect.any(HTMLCanvasElement));

    later.destroy();
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
