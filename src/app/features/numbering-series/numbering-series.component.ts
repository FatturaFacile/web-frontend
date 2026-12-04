import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService, NumberingSeries, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { formatSeriesNumber, NumberingSeriesStore } from './numbering-series.store';

/** Translation key of a document type (`NUMBERING.TYPE.<TYPE>`). */
export function numberingTypeKey(documentType: string): string {
  return `NUMBERING.TYPE.${documentType.toUpperCase()}`;
}

interface SeriesForm {
  id: string | null;
  documentType: string;
  fiscalYear: number;
  prefix: string;
  padding: number;
  nextNumber: number;
  /** Numbers were already issued: prefix and next number cannot change, and the width cannot shrink. */
  frozen: boolean;
  minPadding: number;
}

const currentYear = (): number => new Date().getFullYear();

const emptyForm = (documentType: string, prefix: string): SeriesForm => ({
  id: null,
  documentType,
  fiscalYear: currentYear(),
  prefix,
  padding: 4,
  nextNumber: 1,
  frozen: false,
  minPadding: 1,
});

/**
 * Numbering series (sezionali) of the sales documents: one per document type and fiscal year, with prefix, width of the
 * progressive number and next number. A series that has issued numbers keeps its prefix and next number so the
 * numbering stays progressive and gapless; the preview shows the number its next document will get.
 */
