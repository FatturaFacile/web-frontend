import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n/i18n.service';
import type { SupportedLanguage } from '@core/i18n/i18n.types';
import { SupplierTranslatePipe, SupplierTranslator } from '../core/supplier-translator.service';

/** Language of the interface for the pages of the supplier area (it, en, de, fr): applied at once and remembered. */
@Component({
  selector: 'app-supplier-language-selector',
  imports: [FormsModule, NzSelectModule, SupplierTranslatePipe],
  template: `
    <nz-select
      class="language-select"
      nzSize="default"
      [ngModel]="i18n.currentLanguage()"
      (ngModelChange)="change($event)"
      [attr.aria-label]="'SUPPLIER_AREA.LANGUAGE' | st"
    >
      @for (language of i18n.languages; track language.code) {
        <nz-option [nzValue]="language.code" [nzLabel]="language.flag + ' ' + language.label" />
      }
    </nz-select>
  `,
  styles: `
    .language-select {
      min-width: 140px;
    }
  `,
})
export class SupplierLanguageSelectorComponent {
  protected readonly i18n = inject(I18nService);

  protected change(language: SupportedLanguage): void {
    void this.i18n.setLanguage(language);
  }
}

/** A status or classification as a coloured tag, written with the dictionary text of `{prefix}.{value}`. */
@Component({
  selector: 'app-supplier-tag',
  imports: [NzTagModule],
  template: `<nz-tag [nzColor]="color()">{{ label() }}</nz-tag>`,
})
export class SupplierTagComponent {
  private readonly translator = inject(SupplierTranslator);

  /** Dictionary prefix, for example `SUPPLIER_QUALIFICATION.STATUS`. */
  readonly prefix = input.required<string>();
  readonly value = input.required<string | null>();
  readonly color = input<string>('default');
  /** The dictionary key uses the upper case of the value (`sent` -> `SENT`). */
  readonly upper = input(false);

  protected readonly label = computed(() => {
    const value = this.value();
    if (value === null || value === '') {
      return '';
    }
    const key = `${this.prefix()}.${this.upper() ? value.toUpperCase() : value}`;
    return this.translator.find(key) ?? value;
  });
}

/** Loading, failure (with a retry) and empty states of a page section; the content is shown otherwise. */
@Component({
  selector: 'app-supplier-state',
  imports: [NzAlertModule, NzButtonModule, NzEmptyModule, NzSpinModule, SupplierTranslatePipe],
  template: `
    @if (loading()) {
      <div class="state" role="status" aria-live="polite">
        <nz-spin nzSimple />
        <span class="sr-only">{{ 'SUPPLIER_AREA.COMMON.LOADING' | st }}</span>
      </div>
    } @else if (error(); as message) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="message" role="alert" />
      <button nz-button type="button" class="retry" (click)="retry.emit()">
        {{ 'SUPPLIER_AREA.COMMON.RETRY' | st }}
      </button>
    } @else if (empty()) {
      <nz-empty [nzNotFoundContent]="emptyKey() | st" />
    } @else {
      <ng-content />
    }
  `,
  styles: `
    .state {
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .retry {
      margin-top: 8px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class SupplierStateComponent {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly empty = input(false);
  readonly emptyKey = input('SUPPLIER_AREA.COMMON.EMPTY');
  readonly retry = output<void>();
}
