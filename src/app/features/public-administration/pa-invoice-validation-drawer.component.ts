import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PaInvoiceValidation, PublicAdministrationApiService } from '@core';
import { TranslatePipe } from '@shared';
import { PaFieldTarget } from './pa-invoice.form';
import { refusalText } from './nso.util';
import { PaIssueView, sortedIssueViews } from './pa-validation.util';

/** A field the user chose to go to: the target (customer, invoice or line field) and the line it concerns. */
export interface PaFieldSelection {
  target: PaFieldTarget;
  line: number | null;
}

/**
 * Pre-send check of a PA invoice (issue #285): the blocking rules the API found, the FatturaPA schema violations and
 * the valid state. Messages are the ones the API localised; the labels are `PA.UI.validation.*` keys.
 */
@Component({
  selector: 'app-pa-invoice-validation-drawer',
  imports: [NzAlertModule, NzButtonModule, NzDrawerModule, NzTagModule, TranslatePipe],
  styles: [
    '.issues { list-style: none; margin: 0 0 var(--space-3, 12px); padding: 0; }',
    '.issues li { display: flex; gap: var(--space-2, 8px); align-items: baseline; justify-content: space-between; padding: var(--space-2, 8px) 0; border-bottom: 1px solid var(--border-color, rgba(0, 0, 0, 0.08)); }',
    '.issues .text { flex: 1; }',
    '.line { margin-right: var(--space-2, 8px); font-weight: 600; }',
    '.schema li { font-family: monospace; font-size: 12px; }',
    '.actions { display: flex; gap: var(--space-2, 8px); margin-top: var(--space-3, 12px); }',
    'nz-alert { margin-bottom: var(--space-3, 12px); display: block; }',
  ],
  template: `
    <nz-drawer
      [nzVisible]="invoiceId() !== null"
      nzWidth="560"
      [nzTitle]="'PA.UI.validation.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (loading()) {
          <p role="status" data-testid="pa-validation-running">
            {{ 'PA.UI.validation.running' | translate }}
          </p>
        } @else if (error(); as text) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
            data-testid="pa-validation-error"
          />
        } @else if (result(); as r) {
          <p>
            <nz-tag nzColor="blue" data-testid="pa-validation-format">{{
              'PA.UI.invoice.format_badge' | translate: { format: r.format }
            }}</nz-tag>
          </p>

          @if (!r.public_administration) {
            <p data-testid="pa-validation-not-pa">{{ 'PA.UI.validation.not_pa' | translate }}</p>
          }

          @if (r.valid) {
            <nz-alert
              nzType="success"
              nzShowIcon
              data-testid="pa-validation-valid"
              [nzMessage]="'PA.UI.validation.valid' | translate"
            />
          } @else {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-testid="pa-validation-blocked"
              [nzMessage]="'PA.UI.validation.blocked' | translate: { count: blockingCount() }"
            />
          }

          @if (views().length > 0) {
            <h4>{{ 'PA.UI.validation.blocking_errors' | translate }}</h4>
            <ul class="issues" data-testid="pa-validation-issues">
              @for (view of views(); track $index) {
                <li data-testid="pa-validation-issue">
                  <span class="text">
                    @if (view.line !== null) {
                      <span class="line">{{
                        'PA.UI.validation.line' | translate: { line: view.line }
                      }}</span>
                    }
                    {{ view.message }}
                  </span>
                  @if (view.target.kind !== 'none') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-testid="pa-validation-goto"
                      (click)="goTo(view)"
                    >
                      {{ 'PA.UI.validation.fix_field' | translate }}
                    </button>
                  }
                </li>
              }
            </ul>
          }

          @if (r.schema_errors.length > 0) {
            <h4>{{ 'PA.UI.validation.schema_errors' | translate }}</h4>
            <ul class="issues schema" data-testid="pa-validation-schema">
              @for (message of r.schema_errors; track $index) {
                <li>{{ message }}</li>
              }
            </ul>
          }
        }

        <div class="actions">
          <button
            nz-button
            type="button"
            data-testid="pa-validation-recheck"
            [disabled]="loading()"
            (click)="check()"
          >
            {{ 'PA.UI.validation.recheck' | translate }}
          </button>
          <button nz-button type="button" (click)="closed.emit()">
            {{ 'PA.UI.validation.close' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PaInvoiceValidationDrawerComponent {
  private readonly api = inject(PublicAdministrationApiService);

  /** The invoice to check; the drawer is open while it is set. */
  readonly invoiceId = input<string | null>(null);
  readonly closed = output<void>();
  readonly fieldSelected = output<PaFieldSelection>();
  /** Emits the verdict of every check (the invoice list can show the state). */
  readonly checked = output<PaInvoiceValidation>();

  protected readonly loading = signal(false);
  protected readonly result = signal<PaInvoiceValidation | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly views = computed<PaIssueView[]>(() =>
    sortedIssueViews(this.result()?.issues ?? []),
  );
  protected readonly blockingCount = computed(
    () => (this.result()?.issues.length ?? 0) + (this.result()?.schema_errors.length ?? 0),
  );

  constructor() {
    effect(() => {
      const id = this.invoiceId();
      this.result.set(null);
      this.error.set(null);
      if (id !== null) {
        this.check();
      }
    });
  }

  protected check(): void {
    const id = this.invoiceId();
    if (id === null) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.validateInvoice(id).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.result.set(response.data);
        this.checked.emit(response.data);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(refusalText(error));
      },
    });
  }

  protected goTo(view: PaIssueView): void {
    this.fieldSelected.emit({ target: view.target, line: view.line });
  }
}
