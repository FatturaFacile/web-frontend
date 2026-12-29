import { describe, expect, it } from 'vitest';
import {
  changedValues,
  clampStart,
  editedFileName,
  EditorItem,
  formDate,
  ImageItem,
  movedTo,
  PdfPage,
  PendingImage,
  placedBox,
  resized,
  ShapeItem,
  textSize,
} from './editor-model';

const page: PdfPage = { index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };
const image: PendingImage = {
  src: 'data:image/png;base64,',
  width: 400,
  height: 100,
  signature: false,
};
const mark: ShapeItem = { kind: 'check', id: 1, page: 0, x: 0, y: 0, width: 12, height: 12 };

describe('editor model', () => {
  it('keeps the corner of a new item on the page', () => {
    expect(clampStart({ x: -5, y: -5 }, page)).toEqual({ x: 0, y: 0 });
    expect(clampStart({ x: 900, y: 900 }, page)).toEqual({ x: 590, y: 790 });
  });

  it('centres marks and pictures on the click', () => {
    expect(placedBox('check', { x: 100, y: 100 }, page)).toEqual({
      x: 94,
      y: 94,
      width: 12,
      height: 12,
    });
    expect(placedBox('cover', { x: 100, y: 100 }, page)).toEqual({
      x: 100,
      y: 91,
      width: 120,
      height: 18,
    });
    expect(placedBox('image', { x: 300, y: 300 }, page, image)).toEqual({
      x: 200,
      y: 275,
      width: 200,
      height: 50,
    });
    expect(placedBox('image', { x: 300, y: 300 }, page, { ...image, signature: true }).width).toBe(
      160,
    );
  });

  it('lets an item leave the page on the left without losing it', () => {
    expect(movedTo(mark, { x: -100, y: -100 }, page)).toEqual({ x: -2, y: 0 });
    const text = { kind: 'text' } as EditorItem;
    expect(movedTo(text, { x: 1000, y: 1000 }, page)).toEqual({ x: 590, y: 790 });
  });

  it('keeps the shape of pictures and marks but not of covers', () => {
    const picture: ImageItem = { ...mark, kind: 'image', width: 100, height: 50, src: '' };
    expect(resized(picture, 200, 10)).toEqual({ width: 200, height: 100 });
    expect(resized(mark, 1)).toEqual({ width: 6, height: 6 });
    expect(resized({ ...mark, kind: 'cover' }, 50, 1)).toEqual({ width: 50, height: 4 });
    expect(resized({ ...mark, kind: 'cover' }, 50)).toEqual({ width: 50, height: 12 });
  });

  it('limits the size of texts', () => {
    expect(textSize(6, -1)).toBe(6);
    expect(textSize(48, 1)).toBe(48);
    expect(textSize(10.04, 1)).toBe(11);
  });

  it('lists only the fields that differ from the file', () => {
    expect(changedValues({ a: 'x', b: false, c: ['1'] }, { a: 'x', b: true, c: ['1'] })).toEqual({
      b: true,
    });
  });

  it('names the edited copy after the original', () => {
    expect(editedFileName('My form (1).PDF', 'filled')).toBe('My-form-1-filled.pdf');
    expect(editedFileName('Müller.pdf', 'ausgefüllt')).toBe('Müller-ausgefüllt.pdf');
    expect(editedFileName('***', '***')).toBe('document.pdf');
  });

  it('writes dates as day, month and year', () => {
    expect(formDate(new Date(2026, 0, 5))).toBe('05.01.2026');
  });
});