@Component({
  selector: 'app-numbering-series',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [NumberingSeriesStore],
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'NUMBERING.TITLE' | translate" [subtitle]="'NUMBERING.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">
            {{ 'NUMBERING.NEW' | translate }}
          </button>
        }
      </ng-container>
    </app-page-header>

    <nz-alert class="card" nzType="info" nzShowIcon [nzMessage]="'NUMBERING.RULE_NOTE' | translate"></nz-alert>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <div class="filters">
      <nz-select
        class="filter"
        nzAllowClear
        [nzPlaceHolder]="'NUMBERING.FILTER_TYPE' | translate"
        [ngModel]="store.filters().document_type ?? null"
        (ngModelChange)="filterType($event)"
      >
        @for (type of store.documentTypes(); track type.document_type) {
          <nz-option [nzValue]="type.document_type" [nzLabel]="typeKey(type.document_type) | translate"></nz-option>
        }
      </nz-select>
      <nz-input-number
        class="filter"
        [nzPlaceHolder]="'NUMBERING.FILTER_YEAR' | translate"
        [nzMin]="2000"
        [nzMax]="2100"
        [ngModel]="store.filters().fiscal_year ?? null"
        (ngModelChange)="filterYear($event)"
      ></nz-input-number>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.series().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'NUMBERING.EMPTY' | translate"></nz-empty>
      } @else {
        <nz-table #table [nzData]="store.series()" [nzShowPagination]="false" nzSize="middle">
          <thead>
            <tr>
              <th>{{ 'NUMBERING.COL_TYPE' | translate }}</th>
              <th>{{ 'NUMBERING.COL_YEAR' | translate }}</th>
              <th>{{ 'NUMBERING.COL_PREFIX' | translate }}</th>
              <th>{{ 'NUMBERING.COL_PADDING' | translate }}</th>
              <th>{{ 'NUMBERING.COL_LAST' | translate }}</th>
              <th>{{ 'NUMBERING.COL_NEXT' | translate }}</th>
              <th>{{ 'NUMBERING.COL_STATE' | translate }}</th>
              @if (canWrite()) {
                <th>{{ 'NUMBERING.COL_ACTIONS' | translate }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ typeKey(row.document_type) | translate }}</td>
                <td>{{ row.fiscal_year }}</td>
                <td>
                  <code>{{ row.prefix }}</code>
                </td>
                <td>{{ row.padding }}</td>
                <td>{{ row.last_number }}</td>
                <td>
                  <code>{{ row.next_document_number }}</code>
                </td>
                <td>
                  <nz-tag [nzColor]="row.in_use ? 'blue' : 'default'">
                    {{ (row.in_use ? 'NUMBERING.IN_USE' : 'NUMBERING.UNUSED') | translate }}
                  </nz-tag>
                </td>
                @if (canWrite()) {
                  <td>
                    <button nz-button nzSize="small" type="button" (click)="openEdit(row)">
                      {{ 'NUMBERING.EDIT_BTN' | translate }}
                    </button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="modalOpen()"
      [nzTitle]="(form().id ? 'NUMBERING.EDIT' : 'NUMBERING.NEW') | translate"
      [nzMaskClosable]="false"
      [nzOkText]="(form().id ? 'NUMBERING.SAVE' : 'NUMBERING.CREATE') | translate"
      [nzCancelText]="'NUMBERING.CANCEL' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="modalOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (form().frozen) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'NUMBERING.FROZEN_HINT' | translate"></nz-alert>
        }
        <div class="field">
          <span class="label">{{ 'NUMBERING.FIELD_TYPE' | translate }}</span>
          <nz-select
            class="full"
            [ngModel]="form().documentType"
            [nzDisabled]="form().id !== null"
            (ngModelChange)="selectType($event)"
          >
            @for (type of store.documentTypes(); track type.document_type) {
              <nz-option [nzValue]="type.document_type" [nzLabel]="typeKey(type.document_type) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="numbering-year">{{ 'NUMBERING.FIELD_YEAR' | translate }}</label>
          <nz-input-number
            nzId="numbering-year"
            [nzMin]="2000"
            [nzMax]="2100"
            [nzDisabled]="form().id !== null"
            [ngModel]="form().fiscalYear"
            (ngModelChange)="patch({ fiscalYear: $event })"
          ></nz-input-number>
        </div>
        <div class="field">
          <label for="numbering-prefix">{{ 'NUMBERING.FIELD_PREFIX' | translate }}</label>
          <input
            id="numbering-prefix"
            nz-input
            maxlength="20"
            [disabled]="form().frozen"
            [ngModel]="form().prefix"
            (ngModelChange)="patch({ prefix: $event })"
          />
          <small>{{ 'NUMBERING.FIELD_PREFIX_HINT' | translate }}</small>
        </div>
        <div class="field">
          <label for="numbering-padding">{{ 'NUMBERING.FIELD_PADDING' | translate }}</label>
          <nz-input-number
            nzId="numbering-padding"
            [nzMin]="form().minPadding"
            [nzMax]="10"
            [ngModel]="form().padding"
            (ngModelChange)="patch({ padding: $event })"
          ></nz-input-number>
        </div>
        <div class="field">
          <label for="numbering-next">{{ 'NUMBERING.FIELD_NEXT' | translate }}</label>
          <nz-input-number
            nzId="numbering-next"
            [nzMin]="1"
            [nzDisabled]="form().frozen"
            [ngModel]="form().nextNumber"
            (ngModelChange)="patch({ nextNumber: $event })"
          ></nz-input-number>
        </div>
        <p class="preview">
          <strong>{{ 'NUMBERING.PREVIEW' | translate }}:</strong> <code>{{ preview() }}</code>
        </p>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin: 12px 0;
    }
    .filter {
      min-width: 220px;
    }
    .full {
      width: 100%;
    }
    .field {
      margin-top: 16px;
    }
    .field > label,
    .field > .label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .field small {
      display: block;
      margin-top: 4px;
      opacity: 0.7;
    }
    .preview {
      margin-top: 20px;
    }
  `,
})
export class NumberingSeriesComponent implements OnInit {
  protected readonly store = inject(NumberingSeriesStore);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = computed(() => this.permissions.canWrite('invoicing_settings'));
  protected readonly modalOpen = signal(false);
  protected readonly form = signal<SeriesForm>(emptyForm('invoice', 'INV-'));
  protected readonly typeKey = numberingTypeKey;
  protected readonly preview = computed(() => {
    const f = this.form();
    return formatSeriesNumber(f.prefix, f.fiscalYear, f.nextNumber, f.padding);
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected filterType(documentType: string | null): void {
    void this.store.setFilters({ ...this.store.filters(), document_type: documentType ?? undefined });
  }

  protected filterYear(year: number | null): void {
    void this.store.setFilters({ ...this.store.filters(), fiscal_year: year ?? undefined });
  }

  protected patch(change: Partial<SeriesForm>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected openCreate(): void {
    const first = this.store.documentTypes()[0];
    this.form.set(emptyForm(first?.document_type ?? 'invoice', first?.default_prefix ?? 'INV-'));
    this.modalOpen.set(true);
  }

  protected openEdit(row: NumberingSeries): void {
    this.form.set({
      id: row.id,
      documentType: row.document_type,
      fiscalYear: row.fiscal_year,
      prefix: row.prefix,
      padding: row.padding,
      nextNumber: row.next_number,
      frozen: row.in_use,
      minPadding: row.in_use ? row.padding : 1,
    });
    this.modalOpen.set(true);
  }

  /** Choosing a type of a new series proposes the default prefix of that type. */
  protected selectType(documentType: string): void {
    const type = this.store.documentTypes().find((t) => t.document_type === documentType);
    this.patch({ documentType, prefix: type?.default_prefix ?? this.form().prefix });
  }

  protected async save(): Promise<void> {
    const f = this.form();
    const ok = f.id
      ? await this.store.update(f.id, f.frozen ? { padding: f.padding } : { prefix: f.prefix, padding: f.padding, next_number: f.nextNumber })
      : await this.store.create({
          document_type: f.documentType,
          fiscal_year: f.fiscalYear,
          prefix: f.prefix,
          padding: f.padding,
          next_number: f.nextNumber,
        });
    if (ok) {
      this.modalOpen.set(false);
      this.toast.success(this.i18n.translate(f.id ? 'NUMBERING.SAVED' : 'NUMBERING.CREATED'));
    }
  }
}
