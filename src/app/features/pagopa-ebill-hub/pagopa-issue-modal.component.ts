import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { PagoPaConfig, PagoPaDebtPosition } from '@core';
import { TranslatePipe } from '@shared';
import { PeAmountComponent, PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { PagoPaBoardStore } from './pagopa-ebill.stores';
import {
  amountToCents,
  feedbackOf,
  formatNoticeNumber,
  isPublishable,
  PeFeedback,
  todayIso,
} from './pagopa-ebill.util';

/**
 * Batch issuance of IUV payment notices: the drafts of the board are published to the national node (GPD/ACA) in one call, optionally with an
 * App IO message, and a new draft debt position can be created first (debtor, amount, due date, optionally an invoice).
 */
@Component({
  selector: 'app-pagopa-issue-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSwitchModule,
    PeAmountComponent,
    PeFeedbackComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <nz-modal
      [(nzVisible)]="visible"
      [nzTitle]="'PAGOPA.ISSUE.title' | translate"
      [nzFooter]="footer"
      [nzWidth]="720"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <app-pe-feedback [feedback]="feedback()" scope="PAGOPA"></app-pe-feedback>

        <h4>{{ 'PAGOPA.ISSUE.newDraft' | translate }}</h4>
        <form [formGroup]="form" class="grid-2" (ngSubmit)="createDraft()" data-test="draft-form">
          <div class="field">
            <label for="pe-debtor-name">{{ 'PAGOPA.FIELD.debtorName' | translate }}</label>
            <input nz-input id="pe-debtor-name" formControlName="debtor_full_name" />
          </div>
          <div class="field">
            <label for="pe-debtor-cf">{{ 'PAGOPA.FIELD.debtorFiscalCode' | translate }}</label>
            <input nz-input id="pe-debtor-cf" formControlName="debtor_fiscal_code" maxlength="16" />
          </div>
          <div class="field">
            <label for="pe-amount">{{ 'PAGOPA.FIELD.amount' | translate }}</label>
            <nz-input-number id="pe-amount" formControlName="amount" [nzMin]="0.01" [nzStep]="0.01" [nzPrecision]="2"></nz-input-number>
          </div>
          <div class="field">
            <label for="pe-due">{{ 'PAGOPA.FIELD.dueDate' | translate }}</label>
            <input nz-input id="pe-due" type="date" formControlName="due_date" />
          </div>
          <div class="field">
            <label for="pe-invoice">{{ 'PAGOPA.FIELD.invoiceId' | translate }}</label>
            <input nz-input id="pe-invoice" formControlName="invoice_id" />
          </div>
          <div class="field">
            <label for="pe-installments">{{ 'PAGOPA.FIELD.installments' | translate }}</label>
            <nz-input-number id="pe-installments" formControlName="installments" [nzMin]="1" [nzMax]="36" [nzStep]="1"></nz-input-number>
          </div>
        </form>
        <button nz-button data-test="create-draft" [disabled]="form.invalid || store.working() || !config()" (click)="createDraft()">
          {{ 'PAGOPA.ISSUE.createDraft' | translate }}
        </button>

        <h4 class="section-title">{{ 'PAGOPA.ISSUE.publishable' | translate }}</h4>
        @if (publishable().length === 0) {
          <p class="hint" data-test="no-drafts">{{ 'PAGOPA.ISSUE.noDrafts' | translate }}</p>
        } @else {
          <span nz-checkbox [ngModel]="allSelected()" (ngModelChange)="toggleAll($event)" data-test="select-all">
            {{ 'PAGOPA.ISSUE.selectAll' | translate }}
          </span>
          @for (notice of publishable(); track notice.id) {
            <div class="item-head" data-test="draft-row">
              <span nz-checkbox [ngModel]="selected().has(notice.id)" (ngModelChange)="toggle(notice.id, $event)">
                <span class="mono">{{ shortNotice(notice) }}</span> · {{ notice.debtor_full_name }}
              </span>
              <app-pe-amount [cents]="notice.amount_cents" [currency]="notice.currency"></app-pe-amount>
            </div>
          }
        }

        <div class="field">
          <span id="pe-notify-label">{{ 'PAGOPA.ISSUE.notifyAppIo' | translate }}</span>
          <nz-switch aria-labelledby="pe-notify-label" [(ngModel)]="notify" data-test="notify-app-io"></nz-switch>
        </div>
      </ng-container>
      <ng-template #footer>
        <button nz-button (click)="close()">{{ 'PAGOPA.BUTTON.close' | translate }}</button>
        <button
          nz-button
          nzType="primary"
          data-test="publish"
          [disabled]="selected().size === 0 || store.working() || !config()"
          [nzLoading]="store.working()"
          (click)="publish()"
        >
          {{ 'PAGOPA.ISSUE.publish' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class PagoPaIssueModalComponent {
  protected readonly store = inject(PagoPaBoardStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = model(false);
  readonly config = input<PagoPaConfig | null>(null);

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected notify = false;

  protected readonly publishable = computed(() =>
    (this.store.board()?.notices ?? []).filter((notice) => isPublishable(notice)),
  );
  protected readonly allSelected = computed(
    () => this.publishable().length > 0 && this.selected().size === this.publishable().length,
  );

  protected readonly form = this.fb.group({
    debtor_full_name: ['', [Validators.required, Validators.maxLength(160)]],
    debtor_fiscal_code: ['', [Validators.required, Validators.minLength(11), Validators.maxLength(16)]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    due_date: [todayIso(), Validators.required],
    invoice_id: [''],
    installments: [1, [Validators.required, Validators.min(1)]],
  });

  protected shortNotice(notice: PagoPaDebtPosition): string {
    return formatNoticeNumber(notice.notice_number);
  }

  protected toggle(id: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selected.set(next);
  }

  protected toggleAll(checked: boolean): void {
    this.selected.set(checked ? new Set(this.publishable().map((notice) => notice.id)) : new Set());
  }

  protected close(): void {
    this.visible.set(false);
    this.feedback.set(null);
  }

  /** Splits the amount into equal installments (the last one takes the rounding remainder). */
  protected installmentsOf(total: number, count: number, firstDue: string): { amount_cents: number; due_date: string }[] {
    if (count <= 1) {
      return [];
    }
    const base = Math.floor(total / count);
    const result: { amount_cents: number; due_date: string }[] = [];
    for (let index = 0; index < count; index += 1) {
      const due = new Date(`${firstDue}T00:00:00Z`);
      due.setUTCMonth(due.getUTCMonth() + index);
      result.push({
        amount_cents: index === count - 1 ? total - base * (count - 1) : base,
        due_date: due.toISOString().slice(0, 10),
      });
    }
    return result;
  }

  protected async createDraft(): Promise<void> {
    const config = this.config();
    if (this.form.invalid || !config) {
      return;
    }
    const value = this.form.getRawValue();
    const total = amountToCents(value.amount);
    const installments = this.installmentsOf(total, value.installments, value.due_date);
    const outcome = await this.store.createNotice({
      config_id: config.id,
      invoice_id: value.invoice_id || null,
      debtor_full_name: value.debtor_full_name,
      debtor_fiscal_code: value.debtor_fiscal_code.toUpperCase(),
      amount_cents: total,
      due_date: value.due_date,
      ...(installments.length > 0 ? { installments } : {}),
    });
    this.feedback.set(feedbackOf(outcome, 'PAGOPA.FEEDBACK.draftCreated'));
    if (outcome.ok) {
      this.form.reset({ due_date: todayIso(), amount: 0, installments: 1 });
    }
  }

  protected async publish(): Promise<void> {
    const config = this.config();
    if (!config) {
      return;
    }
    const outcome = await this.store.publish(config.id, [...this.selected()], this.notify);
    this.feedback.set(feedbackOf(outcome, 'PAGOPA.FEEDBACK.batchPublished'));
    if (outcome.ok) {
      this.selected.set(new Set());
    }
  }
}
