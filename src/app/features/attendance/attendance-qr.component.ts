import { Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

/** The SVG path of the dark modules of a QR code, one unit square each, with a quiet zone of `quiet` modules. */
export function qrPath(modules: readonly (readonly boolean[])[], quiet = 2): string {
  let path = '';
  modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) {
        path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
      }
    });
  });
  return path;
}

/** Draws a text as a QR code in the browser, without a request or an image: the text never leaves the page. */
@Component({
  selector: 'app-attendance-qr',
  template: `
    @if (symbol(); as code) {
      <svg
        class="qr"
        role="img"
        shape-rendering="crispEdges"
        [attr.aria-label]="label()"
        [attr.viewBox]="'0 0 ' + code.size + ' ' + code.size"
      >
        <rect width="100%" height="100%" fill="#fff" />
        <path [attr.d]="code.path" fill="#000" />
      </svg>
    }
  `,
  styles: `
    .qr {
      display: block;
      width: 220px;
      height: 220px;
      margin: 0 auto;
    }
  `,
})
export class AttendanceQrComponent {
  readonly value = input.required<string>();
  /** The accessible name of the image. */
  readonly label = input<string>('');

  readonly symbol = computed(() => {
    const text = this.value();
    if (text === '') {
      return null;
    }
    const modules = encode(text, { ecc: 'M' }).data;
    return { path: qrPath(modules), size: modules.length + 4 };
  });
}
