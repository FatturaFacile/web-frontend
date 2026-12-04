import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { F24Delegation, F24DelegationStatus, I18nService, PermissionsService } from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { F24EditorDrawerComponent } from './f24-editor-drawer.component';
import { emptyForm, F24Form, formFromDelegation, toPayload } from './f24-form';
import { F24Store } from './f24.store';

export const F24_STATUS_COLORS: Record<F24DelegationStatus, string> = {
  draft: 'default',
  validated: 'blue',
  generated: 'purple',
  paid: 'green',
  submitted: 'cyan',
  settled: 'green',
  rejected: 'red',
};

/** Whole days from today to a date: negative once it has passed. */
export function daysUntil(date: string, today: Date = new Date()): number {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

/**
 * Modello F24 of the company: the calendar of the recurring statutory deadlines with the delegations paid on each date,
 * and the delegations with their steps (validate, generate the telematic file, mark as paid) and the printable summary.
 */
@Component({
  selector: 'app-f24',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [F24Store],
  imports: [
    DatePipe,
    F24EditorDrawerComponent,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'F24.TITLE' | translate" [subtitle]="'F24.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">{{ 'F24.NEW' | translate }}</button>
        }
      </ng-container>
    </app-page-header>

    <app-f24-editor-drawer
      [open]="editorOpen()"
      [initial]="editorForm()"
      [taxCodes]="store.taxCodes()"
      [saving]="store.busy()"
      (closed)="editorOpen.set(false)"
      (saved)="save($event)"
    ></app-f24-editor-drawer>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }
    @if (store.issues().length > 0) {
      <nz-alert class="card" nzType="warning" nzShowIcon [nzMessage]="'F24.ISSUES' | translate">
        <ul nz-alert-description>
          @for (issue of store.issues(); track issue.path + issue.code) {
            <li>{{ issue.message }}</li>
          }
        </ul>
      </nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'F24.TAB_CALENDAR' | translate">
        <nz-alert class="card" nzType="info" nzShowIcon [nzMessage]="'F24.CALENDAR_NOTE' | translate"></nz-alert>
        <div class="year">
          <label for="f24-year">{{ 'F24.YEAR' | translate }}</label>
          <nz-input-number
            nzId="f24-year"
            [nzMin]="2000"
            [nzMax]="2100"
            [ngModel]="store.year()"
            (ngModelChange)="changeYear($event)"
          ></nz-input-number>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #deadlines [nzData]="store.deadlines()" [nzPageSize]="24" nzSize="middle">
            <thead>
              <tr>
                <th>{{ 'F24.COL_DUE' | translate }}</th>
                <th>{{ 'F24.COL_DEADLINE' | translate }}</th>
                <th>{{ 'F24.COL_CODES' | translate }}</th>
                <th>{{ 'F24.COL_DELEGATIONS' | translate }}</th>
                <th>{{ 'F24.COL_STATE' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of deadlines.data; track row.key) {
                <tr>
                  <td>{{ row.due_date | date: 'dd.MM.yyyy' }}</td>
                  <td>{{ row.label }}</td>
                  <td>
                    @for (code of row.tax_codes; track code) {
                      <code>{{ code }}</code>
                      &nbsp;
                    }
                  </td>
                  <td>
                    @for (d of row.delegations; track d.id) {
                      <nz-tag [nzColor]="statusColor(d.status)">{{ d.total_payable }}</nz-tag>
                    }
                  </td>
                  <td>
                    @if (row.overdue) {
                      <nz-tag nzColor="red">{{ 'F24.OVERDUE' | translate }}</nz-tag>
                    } @else if (days(row.due_date) >= 0 && days(row.due_date) <= 14) {
                      <nz-tag nzColor="orange">{{ 'F24.DUE_SOON' | translate }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'F24.TAB_DELEGATIONS' | translate">
        <nz-spin [nzSpinning]="store.loading() || store.busy()">
          @if (store.delegations().length === 0 && !store.loading()) {
            <nz-empty [nzNotFoundContent]="'F24.EMPTY' | translate"></nz-empty>
          } @else {
            <nz-table #table [nzData]="store.delegations()" [nzShowPagination]="false" nzSize="middle">
              <thead>
                <tr>
                  <th>{{ 'F24.COL_PAYMENT_DATE' | translate }}</th>
                  <th>{{ 'F24.COL_TAXPAYER' | translate }}</th>
                  <th>{{ 'F24.COL_PAYABLE' | translate }}</th>
                  <th>{{ 'F24.COL_STATE' | translate }}</th>
                  <th>{{ 'F24.COL_ACTIONS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of table.data; track row.id) {
                  <tr>
                    <td>{{ row.payment_date | date: 'dd.MM.yyyy' }}</td>
                    <td>{{ row.taxpayer_name }} {{ row.taxpayer_first_name }}</td>
                    <td>EUR {{ row.total_payable }}</td>
                    <td>
                      <nz-tag [nzColor]="statusColor(row.status)">{{ 'F24.STATUS.' + row.status | translate }}</nz-tag>
                    </td>
                    <td class="actions">
                      @if (canWrite()) {
                        @if (row.status === 'draft' || row.status === 'validated') {
                          <button nz-button nzSize="small" type="button" (click)="openEdit(row)">
                            {{ 'F24.EDIT' | translate }}
                          </button>
                          <button nz-button nzSize="small" type="button" (click)="store.validate(row.id)">
                            {{ 'F24.VALIDATE' | translate }}
                          </button>
                        }
                        @if (row.status === 'validated') {
                          <button nz-button nzSize="small" type="button" (click)="store.generate(row.id)">
                            {{ 'F24.GENERATE' | translate }}
                          </button>
                        }
                        @if (row.status === 'generated') {
                          <button nz-button nzSize="small" type="button" (click)="store.markPaid(row.id)">
                            {{ 'F24.MARK_PAID' | translate }}
                          </button>
                        }
                      }
                      @if (row.status === 'generated' || row.status === 'paid') {
                        <button nz-button nzSize="small" type="button" (click)="downloadFile(row)">
                          {{ 'F24.DOWNLOAD_FILE' | translate }}
                        </button>
                      }
                      <button nz-button nzSize="small" type="button" (click)="downloadSummary(row)">
                        {{ 'F24.DOWNLOAD_SUMMARY' | translate }}
                      </button>
                      @if (canWrite() && row.status !== 'paid') {
                        <button
                          nz-button
                          nzSize="small"
                          nzDanger
                          type="button"
                          nz-popconfirm
                          [nzPopconfirmTitle]="'F24.CONFIRM_DELETE' | translate"
                          (nzOnConfirm)="store.remove(row.id)"
                        >
                          {{ 'F24.DELETE' | translate }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .year {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 12px 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
})
export class F24Component implements OnInit {
  protected readonly store = inject(F24Store);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = computed(() => this.permissions.canWrite('treasury'));
  protected readonly days = daysUntil;
  protected readonly editorOpen = signal(false);
  protected readonly editorForm = signal<F24Form>(emptyForm());

  ngOnInit(): void {
    void this.store.load();
  }

  protected openCreate(): void {
    this.editorForm.set(emptyForm());
    this.editorOpen.set(true);
  }

  protected async openEdit(row: F24Delegation): Promise<void> {
    const full = await this.store.fetchDelegation(row.id);
    if (full) {
      this.editorForm.set(formFromDelegation(full));
      this.editorOpen.set(true);
    }
  }

  protected async save(form: F24Form): Promise<void> {
    if (await this.store.save(form.id, toPayload(form))) {
      this.editorOpen.set(false);
      this.toast.success(this.i18n.translate('F24.SAVED'));
    }
  }

  protected statusColor(status: F24DelegationStatus): string {
    return F24_STATUS_COLORS[status];
  }

  protected changeYear(year: number | null): void {
    if (year) {
      void this.store.setYear(year);
    }
  }

  protected async downloadFile(row: F24Delegation): Promise<void> {
    const blob = await this.store.downloadFile(row.id);
    if (blob) {
      downloadBlob(blob, row.file_name ?? `f24-${row.payment_date}.txt`);
      this.toast.success(this.i18n.translate('F24.DOWNLOADED'));
    }
  }

  protected async downloadSummary(row: F24Delegation): Promise<void> {
    const blob = await this.store.downloadSummary(row.id);
    if (blob) {
      downloadBlob(blob, `f24-${row.payment_date}.pdf`);
    }
  }
}
