import {
  afterNextRender,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';
import { gtinOf, looksLikeUdi, normalizeUdi } from './surgery-clinic.util';

/**
 * Input of the UDI barcode scanner. A keyboard-wedge scanner types the code and ends it with Enter: the field keeps the focus, the code is normalised
 * (symbology identifier and line end removed) and emitted on Enter; the field is cleared and focused again for the next scan. A code that is not a GS1
 * UDI is refused on the spot with a hint (the API checks the GTIN check digit, the lot, the expiry and the stock).
 */
@Component({
  selector: 'app-surgery-udi-input',
  imports: [NzButtonModule, TranslatePipe],
  styleUrl: './surgery-clinic.scss',
  template: `
    <label class="field" for="sc-udi-scan">
      <span>{{ 'SURGERY.UI.udi.scan' | translate }}</span>
      <input
        #scan
        id="sc-udi-scan"
        class="udi-input"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        data-test="udi-input"
        [value]="value()"
        [disabled]="busy()"
        [attr.aria-invalid]="invalid()"
        (input)="value.set(scan.value)"
        (keydown.enter)="submit($event)"
      />
    </label>
    @if (invalid()) {
      <p class="hint" data-test="udi-invalid" role="alert">
        {{ 'SURGERY.UI.udi.invalid' | translate }}
      </p>
    } @else if (gtin(); as code) {
      <p class="hint" data-test="udi-gtin">
        {{ 'SURGERY.UI.udi.gtin' | translate: { gtin: code } }}
      </p>
    }
    <button
      nz-button
      nzType="primary"
      class="touch"
      data-test="udi-submit"
      [disabled]="busy() || value().trim() === ''"
      (click)="submit()"
    >
      {{ 'SURGERY.UI.udi.log' | translate }}
    </button>
  `,
})
export class SurgeryUdiInputComponent {
  readonly busy = input(false);
  /** The normalised barcode of a scan. */
  readonly scanned = output<string>();

  protected readonly value = signal('');
  protected readonly invalid = signal(false);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('scan');

  constructor() {
    afterNextRender(() => this.focus());
  }

  protected gtin(): string | null {
    return gtinOf(this.value());
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected submit(event?: Event): void {
    event?.preventDefault();
    const code = normalizeUdi(this.value());
    if (code === '') {
      return;
    }
    if (!looksLikeUdi(code)) {
      this.invalid.set(true);
      this.focus();

      return;
    }
    this.invalid.set(false);
    this.scanned.emit(code);
    this.value.set('');
    this.focus();
  }
}
