import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';

/**
 * HTML5 canvas signature pad of the intake: the customer signs with the mouse, a finger or a stylus, the stroke is exported as a PNG data URL
 * (the waiver acceptance). The value is null until something is drawn and again after a clear.
 */
@Component({
  selector: 'app-repair-signature-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, TranslatePipe],
  styles: `
    canvas {
      width: 100%;
      max-width: 480px;
      height: 160px;
      touch-action: none;
      border: 1px dashed var(--ant-color-border, #bfbfbf);
      border-radius: 8px;
      background: #fff;
      cursor: crosshair;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
  `,
  template: `
    <canvas
      #canvas
      width="480"
      height="160"
      data-test="signature-canvas"
      [attr.aria-label]="'erepair.signature.label' | translate"
      (pointerdown)="begin($event)"
      (pointermove)="draw($event)"
      (pointerup)="finish()"
      (pointercancel)="finish()"
      (pointerleave)="finish()"
    ></canvas>
    <div class="actions">
      <button nz-button nzSize="small" type="button" data-test="signature-clear" [disabled]="disabled() || value() === null" (click)="clear()">
        {{ 'erepair.signature.clear' | translate }}
      </button>
      <span class="hint" data-test="signature-hint">
        {{ (value() === null ? 'erepair.signature.hint' : 'erepair.signature.captured') | translate }}
      </span>
    </div>
  `,
})
export class RepairSignaturePadComponent {
  /** PNG data URL of the signature, null while the pad is empty (two-way bindable). */
  readonly value = model<string | null>(null);
  readonly disabled = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly drawing = signal(false);
  private dirty = false;

  protected begin(event: PointerEvent): void {
    if (this.disabled()) {
      return;
    }
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    const context = this.context();
    const point = this.toPoint(event);
    this.drawing.set(true);
    context?.beginPath();
    context?.moveTo(point.x, point.y);
  }

  protected draw(event: PointerEvent): void {
    if (!this.drawing()) {
      return;
    }
    const context = this.context();
    const point = this.toPoint(event);
    if (context) {
      context.lineWidth = 2.5;
      context.lineCap = 'round';
      context.strokeStyle = '#111';
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    this.dirty = true;
  }

  protected finish(): void {
    if (!this.drawing()) {
      return;
    }
    this.drawing.set(false);
    if (this.dirty) {
      this.value.set(this.export());
    }
  }

  clear(): void {
    const element = this.canvas().nativeElement;
    this.context()?.clearRect(0, 0, element.width, element.height);
    this.dirty = false;
    this.drawing.set(false);
    this.value.set(null);
  }

  private export(): string | null {
    try {
      return this.canvas().nativeElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private context(): CanvasRenderingContext2D | null {
    try {
      return this.canvas().nativeElement.getContext('2d');
    } catch {
      return null;
    }
  }

  private toPoint(event: PointerEvent): { x: number; y: number } {
    const element = this.canvas().nativeElement;
    const box = element.getBoundingClientRect();
    const scaleX = box.width === 0 ? 1 : element.width / box.width;
    const scaleY = box.height === 0 ? 1 : element.height / box.height;
    return { x: (event.clientX - box.left) * scaleX, y: (event.clientY - box.top) * scaleY };
  }
}
