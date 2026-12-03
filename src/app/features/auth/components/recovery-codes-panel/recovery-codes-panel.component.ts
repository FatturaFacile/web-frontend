import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { I18nService } from '@core';
import { TranslatePipe } from '@shared';

/** The recovery codes as a downloadable text: a title, then one code per line. */
export function buildRecoveryCodesText(title: string, codes: readonly string[]): string {
  return `${title}\n\n${codes.join('\n')}\n`;
}

/** Escapes the characters that are special in HTML, so a code or title can never inject markup into the print window. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Emergency recovery codes shown once after the enrolment: copy, download as a text file, print, and the acknowledgment
 * that the user saved them. `acknowledgedChange` emits whenever the checkbox changes, so the host can gate its Finish button.
 */
@Component({
  selector: 'app-recovery-codes-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzCheckboxModule, NzIconModule, TranslatePipe],
  template: `
    <nz-alert nzType="warning" nzShowIcon [nzMessage]="'security.enroll.codes.warning' | translate" class="gap"></nz-alert>

    <div class="codes" data-testid="recovery-codes">
      @for (code of codes(); track $index) {
        <div class="code">{{ code }}</div>
      }
    </div>

    <div class="actions">
      <button nz-button type="button" data-testid="codes-copy" (click)="copy()"><nz-icon nzType="copy" /> {{ 'TWO_FACTOR.COPY_CODES' | translate }}</button>
      <button nz-button type="button" data-testid="codes-download" (click)="download()"><nz-icon nzType="download" /> {{ 'security.enroll.codes.download' | translate }}</button>
      <button nz-button type="button" data-testid="codes-print" (click)="print()"><nz-icon nzType="printer" /> {{ 'security.enroll.codes.print' | translate }}</button>
    </div>

    <label for="recovery-codes-acknowledge" nzId="recovery-codes-acknowledge" nz-checkbox [nzChecked]="acknowledged()" (nzCheckedChange)="setAcknowledged($event)" data-testid="codes-acknowledge">
      {{ 'security.enroll.codes.acknowledge' | translate }}
    </label>
  `,
  styles: `
    .gap { display: block; margin-bottom: 16px; }
    .codes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 16px; }
    .code { padding: 8px; border: 1px solid var(--border-color); border-radius: var(--radius-md, 6px); font-family: monospace; text-align: center; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
  `,
})
export class RecoveryCodesPanelComponent {
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly codes = input.required<readonly string[]>();
  readonly acknowledgedChange = output<boolean>();

  protected readonly acknowledged = signal(false);

  protected setAcknowledged(value: boolean): void {
    this.acknowledged.set(value);
    this.acknowledgedChange.emit(value);
  }

  protected copy(): void {
    if (navigator?.clipboard) {
      void navigator.clipboard.writeText(this.codes().join('\n')).then(() => this.message.success(this.i18n.translate('TWO_FACTOR.CODES_COPIED')));
    }
  }

  protected download(): void {
    const text = buildRecoveryCodesText(this.i18n.translate('security.enroll.codes.file_title'), this.codes());
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected print(): void {
    const popup = window.open('', '_blank', 'width=480,height=640');
    if (popup === null) {
      return;
    }
    const title = escapeHtml(this.i18n.translate('security.enroll.codes.file_title'));
    const items = this.codes()
      .map((code) => `<li>${escapeHtml(code)}</li>`)
      .join('');
    popup.document.write(`<!doctype html><title>${title}</title><h1>${title}</h1><ul style="font:16px monospace;line-height:2">${items}</ul>`);
    popup.document.close();
    popup.focus();
    popup.print();
  }
}
