import { Component, inject, OnInit, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import {
  MSP_TICKET_PRIORITIES,
  MspAsset,
  MspPortalApiService,
  MspPortalTicketPayload,
  MspTicketPriority,
} from '@core';
import { TranslatePipe } from '@shared';
import { attempt, feedbackOf, MspFeedback } from '../../msp/msp.util';

/** Payload of the MSP ticket of the portal: only the assets the customer picked are sent. */
export function portalTicketPayload(
  subject: string,
  description: string,
  priority: MspTicketPriority,
  assetIds: readonly string[],
): MspPortalTicketPayload {
  return {
    subject: subject.trim(),
    description: description.trim(),
    priority,
    asset_ids: [...assetIds],
  };
}

/**
 * New support ticket of the customer with the IT assets it is about. It is shown only when the provider runs the MSP module
 * for the customer (the assets can be listed); otherwise it stays hidden and the generic request form is the only one.
 */
@Component({
  selector: 'app-portal-msp-ticket-form',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    @if (available()) {
      <nz-card
        class="gap"
        data-test="msp-ticket-card"
        [nzTitle]="'MSP.PORTAL.newTicketTitle' | translate"
      >
        @if (feedback(); as f) {
          <nz-alert
            class="gap"
            data-test="msp-ticket-feedback"
            nzShowIcon
            [nzType]="f.type"
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          />
        }
        <form [formGroup]="form" (submit)="submit($event)" novalidate class="form">
          <label for="msp-ticket-subject">{{ 'MSP.PORTAL.subject' | translate }}</label>
          <input nz-input id="msp-ticket-subject" maxlength="200" formControlName="subject" />

          <label for="msp-ticket-description">{{ 'MSP.PORTAL.problem' | translate }}</label>
          <textarea
            nz-input
            id="msp-ticket-description"
            rows="4"
            maxlength="5000"
            formControlName="description"
          ></textarea>

          <label for="msp-ticket-priority">{{ 'MSP.PORTAL.priority' | translate }}</label>
          <nz-select nzId="msp-ticket-priority" formControlName="priority">
            @for (priority of priorities; track priority) {
              <nz-option
                [nzValue]="priority"
                [nzLabel]="'MSP.V.ticket_priority.' + priority | translate"
              />
            }
          </nz-select>

          <label for="msp-ticket-assets">{{ 'MSP.PORTAL.affectedAssets' | translate }}</label>
          <nz-select
            nzMode="multiple"
            nzShowSearch
            nzId="msp-ticket-assets"
            data-test="msp-ticket-assets"
            formControlName="asset_ids"
          >
            @for (asset of assets(); track asset.id) {
              <nz-option
                [nzValue]="asset.id"
                [nzLabel]="asset.name + ' (' + asset.asset_tag + ')'"
              />
            }
          </nz-select>

          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="msp-ticket-send"
            [nzLoading]="sending()"
            [disabled]="form.invalid"
          >
            {{ 'MSP.PORTAL.send' | translate }}
          </button>
        </form>
      </nz-card>
    }
  `,
  styles: `
    .form {
      display: grid;
      gap: 8px;
      max-width: 640px;
    }
    .gap {
      display: block;
      margin-bottom: 12px;
    }
  `,
})
export class PortalMspTicketFormComponent implements OnInit {
  private readonly api = inject(MspPortalApiService);

  /** Emits the number of the ticket that was opened, so the page can refresh its list. */
  readonly created = output<string>();

  protected readonly priorities = MSP_TICKET_PRIORITIES;
  protected readonly assets = signal<MspAsset[]>([]);
  protected readonly available = signal(false);
  protected readonly sending = signal(false);
  protected readonly feedback = signal<MspFeedback | null>(null);

  protected readonly form = new FormGroup({
    subject: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(5000)],
    }),
    priority: new FormControl<MspTicketPriority>('medium', { nonNullable: true }),
    asset_ids: new FormControl<string[]>([], { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    try {
      this.assets.set((await firstValueFrom(this.api.listAssets())).data);
      this.available.set(true);
    } catch {
      this.available.set(false);
    }
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.sending.set(true);
    let number = '';
    const outcome = await attempt(async () => {
      const result = (
        await firstValueFrom(
          this.api.createTicket(
            portalTicketPayload(value.subject, value.description, value.priority, value.asset_ids),
          ),
        )
      ).data;
      number = result.ticket_number;
    });
    this.sending.set(false);
    if (outcome.ok) {
      this.feedback.set({
        type: 'success',
        key: 'MSP.PORTAL.ticketSent',
        params: { number },
        text: null,
      });
      this.form.reset({ subject: '', description: '', priority: 'medium', asset_ids: [] });
      this.created.emit(number);
    } else {
      this.feedback.set(feedbackOf(outcome, 'MSP.PORTAL.ticketSent'));
    }
  }
}
