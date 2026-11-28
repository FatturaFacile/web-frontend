import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { SUPPORTED_LOCALES, SupportedLocale } from '@core/i18n/i18n.types';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** The only status in which the language of a sales / purchase document can still change. */
export const EDITABLE_DOCUMENT_STATUS = 'draft';

/**
 * Language a sales / purchase document is printed in. It starts from the contact's document language (the form sets
 * it), can be changed while the document is a draft and is frozen once it is issued: the select is then disabled.
 */
@Component({
  selector: 'app-document-locale-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <label class="label" [for]="inputId()">{{ 'document.locale.label' | translate }}</label>
    <nz-select
      class="select"
      [nzId]="inputId()"
      nzAllowClear
      [nzPlaceHolder]="'document.locale.default' | translate"
      [nzDisabled]="locked()"
      [ngModel]="locale()"
      (ngModelChange)="locale.set($event)"
    >
      @for (code of options(); track code) {
        <nz-option [nzValue]="code" [nzLabel]="'common.locale.' + toKey(code) | translate"></nz-option>
      }
    </nz-select>
    @if (locked()) {
      <small class="locked-hint" data-testid="locale-locked">{{ 'document.locale.locked' | translate }}</small>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .label {
      display: block;
      margin-bottom: 4px;
    }
    .select {
      width: 100%;
    }
    .locked-hint {
      display: block;
      opacity: 0.7;
    }
  `,
})
export class DocumentLocaleSelectComponent {
  /** The selected locale (two-way); null means the company default. */
  readonly locale = model<string | null>(null);
  /** Status of the document: anything but `draft` freezes the language. */
  readonly status = input<string | null>(EDITABLE_DOCUMENT_STATUS);
  /** Locales the company works in; every supported locale when not given. */
  readonly activeLocales = input<readonly SupportedLocale[] | null>(null);
  readonly inputId = input('document-locale');

  protected readonly locked = computed(() => (this.status() ?? EDITABLE_DOCUMENT_STATUS) !== EDITABLE_DOCUMENT_STATUS);
  protected readonly options = computed(() => this.activeLocales() ?? SUPPORTED_LOCALES);

  protected toKey(locale: string): string {
    return locale.replace('-', '_');
  }
}
