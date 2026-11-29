import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { ContactResource, contactDisplayName, CrmApiService } from '@core';
import { TranslatePipe } from '@shared';
import { failureOf } from './olive-mill.util';

/**
 * Farmer picker: server side search over the contacts, and a quick create (name, phone, fiscal code) for the farmer who comes to the scale for the
 * first time. The chosen contact id is the two-way `value`; the phone of the contact is announced for the SMS reminder.
 */
@Component({
  selector: 'app-olive-mill-farmer-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <div class="farmer-row">
      <nz-select
        nzShowSearch
        nzServerSearch
        nzAllowClear
        class="farmer-select"
        [nzId]="inputId()"
        [ngModel]="value()"
        (ngModelChange)="pick($event ?? null)"
        (nzOnSearch)="search($event)"
      >
        @for (contact of contacts(); track contact.id) {
          <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
        }
      </nz-select>
      <button
        nz-button
        type="button"
        data-test="farmer-quick-create"
        (click)="creating.set(!creating())"
      >
        {{ 'oliveMill.action.quickCreateFarmer' | translate }}
      </button>
    </div>

    @if (creating()) {
      <form class="quick-form" [formGroup]="form" (ngSubmit)="create()">
        <input
          nz-input
          formControlName="name"
          [placeholder]="'oliveMill.field.farmerName' | translate"
          data-test="farmer-name"
        />
        <input
          nz-input
          formControlName="phone"
          [placeholder]="'oliveMill.field.phone' | translate"
        />
        <input
          nz-input
          formControlName="fiscal_code"
          [placeholder]="'oliveMill.field.fiscalCode' | translate"
        />
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="farmer-create"
          [disabled]="form.invalid"
        >
          {{ 'oliveMill.action.save' | translate }}
        </button>
        @if (failure(); as key) {
          <span class="error">{{ key | translate }}</span>
        }
      </form>
    }
  `,
  styles: [
    '.farmer-row{display:flex;gap:8px}.farmer-select{flex:1;min-width:0}.quick-form{display:grid;gap:8px;margin-top:8px}.error{color:#f5222d}',
  ],
})
export class OliveMillFarmerSelectComponent {
  private readonly api = inject(CrmApiService);
  private readonly fb = inject(FormBuilder);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('om-farmer');
  /** The phone of the picked or created farmer, to prefill the SMS number. */
  readonly phoneKnown = output<string | null>();

  protected readonly contacts = signal<ContactResource[]>([]);
  protected readonly creating = signal(false);
  protected readonly failure = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(160)]],
    phone: [''],
    fiscal_code: [''],
  });

  constructor() {
    void this.search('');
  }

  protected label(contact: ContactResource): string {
    return contactDisplayName(contact);
  }

  protected pick(id: string | null): void {
    this.value.set(id);
    this.phoneKnown.emit(this.contacts().find((contact) => contact.id === id)?.phone ?? null);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getContacts({ search: term, per_page: 20 }));
      this.contacts.set(page.data);
    } catch {
      this.contacts.set([]);
    }
  }

  protected async create(): Promise<void> {
    const { name, phone, fiscal_code } = this.form.getRawValue();
    try {
      const created = (
        await firstValueFrom(
          this.api.createContact({
            type: 'supplier',
            country: 'IT',
            company_name: name,
            first_name: null,
            last_name: null,
            email: null,
            phone: phone === '' ? null : phone,
            vat_number: null,
            fiscal_code: fiscal_code === '' ? null : fiscal_code,
            uid_number: null,
            sdi_code: null,
            pec: null,
            iban: null,
            qr_iban: null,
            payment_terms_days: null,
          }),
        )
      ).data;
      this.contacts.update((list) => [created, ...list]);
      this.failure.set(null);
      this.creating.set(false);
      this.form.reset();
      this.pick(created.id);
    } catch (error) {
      this.failure.set(failureOf(error).errorKey);
    }
  }
}
