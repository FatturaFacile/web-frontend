import { beforeEach, describe, expect, it } from 'vitest';
import type { PdfPage, TextItem, TextRun } from './editor-model';
import { PdfEditorStore } from './editor-store';

const page: PdfPage = { index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };
const run: TextRun = {
  id: '0:0',
  page: 0,
  x: 99,
  y: 90,
  width: 52,
  height: 14,
  baseline: 100,
  left: 100,
  size: 10.04,
  text: 'Total',
  family: 'serif',
  bold: true,
  italic: false,
};

describe('PdfEditorStore', () => {
  let store: PdfEditorStore;
  const only = () => store.items()[0];

  beforeEach(() => {
    store = new PdfEditorStore();
    store.reset([page], [], { name: '' });
  });

  it('places a text under the click and returns to the selection', () => {
    store.choose('text');
    store.place(0, { x: 100, y: 100 });

    expect(only()).toMatchObject({ kind: 'text', x: 98, y: 100 - 11 * 0.97, text: '' });
    expect(store.tool()).toBe('select');
    expect(store.selectedId()).toBe(only().id);
  });

  it('writes the prepared text with the date and data tools', () => {
    store.prefill.set('05.01.2026');
    store.choose('date');
    store.place(0, { x: 10, y: 10 });

    expect((only() as TextItem).text).toBe('05.01.2026');
  });

  it('keeps the mark tools active and leaves the others', () => {
    store.choose('check');
    store.place(0, { x: 10, y: 10 });
    store.place(0, { x: 50, y: 50 });
    expect(store.items()).toHaveLength(2);
    expect(store.tool()).toBe('check');

    store.choose('cover');
    store.place(0, { x: 50, y: 50 });
    expect(store.tool()).toBe('select');
  });

  it('places a picture only once one is chosen', () => {
    store.choose('image');
    store.place(0, { x: 10, y: 10 });
    expect(store.items()).toEqual([]);

    store.image.set({ src: 'data:image/png;base64,AA', width: 10, height: 10, signature: true });
    store.place(0, { x: 100, y: 100 });
    expect(only()).toMatchObject({ kind: 'image', width: 160, height: 160 });
  });

  it('only deselects with the selection tool or an unknown page', () => {
    store.selectedId.set(5);
    store.place(0, { x: 1, y: 1 });
    expect(store.selectedId()).toBeNull();

    store.choose('text');
    store.place(3, { x: 1, y: 1 });
    expect(store.items()).toEqual([]);
  });

  it('goes back to the selection when the active tool is chosen again', () => {
    store.choose('text');
    store.choose('text');

    expect(store.tool()).toBe('select');
  });

  it('covers the text that is rewritten', () => {
    store.rewrite(run, '#ffffff', '#111111');

    expect(only()).toMatchObject({
      kind: 'text',
      x: 98,
      size: 10,
      text: 'Total',
      color: '#111111',
      family: 'serif',
      bold: true,
      run: '0:0',
      cover: { x: 99, y: 90, width: 52, height: 14, color: '#ffffff' },
    });
  });

  it('drops an empty text unless it hides original text', () => {
    store.choose('text');
    store.place(0, { x: 10, y: 10 });
    store.leaveText(only().id);
    expect(store.items()).toEqual([]);

    store.rewrite(run, '#ffffff', '#000000');
    store.setText(only().id, '');
    store.leaveText(only().id);
    expect(store.items()).toHaveLength(1);
  });

  it('moves, resizes, grows and removes items', () => {
    store.choose('cover');
    store.place(0, { x: 100, y: 100 });
    const id = only().id;

    store.move(id, { x: 20, y: 30 });
    store.resize(id, 40, 10);
    store.grow(id, 1);
    expect(only()).toMatchObject({ x: 20, y: 30, width: 40, height: 10 });

    store.remove(id);
    expect(store.items()).toEqual([]);
    expect(store.selectedId()).toBeNull();
  });

  it('grows texts but does not resize them', () => {
    store.choose('text');
    store.place(0, { x: 10, y: 10 });
    const id = only().id;

    store.grow(id, 2);
    store.resize(id, 100, 100);

    expect(only()).toMatchObject({ size: 13 });
    expect(only()).not.toHaveProperty('width');
    expect(store.textItem(id)?.id).toBe(id);
    expect(store.textItem(999)).toBeNull();
  });

  it('knows whether there is work that was not downloaded', () => {
    expect(store.dirty()).toBe(false);

    store.setValue('name', 'Ada');
    expect(store.changed()).toEqual({ name: 'Ada' });
    expect(store.dirty()).toBe(true);

    store.markSaved(store.snapshot());
    expect(store.dirty()).toBe(false);

    store.setValue('name', '');
    expect(store.dirty()).toBe(false);
  });

  it('counts the fields by name', () => {
    store.reset([page], [{ name: 'a' }, { name: 'a' }, { name: 'b' }] as never, {});

    expect(store.fieldCount()).toBe(2);
  });
});
