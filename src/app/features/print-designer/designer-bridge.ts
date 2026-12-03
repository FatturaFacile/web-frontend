import { Injectable, signal } from '@angular/core';
import { PdElementType } from '@core';
import { canPlace, createElement, PageDimensions, pxToMm, Rect, snap } from './designer-geometry';

export interface HoverBox extends Rect {
  ok: boolean;
}

/**
 * Link between the palette (drag sources) and the canvas (drop target): the canvas registers how to turn a screen point into
 * millimetres of the page, the palette asks whether a drop there would be accepted (locked zones refuse it) while it drags.
 */
@Injectable()
export class PdCanvasBridge {
  /** The box the dragged item would take, shown on the canvas as green (ok) or red (refused). */
  readonly hover = signal<HoverBox | null>(null);

  private pageRect: () => DOMRect | null = () => null;
  private zoom: () => number = () => 100;
  private grid: () => number = () => 0;
  private page: () => PageDimensions = () => ({ width: 210, height: 297 });
  private locks: () => Rect[] = () => [];

  register(config: {
    pageRect: () => DOMRect | null;
    zoom: () => number;
    grid: () => number;
    page: () => PageDimensions;
    locks: () => Rect[];
  }): void {
    this.pageRect = config.pageRect;
    this.zoom = config.zoom;
    this.grid = config.grid;
    this.page = config.page;
    this.locks = config.locks;
  }

  /** Page coordinates (mm, snapped) of a client point, or null when the point is outside the page. */
  toMm(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.pageRect();
    if (rect === null) {
      return null;
    }
    const x = pxToMm(clientX - rect.left, this.zoom());
    const y = pxToMm(clientY - rect.top, this.zoom());
    const page = this.page();
    if (x < 0 || y < 0 || x > page.width || y > page.height) {
      return null;
    }
    const step = this.grid();
    return { x: snap(x, step), y: snap(y, step) };
  }

  /** Updates the hover box while an item of the palette is dragged over the canvas. */
  track(type: PdElementType, clientX: number, clientY: number): void {
    const point = this.toMm(clientX, clientY);
    if (point === null) {
      this.hover.set(null);
      return;
    }
    const element = createElement(type, point.x, point.y, this.page());
    const box: Rect = { x: element.x, y: element.y, width: element.width, height: element.height };
    this.hover.set({ ...box, ok: canPlace(box, this.locks(), this.page()).ok });
  }

  clear(): void {
    this.hover.set(null);
  }
}
