import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

/** The SVG path of the dark modules of a QR code, one unit square each, with a quiet zone of `quiet` modules. */
export function eamQrPath(modules: readonly (readonly boolean[])[], quiet = 2): string {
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

/** Draws an asset tag as a QR code in the browser (no request, no image): the text never leaves the page. */
@Component({
  selector: 'app-eam-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (symbol(); as code) {
      <svg
        class="qr"
        role="img"
        shape-rendering="crispEdges"
        [style.width.px]="size()"
        [style.height.px]="size()"
        [attr.aria-label]="label()"
        [attr.data-test]="'eam-qr'"
        [attr.viewBox]="'0 0 ' + code.size + ' ' + code.size"
      >
        <rect width="100%" height="100%" fill="#fff" />
        <path [attr.d]="code.path" fill="#000" />
      </svg>
    }
  `,
  styles: ['.qr { display: block; margin: 0 auto; }'],
})
export class EamQrComponent {
  readonly value = input.required<string>();
  /** The accessible name of the image. */
  readonly label = input<string>('');
  readonly size = input<number>(160);

  protected readonly symbol = computed(() => {
    const text = this.value();
    if (text === '') {
      return null;
    }
    const modules = encode(text, { ecc: 'M' }).data;
    return { path: eamQrPath(modules), size: modules.length + 4 };
  });
}
