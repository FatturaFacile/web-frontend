import { Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { buildQrSymbol, QrErrorCorrection, QrSymbol } from './qr-code.util';

interface QrState {
  symbol: QrSymbol | null;
  tooLong: boolean;
}

/**
 * Draws a text as a QR code in SVG, in the browser: the text never leaves the page. Use `downloadQrSvg` and
 * `downloadQrPng` to save the same symbol.
 */
@Component({
  selector: 'app-qr-code',
  imports: [TranslatePipe],
  template: `
    @if (state().symbol; as code) {
      <svg
        role="img"
        shape-rendering="crispEdges"
        [attr.width]="size()"
        [attr.height]="size()"
        [attr.viewBox]="'0 0 ' + code.size + ' ' + code.size"
        [attr.aria-label]="labelKey() | translate"
      >
        <rect width="100%" height="100%" [attr.fill]="background()" />
        <path [attr.d]="code.path" [attr.fill]="foreground()" />
      </svg>
    } @else if (state().tooLong) {
      <p class="error" role="alert">{{ 'TOOLS.COMMON.QR_TOO_LONG' | translate }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      text-align: center;
    }

    svg {
      max-width: 100%;
      height: auto;
    }

    .error {
      color: var(--ff-color-danger);
    }
  `,
})
export class QrCodeComponent {
  readonly value = input.required<string>();
  readonly errorCorrection = input<QrErrorCorrection>('M');
  /** Width and height in pixels. */
  readonly size = input(220);
  readonly foreground = input('#000000');
  readonly background = input('#ffffff');
  /** The translation key of the accessible name of the image. */
  readonly labelKey = input('TOOLS.COMMON.QR_LABEL');

  protected readonly state = computed<QrState>(() => {
    try {
      return { symbol: buildQrSymbol(this.value(), this.errorCorrection()), tooLong: false };
    } catch {
      return { symbol: null, tooLong: true };
    }
  });
}
