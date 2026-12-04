import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslator, SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { PortalProfile, PROFILE_CHANGE_FIELDS, ProfileChange, ProfileChangeField } from '../../domain/portal-extras.model';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const STATUS_COLORS: Record<string, string> = { pending: 'gold', approved: 'green', rejected: 'red' };

/**
 * `/supplier-area/profile`: the company data the buyer holds and the requests to change it. A change reaches the supplier
 * record only when the buyer approves it; the IBAN is shown masked (bank details have their own approval flow).
 */
@Component({
  selector: 'app-supplier-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, ReactiveFormsModule, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.PROFILE.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" (retry)="load()">
      @if (profile(); as data) {
        <dl class="data">
          <dt>{{ 'SUPPLIER_SELF.PROFILE.VAT' | st }}</dt>
          <dd>{{ data.vat_number }}</dd>
          <dt>{{ 'SUPPLIER_SELF.PROFILE.IBAN' | st }}</dt>
          <dd>{{ data.iban_masked }}</dd>
        </dl>

        <form [formGroup]="form" (ngSubmit)="submit()" class="change-form" novalidate>
          <h2>{{ 'SUPPLIER_SELF.PROFILE.REQUEST_CHANGE' | st }}</h2>
          @for (field of fields; track field) {
            <label>
              {{ 'SUPPLIER_SELF.PROFILE.FIELD.' + field | st }}
              <input [formControlName]="field" maxlength="190" />
            </label>
          }
          <label>
            {{ 'SUPPLIER_SELF.PROFILE.REASON' | st }}
            <textarea formControlName="reason" rows="2" maxlength="2000"></textarea>
          </label>
          <button nz-button nzType="primary" type="submit" [nzLoading]="saving()" [disabled]="form.invalid || !hasChanges()">
            {{ 'SUPPLIER_SELF.PROFILE.SEND' | st }}
          </button>
        </form>
      }

      @if (changes().length > 0) {
        <h2>{{ 'SUPPLIER_SELF.PROFILE.REQUESTS' | st }}</h2>
        <ul class="requests">
          @for (change of changes(); track change.id) {
            <li>
              <app-supplier-tag prefix="SUPPLIER_SELF.PROFILE.STATUS" [value]="change.status" [color]="statusColor(change.status)" />
              {{ fmt.dateTime(change.created_at) }}
              @for (entry of entries(change); track entry[0]) {
                <span class="entry">{{ 'SUPPLIER_SELF.PROFILE.FIELD.' + entry[0] | st }}: {{ entry[1] }}</span>
              }
              @if (change.decision_note) {
                <small>{{ change.decision_note }}</small>
              }
            </li>
          }
        </ul>
      }
    </app-supplier-state>
  `,
  styles: `
    .data {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
    }
    .change-form {
      display: grid;
      gap: 8px;
      max-width: 420px;
    }
    .requests {
      padding-left: 18px;
    }
    .entry {
      margin-left: 12px;
    }
    small {
      display: block;
      color: #8c8c8c;
    }
  `,
})
export class SupplierProfilePageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(FormBuilder);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly fields = PROFILE_CHANGE_FIELDS;
  protected readonly profile = signal<PortalProfile | null>(null);
  protected readonly changes = signal<ProfileChange[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    company_name: ['', [Validators.maxLength(190)]],
    email: ['', [Validators.email, Validators.maxLength(190)]],
    phone: ['', [Validators.maxLength(40)]],
    pec: ['', [Validators.email, Validators.maxLength(190)]],
    sdi_code: ['', [Validators.maxLength(7)]],
    reason: ['', [Validators.maxLength(2000)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected statusColor(status: string): string {
    return STATUS_COLORS[status] ?? 'default';
  }

  protected entries(change: ProfileChange): [string, string][] {
    return Object.entries(change.requested_values).map(([field, value]) => [field, String(value ?? '')]);
  }

  /** Only fields that differ from what the buyer holds are sent. */
  protected changedValues(): Partial<Record<ProfileChangeField, string>> {
    const current = this.profile();
    const value = this.form.getRawValue();
    const result: Partial<Record<ProfileChangeField, string>> = {};
    for (const field of PROFILE_CHANGE_FIELDS) {
      const entered = value[field].trim();
      if (entered !== '' && entered !== (current?.[field] ?? '')) {
        result[field] = entered;
      }
    }
    return result;
  }

  protected hasChanges(): boolean {
    return Object.keys(this.changedValues()).length > 0;
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.profile().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
    this.repository.profileChanges().subscribe({ next: (changes) => this.changes.set(changes), error: () => undefined });
  }

  protected submit(): void {
    if (!this.hasChanges()) {
      return;
    }
    this.saving.set(true);
    this.repository.requestProfileChange(this.changedValues(), this.form.getRawValue().reason.trim() || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.reset();
        this.message.success(this.translator.t('SUPPLIER_SELF.PROFILE.SENT'));
        this.load();
      },
      error: (cause: unknown) => {
        this.saving.set(false);
        this.message.error(this.errors.message(cause));
      },
    });
  }
}
