import { Component, input, model, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';

export type PosNumpadKey =
  '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back' | 'clear';

const MAX_LENGTH = 12;

/** Applies a numpad key to the text being typed (digits, one decimal point, backspace, clear). */
export function applyNumpadKey(
  current: string,
  key: PosNumpadKey,
  options: { allowDecimal: boolean; maxDecimals: number } = { allowDecimal: true, maxDecimals: 2 },
): string {
  switch (key) {
    case 'clear':
      return '';
    case 'back':
      return current.slice(0, -1);
    case '.': {
      if (!options.allowDecimal || options.maxDecimals <= 0 || current.includes('.')) {
        return current;
      }
      return current === '' ? '0.' : `${current}.`;
    }
    default: {
      if (current.length >= MAX_LENGTH) {
        return current;
      }
      const decimals = current.includes('.') ? current.split('.')[1].length : 0;
      if (current.includes('.') && decimals >= options.maxDecimals) {
        return current;
      }
      return current === '0' ? key : `${current}${key}`;
    }
  }
}

const ROWS: PosNumpadKey[][] = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['.', '0', 'back'],
];

/** Large touch numpad bound to a text value (the amount or quantity being typed). */
@Component({
  selector: 'app-pos-numpad',
  imports: [NzButtonModule, TranslatePipe],
  template: `
    <div class="pad" role="group" [attr.aria-label]="'POSTERMINAL.UI.numpad.label' | translate">
      @for (row of rows; track $index) {
        @for (key of row; track key) {
          @if (key === '.' && !allowDecimal()) {
            <span></span>
          } @else if (key === 'back') {
            <button
              nz-button
              nzSize="large"
              type="button"
              class="key"
              [attr.aria-label]="'POSTERMINAL.UI.numpad.backspace' | translate"
              (click)="press(key)"
            >
              <i class="fa-solid fa-delete-left" aria-hidden="true"></i>
            </button>
          } @else {
            <button nz-button nzSize="large" type="button" class="key" (click)="press(key)">
              {{ key }}
            </button>
          }
        }
      }
      <button nz-button nzSize="large" type="button" class="key wide" (click)="press('clear')">
        {{ 'POSTERMINAL.UI.numpad.clear' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        nzSize="large"
        type="button"
        class="key wide"
        (click)="confirmed.emit()"
      >
        {{ confirmLabel() | translate }}
      </button>
    </div>
  `,
  styles: `
    .pad {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .key {
      min-height: 56px;
      font-size: 22px;
      font-variant-numeric: tabular-nums;
    }
    .wide {
      grid-column: span 3 / span 3;
      min-height: 52px;
      font-size: 16px;
    }
  `,
})
export class PosNumpadComponent {
  readonly value = model('');
  readonly allowDecimal = input(true);
  readonly maxDecimals = input(2);
  /** Translation key of the confirm button. */
  readonly confirmLabel = input('POSTERMINAL.UI.numpad.ok');
  readonly confirmed = output<void>();

  protected readonly rows = ROWS;

  press(key: PosNumpadKey): void {
    this.value.set(
      applyNumpadKey(this.value(), key, {
        allowDecimal: this.allowDecimal(),
        maxDecimals: this.maxDecimals(),
      }),
    );
  }
}
