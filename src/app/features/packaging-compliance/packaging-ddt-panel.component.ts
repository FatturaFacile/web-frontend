import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PkgContainerSuggestion, PkgMovementPayload } from '@core';
import { AppMoneyPipe, DateFormatPipe, DecimalFormatPipe, TranslatePipe } from '@shared';
import {
  PkgMovementDrawerComponent,
  PkgMovementPreset,
} from './packaging-movement-drawer.component';
import { PackagingDdtStore, PackagingOptionsStore } from './packaging.stores';
import {
  DELIVERY_MOVEMENT,
  enumKey,
  findRole,
  PkgProblem,
  statusColor,
  tariffKey,
} from './packaging.util';

/**
 * Packaging panel of a delivery note: the environmental contribution lines with their legal notices and the returnable containers handed over
 * with the goods (EPAL pallets, kegs, crates, drums), with a drawer to record the delivered and returned containers and the suggestions of the packaging specs.
 */
@Component({
  selector: 'app-pkg-ddt-panel',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    DecimalFormatPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PkgMovementDrawerComponent,
    TranslatePipe,
  ],
  providers: [PackagingDdtStore],
  styleUrl: './packaging.scss',
  template: `
    <nz-card
      nzSize="small"
      class="pkg-panel"
      [nzTitle]="'PKG.UI.ddt_title' | translate"
      [nzExtra]="extra"
    >
      <ng-template #extra>
        @if (canWrite()) {
          <div class="row-actions">
            <button nz-button type="button" data-test="suggest" (click)="suggest()">
              {{ 'PKG.UI.suggest_from_specs' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="record"
              (click)="openDrawer(null)"
            >
              {{ 'PKG.UI.record_movement' | translate }}
            </button>
          </div>
        }
      </ng-template>
      <nz-spin [nzSpinning]="store.loading()">
        @if (store.error(); as error) {
          <nz-alert
            data-test="load-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
          ></nz-alert>
        }
        @if (feedback(); as notice) {
          <nz-alert
            class="feedback"
            data-test="feedback"
            nzShowIcon
            [nzType]="notice.type"
            [nzMessage]="notice.text"
          ></nz-alert>
        }

        @if (store.suggestions().length > 0) {
          <nz-alert
            class="feedback"
            nzType="info"
            nzShowIcon
            data-test="suggestions"
            [nzMessage]="'PKG.UI.suggestions_title' | translate"
            [nzDescription]="suggestionList"
          ></nz-alert>
          <ng-template #suggestionList>
            @for (item of store.suggestions(); track item.container_type_id) {
              <div class="row-actions">
                <span
                  >{{ item.code }} - {{ item.name }}:
                  {{ item.suggested_quantity | appDecimal: 0 }}</span
                >
                @if (canWrite()) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'use-suggestion-' + item.container_type_id"
                    (click)="openDrawer(item)"
                  >
                    {{ 'PKG.UI.use_suggestion' | translate }}
                  </button>
                }
              </div>
            }
          </ng-template>
        }

        @if (store.panel(); as panel) {
          @if (panel.contributions.length > 0) {
            <h5 class="section-title">{{ 'PKG.UI.contributions_title' | translate }}</h5>
            <nz-table
              nzSize="small"
              data-test="ddt-contributions"
              [nzData]="panel.contributions"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'PKG.UI.col_scheme' | translate }}</th>
                  <th>{{ 'PKG.UI.col_tariff_code' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_weight_kg' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_net' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of panel.contributions; track $index) {
                  <tr>
                    <td>{{ schemeKey(line.scheme) | translate }}</td>
                    <td>
                      {{ line.tariff_code ? (tariffLabel(line.tariff_code) | translate) : '' }}
                    </td>
                    <td class="numeric">{{ line.weight_kg | appDecimal: 3 }}</td>
                    <td class="numeric">{{ line.net_amount | appMoney: line.currency }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @for (notice of panel.notices; track notice.code) {
            <nz-alert class="notice" nzType="info" nzShowIcon [nzMessage]="notice.text"></nz-alert>
          }

          <h5 class="section-title">{{ 'PKG.UI.returnables_title' | translate }}</h5>
          <nz-table
            nzSize="small"
            data-test="ddt-returnables"
            [nzData]="panel.returnables"
            [nzShowPagination]="false"
            [nzNoResult]="'PKG.UI.empty_returnables' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PKG.UI.f_container' | translate }}</th>
                <th>{{ 'PKG.UI.f_movement_type' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_delivered' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_returned' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_open' | translate }}</th>
                <th>{{ 'PKG.UI.col_due_date' | translate }}</th>
                <th>{{ 'PKG.UI.col_billing' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of panel.returnables; track entry.id) {
                <tr>
                  <td>{{ entry.container_code }} - {{ entry.container_name }}</td>
                  <td>{{ movementKey(entry.movement_type) | translate }}</td>
                  <td class="numeric">{{ entry.delivered_qty | appDecimal: 0 }}</td>
                  <td class="numeric">{{ entry.returned_qty | appDecimal: 0 }}</td>
                  <td class="numeric">{{ entry.open_unreturned_qty | appDecimal: 0 }}</td>
                  <td>{{ entry.due_return_date | appDate: 'regional' }}</td>
                  <td>
                    <nz-tag [nzColor]="color(entry.is_overdue ? 'OVERDUE' : entry.billing_status)">
                      {{ billingKey(entry.billing_status) | translate }}
                    </nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-spin>
    </nz-card>

    <app-pkg-movement-drawer
      [visible]="drawerOpen()"
      [preset]="preset()"
      [containers]="options.activeContainers()"
      [roles]="roles()"
      [movementTypes]="movementTypes()"
      [document]="document()"
      [lockPartner]="partnerId() !== null"
      [partnerName]="partnerName()"
      [saving]="store.saving()"
      [problem]="drawerProblem()"
      (submitted)="record($event)"
      (closed)="drawerOpen.set(false)"
    />
  `,
})
export class PkgDdtPanelComponent {
  protected readonly store = inject(PackagingDdtStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly deliveryNoteId = input.required<string>();
  /** Contact of the delivery note (customer or supplier); the drawer then records the movements for that partner. */
  readonly partnerId = input<string | null>(null);
  readonly partnerName = input<string | null>(null);
  /** Role of the partner of the document: the customer of a sales delivery note, the supplier of a return to the supplier. */
  readonly partnerRole = input<string>('CUSTOMER');
  readonly canWrite = input<boolean>(true);

  protected readonly drawerOpen = signal(false);
  protected readonly preset = signal<PkgMovementPreset>({});
  protected readonly drawerProblem = signal<PkgProblem | null>(null);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  protected readonly roles = computed(() => this.options.options()?.partnerRoles ?? []);
  protected readonly movementTypes = computed(() => this.options.options()?.movementTypes ?? []);
  protected readonly document = computed(() => ({
    type: 'delivery_note' as const,
    id: this.deliveryNoteId(),
  }));

  protected readonly schemeKey = (value: string): string => enumKey('SCHEME', value);
  protected readonly movementKey = (value: string): string => enumKey('MOVEMENT', value);
  protected readonly billingKey = (value: string): string => enumKey('BILLING', value);
  protected readonly tariffLabel = tariffKey;
  protected readonly color = statusColor;

  constructor() {
    void this.options.load();
    effect(() => {
      const id = this.deliveryNoteId();
      untracked(() => void this.store.load(id));
    });
  }

  protected async suggest(): Promise<void> {
    const outcome = await this.store.loadSuggestions();
    if (!outcome.ok) {
      this.feedback.set({
        type: 'error',
        text: outcome.problem?.detail ?? this.i18n.translate('PKG.UI.load_error'),
      });
    } else if (this.store.suggestions().length === 0) {
      this.feedback.set({ type: 'success', text: this.i18n.translate('PKG.UI.no_suggestions') });
    } else {
      this.feedback.set(null);
    }
  }

  protected openDrawer(suggestion: PkgContainerSuggestion | null): void {
    this.drawerProblem.set(null);
    this.preset.set({
      partner_id: this.partnerId(),
      partner_role: findRole(this.roles(), this.partnerRole()),
      movement_type: suggestion === null ? null : DELIVERY_MOVEMENT,
      container_type_id: suggestion?.container_type_id ?? null,
      quantity: suggestion?.suggested_quantity ?? null,
    });
    this.drawerOpen.set(true);
  }

  protected async record(payload: PkgMovementPayload): Promise<void> {
    const outcome = await this.store.recordMovement(payload);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.message.success(this.i18n.translate('PKG.UI.movement_recorded'));
    } else {
      this.drawerProblem.set(outcome.problem);
    }
  }
}
