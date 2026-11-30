import { DatePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CertifiedMailMessageDetail, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';

/** Digital preservation tab (Mod 025): one-click dispatch of the cryptographic envelope and the preservation status. */
@Component({
  selector: 'app-cm-preservation-tab',
  imports: [DatePipe, TranslatePipe, NzButtonModule, NzTagModule],
  styleUrl: './certified-mail.scss',
  template: `
    <section class="cmx-section" data-testid="cmx-preservation">
      <h4>{{ 'certifiedMail.preservation.title' | translate }}</h4>
      <p>{{ 'certifiedMail.preservation.explain' | translate }}</p>
      <dl class="cmx-facts">
        <dt>{{ 'certifiedMail.preservation.status' | translate }}</dt>
        <dd>
          <nz-tag [nzColor]="color()" data-testid="cmx-preservation-state">{{
            'certifiedMail.preservationState.' + detail().preservation.state | translate
          }}</nz-tag>
        </dd>
        <dt>{{ 'certifiedMail.preservation.batch' | translate }}</dt>
        <dd class="cmx-hash">{{ detail().preservation.batch_id ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.preservation.preservedAt' | translate }}</dt>
        <dd>{{ detail().preservation.preserved_at | date: 'dd/MM/yyyy HH:mm' }}</dd>
        <dt>{{ 'certifiedMail.preservation.hash' | translate }}</dt>
        <dd class="cmx-hash">{{ detail().preservation.hash ?? '-' }}</dd>
      </dl>
      @if (canWrite() && detail().preservation.state === 'none') {
        <button
          nz-button
          nzType="primary"
          [nzLoading]="store.saving()"
          data-testid="cmx-preserve"
          (click)="preserve()"
        >
          {{ 'certifiedMail.preservation.send' | translate }}
        </button>
      }
    </section>
  `,
})
export class CmPreservationTabComponent {
  readonly detail = input.required<CertifiedMailMessageDetail>();
  readonly canWrite = input(false);

  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected color(): string {
    switch (this.detail().preservation.state) {
      case 'preserved':
        return 'green';
      case 'batched':
        return 'blue';
      case 'pending':
        return 'orange';
      default:
        return 'default';
    }
  }

  protected async preserve(): Promise<void> {
    const outcome = await this.store.preserve(this.detail().id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('certifiedMail.preservation.sent'));
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
    }
  }
}
