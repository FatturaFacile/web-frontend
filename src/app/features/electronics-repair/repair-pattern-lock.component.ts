import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { isValidPattern, middleDot } from './electronics-repair.util';

/** Size of the drawing area (viewBox units) and of the grid: 3x3 dots, 100 units apart, recognised within `HIT_RADIUS` of a dot. */
const SIZE = 300;
const STEP = 100;
const OFFSET = 50;
const HIT_RADIUS = 34;

export interface PatternDot {
  index: number;
  x: number;
  y: number;
}

export const PATTERN_DOTS: readonly PatternDot[] = Array.from({ length: 9 }, (_, index) => ({
  index,
  x: OFFSET + (index % 3) * STEP,
  y: OFFSET + Math.floor(index / 3) * STEP,
}));

/**
 * Interactive 3x3 Android pattern lock: drawn with the mouse or a finger on an SVG grid (pointer events), with the order of the dots shown
 * as numbers, a clear / redraw button and a validity hint (at least four distinct dots). A line that crosses a dot not visited yet takes it
 * in, like the phone does, so a drawn pattern is always one the API accepts. The value is the ordered list of the dots, 0 (top left) to 8
 * (bottom right); it is sent encrypted at intake and wiped at pickup.
 */
@Component({
  selector: 'app-repair-pattern-lock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, NzTagModule, TranslatePipe],
  styles: `
    :host {
      display: inline-block;
    }
    svg {
      width: 240px;
      height: 240px;
      touch-action: none;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
      background: #fafafa;
      cursor: crosshair;
    }
    svg.locked {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
      flex-wrap: wrap;
    }
  `,
  template: `
    <svg
      #pad
      [class.locked]="disabled()"
      [attr.viewBox]="'0 0 ' + size + ' ' + size"
      data-test="pattern-pad"
      role="img"
      [attr.aria-label]="'erepair.pattern.hint' | translate"
      (pointerdown)="start($event)"
      (pointermove)="move($event)"
      (pointerup)="end()"
      (pointercancel)="end()"
      (pointerleave)="end()"
    >
      @if (path(); as points) {
        <polyline [attr.points]="points" fill="none" stroke="#1677ff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity="0.7" />
      }
      @if (tail(); as line) {
        <line [attr.x1]="line.x1" [attr.y1]="line.y1" [attr.x2]="line.x2" [attr.y2]="line.y2" stroke="#1677ff" stroke-width="6" stroke-linecap="round" opacity="0.4" />
      }
      @for (dot of dots; track dot.index) {
        <circle
          [attr.cx]="dot.x"
          [attr.cy]="dot.y"
          [attr.r]="selected(dot.index) ? 16 : 10"
          [attr.fill]="selected(dot.index) ? '#1677ff' : '#8c8c8c'"
          [attr.data-test]="'dot-' + dot.index"
        />
        @if (order(dot.index); as position) {
          <text [attr.x]="dot.x" [attr.y]="dot.y + 5" text-anchor="middle" font-size="16" font-weight="bold" fill="#fff">{{ position }}</text>
        }
      }
    </svg>
    <div class="actions">
      <button nz-button nzSize="small" type="button" data-test="pattern-clear" [disabled]="disabled() || value().length === 0" (click)="clear()">
        {{ 'erepair.pattern.clear' | translate }}
      </button>
      @if (value().length > 0) {
        <nz-tag data-test="pattern-sequence">{{ sequence() }}</nz-tag>
        @if (valid()) {
          <nz-tag nzColor="success" data-test="pattern-valid">{{ 'erepair.pattern.valid' | translate }}</nz-tag>
        } @else {
          <nz-tag nzColor="warning" data-test="pattern-invalid">{{ 'erepair.pattern.tooShort' | translate }}</nz-tag>
        }
      } @else {
        <span class="hint" data-test="pattern-hint">{{ 'erepair.pattern.hint' | translate }}</span>
      }
    </div>
  `,
})
export class RepairPatternLockComponent {
  /** The ordered dots of the pattern (two-way bindable). */
  readonly value = model<number[]>([]);
  readonly disabled = input(false);

  protected readonly size = SIZE;
  protected readonly dots = PATTERN_DOTS;
  private readonly drawing = signal(false);
  private readonly pointer = signal<{ x: number; y: number } | null>(null);

  protected readonly valid = computed(() => isValidPattern(this.value()));
  protected readonly sequence = computed(() => this.value().map((node) => node + 1).join(' → '));
  protected readonly path = computed(() =>
    this.value().length < 2
      ? null
      : this.value()
          .map((node) => `${PATTERN_DOTS[node].x},${PATTERN_DOTS[node].y}`)
          .join(' '),
  );
  protected readonly tail = computed(() => {
    const nodes = this.value();
    const pointer = this.pointer();
    if (!this.drawing() || nodes.length === 0 || pointer === null) {
      return null;
    }
    const last = PATTERN_DOTS[nodes[nodes.length - 1]];
    return { x1: last.x, y1: last.y, x2: pointer.x, y2: pointer.y };
  });

  protected selected(index: number): boolean {
    return this.value().includes(index);
  }

  /** 1-based position of a dot in the pattern, 0 when it is not part of it. */
  protected order(index: number): number {
    return this.value().indexOf(index) + 1;
  }

  protected start(event: PointerEvent): void {
    if (this.disabled()) {
      return;
    }
    (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
    this.value.set([]);
    this.drawing.set(true);
    this.move(event);
  }

  protected move(event: PointerEvent): void {
    if (!this.drawing()) {
      return;
    }
    const point = this.toPoint(event);
    this.pointer.set(point);
    const hit = PATTERN_DOTS.find((dot) => Math.hypot(dot.x - point.x, dot.y - point.y) <= HIT_RADIUS);
    if (hit !== undefined) {
      this.take(hit.index);
    }
  }

  protected end(): void {
    this.drawing.set(false);
    this.pointer.set(null);
  }

  clear(): void {
    this.value.set([]);
    this.end();
  }

  /** Adds a dot, first the dot the line jumps over when it was not visited yet (the phone does the same). */
  take(index: number): void {
    const nodes = this.value();
    if (nodes.includes(index)) {
      return;
    }
    const next = [...nodes];
    if (next.length > 0) {
      const middle = middleDot(next[next.length - 1], index);
      if (middle !== null && !next.includes(middle)) {
        next.push(middle);
      }
    }
    next.push(index);
    this.value.set(next);
  }

  private toPoint(event: PointerEvent): { x: number; y: number } {
    const target = event.currentTarget as SVGSVGElement | null;
    const box = target?.getBoundingClientRect();
    if (!box || box.width === 0) {
      return { x: event.offsetX, y: event.offsetY };
    }
    return {
      x: ((event.clientX - box.left) / box.width) * SIZE,
      y: ((event.clientY - box.top) / box.height) * SIZE,
    };
  }
}
