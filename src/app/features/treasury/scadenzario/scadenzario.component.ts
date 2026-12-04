import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ScadenzarioEntry, ScadenzarioSource } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SCADENZARIO_SOURCES, ScadenzarioStore } from './scadenzario.store';

export const SCADENZARIO_SOURCE_COLORS: Record<ScadenzarioEntry['source'], string> = {
  receivable: 'green',
  payable: 'volcano',
  f24_delegation: 'purple',
  f24_deadline: 'geekblue',
};

/** Translation key of the source of an entry (`SCADENZARIO.SOURCE.<SOURCE>`). */
export function scadenzarioSourceKey(source: ScadenzarioEntry['source']): string {
  return `SCADENZARIO.SOURCE.${source.toUpperCase()}`;
}

/**
 * Unified scadenzario: what customers owe, what the company owes suppliers and the F24 payments of a period on one
 * calendar, with the amounts coming in, going out and the net per currency.
 */
@Component({
  selector: 'app-scadenzario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ScadenzarioStore],
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'SCADENZARIO.TITLE' | translate" [subtitle]="'SCADENZARIO.SUBTITLE' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <div class="filters">
      <div class="field">
        <label for="sc-from">{{ 'SCADENZARIO.FROM' | translate }}</label>
        <input id="sc-from" nz-input type="date" [ngModel]="store.from()" (ngModelChange)="store.setPeriod($event, store.to())" />
      </div>
      <div class="field">
        <label for="sc-to">{{ 'SCADENZARIO.TO' | translate }}</label>
        <input id="sc-to" nz-input type="date" [ngModel]="store.to()" (ngModelChange)="store.setPeriod(store.from(), $event)" />
      </div>
      <div class="sources">
        @for (source of sources; track source) {
          <label [for]="'sc-source-' + source" [nzId]="'sc-source-' + source" nz-checkbox [nzChecked]="store.sources().includes(source)" (nzCheckedChange)="toggle(source, $event)">
            {{ 'SCADENZARIO.SOURCES.' + source | translate }}
          </label>
        }
      </div>
    </div>

    <div class="summary">
      @for (currency of currencies(); track currency) {
        <div class="card-total">
          <strong>{{ currency }}</strong>
          <span>{{ 'SCADENZARIO.IN' | translate }}: {{ store.summary()[currency].in }}</span>
          <span>{{ 'SCADENZARIO.OUT' | translate }}: {{ store.summary()[currency].out }}</span>
          <span>{{ 'SCADENZARIO.NET' | translate }}: {{ store.summary()[currency].net }}</span>
        </div>
      }
    </div>

    @if (store.truncated()) {
      <nz-alert class="card" nzType="warning" nzShowIcon [nzMessage]="'SCADENZARIO.TRUNCATED' | translate"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.entries().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'SCADENZARIO.EMPTY' | translate"></nz-empty>
      } @else {
        <nz-table #table [nzData]="store.entries()" [nzPageSize]="50" nzSize="middle">
          <thead>
            <tr>
              <th>{{ 'SCADENZARIO.COL_DUE' | translate }}</th>
              <th>{{ 'SCADENZARIO.COL_SOURCE' | translate }}</th>
              <th>{{ 'SCADENZARIO.COL_DOCUMENT' | translate }}</th>
              <th>{{ 'SCADENZARIO.COL_COUNTERPARTY' | translate }}</th>
              <th>{{ 'SCADENZARIO.COL_AMOUNT' | translate }}</th>
              <th>{{ 'SCADENZARIO.COL_STATE' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.source + row.id) {
              <tr>
                <td>{{ row.due_date | date: 'dd.MM.yyyy' }}</td>
                <td>
                  <nz-tag [nzColor]="color(row)">{{ sourceKey(row) | translate }}</nz-tag>
                </td>
                <td>{{ row.label }}</td>
                <td>{{ row.counterparty }}</td>
                <td [class.out]="row.direction === 'out'">
                  @if (row.amount !== null) {
                    {{ row.direction === 'out' ? '-' : '' }}{{ row.amount }} {{ row.currency }}
                  }
                </td>
                <td>
                  @if (row.overdue) {
                    <nz-tag nzColor="red">{{ 'SCADENZARIO.OVERDUE' | translate }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 16px;
      margin: 12px 0;
    }
    .field > label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .sources {
      display: flex;
      gap: 16px;
    }
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
    .card-total {
      display: flex;
      flex-direction: column;
      gap: 2px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      padding: 8px 14px;
    }
    .out {
      color: #cf1322;
    }
  `,
})
export class ScadenzarioComponent implements OnInit {
  protected readonly store = inject(ScadenzarioStore);
  protected readonly sources = SCADENZARIO_SOURCES;
  protected readonly currencies = computed(() => Object.keys(this.store.summary()));
  protected readonly sourceKey = (row: ScadenzarioEntry): string => scadenzarioSourceKey(row.source);
  protected readonly color = (row: ScadenzarioEntry): string => SCADENZARIO_SOURCE_COLORS[row.source];

  ngOnInit(): void {
    void this.store.load();
  }

  protected toggle(source: ScadenzarioSource, checked: boolean): void {
    const current = this.store.sources();
    const next = checked ? [...current, source] : current.filter((s) => s !== source);
    void this.store.setSources(next.length === 0 ? [...SCADENZARIO_SOURCES] : next);
  }
}
