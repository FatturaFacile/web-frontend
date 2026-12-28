import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { PdfPreviewRenderer } from './pdf-preview-renderer.service';

export type PdfPreviewStatus = 'empty' | 'loading' | 'ready' | 'error';

/** Shows a PDF held in memory one page at a time, without sending it anywhere. */
@Component({
  selector: 'app-pdf-preview',
  imports: [NzAlertModule, NzButtonModule, NzSpinModule, TranslatePipe],
  providers: [PdfPreviewRenderer],
  template: `
    @if (status() === 'empty') {
      <p class="message">{{ 'TOOLS.COMMON.PDF_EMPTY' | translate }}</p>
    }
    @if (status() === 'error') {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'TOOLS.COMMON.PDF_ERROR' | translate" />
    }
    @if (status() === 'loading') {
      <div class="message" role="status">
        <nz-spin nzSimple />
        <span>{{ 'TOOLS.COMMON.PDF_LOADING' | translate }}</span>
      </div>
    }
    @if (pages() > 1) {
      <div class="bar">
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="pdf-previous"
          [disabled]="page() <= 1"
          [attr.aria-label]="'TOOLS.COMMON.PDF_PREVIOUS' | translate"
          (click)="goTo(page() - 1)"
        >
          ‹
        </button>
        <span aria-live="polite">
          {{ 'TOOLS.COMMON.PDF_PAGE' | translate: { page: page(), pages: pages() } }}
        </span>
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="pdf-next"
          [disabled]="page() >= pages()"
          [attr.aria-label]="'TOOLS.COMMON.PDF_NEXT' | translate"
          (click)="goTo(page() + 1)"
        >
          ›
        </button>
      </div>
    }
    <div class="scroller" [hidden]="status() !== 'ready'">
      <canvas #canvas role="img" [attr.aria-label]="'TOOLS.COMMON.PDF_LABEL' | translate"></canvas>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .message {
      display: flex;
      justify-content: center;
      gap: var(--ff-space-3);
      margin: 0;
      padding: var(--ff-space-6) var(--ff-space-4);
      color: var(--ff-color-text-secondary);
    }

    .bar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--ff-space-3);
      margin-bottom: var(--ff-space-2);
    }

    .scroller {
      max-height: 70vh;
      overflow: auto;
      text-align: center;
    }

    canvas {
      max-width: 100%;
      height: auto;
      box-shadow: var(--ff-shadow-card);
    }
  `,
})
export class PdfPreviewComponent {
  private readonly renderer = inject(PdfPreviewRenderer);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  /** The PDF to show; null shows the empty state. */
  readonly source = input<Blob | ArrayBuffer | null>(null);

  protected readonly status = signal<PdfPreviewStatus>('empty');
  protected readonly page = signal(1);
  protected readonly pages = signal(0);

  private opening = 0;

  constructor() {
    effect(() => {
      const source = this.source();
      untracked(() => void this.open(source));
    });
    inject(DestroyRef).onDestroy(() => {
      this.opening++;
      this.renderer.close();
    });
  }

  protected goTo(page: number): void {
    if (page < 1 || page > this.pages()) {
      return;
    }
    this.page.set(page);
    void this.draw(this.opening);
  }

  private async open(source: Blob | ArrayBuffer | null): Promise<void> {
    const opening = ++this.opening;
    this.renderer.close();
    this.page.set(1);
    this.pages.set(0);
    if (source === null) {
      this.status.set('empty');
      return;
    }

    this.status.set('loading');
    try {
      const buffer = source instanceof Blob ? await source.arrayBuffer() : source.slice(0);
      if (opening !== this.opening) {
        return;
      }
      const pages = await this.renderer.open(new Uint8Array(buffer));
      if (opening !== this.opening) {
        return;
      }
      this.pages.set(pages);
      await this.draw(opening);
      if (opening === this.opening && this.status() === 'loading') {
        this.status.set('ready');
      }
    } catch {
      if (opening === this.opening) {
        this.status.set('error');
      }
    }
  }

  private async draw(opening: number): Promise<void> {
    try {
      await this.renderer.render(this.page(), this.canvas().nativeElement);
    } catch {
      if (opening === this.opening) {
        this.status.set('error');
      }
    }
  }
}
