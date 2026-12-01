import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { PAGOPA_PAYLOAD_FORMATS, PagoPaPayloadFormat } from '@core';
import { TranslatePipe } from '@shared';
import { PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { PagoPaBoardStore } from './pagopa-ebill.stores';
import { feedbackOf, formatOfFile, PeFeedback, readTextFile } from './pagopa-ebill.util';

export type PagoPaImportKind = 'fdr' | 'rt';

/**
 * Upload or paste of a PSP reporting flow (FDR) or of a telematic receipt (RT), as XML or JSON. The API parses the payload, matches every IUV
 * against the debt positions and answers with the stored flow or receipt.
 */
@Component({
  selector: 'app-pagopa-import-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzInputModule, NzModalModule, NzSelectModule, PeFeedbackComponent, TranslatePipe],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <nz-modal
      [(nzVisible)]="visible"
      [nzTitle]="(kind() === 'fdr' ? 'PAGOPA.IMPORT.titleFdr' : 'PAGOPA.IMPORT.titleRt') | translate"
      [nzFooter]="footer"
      [nzWidth]="640"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <app-pe-feedback [feedback]="feedback()" scope="PAGOPA"></app-pe-feedback>
        <div class="field">
          <label for="pe-import-file">{{ 'PAGOPA.IMPORT.file' | translate }}</label>
          <input id="pe-import-file" type="file" accept=".xml,.json,text/xml,application/json" data-test="file" (change)="pick($event)" />
        </div>
        <div class="field">
          <label for="pe-import-format">{{ 'PAGOPA.IMPORT.format' | translate }}</label>
          <nz-select id="pe-import-format" [(ngModel)]="format">
            @for (option of formats; track option) {
              <nz-option [nzValue]="option" [nzLabel]="option.toUpperCase()"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="pe-import-payload">{{ 'PAGOPA.IMPORT.payload' | translate }}</label>
          <textarea
            nz-input
            id="pe-import-payload"
            rows="10"
            class="mono"
            data-test="payload"
            [ngModel]="payload()"
            (ngModelChange)="payload.set($event)"
          ></textarea>
        </div>
      </ng-container>
      <ng-template #footer>
        <button nz-button (click)="close()">{{ 'PAGOPA.BUTTON.close' | translate }}</button>
        <button
          nz-button
          nzType="primary"
          data-test="import"
          [disabled]="!payload().trim() || store.working()"
          [nzLoading]="store.working()"
          (click)="submit()"
        >
          {{ 'PAGOPA.IMPORT.submit' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class PagoPaImportModalComponent {
  protected readonly store = inject(PagoPaBoardStore);

  readonly visible = model(false);
  readonly kind = input<PagoPaImportKind>('fdr');

  protected readonly formats = PAGOPA_PAYLOAD_FORMATS;
  protected format: PagoPaPayloadFormat = 'xml';
  protected readonly payload = signal('');
  protected readonly feedback = signal<PeFeedback | null>(null);

  protected async pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.item(0);
    if (!file) {
      return;
    }
    this.format = formatOfFile(file.name);
    this.payload.set(await readTextFile(file));
  }

  protected close(): void {
    this.visible.set(false);
    this.feedback.set(null);
  }

  protected async submit(): Promise<void> {
    const body = { payload: this.payload(), format: this.format };
    const outcome =
      this.kind() === 'fdr' ? await this.store.importFlow(body) : await this.store.ingestReceipt(body);
    this.feedback.set(
      feedbackOf(outcome, this.kind() === 'fdr' ? 'PAGOPA.FEEDBACK.flowImported' : 'PAGOPA.FEEDBACK.receiptIngested'),
    );
    if (outcome.ok) {
      this.payload.set('');
    }
  }
}
