import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { MSP_ASSET_STATUSES, MspApiService, MspAsset, MspAssetStatus, MspContract } from '@core';
import { TranslatePipe } from '@shared';
import { MspTagComponent } from './components/msp-tag.component';
import { MspTicketSelectComponent } from './components/msp-ticket-select.component';
import { MspFeedback, warrantyColor, warrantyIcon } from './msp.util';

/** Detail of a configuration item: coverage, custom attributes, lifecycle actions and the linked tickets and maintenance contracts. */
@Component({
  selector: 'app-msp-asset-detail-drawer',
  imports: [
    DatePipe,
    FormsModule,
    MspTagComponent,
    MspTicketSelectComponent,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="asset() !== null"
      [nzTitle]="asset()?.name ?? ''"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (asset(); as asset) {
          @if (feedback(); as f) {
            <p [class]="f.type === 'error' ? 'error' : 'hint'" data-test="detail-feedback">
              {{ f.text ?? (f.key | translate: f.params) }}
            </p>
          }
          <nz-descriptions nzSize="small" [nzColumn]="{ xs: 1, sm: 2 }">
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.tag' | translate">{{
              asset.asset_tag
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.column.customer' | translate">{{
              asset.customer_name
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.type' | translate">{{
              'MSP.V.asset_type.' + asset.asset_type | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.criticality' | translate">{{
              'MSP.V.criticality.' + asset.criticality | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.warrantyExpires' | translate">
              {{ asset.warranty_expires_on | date: 'mediumDate' }}
              <app-msp-tag
                enumName="warranty_state"
                [value]="asset.warranty_state"
                [color]="warrantyColor(asset.warranty_state)"
                [icon]="warrantyIcon(asset.warranty_state)"
              ></app-msp-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.maintenanceExpires' | translate">
              {{ asset.maintenance_expires_on | date: 'mediumDate' }}
              <app-msp-tag
                enumName="warranty_state"
                [value]="asset.maintenance_state"
                [color]="warrantyColor(asset.maintenance_state)"
                [icon]="warrantyIcon(asset.maintenance_state)"
              ></app-msp-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.hostname' | translate">{{
              asset.hostname ?? '–'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.asset.ip' | translate">{{
              asset.ip_address ?? '–'
            }}</nz-descriptions-item>
          </nz-descriptions>

          <h4 class="section-title">{{ 'MSP.UI.asset.attributes' | translate }}</h4>
          @for (entry of attributes(); track entry[0]) {
            <p data-test="attribute">
              <strong>{{ entry[0] }}</strong
              >: {{ entry[1] }}
            </p>
          } @empty {
            <p class="hint">{{ 'MSP.UI.asset.noAttributes' | translate }}</p>
          }

          <h4 class="section-title">{{ 'MSP.UI.asset.lifecycle' | translate }}</h4>
          <div class="toolbar">
            <app-msp-tag enumName="asset_status" [value]="asset.status" color="blue"></app-msp-tag>
            @for (status of nextStatuses(); track status) {
              <button
                nz-button
                nzSize="small"
                data-test="transition"
                (click)="transition.emit(status)"
              >
                {{
                  'MSP.UI.asset.moveTo'
                    | translate: { status: ('MSP.V.asset_status.' + status | translate) }
                }}
              </button>
            }
          </div>

          <h4 class="section-title">{{ 'MSP.UI.asset.linkedTickets' | translate }}</h4>
          @for (ticket of asset.tickets ?? []; track ticket.id) {
            <div class="balance-row" data-test="linked-ticket">
              <div class="balance-head">
                <span>{{ ticket.ticket_number }} · {{ ticket.subject }}</span>
                <button
                  nz-button
                  nzSize="small"
                  [attr.aria-label]="'MSP.UI.action.unlink' | translate"
                  (click)="unlink.emit({ type: 'ticket', id: ticket.id })"
                >
                  <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
                </button>
              </div>
              <span class="hint">{{ ticket.status }}</span>
            </div>
          } @empty {
            <p class="hint">{{ 'MSP.UI.asset.noTickets' | translate }}</p>
          }
          <div class="toolbar">
            <label class="field grow" for="msp-link-ticket">
              <span>{{ 'MSP.UI.asset.linkTicket' | translate }}</span>
              <app-msp-ticket-select
                inputId="msp-link-ticket"
                [value]="ticketToLink()"
                (valueChange)="ticketToLink.set($event)"
              ></app-msp-ticket-select>
            </label>
            <button
              nz-button
              data-test="link-ticket"
              [disabled]="ticketToLink() === null"
              (click)="linkTicket()"
            >
              {{ 'MSP.UI.action.link' | translate }}
            </button>
          </div>

          <h4 class="section-title">{{ 'MSP.UI.asset.linkedContracts' | translate }}</h4>
          @for (contract of asset.contracts ?? []; track contract.id) {
            <div class="balance-row" data-test="linked-contract">
              <div class="balance-head">
                <span>{{ contract.contract_number }} · {{ contract.name }}</span>
                <button
                  nz-button
                  nzSize="small"
                  [attr.aria-label]="'MSP.UI.action.unlink' | translate"
                  (click)="unlink.emit({ type: 'contract', id: contract.id })"
                >
                  <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          } @empty {
            <p class="hint">{{ 'MSP.UI.asset.noContracts' | translate }}</p>
          }
          <div class="toolbar">
            <label class="field grow" for="msp-link-contract">
              <span>{{ 'MSP.UI.asset.linkContract' | translate }}</span>
              <nz-select
                nzAllowClear
                nzShowSearch
                nzId="msp-link-contract"
                [ngModel]="contractToLink()"
                (ngModelChange)="contractToLink.set($event ?? null)"
                (nzOpenChange)="loadContracts()"
              >
                @for (contract of contracts(); track contract.id) {
                  <nz-option
                    [nzValue]="contract.id"
                    [nzLabel]="contract.contract_number + ' · ' + contract.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <button
              nz-button
              data-test="link-contract"
              [disabled]="contractToLink() === null"
              (click)="linkContract()"
            >
              {{ 'MSP.UI.action.link' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class MspAssetDetailDrawerComponent {
  private readonly api = inject(MspApiService);

  readonly asset = input<MspAsset | null>(null);
  readonly feedback = input<MspFeedback | null>(null);
  readonly transition = output<MspAssetStatus>();
  readonly link = output<{ type: 'ticket' | 'contract'; id: string }>();
  readonly unlink = output<{ type: 'ticket' | 'contract'; id: string }>();
  readonly closed = output<void>();

  protected readonly warrantyColor = warrantyColor;
  protected readonly warrantyIcon = warrantyIcon;
  protected readonly ticketToLink = signal<string | null>(null);
  protected readonly contractToLink = signal<string | null>(null);
  protected readonly contracts = signal<MspContract[]>([]);
  private loadedFor: string | null = null;

  protected readonly attributes = computed(() =>
    Object.entries(this.asset()?.custom_attributes ?? {}),
  );
  protected readonly nextStatuses = computed(() =>
    MSP_ASSET_STATUSES.filter((status) => status !== this.asset()?.status),
  );

  protected linkTicket(): void {
    const id = this.ticketToLink();
    if (id !== null) {
      this.link.emit({ type: 'ticket', id });
      this.ticketToLink.set(null);
    }
  }

  protected linkContract(): void {
    const id = this.contractToLink();
    if (id !== null) {
      this.link.emit({ type: 'contract', id });
      this.contractToLink.set(null);
    }
  }

  /** The maintenance contracts of the customer of the asset, read when the picker opens. */
  protected async loadContracts(): Promise<void> {
    const customerId = this.asset()?.customer_id;
    if (!customerId || this.loadedFor === customerId) {
      return;
    }
    this.loadedFor = customerId;
    try {
      const page = await firstValueFrom(
        this.api.listContracts({ customer_id: customerId, per_page: 100 }),
      );
      this.contracts.set(page.data);
    } catch {
      this.contracts.set([]);
    }
  }
}
