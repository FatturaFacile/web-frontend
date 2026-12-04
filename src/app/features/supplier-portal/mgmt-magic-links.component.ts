import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProcurementApiService, ProcurementSupplier, SupplierMagicLinkPurpose, SupplierMagicLinkRecord, SupplierPortalManagementApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Magic links sent to suppliers: send a scoped single-use link, see what happened to it, revoke it. */
@Component({
  selector: 'app-mgmt-magic-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ModalActionsDirective, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <button nz-button nzType="primary" (click)="open()">{{ 'SUPPLIER_PORTAL_MGMT.SEND_LINK' | translate }}</button>
    <nz-table #table [nzData]="links()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.SUPPLIER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.PURPOSE' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.SENT_TO' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.EXPIRES_AT' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (link of table.data; track link.id) {
          <tr>
            <td>{{ supplierName(link.supplier_id) }}</td>
            <td>{{ purposeLabel(link.purpose) | translate }}</td>
            <td>{{ link.sent_to }}</td>
            <td>{{ link.expires_at | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td>
              @if (link.redeemed_at) {
                <nz-tag nzColor="green">{{ 'SUPPLIER_PORTAL_MGMT.LINK_USED' | translate }}</nz-tag>
              } @else if (link.revoked_at) {
                <nz-tag>{{ 'SUPPLIER_PORTAL_MGMT.LINK_REVOKED' | translate }}</nz-tag>
              } @else if (link.is_usable) {
                <nz-tag nzColor="blue">{{ 'SUPPLIER_PORTAL_MGMT.LINK_ACTIVE' | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="orange">{{ 'SUPPLIER_PORTAL_MGMT.LINK_EXPIRED' | translate }}</nz-tag>
              }
            </td>
            <td>
              @if (link.is_usable) {
                <button nz-button nzSize="small" nzDanger (click)="revoke(link)">{{ 'SUPPLIER_PORTAL_MGMT.REVOKE' | translate }}</button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal appModalActions [nzVisible]="visible()" [nzTitle]="'SUPPLIER_PORTAL_MGMT.SEND_LINK' | translate" (nzOnCancel)="visible.set(false)" (nzOnOk)="send()" okAction="create" [nzOkDisabled]="form.invalid">
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label>{{ 'SUPPLIER_PORTAL_MGMT.SUPPLIER' | translate }}
            <select formControlName="supplier_id">
              <option value="">-</option>
              @for (supplier of suppliers(); track supplier.id) {
                <option [value]="supplier.id">{{ supplier.company_name }}</option>
              }
            </select>
          </label>
          <label>{{ 'SUPPLIER_PORTAL_MGMT.PURPOSE' | translate }}
            <select formControlName="purpose">
              @for (purpose of purposes; track purpose) {
                <option [value]="purpose">{{ purposeLabel(purpose) | translate }}</option>
              }
            </select>
          </label>
          @if (form.controls.purpose.value !== 'login') {
            <label>{{ 'SUPPLIER_PORTAL_MGMT.SUBJECT_ID' | translate }}<input formControlName="subject_id" /></label>
          }
          <label>{{ 'SUPPLIER_PORTAL_MGMT.EMAIL' | translate }}<input type="email" formControlName="email" /></label>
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
export class MgmtMagicLinksComponent implements OnInit {
  private readonly api = inject(SupplierPortalManagementApiService);
  private readonly procurement = inject(ProcurementApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly links = signal<SupplierMagicLinkRecord[]>([]);
  readonly suppliers = signal<ProcurementSupplier[]>([]);
  readonly loading = signal(true);
  readonly visible = signal(false);
  readonly purposes: SupplierMagicLinkPurpose[] = ['login', 'rfq', 'purchase_order'];

  readonly form = this.fb.group({
    supplier_id: ['', Validators.required],
    purpose: ['login' as SupplierMagicLinkPurpose],
    subject_id: [''],
    email: ['', Validators.email],
  });

  purposeLabel(purpose: string): string {
    return purpose === 'rfq' ? 'SUPPLIER_PORTAL_MGMT.PURPOSE_RFQ' : purpose === 'purchase_order' ? 'SUPPLIER_PORTAL_MGMT.PURPOSE_ORDER' : 'SUPPLIER_PORTAL_MGMT.PURPOSE_LOGIN';
  }

  supplierName(id: string): string {
    return this.suppliers().find((supplier) => supplier.id === id)?.company_name ?? id;
  }

  ngOnInit(): void {
    this.reload();
    this.procurement
      .getSuppliers({ per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.suppliers.set(res.data), error: () => this.suppliers.set([]) });
  }

  open(): void {
    this.form.reset({ purpose: 'login' });
    this.visible.set(true);
  }

  send(): void {
    const raw = this.form.getRawValue();
    this.api
      .sendMagicLink({ supplier_id: raw.supplier_id, purpose: raw.purpose, subject_id: raw.purpose === 'login' || raw.subject_id === '' ? null : raw.subject_id, email: raw.email === '' ? null : raw.email })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.visible.set(false);
          this.message.success(this.translate.instant('SUPPLIER_PORTAL_MGMT.LINK_SENT'));
          this.reload();
        },
        error: () => this.message.error(this.translate.instant('SUPPLIER_PORTAL_MGMT.ACTION_ERROR')),
      });
  }

  revoke(link: SupplierMagicLinkRecord): void {
    this.api
      .revokeMagicLink(link.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('SUPPLIER_PORTAL_MGMT.LINK_REVOKED_DONE'));
          this.reload();
        },
        error: () => this.message.error(this.translate.instant('SUPPLIER_PORTAL_MGMT.ACTION_ERROR')),
      });
  }

  private reload(): void {
    this.api
      .getMagicLinks()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.links.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
