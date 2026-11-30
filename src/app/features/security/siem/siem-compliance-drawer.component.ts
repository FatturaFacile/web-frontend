import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import {
  SIEM_JURISDICTIONS,
  SiemChainVerification,
  SiemJurisdiction,
} from '../../../core/models/siem.model';
import { SiemStore } from './siem.store';
import { downloadPackage, isoDay, journalActionKey, shortHash } from './siem.util';

/**
 * Compliance export and hash chain verification: one click checks the SHA-256 chain of the access log and of the personal data journal, and
 * generates the signed inspection package for the Garante Privacy (Italy, provvedimento 27/11/2008) or the IFPDT / nLPD (Switzerland, OFDo art. 4).
 */
@Component({
  selector: 'app-siem-compliance-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzRadioModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="640"
      [nzTitle]="'SIEM.COMPLIANCE.TITLE' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <div class="section-title">{{ 'SIEM.COMPLIANCE.VERIFY_TITLE' | translate }}</div>
        <p>{{ 'SIEM.COMPLIANCE.VERIFY_HELP' | translate }}</p>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="verify-chain"
          [nzLoading]="store.verifying()"
          (click)="verify()"
        >
          {{ 'SIEM.COMPLIANCE.VERIFY' | translate }}
        </button>

        @if (store.chain(); as chain) {
          <nz-alert
            class="feedback"
            data-test="chain-result"
            [nzType]="store.chainIntact() ? 'success' : 'error'"
            nzShowIcon
            [nzMessage]="
              (store.chainIntact()
                ? 'SIEM.COMPLIANCE.CHAIN_INTACT'
                : 'SIEM.COMPLIANCE.CHAIN_BROKEN'
              ) | translate
            "
            [nzDescription]="detail"
          ></nz-alert>
          <ng-template #detail>
            @for (item of chainItems(chain); track item.key) {
              <div [attr.data-test]="'chain-' + item.key">
                <strong>{{ item.label | translate }}</strong>:
                {{ 'SIEM.CHAIN.' + item.result.status.toUpperCase() | translate }} ·
                {{ 'SIEM.COMPLIANCE.RECORDS' | translate: { count: item.result.checked } }}
                @if (item.result.broken_at_sequence !== null) {
                  ·
                  {{
                    'SIEM.COMPLIANCE.BROKEN_AT'
                      | translate: { sequence: item.result.broken_at_sequence }
                  }}
                }
                @if (item.result.head_hash) {
                  <span class="muted mono">{{ short(item.result.head_hash) }}</span>
                }
              </div>
            }
          </ng-template>
        }

        <div class="section-title">{{ 'SIEM.COMPLIANCE.EXPORT_TITLE' | translate }}</div>
        <p>{{ 'SIEM.COMPLIANCE.EXPORT_HELP' | translate }}</p>
        <nz-radio-group
          [ngModel]="jurisdiction()"
          data-test="jurisdiction"
          (ngModelChange)="jurisdiction.set($event)"
        >
          @for (code of jurisdictions; track code) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-radio [nzValue]="code" [attr.data-test]="'jurisdiction-' + code">{{
              'SIEM.COMPLIANCE.JURISDICTION_' + code | translate
            }}</label>
          }
        </nz-radio-group>
        <p class="muted" data-test="regulation">
          {{ 'SIEM.COMPLIANCE.REGULATION_' + jurisdiction() | translate }}
        </p>
        <nz-range-picker
          [ngModel]="range()"
          data-test="export-range"
          (ngModelChange)="range.set($event ?? [])"
        ></nz-range-picker>
        <div class="admin-bar">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="generate-export"
            [nzLoading]="store.exporting()"
            (click)="generate()"
          >
            {{ 'SIEM.COMPLIANCE.GENERATE' | translate }}
          </button>
        </div>

        @if (store.exportPackage(); as pkg) {
          <nz-alert
            class="feedback"
            nzType="success"
            nzShowIcon
            data-test="export-ready"
            [nzMessage]="'SIEM.COMPLIANCE.EXPORT_READY' | translate"
            [nzDescription]="pkg.filename"
          ></nz-alert>
          <button nz-button type="button" data-test="download-export" (click)="save()">
            {{ 'SIEM.COMPLIANCE.DOWNLOAD' | translate }}
          </button>
        }

        @if (store.journal().length > 0) {
          <div class="section-title">{{ 'SIEM.COMPLIANCE.JOURNAL_TITLE' | translate }}</div>
          <ul class="origin-list" data-test="journal">
            @for (entry of store.journal(); track entry.id) {
              <li>
                <nz-tag>{{ actionLabel(entry.action) | translate }}</nz-tag>
                <span class="origin-name"
                  >{{ entry.subject_entity_type }} {{ entry.subject_entity_id ?? '' }}</span
                >
                <span class="muted">{{ entry.occurred_at | date: 'short' }}</span>
              </li>
            }
          </ul>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class SiemComplianceDrawerComponent {
  protected readonly store = inject(SiemStore);

  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly jurisdictions = SIEM_JURISDICTIONS;
  protected readonly jurisdiction = signal<SiemJurisdiction>('IT');
  protected readonly range = signal<Date[]>([]);

  protected async verify(): Promise<void> {
    await Promise.all([this.store.verifyChain(), this.store.loadJournal()]);
  }

  protected async generate(): Promise<void> {
    await this.store.generateExport({
      jurisdiction: this.jurisdiction(),
      from: isoDay(this.range()[0]),
      to: isoDay(this.range()[1]),
      administrator_access_only: true,
    });
  }

  protected save(): void {
    const pkg = this.store.exportPackage();
    if (pkg) {
      downloadPackage(pkg);
    }
  }

  protected chainItems(chain: {
    access_log: SiemChainVerification;
    personal_data_journal: SiemChainVerification;
  }): {
    key: string;
    label: string;
    result: SiemChainVerification;
  }[] {
    return [
      { key: 'access', label: 'SIEM.COMPLIANCE.ACCESS_CHAIN', result: chain.access_log },
      {
        key: 'journal',
        label: 'SIEM.COMPLIANCE.JOURNAL_CHAIN',
        result: chain.personal_data_journal,
      },
    ];
  }

  protected actionLabel = journalActionKey;
  protected short = shortHash;
}
