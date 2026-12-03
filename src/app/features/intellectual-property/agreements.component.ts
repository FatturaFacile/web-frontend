import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
  IP_AGREEMENT_STATUSES,
  IP_DIRECTIONS,
  IpAgreement,
  IpAgreementStatus,
  PermissionsService,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { AgreementDrawerComponent } from './agreement-drawer.component';
import { AGREEMENTS_PAGE_SIZE, AgreementsStore } from './agreements.store';
import { IpFeedbackService } from './ip-feedback.service';
import { INTELLECTUAL_PROPERTY_MODULE } from './intellectual-property.util';

const STATUS_COLOR: Record<IpAgreementStatus, string> = {
  DRAFT: 'default',
  ACTIVE: 'green',
  SUSPENDED: 'orange',
  EXPIRED: 'volcano',
  TERMINATED: 'red',
};

/** Licensing agreements (Mod 384): the register with its status actions and the builder drawer. */
@Component({
  selector: 'app-ip-agreements',
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    AgreementDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [AgreementsStore],
  styleUrl: './ip-forms.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.INTELLECTUAL_PROPERTY_LICENSING' | translate">
      <div header-actions>
        @if (canWrite) {
          <button nz-button nzType="primary" type="button" (click)="openNew()">
            {{ 'intellectualProperty.action.newAgreement' | translate }}
          </button>
        }
      </div>
    </app-page-header>

    <div class="toolbar">
      <label class="field" for="ipg-filter-direction">
        <span>{{ 'intellectualProperty.field.direction' | translate }}</span>
        <nz-select
          nzId="ipg-filter-direction"
          nzAllowClear
          [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
          [ngModel]="store.direction()"
          (ngModelChange)="store.setFilters({ direction: $event ?? null })"
        >
          @for (item of directions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'intellectualProperty.direction.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ipg-filter-status">
        <span>{{ 'intellectualProperty.field.status' | translate }}</span>
        <nz-select
          nzId="ipg-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
          [ngModel]="store.status()"
          (ngModelChange)="store.setFilters({ status: $event ?? null })"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'intellectualProperty.agreementStatus.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="ipg-filter-search">
        <span>{{ 'intellectualProperty.field.search' | translate }}</span>
        <input
          nz-input
          id="ipg-filter-search"
          [ngModel]="store.search()"
          (change)="store.setFilters({ search: $any($event.target).value })"
        />
      </label>
      <button nz-button type="button" (click)="store.resetFilters()">
        {{ 'intellectualProperty.action.reset' | translate }}
      </button>
      <a nz-button type="button" [routerLink]="['/intellectual-property/royalties']">
        {{ 'intellectualProperty.action.openSimulator' | translate }}
      </a>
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
            <th scope="col">{{ 'intellectualProperty.field.contractCode' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.title' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.direction' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.royaltyBasis' | translate }}</th>
            <th scope="col" class="num">
              {{ 'intellectualProperty.field.advanceBalance' | translate }}
            </th>
            <th scope="col">{{ 'intellectualProperty.field.status' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <th scope="row">{{ row.contract_code }}</th>
              <td>
                {{ row.title }}
                <small class="muted">{{ row.effective_date }} {{ row.expiration_date }}</small>
              </td>
              <td>{{ 'intellectualProperty.direction.' + row.direction | translate }}</td>
              <td>{{ 'intellectualProperty.basis.' + row.royalty_basis | translate }}</td>
              <td class="num">{{ row.advance_recoupment_balance | money: row.currency }}</td>
              <td>
                <nz-tag [nzColor]="color(row.status)">{{
                  'intellectualProperty.agreementStatus.' + row.status | translate
                }}</nz-tag>
              </td>
              <td class="actions">
                <button nz-button nzSize="small" type="button" (click)="openRow(row)">
                  {{ 'intellectualProperty.action.open' | translate }}
                </button>
                @if (canWrite) {
                  @if (row.status === 'DRAFT' || row.status === 'SUSPENDED') {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      (click)="changeStatus(row, 'ACTIVE')"
                    >
                      {{ 'intellectualProperty.action.activate' | translate }}
                    </button>
                  }
                  @if (row.status === 'ACTIVE') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="changeStatus(row, 'SUSPENDED')"
                    >
                      {{ 'intellectualProperty.action.suspend' | translate }}
                    </button>
                  }
                  @if (row.status === 'ACTIVE' || row.status === 'SUSPENDED') {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      (click)="confirmTerminate(row)"
                    >
                      {{ 'intellectualProperty.action.terminate' | translate }}
                    </button>
                  }
                  @if (row.status === 'DRAFT') {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      (click)="confirmDelete(row)"
                    >
                      {{ 'intellectualProperty.action.delete' | translate }}
                    </button>
                  }
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && !store.hasRows()) {
        <nz-empty
          [nzNotFoundContent]="'intellectualProperty.agreement.empty' | translate"
        ></nz-empty>
      }
    </nz-spin>

    <app-ip-agreement-drawer
      [visible]="drawerOpen()"
      [agreementId]="selectedId()"
      (closed)="drawerOpen.set(false)"
      (changed)="store.load()"
    ></app-ip-agreement-drawer>
  `,
})
export class AgreementsComponent implements OnInit {
  readonly store = inject(AgreementsStore);
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly directions = IP_DIRECTIONS;
  readonly statuses = IP_AGREEMENT_STATUSES;
  readonly pageSize = AGREEMENTS_PAGE_SIZE;
  readonly drawerOpen = signal(false);
  readonly selectedId = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  color(status: IpAgreementStatus): string {
    return STATUS_COLOR[status];
  }

  openNew(): void {
    this.selectedId.set(null);
    this.drawerOpen.set(true);
  }

  openRow(row: IpAgreement): void {
    this.selectedId.set(row.id);
    this.drawerOpen.set(true);
  }

  async changeStatus(row: IpAgreement, status: IpAgreementStatus): Promise<void> {
    const result = await this.feedback.attempt(
      this.api.changeAgreementStatus(row.id, status),
      'intellectualProperty.message.agreementStatusChanged',
    );
    if (result.data) {
      await this.store.load();
    }
  }

  confirmTerminate(row: IpAgreement): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.agreement.terminateTitle', {
        code: row.contract_code,
      }),
      nzContent: this.translate.instant('intellectualProperty.agreement.terminateHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.terminate'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: () => this.changeStatus(row, 'TERMINATED'),
    });
  }

  confirmDelete(row: IpAgreement): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.agreement.deleteTitle', {
        code: row.contract_code,
      }),
      nzContent: this.translate.instant('intellectualProperty.agreement.deleteHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.delete'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: async () => {
        const result = await this.feedback.attempt(
          this.api.deleteAgreement(row.id),
          'intellectualProperty.message.agreementDeleted',
        );
        if (result.outcome.ok) {
          await this.store.load();
        }
      },
    });
  }
}
