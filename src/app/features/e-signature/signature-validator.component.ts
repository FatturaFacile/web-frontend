import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import {
  ESIG_VALIDATOR_EXTENSIONS,
  EsigValidatedSigner,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  certificateCurrentlyValid,
  ESIG_CONFIGURE_MODULE,
  levelColor,
  validatorVerdict,
  ValidatorVerdict,
} from './e-signature.util';
import { SignatureValidatorStore } from './signature-validator.store';

/**
 * Signature validator: drop any signed file (.pdf, .p7m, .xml, .p7s) and see whether its signatures hold: the validity banner,
 * the integrity of the content, the timestamp, the match with the EU LOTL (eIDAS) and Swiss TSL (ZertES) trust lists, the
 * certificate chain of every signer and the warnings. The trust list panel shows how fresh the anchors are; administrators
 * can refresh them.
 */
@Component({
  selector: 'app-signature-validator',
  imports: [
    DatePipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzIconModule,
    NzSpinModule,
    NzTagModule,
    NzUploadModule,
  ],
  providers: [SignatureValidatorStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.SIGNATURES_VALIDATOR' | translate"></app-page-header>

    <p class="intro">{{ 'signatures.validator.intro' | translate }}</p>

    <nz-upload
      nzType="drag"
      [nzAccept]="accept"
      [nzDisabled]="store.validating()"
      [nzShowUploadList]="false"
      [nzBeforeUpload]="beforeUpload"
    >
      <p class="ant-upload-drag-icon"><nz-icon nzType="inbox" /></p>
      <p class="ant-upload-text">{{ 'signatures.validator.dropHint' | translate }}</p>
      <p class="ant-upload-hint">{{ 'signatures.validator.dropFormats' | translate }}</p>
    </nz-upload>

    @if (store.error(); as failure) {
      <nz-alert
        class="block"
        nzType="error"
        nzShowIcon
        [nzMessage]="failure | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.validating()">
      @if (store.report(); as report) {
        <nz-alert
          class="block verdict"
          data-testid="validator-verdict"
          [nzType]="alertType()"
          nzShowIcon
          [nzMessage]="'signatures.validator.verdict.' + verdict() | translate"
          [nzDescription]="'signatures.validator.verdictHint.' + verdict() | translate"
        ></nz-alert>

        <nz-card class="block" [nzTitle]="'signatures.validator.summary' | translate">
          <dl class="facts">
            <dt>{{ 'signatures.validator.file' | translate }}</dt>
            <dd>{{ report.file_name }}</dd>
            <dt>{{ 'signatures.validator.sha256' | translate }}</dt>
            <dd class="mono">{{ report.file_sha256 }}</dd>
            <dt>{{ 'signatures.validator.formatLabel' | translate }}</dt>
            <dd>{{ 'signatures.validator.format.' + report.signature_format | translate }}</dd>
            <dt>{{ 'signatures.validator.detectedLevel' | translate }}</dt>
            <dd>
              @if (report.signature_level_detected; as level) {
                <nz-tag [nzColor]="levelColor(level)">{{ level }}</nz-tag>
                {{ 'signatures.levelLong.' + level | translate }}
              } @else {
                {{ 'signatures.validator.levelNone' | translate }}
              }
            </dd>
            <dt>{{ 'signatures.validator.integrity' | translate }}</dt>
            <dd>
              <nz-tag [nzColor]="report.integrity_intact ? 'green' : 'red'">{{
                (report.integrity_intact
                  ? 'signatures.validator.integrityOk'
                  : 'signatures.validator.integrityBroken'
                ) | translate
              }}</nz-tag>
            </dd>
            <dt>{{ 'signatures.validator.timestamp' | translate }}</dt>
            <dd>
              <nz-tag [nzColor]="timestampColor(report.timestamp_valid)">{{
                timestampKey(report.timestamp_valid) | translate
              }}</nz-tag>
            </dd>
            <dt>{{ 'signatures.validator.jurisdiction' | translate }}</dt>
            <dd>
              <nz-tag [nzColor]="report.jurisdiction_compliance.eidas ? 'green' : 'default'">
                {{ 'signatures.validator.eidas' | translate }}:
                {{
                  (report.jurisdiction_compliance.eidas
                    ? 'signatures.validator.compliant'
                    : 'signatures.validator.notCompliant'
                  ) | translate
                }}
              </nz-tag>
              <nz-tag [nzColor]="report.jurisdiction_compliance.zertes ? 'green' : 'default'">
                {{ 'signatures.validator.zertes' | translate }}:
                {{
                  (report.jurisdiction_compliance.zertes
                    ? 'signatures.validator.compliant'
                    : 'signatures.validator.notCompliant'
                  ) | translate
                }}
              </nz-tag>
            </dd>
          </dl>
        </nz-card>

        @if (report.warnings.length > 0) {
          <nz-card class="block" [nzTitle]="'signatures.validator.warnings' | translate">
            <ul class="warnings" data-testid="validator-warnings">
              @for (code of report.warnings; track code) {
                <li>{{ 'signatures.validator.warning.' + code | translate }}</li>
              }
            </ul>
          </nz-card>
        }

        <nz-card class="block" [nzTitle]="'signatures.validator.signers' | translate">
          @for (signer of report.signers; track signer.serial_number; let index = $index) {
            <details class="signer" [open]="index === 0">
              <summary>
                <strong>{{ signer.subject_dn }}</strong>
                @if (signer.qualified) {
                  <nz-tag nzColor="purple">{{
                    'signatures.validator.qualified' | translate
                  }}</nz-tag>
                }
                @if (signer.trust_anchor_match; as source) {
                  <nz-tag nzColor="green">{{
                    'signatures.validator.source.' + source | translate
                  }}</nz-tag>
                } @else {
                  <nz-tag nzColor="orange">{{
                    'signatures.validator.noTrustAnchor' | translate
                  }}</nz-tag>
                }
                @if (!currentlyValid(signer)) {
                  <nz-tag nzColor="red">{{
                    'signatures.validator.certOutOfDate' | translate
                  }}</nz-tag>
                }
              </summary>
              <dl class="facts">
                <dt>{{ 'signatures.validator.serial' | translate }}</dt>
                <dd class="mono">{{ signer.serial_number }}</dd>
                <dt>{{ 'signatures.validator.issuer' | translate }}</dt>
                <dd>{{ signer.issuer_dn }}</dd>
                <dt>{{ 'signatures.validator.validity' | translate }}</dt>
                <dd>
                  {{ signer.valid_from | date: 'dd.MM.yyyy' }} –
                  {{ signer.valid_to | date: 'dd.MM.yyyy' }}
                </dd>
                <dt>{{ 'signatures.validator.signingTime' | translate }}</dt>
                <dd>
                  @if (signer.signing_time) {
                    {{ signer.signing_time | date: 'dd.MM.yyyy HH:mm' }}
                  } @else {
                    –
                  }
                </dd>
                <dt>{{ 'signatures.validator.keyUsage' | translate }}</dt>
                <dd>{{ signer.key_usage.join(', ') || '–' }}</dd>
                <dt>{{ 'signatures.validator.qcStatements' | translate }}</dt>
                <dd>{{ signer.qc_statements.join(', ') || '–' }}</dd>
              </dl>
              <h4 class="chain-title">{{ 'signatures.validator.chain' | translate }}</h4>
              <ol class="chain">
                @for (link of signer.chain; track $index; let depth = $index) {
                  <li [style.margin-left.px]="depth * 16">
                    <span class="mono">{{ link.subject_dn }}</span>
                    <span class="muted">
                      {{ 'signatures.validator.issuer' | translate }}: {{ link.issuer_dn }} ·
                      {{ 'signatures.validator.serial' | translate }}: {{ link.serial_number }}
                    </span>
                  </li>
                }
              </ol>
            </details>
          } @empty {
            <p class="muted">{{ 'signatures.validator.noSigners' | translate }}</p>
          }
        </nz-card>
      }
    </nz-spin>

    @if (store.file() !== null) {
      <button nz-button type="button" class="block" (click)="store.reset()">
        {{ 'signatures.validator.reset' | translate }}
      </button>
    }

    <nz-card class="block" [nzTitle]="'signatures.validator.trustTitle' | translate">
      <nz-spin [nzSpinning]="store.trustLoading()">
        @if (store.trustError(); as failure) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="failure | translate"></nz-alert>
        }
        <ul class="trust" data-testid="trust-lists">
          @for (list of store.trustLists(); track list.source) {
            <li>
              <strong>{{ 'signatures.validator.source.' + list.source | translate }}</strong>
              <span>{{
                'signatures.validator.trustAnchors' | translate: { count: list.anchors_count }
              }}</span>
              @if (list.synced_at) {
                <span class="muted">{{
                  'signatures.validator.trustSyncedAt'
                    | translate: { date: (list.synced_at | date: 'dd.MM.yyyy HH:mm') ?? '' }
                }}</span>
              } @else {
                <nz-tag nzColor="orange">{{
                  'signatures.validator.trustNever' | translate
                }}</nz-tag>
              }
            </li>
          } @empty {
            @if (!store.trustLoading()) {
              <li class="muted">{{ 'signatures.validator.trustEmpty' | translate }}</li>
            }
          }
        </ul>
        @if (canSync) {
          <button
            nz-button
            nzType="primary"
            type="button"
            data-testid="trust-sync"
            [nzLoading]="store.syncing()"
            (click)="sync()"
          >
            {{ 'signatures.validator.trustSync' | translate }}
          </button>
        }
      </nz-spin>
    </nz-card>
  `,
  styles: `
    .intro {
      color: var(--ant-color-text-secondary, #6b7280);
      max-width: 760px;
    }

    .block {
      display: block;
      margin-top: 16px;
    }

    .facts {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: 6px 16px;
      margin: 0;
    }

    .facts dt {
      font-weight: 600;
    }

    .facts dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .mono {
      font-family: ui-monospace, monospace;
      font-size: 12px;
    }

    .muted {
      color: var(--ant-color-text-secondary, #6b7280);
      font-size: 12px;
    }

    .warnings {
      margin: 0;
      padding-left: 20px;
    }

    .signer {
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 8px;
    }

    .signer summary {
      cursor: pointer;
    }

    .chain-title {
      margin: 12px 0 4px;
    }

    .chain {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .chain li {
      display: flex;
      flex-direction: column;
      padding: 4px 0;
    }

    .trust {
      list-style: none;
      margin: 0 0 12px;
      padding: 0;
    }

    .trust li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding: 4px 0;
    }
  `,
})
export class SignatureValidatorComponent implements OnInit {
  protected readonly store = inject(SignatureValidatorStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  protected readonly canSync = inject(PermissionsService).canWrite(ESIG_CONFIGURE_MODULE);

  protected readonly accept = ESIG_VALIDATOR_EXTENSIONS.join(',');
  protected readonly levelColor = levelColor;

  protected readonly verdict = computed<ValidatorVerdict>(() => {
    const report = this.store.report();
    return report === null ? 'invalid' : validatorVerdict(report);
  });
  protected readonly alertType = computed<'success' | 'warning' | 'error'>(() => {
    switch (this.verdict()) {
      case 'valid':
        return 'success';
      case 'warnings':
        return 'warning';
      default:
        return 'error';
    }
  });

  protected readonly beforeUpload = (file: NzUploadFile): boolean => {
    void this.store.validate(file as unknown as File);

    return false;
  };

  ngOnInit(): void {
    void this.store.init();
  }

  protected currentlyValid(signer: EsigValidatedSigner): boolean {
    return certificateCurrentlyValid(signer);
  }

  protected timestampKey(valid: boolean | null): string {
    if (valid === null) {
      return 'signatures.validator.timestampNone';
    }
    return valid ? 'signatures.validator.timestampValid' : 'signatures.validator.timestampInvalid';
  }

  protected timestampColor(valid: boolean | null): string {
    if (valid === null) {
      return 'default';
    }
    return valid ? 'green' : 'red';
  }

  protected async sync(): Promise<void> {
    const outcome = await this.store.syncTrustLists();
    if (outcome.ok) {
      this.message.success(this.i18n.instant('signatures.validator.trustSynced'));
    }
  }
}
