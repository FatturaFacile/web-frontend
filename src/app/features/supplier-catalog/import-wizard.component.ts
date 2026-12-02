import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { from, Subject, switchMap, takeWhile, timer } from 'rxjs';
import { SUP_IMPORT_FORMATS, SupImport, SupImportFormat } from '@core';
import { TranslatePipe } from '@shared';
import { SupplierCatalogImportsStore, SupplierCatalogLookupStore } from './supplier-catalog.stores';
import { blankToNull, importProgress, isImportActive } from './supplier-catalog.util';

/** The columns the mapper of a spreadsheet / CSV price list can bind to a header (the others are found by the built-in header aliases). */
export const MAPPABLE_FIELDS = [
  'supplier_sku',
  'manufacturer_code',
  'manufacturer_name',
  'ean_gtin',
  'short_description',
  'list_price',
  'price_unit_multiplier',
  'discount_family_code',
  'discount_1',
  'discount_2',
  'discount_3',
  'net_price',
  'moq',
  'lead_time_days',
  'currency',
  'vat_rate',
  'merchandise_group_code',
  'etim_class_code',
] as const;

export const WIZARD_CURRENCIES = ['EUR', 'CHF'] as const;
export const WIZARD_CHARSETS = ['UTF-8', 'Windows-1252', 'ISO-8859-1', 'CP850'] as const;

/** Formats that read their columns from a header row, so the mapper applies. */
export function usesColumnMapper(format: SupImportFormat): boolean {
  return format === 'csv_custom' || format === 'auto' || format === 'eldas';
}

/**
 * Import wizard: step 1 picks the supplier, the format (or auto-detect), the currency and the price alert threshold; step 2 takes the file
 * (drag and drop) and, for spreadsheets, the column mapping; step 3 follows the streaming import with a live progress bar.
 */
