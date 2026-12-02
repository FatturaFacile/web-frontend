import { Component, computed, inject, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { FormsModule } from '@angular/forms';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import {
  CERTIFIED_MAIL_MODULE,
  CM_TRIAGE_STATUSES,
  saveBlob,
  shieldIcon,
  shieldTone,
  urgencyColor,
} from './certified-mail.util';
import { CmAttachmentsTabComponent } from './cm-attachments-tab.component';
import { CmNlpTabComponent } from './cm-nlp-tab.component';
import { CmPreservationTabComponent } from './cm-preservation-tab.component';
import { CmProofTabComponent } from './cm-proof-tab.component';
import { CmReplyModalComponent } from './cm-reply-modal.component';

/** Envelope inspector (Mod 306): legal and cryptographic proof, NLP extraction and deadlines, attachments, preservation. */
@Component({
  selector: 'app-cmx-envelope-drawer',
  imports: [
    TranslatePipe,
    CmAttachmentsTabComponent,
    CmNlpTabComponent,
    CmPreservationTabComponent,
    CmProofTabComponent,
    CmReplyModalComponent,
    NzButtonModule,
    NzDrawerModule,
    FormsModule,
    NzSelectModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <nz-drawer
      [nzVisible]="store.selectedId() !== null"
      [nzWidth]="drawerWidth"
      [nzTitle]="'certifiedMail.drawer.title' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="store.detailLoading()">
          @if (store.detail(); as detail) {
            <div data-testid="cmx-drawer">
              <h3 data-testid="cmx-drawer-subject">{{ detail.subject }}</h3>
              <p class="cmx-row-meta">
                <nz-tag>{{
                  'certifiedMail.providerType.' + detail.provider_type | translate
                }}</nz-tag>
                <nz-tag>{{
                  'certifiedMail.actCategory.' + detail.act_category | translate
                }}</nz-tag>
                @if (detail.urgency_level) {
                  <nz-tag [nzColor]="color()">{{
                    'certifiedMail.urgency.' + detail.urgency_level | translate
                  }}</nz-tag>
                }
                <span class="cmx-shield cmx-shield-{{ tone() }}">
                  <i [class]="icon()" aria-hidden="true"></i>
                  {{ 'certifiedMail.signatureStatus.' + detail.signature_status | translate }}
                </span>
                <nz-tag>{{
                  'certifiedMail.triageStatus.' + detail.triage_status | translate
                }}</nz-tag>
              </p>

              <div class="cmx-actions">
                @if (canWrite) {
                  <button
                    nz-button
                    nzType="primary"
                    data-testid="cmx-open-reply"
                    (click)="replyOpen.set(true)"
                  >
                    {{ 'certifiedMail.drawer.reply' | translate }}
                  </button>
                  <nz-select
                    style="min-width: 190px"
                    [ngModel]="detail.triage_status"
                    (ngModelChange)="triage($event)"
                    [attr.aria-label]="'certifiedMail.drawer.triage' | translate"
                    data-testid="cmx-triage"
                  >
                    @for (status of triageStatuses; track status) {
                      <nz-option
                        [nzValue]="status"
                        [nzLabel]="'certifiedMail.triageStatus.' + status | translate"
                      />
                    }
                  </nz-select>
                }
                <button
                  nz-button
                  data-testid="cmx-refresh-detail"
                  [nzLoading]="store.detailLoading()"
                  (click)="store.refresh()"
                >
                  {{ 'certifiedMail.inbox.refresh' | translate }}
                </button>
              </div>

              <nz-tabs>
                <nz-tab [nzTitle]="'certifiedMail.tab.proof' | translate">
                  <app-cm-proof-tab [detail]="detail" (download)="download($event)" />
                </nz-tab>
                <nz-tab [nzTitle]="'certifiedMail.tab.nlp' | translate">
                  <app-cm-nlp-tab [detail]="detail" [canWrite]="canWrite" />
                </nz-tab>
                <nz-tab [nzTitle]="'certifiedMail.tab.attachments' | translate">
                  <app-cm-attachments-tab [detail]="detail" />
                </nz-tab>
                <nz-tab [nzTitle]="'certifiedMail.tab.preservation' | translate">
                  <app-cm-preservation-tab [detail]="detail" [canWrite]="canWrite" />
                </nz-tab>
              </nz-tabs>
            </div>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>

    @if (store.detail(); as detail) {
      <app-cm-reply-modal [(open)]="replyOpen" [detail]="detail" />
    }
  `,
})
export class CmEnvelopeDrawerComponent {
  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(CERTIFIED_MAIL_MODULE);

  protected readonly triageStatuses = CM_TRIAGE_STATUSES;
  protected readonly replyOpen = signal(false);
  protected readonly drawerWidth = Math.min(
    760,
    typeof window === 'undefined' ? 760 : window.innerWidth,
  );

  protected readonly tone = computed(() =>
    shieldTone(this.store.detail()?.signature_status ?? 'missing_signature'),
  );
  protected readonly icon = computed(() => shieldIcon(this.tone()));
  protected readonly color = computed(() =>
    urgencyColor(this.store.detail()?.urgency_level ?? null),
  );
  protected close(): void {
    void this.store.select(null);
  }

  protected async download(kind: 'eml' | 'postacert' | 'daticert' | 'signature'): Promise<void> {
    const id = this.store.selectedId();
    if (id === null) {
      return;
    }
    const result = await this.store.downloadPart(id, kind);
    if (result.ok && result.blob !== null) {
      saveBlob(result.blob, result.filename);
    } else {
      this.message.error(this.i18n.translate(result.error ?? 'certifiedMail.error.generic'));
    }
  }

  protected async triage(status: (typeof CM_TRIAGE_STATUSES)[number]): Promise<void> {
    const id = this.store.selectedId();
    if (id === null) {
      return;
    }
    const outcome = await this.store.setTriage(id, status);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('certifiedMail.drawer.triageSaved'));
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
    }
  }
}
