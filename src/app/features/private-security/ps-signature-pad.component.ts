import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';

/** A point of a stroke, in canvas pixels. */
export interface PsPoint {
  x: number;
  y: number;
}

/**
 * Customer signature pad on an HTML5 canvas (mouse, touch and pen through pointer events). The signature leaves the component as a PNG data URL when
 * the signer confirms; clearing starts again. A blank pad cannot be confirmed.
 */
@Component({
  selector: 'app-ps-signature-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, TranslatePipe],
  styleUrl: './private-security.scss',
  template: `
    <div class="signature-pad">
      <canvas
        #canvas
        data-test="signature-canvas"
        width="600"
        height="160"
        [attr.aria-label]="'PRIVATE_SECURITY.UI.signature.canvas' | translate"
        (pointerdown)="start($event)"
        (pointermove)="move($event)"
        (pointerup)="end()"
        (pointerleave)="end()"
        (pointercancel)="end()"
      ></canvas>
    </div>
    <div class="signature-actions">
      <button
        nz-button
        type="button"
        data-test="signature-clear"
        [disabled]="disabled() || !hasInk()"
        (click)="clear()"
      >
        {{ 'PRIVATE_SECURITY.UI.signature.clear' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="signature-confirm"
        [disabled]="disabled() || !hasInk()"
        (click)="confirm()"
      >
        {{ 'PRIVATE_SECURITY.UI.signature.confirm' | translate }}
      </button>
    </div>
  `,
})
export class PsSignaturePadComponent {
  readonly disabled = input(false);
  /** The signature as a PNG data URL. */
  readonly signed = output<string>();
  readonly cleared = output<void>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private drawing = false;
  private last: PsPoint | null = null;

  /** Number of strokes drawn since the last clear: a blank pad cannot be confirmed. */
  protected readonly strokes = signal(0);
  protected readonly hasInk = () => this.strokes() > 0;

  protected start(event: PointerEvent): void {
    if (this.disabled()) {
      return;
    }
    this.drawing = true;
    this.last = this.pointOf(event);
    this.strokes.update((count) => count + 1);
    this.line(this.last, this.last);
  }

  protected move(event: PointerEvent): void {
    if (!this.drawing || this.last === null) {
      return;
    }
    const point = this.pointOf(event);
    this.line(this.last, point);
    this.last = point;
  }

  protected end(): void {
    this.drawing = false;
    this.last = null;
  }

  clear(): void {
    const element = this.canvas().nativeElement;
    element.getContext?.('2d')?.clearRect(0, 0, element.width, element.height);
    this.strokes.set(0);
    this.cleared.emit();
  }

  protected confirm(): void {
    if (this.strokes() === 0) {
      return;
    }
    this.signed.emit(this.canvas().nativeElement.toDataURL('image/png'));
  }

  /** Position of a pointer event in canvas pixels (the canvas is scaled by CSS). */
  private pointOf(event: PointerEvent): PsPoint {
    const element = this.canvas().nativeElement;
    const box = element.getBoundingClientRect();
    const scaleX = box.width > 0 ? element.width / box.width : 1;
    const scaleY = box.height > 0 ? element.height / box.height : 1;
    return { x: (event.clientX - box.left) * scaleX, y: (event.clientY - box.top) * scaleY };
  }

  private line(from: PsPoint, to: PsPoint): void {
    const context = this.canvas().nativeElement.getContext?.('2d');
    if (!context) {
      return;
    }
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    context.strokeStyle = '#111';
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
}
