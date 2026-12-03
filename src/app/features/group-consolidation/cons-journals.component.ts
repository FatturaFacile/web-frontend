import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsJournal, ConsPhase, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  canPostJournal,
  CONS_MODULE,
  ConsJournalDraftLine,
  emptyJournalLine,
  enumKey,
  isJournalLineValid,
  journalBalance,
} from './group-consolidation.util';

/** Consolidation journals of the perimeter (numbered, by phase), the manual GAAP adjustments with their balance check, and the audit trail of the perimeter. */
@Component({
  selector: 'app-cons-journals',
  imports: [
    DatePipe,
    FormsModule,
    ConsAmountPipe,
    TranslatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.JOURNALS_TITLE' | translate }}</h3>
      <div class="actions">
        <nz-select
          nzAllowClear
          [nzPlaceHolder]="'CONS.UI.ALL_PHASES' | translate"
          [attr.aria-label]="'CONS.UI.COL_PHASE' | translate"
          [ngModel]="store.journalPhase()"
          (ngModelChange)="store.loadJournals($event ?? null)"
          data-testid="cons-journal-phase"
        >
          @for (option of store.dictionary()?.phases ?? []; track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
          }
        </nz-select>
        @if (editable()) {
          <button nz-button nzType="primary" (click)="newJournal()" data-testid="cons-journal-new">
            {{ 'CONS.UI.JOURNAL_NEW' | translate }}
          </button>
        }
      </div>
    </div>
    <nz-table
      [nzData]="store.journals()"
      [nzPageSize]="25"
      nzSize="small"
      data-testid="cons-journals-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_JOURNAL' | translate }}</th>
          <th>{{ 'CONS.UI.COL_PHASE' | translate }}</th>
          <th>{{ 'CONS.UI.COL_DESCRIPTION' | translate }}</th>
          <th class="num">{{ 'CONS.UI.COL_DEBIT' | translate }}</th>
          <th class="num">{{ 'CONS.UI.COL_CREDIT' | translate }}</th>
          <th>{{ 'CONS.UI.COL_ORIGIN' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (journal of store.journals(); track journal.id) {
          <tr data-testid="cons-journal-row">
            <td>{{ journal.number }}</td>
            <td>{{ phaseKey(journal.phase) | translate }}</td>
            <td>{{ journal.description }}</td>
            <td class="num">{{ journal.total_debit | consAmount }}</td>
            <td class="num">{{ journal.total_credit | consAmount }}</td>
            <td>
              <nz-tag [nzColor]="journal.is_automatic ? 'blue' : 'gold'">
                {{
                  (journal.is_automatic ? 'CONS.UI.ORIGIN_AUTOMATIC' : 'CONS.UI.ORIGIN_MANUAL')
                    | translate
                }}
              </nz-tag>
            </td>
            <td class="actions">
              <button
                nz-button
                nzSize="small"
                (click)="store.openJournal(journal.id)"
                data-testid="cons-journal-open"
              >
                {{ 'CONS.UI.OPEN' | translate }}
              </button>
              @if (editable() && !journal.is_automatic) {
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="confirmDelete(journal)"
                  data-testid="cons-journal-delete"
                >
                  {{ 'CONS.UI.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-drawer
      [nzVisible]="store.journalDetail() !== null"
      [nzTitle]="store.journalDetail()?.number ?? ''"
      [nzWidth]="860"
      (nzOnClose)="store.openJournal(null)"
    >
      <ng-container *nzDrawerContent>
        @if (store.journalDetail(); as detail) {
          <p>{{ detail.description }}</p>
          @if (detail.rationale) {
            <p class="hint">{{ detail.rationale }}</p>
          }
          <nz-table
            [nzData]="detail.lines ?? []"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="cons-journal-lines"
          >
            <thead>
              <tr>
                <th>{{ 'CONS.UI.COL_ACCOUNT' | translate }}</th>
                <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_DEBIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_CREDIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_FX_RATE' | translate }}</th>
                <th>{{ 'CONS.UI.COL_FORMULA' | translate }}</th>
                <th>{{ 'CONS.UI.COL_SOURCE' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of detail.lines ?? []; track line.id) {
                <tr [class.variance]="line.is_variance">
                  <td>{{ line.account_code }} {{ line.account_name }}</td>
                  <td>
                    {{ line.node_id === null ? '' : (store.nodeNames().get(line.node_id) ?? '') }}
                  </td>
                  <td class="num">{{ line.debit | consAmount }}</td>
                  <td class="num">{{ line.credit | consAmount }}</td>
                  <td class="num">{{ line.fx_rate | consAmount: 6 }}</td>
                  <td>
                    <code>{{ line.formula ?? '' }}</code>
                  </td>
                  <td>{{ line.source_ref ?? '' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="draftOpen()"
      [nzTitle]="'CONS.UI.JOURNAL_NEW' | translate"
      [nzOkText]="'CONS.UI.POST' | translate"
      [nzCancelText]="'CONS.UI.CANCEL' | translate"
      [nzOkDisabled]="!postable()"
      [nzOkLoading]="store.saving()"
      [nzWidth]="860"
      (nzOnOk)="post()"
      (nzOnCancel)="draftOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="cons-form" data-testid="cons-journal-form">
          <label for="cons-j-desc">{{ 'CONS.UI.COL_DESCRIPTION' | translate }}</label>
          <input
            nz-input
            id="cons-j-desc"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          />
          <label for="cons-j-rationale">{{ 'CONS.UI.JOURNAL_RATIONALE' | translate }}</label>
          <input
            nz-input
            id="cons-j-rationale"
            [ngModel]="rationale()"
            (ngModelChange)="rationale.set($event)"
          />
        </div>
        <nz-table [nzData]="draftLines()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'CONS.UI.COL_ACCOUNT' | translate }}</th>
              <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
              <th>{{ 'CONS.UI.COL_DEBIT' | translate }}</th>
              <th>{{ 'CONS.UI.COL_CREDIT' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (line of draftLines(); track $index; let i = $index) {
              <tr data-testid="cons-journal-draft-line" [class.invalid]="!lineValid(line)">
                <td>
                  <nz-select
                    nzShowSearch
                    nzSize="small"
                    [attr.aria-label]="'CONS.UI.COL_ACCOUNT' | translate"
                    [ngModel]="line.account_code"
                    (ngModelChange)="patchLine(i, { account_code: $event })"
                  >
                    @for (account of accounts(); track account.code) {
                      <nz-option
                        [nzValue]="account.code"
                        [nzLabel]="account.code + ' ' + (account.label_key | translate)"
                      />
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-select
                    nzAllowClear
                    nzSize="small"
                    [attr.aria-label]="'CONS.UI.COL_ENTITY' | translate"
                    [ngModel]="line.node_id"
                    (ngModelChange)="patchLine(i, { node_id: $event ?? null })"
                  >
                    @for (node of store.nodes(); track node.id) {
                      <nz-option [nzValue]="node.id" [nzLabel]="node.name" />
                    }
                  </nz-select>
                </td>
                <td>
                  <input
                    nz-input
                    nzSize="small"
                    inputmode="decimal"
                    [attr.aria-label]="'CONS.UI.COL_DEBIT' | translate"
                    [ngModel]="line.debit"
                    (ngModelChange)="patchLine(i, { debit: $event })"
                  />
                </td>
                <td>
                  <input
                    nz-input
                    nzSize="small"
                    inputmode="decimal"
                    [attr.aria-label]="'CONS.UI.COL_CREDIT' | translate"
                    [ngModel]="line.credit"
                    (ngModelChange)="patchLine(i, { credit: $event })"
                  />
                </td>
                <td>
                  <button nz-button nzSize="small" nzDanger (click)="removeLine(i)">
                    {{ 'CONS.UI.REMOVE' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="actions">
          <button nz-button (click)="addLine()" data-testid="cons-journal-add-line">
            {{ 'CONS.UI.JOURNAL_ADD_LINE' | translate }}
          </button>
          <span data-testid="cons-journal-balance" [class.unbalanced]="!balance().balanced">
            {{ 'CONS.UI.COL_DEBIT' | translate }} {{ balance().debit | consAmount }} ·
            {{ 'CONS.UI.COL_CREDIT' | translate }} {{ balance().credit | consAmount }} ·
            {{ 'CONS.UI.JOURNAL_DIFFERENCE' | translate }} {{ balance().difference | consAmount }}
          </span>
        </div>
      </ng-container>
    </nz-modal>

    <h3 class="audit">{{ 'CONS.UI.AUDIT_TRAIL' | translate }}</h3>
    <nz-table
      [nzData]="store.audit()"
      [nzPageSize]="10"
      nzSize="small"
      data-testid="cons-audit-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_DATE' | translate }}</th>
          <th>{{ 'CONS.UI.COL_USER' | translate }}</th>
          <th>{{ 'CONS.UI.COL_ACTION' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (event of store.audit(); track event.id) {
          <tr>
            <td>{{ event.created_at | date: 'short' }}</td>
            <td>{{ event.user_name ?? '' }}</td>
            <td>{{ 'CONS.UI.AUDIT_' + event.action.toUpperCase() | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.actions{display:flex;gap:8px;align-items:center}.num{text-align:right;white-space:nowrap}.cons-form{display:grid;grid-template-columns:200px 1fr;gap:10px 12px;align-items:center;margin-bottom:12px}.hint{opacity:.7}.variance td{background:var(--ant-color-warning-bg,#fffbe6)}.invalid td{background:var(--ant-color-error-bg,#fff2f0)}.unbalanced{color:var(--ant-color-error,#ff4d4f)}.audit{margin-top:32px}nz-select{min-width:200px}code{white-space:pre-wrap}',
  ],
})
export class ConsJournalsComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  private readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly editable = computed(() => this.canWrite && !this.store.locked());
  protected readonly draftOpen = signal(false);
  protected readonly description = signal('');
  protected readonly rationale = signal('');
  protected readonly draftLines = signal<ConsJournalDraftLine[]>([]);
  protected readonly balance = computed(() => journalBalance(this.draftLines()));
  protected readonly postable = computed(() =>
    canPostJournal(this.description(), this.draftLines()),
  );
  protected readonly accounts = computed(() => this.store.coaPresets()[0]?.accounts ?? []);

  ngOnInit(): void {
    void this.store.loadJournals(null);
    void this.store.loadAudit();
    void this.store.loadCoaPresets();
  }

  protected phaseKey(phase: ConsPhase): string {
    return enumKey('PHASE', phase);
  }

  protected lineValid(line: ConsJournalDraftLine): boolean {
    return isJournalLineValid(line);
  }

  protected newJournal(): void {
    this.description.set('');
    this.rationale.set('');
    this.draftLines.set([emptyJournalLine(), emptyJournalLine()]);
    this.draftOpen.set(true);
  }

  protected addLine(): void {
    this.draftLines.update((lines) => [...lines, emptyJournalLine()]);
  }

  protected removeLine(index: number): void {
    this.draftLines.update((lines) => lines.filter((_, i) => i !== index));
  }

  protected patchLine(index: number, change: Partial<ConsJournalDraftLine>): void {
    this.draftLines.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, ...change } : line)),
    );
  }

  protected async post(): Promise<void> {
    if (!this.postable()) {
      return;
    }

    const lines = this.draftLines().map((line) => ({
      account_code: line.account_code,
      node_id: line.node_id,
      debit: line.debit === '' ? '0' : line.debit,
      credit: line.credit === '' ? '0' : line.credit,
    }));

    if (
      await this.store.postJournal({
        description: this.description().trim(),
        rationale: this.rationale().trim(),
        lines,
      })
    ) {
      this.draftOpen.set(false);
      this.message.success(this.i18n.translate('CONS.UI.POSTED'));
      void this.store.loadAudit();
    }
  }

  protected confirmDelete(journal: ConsJournal): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_DELETE_JOURNAL', { number: journal.number }),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.DELETE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.deleteJournal(journal.id)) {
          this.message.success(this.i18n.translate('CONS.UI.DELETED'));
        }
      },
    });
  }
}
