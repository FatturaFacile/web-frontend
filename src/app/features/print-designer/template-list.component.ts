import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PD_DOCUMENT_TYPES, PD_PAGE_SIZES, PdDocumentType, PdPageSize } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PdListStore } from './pd.stores';
import { PdFeedbackComponent } from './pd-shared.components';

/** Print templates of the company: filter, open in the designer, copy, make default, delete. */
@Component({
  selector: 'app-pd-template-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PdListStore],
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PdFeedbackComponent,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <app-page-header
      [title]="'PRINTD.UI.list.title' | translate"
      [subtitle]="'PRINTD.UI.list.subtitle' | translate"
    ></app-page-header>

    <app-pd-feedback [feedback]="store.feedback()"></app-pd-feedback>

    <div class="pd-toolbar">
      <input
        nz-input
        type="search"
        style="max-width: 260px"
        [ngModel]="search()"
        (ngModelChange)="search.set($event); reload()"
        [placeholder]="'PRINTD.UI.list.search' | translate"
        [attr.aria-label]="'PRINTD.UI.list.search' | translate"
      />
      <nz-select
        nzAllowClear
        style="min-width: 200px"
        [ngModel]="documentType()"
        [nzPlaceHolder]="'PRINTD.UI.list.allTypes' | translate"
        (ngModelChange)="documentType.set($event); reload()"
      >
        @for (type of documentTypes; track type) {
          <nz-option [nzValue]="type" [nzLabel]="'PRINTD.DOCTYPE.' + type | translate"></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        style="min-width: 180px"
        [ngModel]="pageSize()"
        [nzPlaceHolder]="'PRINTD.UI.list.allSizes' | translate"
        (ngModelChange)="pageSize.set($event); reload()"
      >
        @for (size of pageSizes; track size) {
          <nz-option [nzValue]="size" [nzLabel]="'PRINTD.PAGESIZE.' + size | translate"></nz-option>
        }
      </nz-select>
      <div class="pd-spacer"></div>
      <a nz-button routerLink="/print-designer/letterheads">{{
        'PRINTD.UI.designer.manageLetterheads' | translate
      }}</a>
      <a nz-button nzType="primary" routerLink="/print-designer/templates/new">{{
        'PRINTD.UI.list.new' | translate
      }}</a>
    </div>

    <nz-table
      #table
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta().total"
      [nzPageSize]="store.meta().per_page"
      [nzPageIndex]="store.meta().current_page"
      (nzPageIndexChange)="page($event)"
    >
      <thead>
        <tr>
          <th>{{ 'PRINTD.UI.list.name' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.type' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.size' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.version' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.updated' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr>
            <td>
              <a [routerLink]="['/print-designer/templates', row.id]">{{ row.name }}</a>
              @if (row.is_default_for_tenant) {
                <nz-tag nzColor="blue">{{ 'PRINTD.UI.list.default' | translate }}</nz-tag>
              }
              @if (row.is_system) {
                <nz-tag>{{ 'PRINTD.UI.list.system' | translate }}</nz-tag>
              }
            </td>
            <td>{{ 'PRINTD.DOCTYPE.' + row.document_type | translate }}</td>
            <td>{{ 'PRINTD.PAGESIZE.' + row.page_size | translate }}</td>
            <td>{{ row.version_number }}</td>
            <td>{{ row.updated_at | date: 'short' }}</td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/print-designer/templates', row.id]">{{
                'PRINTD.UI.list.open' | translate
              }}</a>
              <button nz-button nzSize="small" type="button" (click)="store.duplicate(row.id)">
                {{ 'RES.A.duplicate' | translate }}
              </button>
              @if (!row.is_default_for_tenant) {
                <button nz-button nzSize="small" type="button" (click)="store.makeDefault(row.id)">
                  {{ 'PRINTD.UI.list.makeDefault' | translate }}
                </button>
              }
              @if (!row.is_system) {
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'PRINTD.UI.list.confirmDelete' | translate"
                  (nzOnConfirm)="store.remove(row.id)"
                >
                  {{ 'PRINTD.UI.list.delete' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class TemplateListComponent implements OnInit {
  protected readonly store = inject(PdListStore);
  protected readonly documentTypes = PD_DOCUMENT_TYPES;
  protected readonly pageSizes = PD_PAGE_SIZES;
  protected readonly search = signal('');
  protected readonly documentType = signal<PdDocumentType | null>(null);
  protected readonly pageSize = signal<PdPageSize | null>(null);

  ngOnInit(): void {
    void this.store.load({});
  }

  protected reload(): void {
    void this.store.load(this.filters(1));
  }

  protected page(index: number): void {
    void this.store.load(this.filters(index));
  }

  private filters(page: number) {
    return {
      page,
      search: this.search() || undefined,
      document_type: this.documentType() ?? undefined,
      page_size: this.pageSize() ?? undefined,
    };
  }
}
