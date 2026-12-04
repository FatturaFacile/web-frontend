import { Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { ContactResource, contactDisplayName, CrmApiService } from '@core';

/** Customer picker with server side search: the customer of a job order is a contact of the CRM. */
@Component({
  selector: 'app-job-cost-customer-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="jobcost-select"
      [nzId]="inputId()"
      [attr.data-test]="testId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.jobcost-select { width: 100%; min-width: 220px; }'],
})
export class JobCostCustomerSelectComponent {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly testId = input<string>('jobcost-customer');
  readonly inputId = input<string>('jobcost-customer-select');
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
