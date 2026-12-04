import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';

export interface PadPoint {
  x: number;
  y: number;
}

/** Position of a pointer event on a canvas, scaled from the CSS size of the element to its bitmap size. */
export function canvasPoint(
  event: { clientX: number; clientY: number },
  rect: { left: number; top: number; width: number; height: number },
  canvas: { width: number; height: number },
): PadPoint {
  const width = rect.width || canvas.width;
  const height = rect.height || canvas.height;
  return {
    x: ((event.clientX - rect.left) / width) * canvas.width,
    y: ((event.clientY - rect.top) / height) * canvas.height,
  };
}

/**
 * Touch signature pad of the kiosk: pointer events draw on an HTML5 canvas, `signed` emits the drawing as a PNG data URI (and `null` when it
 * is cleared). The labels are inputs because the kiosk reads its texts from the public dictionary, not from the application one.
 */
@Component({
  selector: 'app-dock-signature-pad',
  imports: [NzButtonModule],
  styles: `
    :host {
      display: block;
    }
    canvas {
      width: 100%;
      height: auto;
      aspect-ratio: 8 / 3;
      background: #fff;
      border: 2px dashed #8c8c8c;
      border-radius: 8px;
      touch-action: none;
      cursor: crosshair;
    }
    .bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-top: 8px;
    }
    .hint {
      color: var(--ff-color-text-secondary, #595959);
    }
    button {
      min-height: 44px;
    }
  `,
  template: `
    <canvas
      #canvas
      width="640"
      height="240"
      role="img"
      data-test="signature-canvas"
      [attr.aria-label]="label()"
      (pointerdown)="start($event)"
      (pointermove)="move($event)"
      (pointerup)="end()"
      (pointerleave)="end()"
      (pointercancel)="end()"
    ></canvas>
    <div class="bar">
      <span class="hint">{{ hint() }}</span>
      <button
        nz-button
        type="button"
        data-test="signature-clear"
        [disabled]="!hasInk()"
        (click)="clear()"
      >
        {{ clearLabel() }}
      </button>
    </div>
  `,
})
export class DockSignaturePadComponent {
  readonly label = input('');
  readonly hint = input('');
  readonly clearLabel = input('');

  /** PNG data URI of the signature, `null` once cleared. */
  readonly signed = output<string | null>();

  protected readonly hasInk = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private drawing = false;

  protected start(event: PointerEvent): void {
    const element = this.canvas().nativeElement;
    const context = element.getContext('2d');
    if (!context) {
      return;
    }
    this.drawing = true;
    const point = canvasPoint(event, element.getBoundingClientRect(), element);
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    // Ink on a paper surface that stays white in both themes, so the stroke colour is a literal.
    context.strokeStyle = '#111';
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.01, point.y + 0.01);
    context.stroke();
    element.setPointerCapture?.(event.pointerId);
  }

  protected move(event: PointerEvent): void {
    if (!this.drawing) {
      return;
    }
    const element = this.canvas().nativeElement;
    const context = element.getContext('2d');
    if (!context) {
      return;
    }
    const point = canvasPoint(event, element.getBoundingClientRect(), element);
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  protected end(): void {
    if (!this.drawing) {
      return;
    }
    this.drawing = false;
    this.hasInk.set(true);
    this.signed.emit(this.canvas().nativeElement.toDataURL('image/png'));
  }

  /** Wipes the canvas and tells the parent that there is no signature any more. */
  clear(): void {
    const element = this.canvas().nativeElement;
    element.getContext('2d')?.clearRect(0, 0, element.width, element.height);
    this.drawing = false;
    this.hasInk.set(false);
    this.signed.emit(null);
  }
}