@Component({
  selector: 'app-import-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzStepsModule,
    NzUploadModule,
    RouterLink,
    TranslatePipe,
  ],
  styleUrl: './supplier-catalog.scss',
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'SUPCAT.UI.wizard.title' | translate"
      [nzWidth]="760"
      [nzFooter]="footer"
      [nzMaskClosable]="false"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <nz-steps [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'SUPCAT.UI.wizard.step_source' | translate"></nz-step>
          <nz-step [nzTitle]="'SUPCAT.UI.wizard.step_file' | translate"></nz-step>
          <nz-step [nzTitle]="'SUPCAT.UI.wizard.step_progress' | translate"></nz-step>
        </nz-steps>

        @if (error(); as failure) {
          <nz-alert class="feedback" data-test="wizard-error" nzType="error" nzShowIcon [nzMessage]="failure.text ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
        }

        @switch (step()) {
          @case (0) {
            <div class="toolbar section-title">
              <div class="field grow">
                <label for="supcat-import-wizard-1">{{ 'SUPCAT.UI.wizard.supplier' | translate }}</label>
                <nz-select nzId="supcat-import-wizard-1" style="width: 100%" nzShowSearch data-test="wizard-supplier" [ngModel]="supplierId()" (ngModelChange)="supplierId.set($event)">
                  @for (supplier of lookups.suppliers(); track supplier.id) {
                    <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.supplier_code + ' - ' + supplier.company_name"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field grow">
                <label for="supcat-import-wizard-2">{{ 'SUPCAT.UI.wizard.format' | translate }}</label>
                <nz-select nzId="supcat-import-wizard-2" style="width: 100%" data-test="wizard-format" [ngModel]="format()" (ngModelChange)="onFormat($event)">
                  @for (value of formats; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="'SUPCAT.V.' + value | translate"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="supcat-import-wizard-3">{{ 'SUPCAT.UI.wizard.currency' | translate }}</label>
                <nz-select nzId="supcat-import-wizard-3" style="width: 100%" nzAllowClear data-test="wizard-currency" [ngModel]="currency()" (ngModelChange)="currency.set($event)" [nzPlaceHolder]="'SUPCAT.UI.wizard.currency_auto' | translate">
                  @for (value of currencies; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="supcat-import-wizard-4">{{ 'SUPCAT.UI.wizard.threshold' | translate }}</label>
                <nz-input-number nzId="supcat-import-wizard-4" style="width: 100%" data-test="wizard-threshold" [nzMin]="0" [nzMax]="1000" [nzStep]="0.5" [ngModel]="threshold()" (ngModelChange)="threshold.set($event ?? 5)"></nz-input-number>
              </div>
            </div>
            <p class="hint">{{ 'SUPCAT.UI.wizard.threshold_hint' | translate }}</p>
          }
          @case (1) {
            <nz-upload nzType="drag" [nzBeforeUpload]="hold" [nzFileList]="files()" [nzLimit]="1" (nzFileListChange)="files.set($event)">
              <p class="ant-upload-drag-icon"></p>
              <p class="ant-upload-text">{{ 'SUPCAT.UI.wizard.drop' | translate }}</p>
              <p class="ant-upload-hint">{{ 'SUPCAT.UI.wizard.drop_hint' | translate }}</p>
            </nz-upload>

            <div class="toolbar section-title">
              <div class="field">
                <label for="supcat-import-wizard-5">{{ 'SUPCAT.UI.wizard.charset' | translate }}</label>
                <nz-select nzId="supcat-import-wizard-5" style="width: 100%" nzAllowClear data-test="wizard-charset" [ngModel]="charset()" (ngModelChange)="charset.set($event)" [nzPlaceHolder]="'SUPCAT.UI.wizard.charset_auto' | translate">
                  @for (value of charsets; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                  }
                </nz-select>
              </div>
            </div>

            @if (mapperVisible()) {
              <h4 class="section-title">{{ 'SUPCAT.UI.wizard.mapper' | translate }}</h4>
              <p class="hint">{{ 'SUPCAT.UI.wizard.mapper_hint' | translate }}</p>
              <div class="toolbar">
                @for (field of mappable; track field) {
                  <div class="field">
                    <label for="supcat-import-wizard-6">{{ 'SUPCAT.UI.field.' + field | translate }}</label>
                    <input id="supcat-import-wizard-6" nz-input [attr.data-test]="'map-' + field" [ngModel]="mapping()[field] ?? ''" (ngModelChange)="setMapping(field, $event)" />
                  </div>
                }
              </div>
            }
          }
          @case (2) {
            @if (current(); as run) {
              <div class="section-title" data-test="wizard-progress">
                <nz-progress
                  [nzPercent]="percent()"
                  [nzStatus]="run.status === 'failed' ? 'exception' : run.status === 'completed' ? 'success' : 'active'"
                ></nz-progress>
                <p>
                  <strong>{{ 'SUPCAT.V.' + run.status | translate }}</strong>
                  — {{ 'SUPCAT.UI.wizard.rows' | translate: { done: run.processed_rows, total: run.total_rows ?? 0 } }}
                </p>
                <p class="hint">
                  {{ 'SUPCAT.UI.wizard.counts' | translate: { inserted: run.inserted_rows, updated: run.updated_rows, skipped: run.skipped_rows, errors: run.error_rows } }}
                </p>
                @if (run.error_summary) {
                  <nz-alert nzType="error" nzShowIcon [nzMessage]="run.error_summary"></nz-alert>
                }
                @if (run.status === 'completed' && run.diff_report_id) {
                  <a nz-button nzType="primary" data-test="open-report" [routerLink]="['/supplier-catalog/price-diffs', run.diff_report_id]" (click)="close()">
                    {{ 'SUPCAT.UI.wizard.open_report' | translate }}
                  </a>
                }
              </div>
            }
          }
        }
      </ng-container>
      <ng-template #footer>
        @if (step() < 2) {
          <button nz-button type="button" (click)="close()">{{ 'SUPCAT.UI.cancel' | translate }}</button>
          @if (step() === 1) {
            <button nz-button type="button" (click)="step.set(0)">{{ 'SUPCAT.UI.back' | translate }}</button>
          }
          @if (step() === 0) {
            <button nz-button nzType="primary" type="button" data-test="wizard-next" [disabled]="supplierId() === null" (click)="step.set(1)">{{ 'SUPCAT.UI.next' | translate }}</button>
          } @else {
            <button nz-button nzType="primary" type="button" data-test="wizard-start" [nzLoading]="store.uploading()" [disabled]="files().length === 0" (click)="start()">
              {{ 'SUPCAT.UI.wizard.start' | translate }}
            </button>
          }
        } @else {
          <button nz-button nzType="primary" type="button" data-test="wizard-done" (click)="close()">{{ 'SUPCAT.UI.close' | translate }}</button>
        }
      </ng-template>
    </nz-modal>
  `,
})
export class ImportWizardComponent {
  protected readonly store = inject(SupplierCatalogImportsStore);
  protected readonly lookups = inject(SupplierCatalogLookupStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly closed = output<void>();

  protected readonly formats = SUP_IMPORT_FORMATS;
  protected readonly currencies = WIZARD_CURRENCIES;
  protected readonly charsets = WIZARD_CHARSETS;
  protected readonly mappable = MAPPABLE_FIELDS;

  protected readonly step = signal(0);
  protected readonly supplierId = signal<string | null>(null);
  protected readonly format = signal<SupImportFormat>('auto');
  protected readonly currency = signal<string | null>(null);
  protected readonly threshold = signal(5);
  protected readonly charset = signal<string | null>(null);
  protected readonly mapping = signal<Record<string, string>>({});
  protected readonly files = signal<NzUploadFile[]>([]);
  protected readonly error = signal<{ text: string | null } | null>(null);
  protected readonly current = signal<SupImport | null>(null);

  protected readonly mapperVisible = computed(() => usesColumnMapper(this.format()));
  protected readonly percent = computed(() => {
    const run = this.current();
    return run === null ? 0 : (importProgress(run) ?? 0);
  });

  private readonly follow$ = new Subject<string>();

  /** Holds the file in the list: the upload happens with the form, not at the drop. */
  protected readonly hold = (file: NzUploadFile): boolean => {
    this.files.set([file]);
    return false;
  };

  constructor() {
    this.follow$
      .pipe(
        switchMap((id) =>
          timer(0, 2000).pipe(
            switchMap(() => from(this.store.refreshOne(id))),
            takeWhile((run) => run === null || isImportActive(run.status), true),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((run) => {
        if (run !== null) {
          this.current.set(run);
        }
      });
  }

  protected onFormat(format: SupImportFormat): void {
    this.format.set(format);

    if (format === 'eldas' && this.currency() === null) {
      this.currency.set('CHF');
    }
  }

  protected setMapping(field: string, value: string): void {
    this.mapping.update((current) => ({ ...current, [field]: value }));
  }

  protected async start(): Promise<void> {
    const file = this.files()[0]?.originFileObj ?? (this.files()[0] as unknown as File | undefined);
    const supplierId = this.supplierId();

    if (!(file instanceof File) || supplierId === null) {
      return;
    }

    const columns = Object.fromEntries(Object.entries(this.mapping()).filter(([, header]) => blankToNull(header) !== null).map(([field, header]) => [field, header.trim()]));
    const outcome = await this.store.upload({
      file,
      supplier_id: supplierId,
      format: this.format(),
      currency: this.currency(),
      diff_threshold: this.threshold(),
      mapping: this.mapperVisible() && Object.keys(columns).length > 0 ? { columns } : null,
      options: this.charset() === null ? null : { charset: this.charset() },
    });

    if (!outcome.ok || outcome.import === null) {
      this.error.set({ text: outcome.message });
      return;
    }

    this.error.set(null);
    this.current.set(outcome.import);
    this.step.set(2);
    this.follow$.next(outcome.import.id);
  }

  protected close(): void {
    this.reset();
    this.closed.emit();
  }

  private reset(): void {
    this.step.set(0);
    this.files.set([]);
    this.mapping.set({});
    this.current.set(null);
    this.error.set(null);
  }
}
