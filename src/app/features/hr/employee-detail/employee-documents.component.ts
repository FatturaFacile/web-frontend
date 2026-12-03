import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal, TemplateRef, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  applyServerErrors,
  EMPLOYEE_DOCUMENT_TYPES,
  EmployeeDocumentResource,
  EmployeeDocumentType,
  FetchGridModel,
  HrEmployeeApiService,
  I18nService,
  isValidationError,
  PermissionsService,
} from '@core';
import { BaseTableComponent, IconActionDirective, ModalActionsDirective, TableColumnDef, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError, saveBlob } from '../shared/hr-http.util';
import { isVersionedDocument } from './employee-360.utils';
import { DocumentVersionsDrawerComponent } from './document-versions-drawer.component';

/** Personnel file: documents with health flag, visibility to the employee and retention date. */
@Component({
  selector: 'app-employee-documents',
  styleUrl: './employee-documents.component.scss',
  imports: [
    BaseTableComponent,
    IconActionDirective,
    ModalActionsDirective,
    DatePipe,
    DocumentVersionsDrawerComponent,
    ReactiveFormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTagModule,
    TranslatePipe,
  ],
  templateUrl: './employee-documents.component.html',
})
export class EmployeeDocumentsComponent {
  readonly employeeId = input.required<string>();

  private readonly api = inject(HrEmployeeApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);

  protected readonly canWrite = computed(() => this.permissions.canWrite('hr'));
  /** Server-driven grid of the personnel file. */
  protected readonly grid = new FetchGridModel<EmployeeDocumentResource>((query) =>
    this.api.getEmployeeDocuments(this.employeeId(), query),
  );
  private readonly typeTpl = viewChild<TemplateRef<unknown>>('typeTpl');
  private readonly expiryTpl = viewChild<TemplateRef<unknown>>('expiryTpl');
  private readonly retentionTpl = viewChild<TemplateRef<unknown>>('retentionTpl');
  private readonly flagsTpl = viewChild<TemplateRef<unknown>>('flagsTpl');
  protected readonly columns = computed<TableColumnDef<EmployeeDocumentResource>[]>(() => {
    return [
      { key: 'title', header: 'hrmCommon.title' },
      {
        key: 'document_type',
        header: 'hrmCommon.type',
        valueGetter: (doc) => this.i18n.translate('hrmEmp.docType.' + doc.document_type),
        valueLabel: (value) => this.i18n.translate('hrmEmp.docType.' + value),
        customCellTemplate: this.typeTpl(),
      },
      { key: 'expiry_date', header: 'hrmEmp.expiryDate', customCellTemplate: this.expiryTpl() },
      { key: 'retention_until', header: 'hrmEmp.retentionUntil', customCellTemplate: this.retentionTpl() },
      {
        key: 'flags',
        header: 'hrmEmp.flags',
        sortable: false,
        filterable: false,
        groupable: false,
        exportable: false,
        customCellTemplate: this.flagsTpl(),
      },
    ];
  });
  protected readonly saving = signal(false);
  protected readonly formOpen = signal(false);
  /** The document whose version history is open. */
  protected readonly versionsOf = signal<EmployeeDocumentResource | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly fileMissing = signal(false);
  protected readonly typeOptions = EMPLOYEE_DOCUMENT_TYPES;

  protected readonly form = this.fb.group({
    document_type: ['other' as EmployeeDocumentType, Validators.required],
    title: ['', [Validators.required, Validators.maxLength(200)]],
    issue_date: [''],
    expiry_date: [''],
    retention_until: [''],
    contains_health_data: [false],
    is_confidential: [false],
    visible_to_employee: [false],
  });

  protected reload(): void {
    this.grid.reload();
  }

  protected isVersioned(doc: EmployeeDocumentResource): boolean {
    return isVersionedDocument(doc.document_type);
  }

  protected openForm(): void {
    this.form.reset();
    this.file.set(null);
    this.fileMissing.set(false);
    this.formOpen.set(true);
  }

  protected onFileSelected(event: Event): void {
    const selected = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.file.set(selected);
    this.fileMissing.set(selected === null);
  }

  protected upload(): void {
    const file = this.file();
    if (this.form.invalid || !file) {
      this.fileMissing.set(!file);
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .uploadEmployeeDocument(this.employeeId(), {
        file,
        document_type: value.document_type,
        title: value.title,
        issue_date: value.issue_date || null,
        expiry_date: value.expiry_date || null,
        retention_until: value.retention_until || null,
        contains_health_data: value.contains_health_data,
        is_confidential: value.is_confidential,
        visible_to_employee: value.visible_to_employee,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.formOpen.set(false);
          this.message.success(this.i18n.translate('hrmCommon.saved'));
          this.reload();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          if (isValidationError(err)) {
            applyServerErrors(this.form, err);
          } else {
            reportHttpError(err, this.message, this.i18n);
          }
        },
      });
  }

  protected download(doc: EmployeeDocumentResource): void {
    this.api.downloadEmployeeDocument(doc.id).subscribe({
      next: (blob) => saveBlob(blob, doc.original_name ?? doc.title),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected remove(doc: EmployeeDocumentResource): void {
    this.api.deleteEmployeeDocument(doc.id).subscribe({
      next: () => {
        this.message.success(this.i18n.translate('hrmCommon.deleted'));
        this.reload();
      },
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }
}
