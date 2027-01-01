import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ADR_HAZARD_CLASSES,
  ADR_PACKING_GROUPS,
  ADR_QUANTITY_BASES,
  ADR_TRANSPORT_CATEGORIES,
  ADR_TUNNEL_CODES,
  AdrUnEntry,
  AdrUnEntryPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AdrCatalogStore } from './dangerous-goods.stores';
import { classText, splitList, tunnelColor } from './dangerous-goods.util';

/** Editable copy of a catalogue entry (the multi value fields are text lists). */
export interface AdrEntryDraft {
  id: string | null;
  un_number: string;
  names: Record<'it' | 'de' | 'fr' | 'en', string>;
  hazard_class: string;
  classification_code: string;
  packing_group: string | null;
  labels: string;
  tunnel_restriction_code: string | null;
  transport_category: number;
  quantity_basis: 'kg' | 'l';
  lq_max_quantity: number | null;
  lq_unit: string;
  eq_code: string;
  special_provisions: string;
  environmental_hazard: boolean;
  requires_technical_name: boolean;
}

export function draftOfEntry(entry: AdrUnEntry | null): AdrEntryDraft {
  return {
    id: entry?.id ?? null,
    un_number: entry?.un_number ?? '',
    names: {
      it: entry?.proper_shipping_name_it ?? '',
      de: entry?.proper_shipping_name_de ?? '',
      fr: entry?.proper_shipping_name_fr ?? '',
      en: entry?.proper_shipping_name_en ?? '',
    },
    hazard_class: entry?.hazard_class ?? '3',
    classification_code: entry?.classification_code ?? '',
    packing_group: entry?.packing_group ?? null,
    labels: entry?.labels.join(', ') ?? '',
    tunnel_restriction_code: entry?.tunnel_restriction_code ?? null,
    transport_category: entry?.transport_category ?? 3,
    quantity_basis: entry?.quantity_basis ?? 'kg',
    lq_max_quantity: entry?.lq_max_quantity ?? null,
    lq_unit: entry?.lq_unit ?? '',
    eq_code: entry?.eq_code ?? '',
    special_provisions: entry?.special_provisions.join(', ') ?? '',
    environmental_hazard: entry?.environmental_hazard ?? false,
    requires_technical_name: entry?.requires_technical_name ?? false,
  };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

export function payloadOfEntry(draft: AdrEntryDraft): AdrUnEntryPayload {
  return {
    un_number: draft.un_number.trim(),
    proper_shipping_name_it: draft.names.it.trim(),
    proper_shipping_name_de: draft.names.de.trim(),
    proper_shipping_name_fr: draft.names.fr.trim(),
    proper_shipping_name_en: draft.names.en.trim(),
    hazard_class: draft.hazard_class,
    classification_code: blankToNull(draft.classification_code),
    packing_group: draft.packing_group as AdrUnEntryPayload['packing_group'],
    labels: splitList(draft.labels),
    tunnel_restriction_code: draft.tunnel_restriction_code,
    transport_category: draft.transport_category,
    quantity_basis: draft.quantity_basis,
    lq_max_quantity: draft.lq_max_quantity,
    lq_unit: blankToNull(draft.lq_unit),
    eq_code: blankToNull(draft.eq_code),
    special_provisions: splitList(draft.special_provisions),
    environmental_hazard: draft.environmental_hazard,
    requires_technical_name: draft.requires_technical_name,
  };
}

/** UN catalogue (ADR 3.2 table A): global reference rows are read only, the tenant adds its own entries. */
@Component({
  selector: 'app-adr-catalog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AdrCatalogStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    <app-page-header
      [title]="'ADR.UI.catalog_title' | translate"
      [subtitle]="'ADR.UI.catalog_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-entry"
        (click)="openEdit(null)"
      >
        {{ 'ADR.UI.new_entry' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('ADR.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow">
        <span>{{ 'ADR.UI.search' | translate }}</span>
        <input
          nz-input
          data-test="search"
          [placeholder]="'ADR.UI.search_placeholder' | translate"
          [(ngModel)]="query"
          (keyup.enter)="reload()"
        />
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.col_class' | translate }}</span>
        <nz-select nzAllowClear [(ngModel)]="hazardClass" (ngModelChange)="reload()">
          @for (value of classes; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.col_tunnel' | translate }}</span>
        <nz-select nzAllowClear [(ngModel)]="tunnel" (ngModelChange)="reload()">
          @for (value of tunnelCodes; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" (click)="reload()">{{ 'ADR.UI.refresh' | translate }}</button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="catalog-table"
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzNoResult]="'ADR.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'ADR.UI.col_un' | translate }}</th>
            <th>{{ 'ADR.UI.col_name' | translate }}</th>
            <th>{{ 'ADR.UI.col_class' | translate }}</th>
            <th>{{ 'ADR.UI.col_pg' | translate }}</th>
            <th>{{ 'ADR.UI.col_category' | translate }}</th>
            <th>{{ 'ADR.UI.col_tunnel' | translate }}</th>
            <th>{{ 'ADR.UI.col_lq' | translate }}</th>
            <th>{{ 'ADR.UI.col_env' | translate }}</th>
            <th></th>
            <th>{{ 'ADR.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of store.items(); track entry.id) {
            <tr>
              <td class="mono">{{ entry.un_number }}</td>
              <td>{{ entry.proper_shipping_name_en }}</td>
              <td>{{ classText(entry) }}</td>
              <td>{{ entry.packing_group ?? '—' }}</td>
              <td>{{ entry.transport_category }}</td>
              <td>
                @if (entry.tunnel_restriction_code) {
                  <nz-tag [nzColor]="tunnelColor(entry.tunnel_restriction_code)">{{
                    entry.tunnel_restriction_code
                  }}</nz-tag>
                }
              </td>
              <td>{{ entry.lq_max_quantity ?? '—' }} {{ entry.lq_unit }}</td>
              <td>{{ (entry.environmental_hazard ? 'ADR.UI.yes' : 'ADR.UI.no') | translate }}</td>
              <td>
                <nz-tag [nzColor]="entry.is_global ? 'default' : 'blue'">
                  {{ (entry.is_global ? 'ADR.UI.global_badge' : 'ADR.UI.own_badge') | translate }}
                </nz-tag>
              </td>
              <td>
                @if (!entry.is_global) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit-entry"
                    (click)="openEdit(entry)"
                  >
                    {{ 'ADR.UI.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'ADR.UI.delete' | translate"
                    (nzOnConfirm)="remove(entry)"
                  >
                    {{ 'ADR.UI.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (store.rules().length > 0) {
      <section data-test="mixed-rules">
        <h3>{{ 'ADR.UI.mixed_title' | translate }}</h3>
        <nz-table
          #rulesTable
          nzSize="small"
          [nzData]="store.rules()"
          [nzPageSize]="10"
          [nzHideOnSinglePage]="true"
        >
          <thead>
            <tr>
              <th>{{ 'ADR.UI.col_class' | translate }}</th>
              <th>{{ 'ADR.UI.col_class' | translate }}</th>
              <th>{{ 'ADR.UI.col_status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (rule of rulesTable.data; track rule.id) {
              <tr>
                <td>{{ rule.class_a }}</td>
                <td>{{ rule.class_b }}</td>
                <td>
                  <nz-tag [nzColor]="ruleColor(rule.rule)">{{
                    'ADR.V.RULE.' + rule.rule | translate
                  }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </section>
    }

    <nz-modal
      [nzVisible]="draft() !== null"
      [nzTitle]="
        ((draft()?.id ?? null) === null ? 'ADR.UI.new_entry' : 'ADR.UI.edit_entry') | translate
      "
      [nzOkText]="'ADR.UI.save' | translate"
      [nzCancelText]="'ADR.UI.cancel' | translate"
      [nzOkDisabled]="!isValid()"
      (nzOnOk)="save()"
      (nzOnCancel)="draft.set(null)"
    >
      <ng-container *nzModalContent>
        @if (draft(); as d) {
          <div class="form-grid">
            <label class="field">
              <span>{{ 'ADR.UI.f_un_number' | translate }}</span>
              <input
                nz-input
                maxlength="4"
                data-test="f-un"
                [ngModel]="d.un_number"
                (ngModelChange)="patch({ un_number: $event })"
              />
            </label>
            @for (language of languageKeys; track language) {
              <label class="field wide">
                <span>{{ 'ADR.UI.f_name_' + language | translate }}</span>
                <input
                  nz-input
                  [ngModel]="d.names[language]"
                  (ngModelChange)="patchName(language, $event)"
                />
              </label>
            }
            <label class="field">
              <span>{{ 'ADR.UI.f_class' | translate }}</span>
              <nz-select
                [ngModel]="d.hazard_class"
                (ngModelChange)="patch({ hazard_class: $event })"
              >
                @for (value of classes; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_class_code' | translate }}</span>
              <input
                nz-input
                [ngModel]="d.classification_code"
                (ngModelChange)="patch({ classification_code: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_pg' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="d.packing_group"
                (ngModelChange)="patch({ packing_group: $event ?? null })"
              >
                @for (value of packingGroups; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_labels' | translate }}</span>
              <input nz-input [ngModel]="d.labels" (ngModelChange)="patch({ labels: $event })" />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_tunnel' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="d.tunnel_restriction_code"
                (ngModelChange)="patch({ tunnel_restriction_code: $event ?? null })"
              >
                @for (value of tunnelCodes; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_category' | translate }}</span>
              <nz-select
                [ngModel]="d.transport_category"
                (ngModelChange)="patch({ transport_category: $event })"
              >
                @for (value of categories; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="'' + value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_basis' | translate }}</span>
              <nz-select
                [ngModel]="d.quantity_basis"
                (ngModelChange)="patch({ quantity_basis: $event })"
              >
                @for (value of bases; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_lq_max' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="d.lq_max_quantity"
                (ngModelChange)="patch({ lq_max_quantity: $event })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_lq_unit' | translate }}</span>
              <input nz-input [ngModel]="d.lq_unit" (ngModelChange)="patch({ lq_unit: $event })" />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_eq' | translate }}</span>
              <input nz-input [ngModel]="d.eq_code" (ngModelChange)="patch({ eq_code: $event })" />
            </label>
            <label class="field wide">
              <span>{{ 'ADR.UI.f_special' | translate }}</span>
              <input
                nz-input
                [ngModel]="d.special_provisions"
                (ngModelChange)="patch({ special_provisions: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_env' | translate }}</span>
              <nz-switch
                [ngModel]="d.environmental_hazard"
                (ngModelChange)="patch({ environmental_hazard: $event })"
              ></nz-switch>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.f_nos' | translate }}</span>
              <nz-switch
                [ngModel]="d.requires_technical_name"
                (ngModelChange)="patch({ requires_technical_name: $event })"
              ></nz-switch>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class AdrCatalogComponent implements OnInit {
  protected readonly store = inject(AdrCatalogStore);

  protected readonly classes = ADR_HAZARD_CLASSES;
  protected readonly packingGroups = ADR_PACKING_GROUPS;
  protected readonly tunnelCodes = ADR_TUNNEL_CODES;
  protected readonly categories = ADR_TRANSPORT_CATEGORIES;
  protected readonly bases = ADR_QUANTITY_BASES;
  protected readonly languageKeys = ['it', 'de', 'fr', 'en'] as const;
  protected readonly classText = classText;
  protected readonly tunnelColor = tunnelColor;
  protected readonly ruleColor = (rule: string): string =>
    rule === 'prohibited' ? 'red' : rule === 'allowed' ? 'green' : 'orange';

  protected query = '';
  protected hazardClass: string | null = null;
  protected tunnel: string | null = null;

  protected readonly draft = signal<AdrEntryDraft | null>(null);
  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);

  ngOnInit(): void {
    void this.store.loadRules();
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      q: this.query.trim() || undefined,
      hazard_class: this.hazardClass ?? undefined,
      tunnel_code: this.tunnel ?? undefined,
    });
  }

  protected openEdit(entry: AdrUnEntry | null): void {
    this.draft.set(draftOfEntry(entry));
  }

  protected patch(changes: Partial<AdrEntryDraft>): void {
    this.draft.update((draft) => (draft === null ? draft : { ...draft, ...changes }));
  }

  protected patchName(language: 'it' | 'de' | 'fr' | 'en', value: string): void {
    this.draft.update((draft) =>
      draft === null ? draft : { ...draft, names: { ...draft.names, [language]: value } },
    );
  }

  protected isValid(): boolean {
    const draft = this.draft();
    return (
      draft !== null &&
      /^\d{4}$/.test(draft.un_number.trim()) &&
      draft.names.en.trim() !== '' &&
      draft.names.it.trim() !== ''
    );
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (draft === null) {
      return;
    }
    const outcome = await this.store.save(payloadOfEntry(draft), draft.id);
    if (outcome.ok) {
      this.draft.set(null);
    }
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'ADR.UI.saved', text: null }
        : { type: 'error', key: 'ADR.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async remove(entry: AdrUnEntry): Promise<void> {
    const outcome = await this.store.remove(entry.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'ADR.UI.deleted', text: null }
        : { type: 'error', key: 'ADR.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
