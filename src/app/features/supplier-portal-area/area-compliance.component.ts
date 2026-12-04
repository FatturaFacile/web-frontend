import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupplierComplianceRow, SupplierPortalAreaApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { apiErrorMessage, COMPLIANCE_STATES, pickedFile, statusStyle, textOrNull } from './supplier-area.utils';

/** The compliance matrix: every required document with its state, and the upload of a new or renewed certificate. */
@Component({
  selector: 'app-area-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzAlertModule, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.COMPLIANCE_TITLE' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="rows()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.DOCUMENT' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.DOCUMENT_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.ISSUED_AT' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.EXPIRES_AT' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.requirement_id) {
          <tr>
            <td>{{ row.name }} @if (row.is_mandatory) { <nz-tag nzColor="red">{{ 'SUPPLIER_AREA.MANDATORY' | translate }}</nz-tag> }</td>
            <td>{{ row.document_number }}</td>
            <td>{{ row.issued_at }}</td>
            <td>{{ row.expires_at }}</td>
            <td>
              <nz-tag [nzColor]="style(row).color">{{ style(row).label | translate }}</nz-tag>
              @if (row.rejection_reason) {
                <div>{{ row.rejection_reason }}</div>
              }
            </td>
            <td><button nz-button nzSize="small" (click)="open(row)">{{ 'SUPPLIER_AREA.UPLOAD' | translate }}</button></td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal appModalActions [nzVisible]="visible()" [nzTitle]="'SUPPLIER_AREA.UPLOAD_DOCUMENT' | translate" (nzOnCancel)="visible.set(false)" (nzOnOk)="upload()" okAction="create" [nzOkDisabled]="form.invalid || file() === null">
      <ng-container *nzModalContent>
        @if (selected(); as row) {
          <p>{{ row.name }}</p>
        }
        <form [formGroup]="form" class="form">
          <label>{{ 'SUPPLIER_AREA.DOCUMENT_NUMBER' | translate }}<input formControlName="reference" maxlength="100" /></label>
          <label>{{ 'SUPPLIER_AREA.ISSUED_AT' | translate }}<input type="date" formControlName="issued_at" /></label>
          <label>{{ 'SUPPLIER_AREA.EXPIRES_AT' | translate }}<input type="date" formControlName="expires_at" /></label>
          <label>{{ 'SUPPLIER_AREA.FILE' | translate }}<input type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="file.set(pick($event))" /></label>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class AreaComplianceComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = signal<SupplierComplianceRow[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly visible = signal(false);
  readonly selected = signal<SupplierComplianceRow | null>(null);
  readonly file = signal<File | null>(null);
  readonly pick = pickedFile;

  readonly form = this.fb.group({ reference: ['', Validators.required], issued_at: [''], expires_at: [''] });

  style(row: SupplierComplianceRow) {
    return statusStyle(COMPLIANCE_STATES, row.state);
  }

  ngOnInit(): void {
    this.reload();
  }

  open(row: SupplierComplianceRow): void {
    this.selected.set(row);
    this.file.set(null);
    this.form.reset();
    this.visible.set(true);
  }

  upload(): void {
    const row = this.selected();
    const file = this.file();
    if (!row || !file) {
      return;
    }
    const raw = this.form.getRawValue();
    this.api
      .uploadDocument({ requirement_id: row.requirement_id, file, reference: textOrNull(raw.reference), issued_at: textOrNull(raw.issued_at), expires_at: textOrNull(raw.expires_at) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.visible.set(false);
          this.message.success(this.translate.instant('SUPPLIER_AREA.DOCUMENT_UPLOADED'));
          this.reload();
        },
        error: (err: unknown) => this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')),
      });
  }

  private reload(): void {
    this.api
      .getCompliance()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rows.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
