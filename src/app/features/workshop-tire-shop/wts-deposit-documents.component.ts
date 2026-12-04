import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { WtsLabel } from '@core';
import { TranslatePipe } from '@shared';
import { downloadZpl, T, zplFields } from './workshop-tire-shop.util';

/**
 * The paperwork of a stored set: the four ZPL II labels (one per corner: preview and a `.zpl` file for the label printer) and the customer
 * receipt (HTML preview, printed from the preview).
 */
@Component({
  selector: 'app-wts-deposit-documents',
  imports: [NzButtonModule, NzCardModule, NzCollapseModule, NzTabsModule, TranslatePipe],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <nz-tabs>
      <nz-tab [nzTitle]="T + '.deposit.labels' | translate">
        <div class="label-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="download-zpl"
            [disabled]="labels().length === 0"
            (click)="download()"
          >
            {{ T + '.btn.printLabels' | translate }}
          </button>
        </div>
        <div class="label-grid" data-test="labels">
          @for (label of labels(); track label.position_code) {
            <nz-card
              class="label-card"
              nzSize="small"
              [attr.data-label]="label.position_code"
              [nzTitle]="T + '.deposit.labelPosition' | translate: { code: label.position_code }"
            >
              <div class="label-preview">
                @for (field of fields(label); track $index) {
                  <div class="label-field">{{ field }}</div>
                }
              </div>
              <nz-collapse nzGhost>
                <nz-collapse-panel [nzHeader]="T + '.deposit.labels' | translate">
                  <pre class="zpl-source">{{ label.zpl }}</pre>
                </nz-collapse-panel>
              </nz-collapse>
            </nz-card>
          }
        </div>
      </nz-tab>
      <nz-tab [nzTitle]="T + '.deposit.receipt' | translate">
        <div class="label-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="print-receipt"
            [disabled]="!receiptHtml()"
            (click)="print(frame)"
          >
            {{ T + '.btn.printReceipt' | translate }}
          </button>
        </div>
        <iframe
          #frame
          class="receipt-frame"
          data-test="receipt"
          sandbox="allow-same-origin"
          [attr.title]="T + '.deposit.receipt' | translate"
          [srcdoc]="receipt()"
        ></iframe>
      </nz-tab>
    </nz-tabs>
  `,
})
export class WtsDepositDocumentsComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly labels = input<WtsLabel[]>([]);
  readonly receiptHtml = input<string | null>(null);
  readonly depositCode = input<string>('labels');

  protected readonly T = T;
  /** The receipt is rendered by our own API and shown in a sandboxed frame without scripts. */
  protected readonly receipt = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.receiptHtml() ?? ''),
  );

  protected fields(label: WtsLabel): string[] {
    return zplFields(label.zpl);
  }

  protected download(): void {
    downloadZpl(this.labels(), this.depositCode());
  }

  protected print(frame: HTMLIFrameElement): void {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  }
}
