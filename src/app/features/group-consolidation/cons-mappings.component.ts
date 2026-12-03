import { Component, computed, inject, linkedSignal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ConsMapping, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { GroupConsolidationStore } from './group-consolidation.store';
import { CONS_MODULE, mappingsPayload } from './group-consolidation.util';

/** Mapping of the source accounts of the entities to the group chart of accounts, with the intercompany tag and the counterparty of the account. */
@Component({
  selector: 'app-cons-mappings',
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
  ],
  template: `
    <h3>{{ 'CONS.UI.MAPPINGS_TITLE' | translate }}</h3>
    <nz-table
      [nzData]="rows()"
      [nzShowPagination]="false"
      nzSize="small"
      data-testid="cons-mappings-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
          <th>{{ 'CONS.UI.COL_SOURCE_ACCOUNT' | translate }}</th>
          <th>{{ 'CONS.UI.COL_GROUP_ACCOUNT' | translate }}</th>
          <th>{{ 'CONS.UI.COL_IC_TAG' | translate }}</th>
          <th>{{ 'CONS.UI.COL_COUNTERPARTY' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track $index; let i = $index) {
          <tr data-testid="cons-mapping-row">
            <td>
              <nz-select
                nzAllowClear
                nzSize="small"
                [nzPlaceHolder]="'CONS.UI.ALL_ENTITIES' | translate"
                [attr.aria-label]="'CONS.UI.COL_ENTITY' | translate"
                [ngModel]="row.node_id"
                [nzDisabled]="!editable()"
                (ngModelChange)="patch(i, { node_id: $event ?? null })"
              >
                @for (node of store.nodes(); track node.id) {
                  <nz-option [nzValue]="node.id" [nzLabel]="node.name" />
                }
              </nz-select>
            </td>
            <td>
              <input
                nz-input
                nzSize="small"
                [attr.aria-label]="'CONS.UI.COL_SOURCE_ACCOUNT' | translate"
                [ngModel]="row.source_account_code"
                [disabled]="!editable()"
                (ngModelChange)="patch(i, { source_account_code: $event })"
              />
            </td>
            <td>
              <nz-select
                nzShowSearch
                nzSize="small"
                [attr.aria-label]="'CONS.UI.COL_GROUP_ACCOUNT' | translate"
                [ngModel]="row.group_account_code"
                [nzDisabled]="!editable()"
                (ngModelChange)="patch(i, { group_account_code: $event })"
              >
                @for (account of accounts(); track account.code) {
                  <nz-option
                    [nzValue]="account.code"
                    [nzLabel]="account.code + ' ' + (account.label_key | translate)"
                  />
                }
              </nz-select>
            </td>
            <td>
              <nz-select
                nzAllowClear
                nzSize="small"
                [attr.aria-label]="'CONS.UI.COL_IC_TAG' | translate"
                [ngModel]="row.ic_tag"
                [nzDisabled]="!editable()"
                (ngModelChange)="patch(i, { ic_tag: $event ?? null })"
              >
                @for (option of store.dictionary()?.ic_tags ?? []; track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
                }
              </nz-select>
            </td>
            <td>
              <nz-select
                nzAllowClear
                nzSize="small"
                [attr.aria-label]="'CONS.UI.COL_COUNTERPARTY' | translate"
                [ngModel]="row.counterparty_node_id"
                [nzDisabled]="!editable()"
                (ngModelChange)="patch(i, { counterparty_node_id: $event ?? null })"
              >
                @for (node of store.nodes(); track node.id) {
                  <nz-option [nzValue]="node.id" [nzLabel]="node.name" />
                }
              </nz-select>
            </td>
            <td>
              @if (editable()) {
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="remove(i)"
                  data-testid="cons-mapping-remove"
                >
                  {{ 'CONS.UI.REMOVE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (editable()) {
      <div class="actions">
        <button nz-button (click)="add()" data-testid="cons-mapping-add">
          {{ 'CONS.UI.ADD_MAPPING' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          [disabled]="!valid()"
          [nzLoading]="store.saving()"
          (click)="save()"
          data-testid="cons-mapping-save"
        >
          {{ 'CONS.UI.SAVE' | translate }}
        </button>
      </div>
    }
  `,
  styles: ['.actions{display:flex;gap:8px;margin-top:12px}nz-select{min-width:140px}'],
})
export class ConsMappingsComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  private readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly editable = computed(() => this.canWrite && !this.store.locked());
  protected readonly rows = linkedSignal<ConsMapping[]>(() => this.store.mappings());
  protected readonly accounts = computed(() => this.store.coaPresets()[0]?.accounts ?? []);
  protected readonly valid = computed(() =>
    this.rows().every(
      (row) => row.source_account_code.trim() !== '' && row.group_account_code !== '',
    ),
  );

  ngOnInit(): void {
    void this.store.loadMappings();
    void this.store.loadCoaPresets();
  }

  protected add(): void {
    this.rows.update((rows) => [
      ...rows,
      {
        node_id: null,
        source_account_code: '',
        group_account_code: '',
        ic_tag: null,
        counterparty_node_id: null,
      },
    ]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected patch(index: number, change: Partial<ConsMapping>): void {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected async save(): Promise<void> {
    if (await this.store.saveMappings(mappingsPayload(this.rows()))) {
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }
}
