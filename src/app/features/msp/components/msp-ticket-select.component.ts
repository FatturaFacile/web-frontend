import { Component, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { TicketApiService, TicketResource } from '@core';

/** Ticket picker (server side search over the helpdesk tickets). */
@Component({
  selector: 'app-msp-ticket-select',
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="ticket-select"
      [nzId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (ticket of tickets(); track ticket.id) {
        <nz-option
          [nzValue]="ticket.id"
          [nzLabel]="ticket.ticket_number + ' · ' + ticket.subject"
        ></nz-option>
      }
    </nz-select>
  `,
  styles: ['.ticket-select{width:100%;min-width:200px}'],
})
export class MspTicketSelectComponent {
  private readonly api = inject(TicketApiService);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('msp-ticket');

  protected readonly tickets = signal<TicketResource[]>([]);

  constructor() {
    void this.search('');
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getTickets({ q: term, per_page: 20 }));
      this.tickets.set(page.data);
    } catch {
      this.tickets.set([]);
    }
  }
}
