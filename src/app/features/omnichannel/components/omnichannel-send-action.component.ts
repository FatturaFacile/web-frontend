import { Component, computed, effect, inject, Injector, input, signal, untracked } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelEntityType, OmnichannelMessage, OmnichannelThread } from '../models/omnichannel.models';
import { OMNICHANNEL_MODULE, statusColor } from '../omnichannel.util';
import { OmnichannelEntityDrawerComponent } from './omnichannel-entity-drawer.component';

/**
 * Quick action for the detail views of invoices, quotes, appointments, sales orders, tickets and customers: the
 * "Send via WhatsApp / Telegram / SMS" button, the delivery status badge of the latest message sent for the record and
 * the omnichannel drawer. Hidden for users without access to the omnichannel module.
 */
@Component({
  selector: 'app-omnichannel-send-action',
  imports: [NzButtonModule, NzTagModule, TranslatePipe, OmnichannelEntityDrawerComponent],
  template: `
    @if (allowed()) {
      <span class="action">
        <button nz-button type="button" (click)="drawerOpen.set(true)" data-testid="omnichannel-send">
          <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
          {{ 'OMNICHANNEL.ACTION.SEND_VIA' | translate }}
        </button>
        @if (latestStatus(); as status) {
          <nz-tag [nzColor]="color()" data-testid="omnichannel-status">
            {{ 'OMNICHANNEL.STATUS.' + status.toUpperCase() | translate }}
          </nz-tag>
        }
      </span>
      <app-omnichannel-entity-drawer
        [entityType]="entityType()"
        [entityId]="entityId()"
        [open]="drawerOpen()"
        (closed)="onClosed()"
        (dispatched)="onDispatched($event)"
      />
    }
  `,
  styles: `
    .action {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
  `,
})
export class OmnichannelSendActionComponent {
  // Resolved on first use so hosts that never show the action (no access to the module) need no HTTP client.
  private readonly injector = inject(Injector);
  private readonly permissions = inject(PermissionsService);

  readonly entityType = input.required<OmnichannelEntityType>();
  readonly entityId = input.required<string>();
  /** Loads and shows the delivery status badge; lists turn it off to avoid one request per row. */
  readonly showStatus = input(true);

  protected readonly drawerOpen = signal(false);
  private readonly thread = signal<OmnichannelThread | null>(null);
  private readonly sent = signal<OmnichannelMessage | null>(null);

  protected readonly allowed = computed(() => this.permissions.canRead(OMNICHANNEL_MODULE));
  protected readonly latestStatus = computed(() => this.sent()?.delivery_status ?? this.thread()?.last_message_status ?? null);
  protected readonly color = computed(() => {
    const status = this.latestStatus();
    return status === null ? 'default' : statusColor(status);
  });

  constructor() {
    effect(() => {
      const id = this.entityId();
      if (id && this.allowed() && this.showStatus()) {
        untracked(() => this.refresh());
      }
    });
  }

  protected onClosed(): void {
    this.drawerOpen.set(false);
    if (this.showStatus()) {
      this.refresh();
    }
  }

  protected onDispatched(message: OmnichannelMessage): void {
    this.sent.set(message);
  }

  private refresh(): void {
    this.injector
      .get(OmnichannelApiService)
      .getThreads({ linked_entity_type: this.entityType(), linked_entity_id: this.entityId(), per_page: 1 })
      .subscribe({
        next: (response) => {
          this.thread.set(response.data[0] ?? null);
          this.sent.set(null);
        },
        error: () => this.thread.set(null),
      });
  }
}
