import { Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { ContactResource, contactDisplayName, CrmApiService } from '@core';

/** Customer picker (server side search over the CRM contacts): the customers of the contracts and subscriptions are contacts. */
@Component({
  selector: 'app-msp-customer-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="customer-select"
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.customer-select{width:100%;min-width:200px}'],
})
export class MspCustomerSelectComponent {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('msp-customer');
  readonly disabled = input(false);

  protected readonly contacts = signal<ContactResource[]>([]);

  constructor() {
    void this.search('');
  }

  protected label(contact: ContactResource): string {
    return contactDisplayName(contact);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getContacts({ search: term, per_page: 20 }));
      this.contacts.set(page.data);
    } catch {
      this.contacts.set([]);
    }
  }
}
