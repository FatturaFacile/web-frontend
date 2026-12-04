import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { InventoryApiService, PriceListItem, WarehouseItem } from '@core';
import { I18nService } from '@core/i18n';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { errorMessageOf } from './pos-terminal.facade';
import { PosTerminalApiService } from './pos-terminal-api.service';
import {
  POS_JURISDICTIONS,
  PosShortcuts,
  PosTerminal,
  PosTerminalPayload,
  PosTerminalSettings,
} from './pos-terminal.models';
import { DEFAULT_SHORTCUTS } from './pos-util';

const SHORTCUT_ACTIONS = Object.keys(DEFAULT_SHORTCUTS) as (keyof PosShortcuts)[];

/** Terminals of the POS: list, create, edit (settings, shortcuts, rounding, denominations) and delete. */
@Component({
  selector: 'app-pos-terminals-page',
  imports: [
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'POSTERMINAL.UI.terminals.title' | translate"
      [subtitle]="'POSTERMINAL.UI.terminals.subtitle' | translate"
    />

    <div class="toolbar">
      <button
        nz-button
        nzType="primary"
        type="button"
        data-testid="new-terminal"
        (click)="create()"
      >
        {{ 'POSTERMINAL.UI.terminals.new' | translate }}
      </button>
      <a nz-button routerLink="/pos">{{ 'POSTERMINAL.UI.terminals.openPos' | translate }}</a>
      <a nz-button routerLink="/pos/z-reports">{{
        'POSTERMINAL.UI.terminals.zReports' | translate
      }}</a>
    </div>

    <nz-table
      #table
      [nzData]="terminals()"
      [nzLoading]="loading()"
      [nzShowPagination]="false"
      data-testid="terminals-table"
    >
      <thead>
        <tr>
          <th>{{ 'POSTERMINAL.UI.terminals.code' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.terminals.name' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.terminals.jurisdiction' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.terminals.offline' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.terminals.status' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.terminals.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (terminal of table.data; track terminal.id) {
          <tr data-testid="terminal-row">
            <td>{{ terminal.terminal_code }}</td>
            <td>{{ terminal.name }}</td>
            <td>{{ terminal.jurisdiction }}</td>
            <td>
              {{
                (terminal.allow_offline_mode
                  ? 'POSTERMINAL.UI.terminals.yes'
                  : 'POSTERMINAL.UI.terminals.no'
                ) | translate
              }}
            </td>
            <td>
              <nz-tag [nzColor]="terminal.is_active ? 'green' : 'default'">
                {{
                  (terminal.is_active
                    ? 'POSTERMINAL.UI.terminals.active'
                    : 'POSTERMINAL.UI.terminals.inactive'
                  ) | translate
                }}
              </nz-tag>
              @if (terminal.open_session_id) {
                <nz-tag nzColor="blue">{{ 'POSTERMINAL.UI.gate.shiftOpen' | translate }}</nz-tag>
              }
            </td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="edit(terminal)">
                {{ 'POSTERMINAL.UI.terminals.edit' | translate }}
              </button>
              <button
                nz-button
                nzSize="small"
                nzDanger
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'POSTERMINAL.UI.terminals.deleteConfirm' | translate"
                (nzOnConfirm)="remove(terminal)"
              >
                {{ 'POSTERMINAL.UI.terminals.delete' | translate }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="
        (editing() ? 'POSTERMINAL.UI.terminals.edit' : 'POSTERMINAL.UI.terminals.new') | translate
      "
      [nzFooter]="null"
      nzWidth="760px"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" (ngSubmit)="save()" class="form" data-testid="terminal-form">
          <div class="two">
            <div class="field">
              <label for="pt-code">{{ 'POSTERMINAL.UI.terminals.code' | translate }}</label>
              <input nz-input id="pt-code" formControlName="terminal_code" />
            </div>
            <div class="field">
              <label for="pt-name">{{ 'POSTERMINAL.UI.terminals.name' | translate }}</label>
              <input nz-input id="pt-name" formControlName="name" />
            </div>
          </div>
          <div class="two">
            <div class="field">
              <label for="pt-warehouse">{{
                'POSTERMINAL.UI.terminals.warehouse' | translate
              }}</label>
              <nz-select nzId="pt-warehouse" formControlName="warehouse_id" nzShowSearch>
                @for (warehouse of warehouses(); track warehouse.id) {
                  <nz-option
                    [nzValue]="warehouse.id"
                    [nzLabel]="warehouse.code + ' · ' + warehouse.name"
                  />
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="pt-jurisdiction">{{
                'POSTERMINAL.UI.terminals.jurisdiction' | translate
              }}</label>
              <nz-select nzId="pt-jurisdiction" formControlName="jurisdiction">
                @for (jurisdiction of jurisdictions; track jurisdiction) {
                  <nz-option [nzValue]="jurisdiction" [nzLabel]="jurisdiction" />
                }
              </nz-select>
            </div>
          </div>
          <div class="two">
            <div class="field">
              <label for="pt-pricelist">{{
                'POSTERMINAL.UI.terminals.priceList' | translate
              }}</label>
              <nz-select nzId="pt-pricelist" formControlName="default_price_list_id" nzAllowClear>
                @for (list of priceLists(); track list.id) {
                  <nz-option [nzValue]="list.id" [nzLabel]="list.name" />
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="pt-fiscal">{{
                'POSTERMINAL.UI.terminals.fiscalDevice' | translate
              }}</label>
              <input nz-input id="pt-fiscal" formControlName="fiscal_device_id" />
            </div>
          </div>
          <div class="field">
            <label for="pt-entity">{{ 'POSTERMINAL.UI.terminals.legalEntity' | translate }}</label>
            <input nz-input id="pt-entity" formControlName="legal_entity_id" />
          </div>
          <div class="two">
            <div class="field inline">
              <nz-switch nzId="pt-offline" formControlName="allow_offline_mode" />
              <label for="pt-offline">{{ 'POSTERMINAL.UI.terminals.offline' | translate }}</label>
            </div>
            <div class="field inline">
              <nz-switch nzId="pt-active" formControlName="is_active" />
              <label for="pt-active">{{ 'POSTERMINAL.UI.terminals.active' | translate }}</label>
            </div>
          </div>

          <h4>{{ 'POSTERMINAL.UI.terminals.shortcuts' | translate }}</h4>
          <div class="shortcuts" formGroupName="shortcuts">
            @for (action of shortcutActions; track action) {
              <div class="field">
                <label [for]="'pt-sc-' + action">{{
                  'POSTERMINAL.UI.terminals.shortcut_' + action | translate
                }}</label>
                <input nz-input [id]="'pt-sc-' + action" [formControlName]="action" />
              </div>
            }
          </div>

          <h4>{{ 'POSTERMINAL.UI.terminals.settings' | translate }}</h4>
          <div class="two">
            <div class="field">
              <label for="pt-rounding">{{ 'POSTERMINAL.UI.terminals.rounding' | translate }}</label>
              <nz-select nzId="pt-rounding" formControlName="rounding_mode">
                <nz-option
                  nzValue="none"
                  [nzLabel]="'POSTERMINAL.V.rounding_mode.none' | translate"
                />
                <nz-option
                  nzValue="chf_005"
                  [nzLabel]="'POSTERMINAL.V.rounding_mode.chf_005' | translate"
                />
              </nz-select>
            </div>
            <div class="field">
              <label for="pt-loyalty">{{
                'POSTERMINAL.UI.terminals.loyaltyValue' | translate
              }}</label>
              <input nz-input id="pt-loyalty" formControlName="loyalty_point_value" />
            </div>
          </div>
          <div class="field">
            <label for="pt-denoms">{{
              'POSTERMINAL.UI.terminals.denominations' | translate
            }}</label>
            <input
              nz-input
              id="pt-denoms"
              formControlName="cash_denominations"
              [placeholder]="'POSTERMINAL.UI.terminals.denominationsHint' | translate"
            />
          </div>
          <div class="field">
            <label for="pt-footer">{{
              'POSTERMINAL.UI.terminals.receiptFooter' | translate
            }}</label>
            <input nz-input id="pt-footer" formControlName="receipt_footer" />
          </div>
          <div class="field inline">
            <nz-switch nzId="pt-vat" formControlName="show_vat_breakdown" />
            <label for="pt-vat">{{ 'POSTERMINAL.UI.terminals.showVat' | translate }}</label>
          </div>

          <div class="actions">
            <button nz-button type="button" (click)="formOpen.set(false)">
              {{ 'POSTERMINAL.UI.terminals.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [disabled]="form.invalid || saving()"
              data-testid="save-terminal"
            >
              {{ 'POSTERMINAL.UI.terminals.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      margin: 16px 0;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .two,
    .shortcuts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .shortcuts {
      grid-template-columns: repeat(3, 1fr);
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .field.inline {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .actions {
      display: flex;
      justify-content: space-between;
    }
  `,
})
export class PosTerminalsPageComponent implements OnInit {
  private readonly api = inject(PosTerminalApiService);
  private readonly inventory = inject(InventoryApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly jurisdictions = POS_JURISDICTIONS;
  protected readonly shortcutActions = SHORTCUT_ACTIONS;

  protected readonly terminals = signal<PosTerminal[]>([]);
  protected readonly warehouses = signal<WarehouseItem[]>([]);
  protected readonly priceLists = signal<PriceListItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<PosTerminal | null>(null);

  protected readonly form = this.fb.group({
    terminal_code: this.fb.control('', Validators.required),
    name: this.fb.control('', Validators.required),
    warehouse_id: this.fb.control('', Validators.required),
    legal_entity_id: this.fb.control(''),
    default_price_list_id: this.fb.control<string | null>(null),
    fiscal_device_id: this.fb.control(''),
    jurisdiction: this.fb.control<'IT' | 'CH'>('IT'),
    allow_offline_mode: this.fb.control(true),
    is_active: this.fb.control(true),
    shortcuts: this.fb.group({
      search: this.fb.control(DEFAULT_SHORTCUTS.search),
      customer: this.fb.control(DEFAULT_SHORTCUTS.customer),
      park: this.fb.control(DEFAULT_SHORTCUTS.park),
      split_payment: this.fb.control(DEFAULT_SHORTCUTS.split_payment),
      quick_cash: this.fb.control(DEFAULT_SHORTCUTS.quick_cash),
      cancel: this.fb.control(DEFAULT_SHORTCUTS.cancel),
    }),
    rounding_mode: this.fb.control<'none' | 'chf_005'>('none'),
    loyalty_point_value: this.fb.control('0.0100'),
    cash_denominations: this.fb.control(''),
    receipt_footer: this.fb.control(''),
    show_vat_breakdown: this.fb.control(true),
  });

  ngOnInit(): void {
    void this.load();
    void this.loadLookups();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.terminals.set(await firstValueFrom(this.api.listTerminals()));
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.terminals.loadFailed'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  private async loadLookups(): Promise<void> {
    const [warehouses, priceLists] = await Promise.allSettled([
      firstValueFrom(this.inventory.getWarehouses({ is_active: true })),
      firstValueFrom(this.inventory.getPriceLists()),
    ]);
    if (warehouses.status === 'fulfilled') {
      this.warehouses.set(warehouses.value.data);
    }
    if (priceLists.status === 'fulfilled') {
      this.priceLists.set(priceLists.value.data);
    }
  }

  protected create(): void {
    this.editing.set(null);
    this.form.reset();
    this.formOpen.set(true);
  }

  protected edit(terminal: PosTerminal): void {
    const settings = terminal.settings ?? {};
    this.editing.set(terminal);
    this.form.reset({
      terminal_code: terminal.terminal_code,
      name: terminal.name,
      warehouse_id: terminal.warehouse_id,
      legal_entity_id: terminal.legal_entity_id ?? '',
      default_price_list_id: terminal.default_price_list_id,
      fiscal_device_id: terminal.fiscal_device_id ?? '',
      jurisdiction: terminal.jurisdiction,
      allow_offline_mode: terminal.allow_offline_mode,
      is_active: terminal.is_active,
      shortcuts: { ...DEFAULT_SHORTCUTS, ...(settings.shortcuts ?? {}) },
      rounding_mode:
        settings.rounding?.mode ?? (terminal.jurisdiction === 'CH' ? 'chf_005' : 'none'),
      loyalty_point_value: settings.loyalty_point_value ?? '0.0100',
      cash_denominations: (settings.cash_denominations ?? []).join(', '),
      receipt_footer: settings.receipt_layout?.footer ?? '',
      show_vat_breakdown: settings.receipt_layout?.show_vat_breakdown ?? true,
    });
    this.formOpen.set(true);
  }

  private payload(): PosTerminalPayload {
    const value = this.form.getRawValue();
    const denominations = value.cash_denominations
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '');
    const settings: PosTerminalSettings = {
      shortcuts: value.shortcuts,
      receipt_layout: {
        show_vat_breakdown: value.show_vat_breakdown,
        footer: value.receipt_footer || null,
      },
      rounding: { mode: value.rounding_mode },
      loyalty_point_value: value.loyalty_point_value,
      ...(denominations.length > 0 ? { cash_denominations: denominations } : {}),
    };

    return {
      terminal_code: value.terminal_code.trim(),
      name: value.name.trim(),
      warehouse_id: value.warehouse_id,
      legal_entity_id: value.legal_entity_id.trim() || null,
      default_price_list_id: value.default_price_list_id,
      fiscal_device_id: value.fiscal_device_id.trim() || null,
      allow_offline_mode: value.allow_offline_mode,
      jurisdiction: value.jurisdiction,
      is_active: value.is_active,
      settings,
    };
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    try {
      const current = this.editing();
      await firstValueFrom(
        current
          ? this.api.updateTerminal(current.id, this.payload())
          : this.api.createTerminal(this.payload()),
      );
      this.formOpen.set(false);
      this.message.success(this.i18n.translate('POSTERMINAL.UI.terminals.saved'));
      await this.load();
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.terminals.saveFailed'),
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(terminal: PosTerminal): Promise<void> {
    try {
      await firstValueFrom(this.api.deleteTerminal(terminal.id));
      this.message.success(this.i18n.translate('POSTERMINAL.UI.terminals.deleted'));
      await this.load();
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.terminals.deleteFailed'),
      );
    }
  }
}
