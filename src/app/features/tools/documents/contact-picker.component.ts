import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, debounceTime, distinctUntilChanged, map, of, Subject, switchMap } from 'rxjs';
import { ClientApiService } from '@core/api/client-api.service';
import { contactBillingAddress, contactDisplayName, ContactResource } from '@core/models';
import type { DocumentParty } from '@core/models/tool-documents.model';
import { TranslatePipe } from '@shared';

const RESULTS = 10;
const SEARCH_DELAY_MS = 300;

/**
 * Fills a customer or recipient from the contacts of the company. The form stays editable and keeps no link to the
 * contact. Without access to the contacts the search simply finds nothing.
 */
@Component({
  selector: 'app-tool-contact-picker',
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      class="picker"
      nzShowSearch
      nzServerSearch
      nzAllowClear
      [nzPlaceHolder]="'TOOLS.DOCUMENT.CONTACT_SEARCH' | translate"
      [attr.aria-label]="'TOOLS.DOCUMENT.CONTACT_SEARCH' | translate"
      [ngModel]="selected()"
      (ngModelChange)="pick($event)"
      (nzOnSearch)="search($event)"
      (nzOpenChange)="opened($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="name(contact)" />
      }
    </nz-select>
  `,
  styles: `
    .picker {
      width: 100%;
      margin-bottom: var(--ff-space-3);
    }
  `,
})
export class ToolContactPickerComponent {
  readonly picked = output<DocumentParty>();

  private readonly api = inject(ClientApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly terms = new Subject<string>();

  protected readonly contacts = signal<ContactResource[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly name = contactDisplayName;

  constructor() {
    this.terms
      .pipe(
        debounceTime(SEARCH_DELAY_MS),
        distinctUntilChanged(),
        switchMap((search) =>
          this.api.list({ search, per_page: RESULTS }).pipe(
            map((response) => response.data),
            catchError(() => of([])),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((contacts) => this.contacts.set(contacts));
  }

  protected search(term: string): void {
    this.terms.next(term.trim());
  }

  protected opened(open: boolean): void {
    if (open && this.contacts().length === 0) {
      this.search('');
    }
  }

  protected pick(id: string | null): void {
    this.selected.set(id);
    const contact = this.contacts().find((candidate) => candidate.id === id);
    if (contact === undefined) {
      return;
    }
    if (contactBillingAddress(contact) !== null) {
      this.emit(contact, contactBillingAddress(contact));
      return;
    }
    this.api
      .addresses(contact.id)
      .pipe(
        map((response) => response.data),
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((addresses) =>
        this.emit(
          contact,
          addresses.find((address) => address.type === 'billing') ?? addresses[0] ?? null,
        ),
      );
  }

  private emit(
    contact: ContactResource,
    address: {
      street?: string | null;
      house_number?: string | null;
      postal_code?: string | null;
      city?: string | null;
      country?: string | null;
    } | null,
  ): void {
    this.picked.emit({
      name: contactDisplayName(contact),
      street: address?.street ?? '',
      house_number: address?.house_number ?? '',
      postal_code: address?.postal_code ?? '',
      town: address?.city ?? '',
      country: (address?.country || contact.country || 'CH').toUpperCase(),
    });
  }
}
