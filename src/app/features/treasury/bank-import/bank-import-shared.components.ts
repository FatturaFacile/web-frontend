import {
  Component,
  computed,
  inject,
  input,
  model,
  OnInit,
  Pipe,
  PipeTransform,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { BsiProfile, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportLookup } from './bank-import.stores';
import {
  BsiOutcome,
  errorText,
  HighlightSegment,
  profileDescription,
  ruleDisplayName,
} from './bank-import.util';

/** Label of an enumeration value: the dictionary text `BANK_IMPORT.V.<GROUP>.<value>` (the value itself when missing). */
@Pipe({ name: 'biEnum', pure: false })
export class BankImportEnumPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: string | null | undefined, group: string): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const key = `BANK_IMPORT.V.${group}.${value}`;
    const text = this.i18n.translate(key);
    return text === key ? value : text;
  }
}

/** Name of a rule: system rules carry a dictionary key (`BANK_IMPORT.RULE.*`), the rules of the company are free text. */
@Pipe({ name: 'biRuleName', pure: false })
export class BankImportRuleNamePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(name: string | null | undefined): string {
    return ruleDisplayName(name, (key, params) => this.i18n.translate(key, params));
  }
}

/** Description of a profile: system presets have none and show `BANK_IMPORT.PRESET.<code>.DESC`. */
@Pipe({ name: 'biProfileDescription', pure: false })
export class BankImportProfileDescriptionPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(profile: BsiProfile | null | undefined): string {
    return profile
      ? profileDescription(profile, (key, params) => this.i18n.translate(key, params))
      : '';
  }
}

/** Refusal of the API: the dictionary text of its code (`BANK_IMPORT.ERR.<code>`) with the `context` as parameters. */
@Component({
  selector: 'app-bank-import-problem',
  imports: [NzAlertModule],
  template: `
    @if (problem(); as item) {
      <nz-alert
        class="problem"
        data-test="problem"
        nzShowIcon
        nzType="error"
        [nzMessage]="text(item)"
      ></nz-alert>
    }
  `,
  styles: [':host{display:block}.problem{margin-bottom:16px}'],
})
export class BankImportProblemComponent {
  private readonly i18n = inject(I18nService);

  readonly problem = input<BsiOutcome | null>(null);

  protected text(item: BsiOutcome): string {
    return errorText(item, (key, params) => this.i18n.translate(key, params));
  }
}

/** Chart of accounts picker (searchable). */
@Component({
  selector: 'app-bank-import-gl-select',
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      class="gl-select"
      nzShowSearch
      nzAllowClear
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [nzPlaceHolder]="'BANK_IMPORT.PLACEHOLDER.GL_ACCOUNT' | translate"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
    >
      @for (account of accounts(); track account.id) {
        <nz-option
          [nzValue]="account.id"
          [nzLabel]="account.account_code + ' ' + account.name"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: [':host{display:block}.gl-select{width:100%}'],
})
export class BankImportGlSelectComponent implements OnInit {
  private readonly lookup = inject(BankImportLookup);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('bank-import-gl');
  readonly disabled = input<boolean>(false);

  protected readonly accounts = computed(() =>
    this.lookup.glAccounts().filter((account) => account.is_active !== false),
  );

  ngOnInit(): void {
    this.lookup.loadGlAccounts();
  }
}

/** Text with the matched part marked (the segments come from `highlightSegments`). */
@Component({
  selector: 'app-bank-import-highlight',
  template: `<span class="text">
    @for (segment of segments(); track $index) {
      @if (segment.hit) {
        <mark data-test="hit">{{ segment.text }}</mark>
      } @else {
        <span>{{ segment.text }}</span>
      }
    }
  </span>`,
  styles: [
    ':host{display:inline}.text{white-space:pre-wrap;word-break:break-word;font-family:var(--font-mono, monospace)}mark{background:#ffe58f;color:inherit;padding:0 1px;border-radius:2px}',
  ],
})
export class BankImportHighlightComponent {
  readonly segments = input<HighlightSegment[]>([]);
}
