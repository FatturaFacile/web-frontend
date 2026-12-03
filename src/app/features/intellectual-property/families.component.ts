import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IntellectualPropertyApiService,
  IP_STATUSES,
  IP_TYPES,
  IpFamily,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FamiliesStore, FAMILIES_PAGE_SIZE } from './families.store';
import { FamilyDrawerComponent } from './family-drawer.component';
import { IpFeedbackService } from './ip-feedback.service';
import { INTELLECTUAL_PROPERTY_MODULE } from './intellectual-property.util';

/** Families and filings workspace (Mod 384): the register of the IP families; a row opens the detail drawer. */
@Component({
  selector: 'app-ip-families',
  imports: [
    FormsModule,
    PageHeaderComponent,
    FamilyDrawerComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [FamiliesStore],
  styleUrl: './ip-forms.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.INTELLECTUAL_PROPERTY_FAMILIES' | translate">
      <div header-actions>
        @if (canWrite) {
          <button nz-button nzType="primary" type="button" (click)="openNew()">
            {{ 'intellectualProperty.action.newFamily' | translate }}
          </button>
        }
      </div>
    </app-page-header>

    <div class="toolbar">
      <label class="field" for="ip-filter-type">
        <span>{{ 'intellectualProperty.field.ipType' | translate }}</span>
        <nz-select
          nzId="ip-filter-type"
          nzAllowClear
          [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
          [ngModel]="store.ipType()"
          (ngModelChange)="store.setFilters({ ipType: $event ?? null })"
        >
          @for (type of types; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="'intellectualProperty.ipType.' + type | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ip-filter-status">
        <span>{{ 'intellectualProperty.field.status' | translate }}</span>
        <nz-select
          nzId="ip-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
          [ngModel]="store.status()"
          (ngModelChange)="store.setFilters({ status: $event ?? null })"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'intellectualProperty.status.' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="ip-filter-search">
        <span>{{ 'intellectualProperty.field.search' | translate }}</span>
        <input
          nz-input
          id="ip-filter-search"
          [ngModel]="store.search()"
          (change)="applySearch($any($event.target).value)"
          (keyup.enter)="applySearch($any($event.target).value)"
        />
      </label>
      <button nz-button type="button" (click)="store.resetFilters()">
        {{ 'intellectualProperty.action.reset' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.rows()"
        [nzTotal]="store.total()"
        [nzPageSize]="pageSize"
        [nzPageIndex]="store.page()"
        (nzPageIndexChange)="store.setPage($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'intellectualProperty.field.code' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.title' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.ipType' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.status' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.earliestPriorityDate' | translate }}</th>
            <th scope="col" class="num">{{ 'intellectualProperty.column.filings' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr
              class="row-click"
              tabindex="0"
              (click)="openRow(row)"
              (keydown.enter)="openRow(row)"
            >
              <th scope="row">{{ row.code }}</th>
              <td>{{ row.title }}</td>
              <td>{{ 'intellectualProperty.ipType.' + row.ip_type | translate }}</td>
              <td>
                <nz-tag>{{ 'intellectualProperty.status.' + row.status | translate }}</nz-tag>
              </td>
              <td>{{ row.earliest_priority_date }}</td>
              <td class="num">{{ row.filings_count ?? 0 }}</td>
              <td class="actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="$event.stopPropagation(); openRow(row)"
                >
                  {{ 'intellectualProperty.action.open' | translate }}
                </button>
                @if (canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="$event.stopPropagation(); confirmDelete(row)"
                  >
                    {{ 'intellectualProperty.action.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && !store.hasRows()) {
        <nz-empty
          [nzNotFoundContent]="'intellectualProperty.families.empty' | translate"
        ></nz-empty>
      }
    </nz-spin>

    <app-ip-family-drawer
      [visible]="drawerOpen()"
      [familyId]="selectedId()"
      (closed)="drawerOpen.set(false)"
      (changed)="store.load()"
      (created)="selectedId.set($event)"
    ></app-ip-family-drawer>
  `,
})
export class FamiliesComponent implements OnInit {
  readonly store = inject(FamiliesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly types = IP_TYPES;
  readonly statuses = IP_STATUSES;
  readonly pageSize = FAMILIES_PAGE_SIZE;

  readonly drawerOpen = signal(false);
  readonly selectedId = signal<string | null>(null);

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap.get('q');
    if (q) {
      void this.store.setFilters({ search: q });
    } else {
      void this.store.load();
    }
  }

  applySearch(value: string): void {
    if (value.trim() !== this.store.search().trim()) {
      void this.store.setFilters({ search: value });
    }
  }

  openNew(): void {
    this.selectedId.set(null);
    this.drawerOpen.set(true);
  }

  openRow(row: IpFamily): void {
    this.selectedId.set(row.id);
    this.drawerOpen.set(true);
  }

  confirmDelete(row: IpFamily): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.families.deleteTitle', {
        code: row.code,
      }),
      nzContent: this.translate.instant('intellectualProperty.families.deleteHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.delete'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: async () => {
        const result = await this.feedback.attempt(
          this.api.deleteFamily(row.id),
          'intellectualProperty.message.familyDeleted',
        );
        if (result.outcome.ok) {
          await this.store.load();
        }
      },
    });
  }
}
