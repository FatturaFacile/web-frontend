import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OrderAttachment, OrderAttachmentKind, OrderAttachmentsApiService, OrderOption } from '../../../data-access/supplier-portal/order-attachments-api.service';

const KINDS: readonly OrderAttachmentKind[] = ['drawing', 'specification', 'certificate', 'other'];

/** Technical files (drawings, specifications, certificates) of a purchase order that the supplier can download in its portal. */
@Component({
  selector: 'app-order-attachments-page',
  imports: [DatePipe, FormsModule, NzButtonModule, NzCardModule, NzInputModule, NzPopconfirmModule, NzSelectModule, NzTableModule, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header [title]="'SUPPLIER_ORDERS.ATTACHMENTS.TITLE' | translate" [subtitle]="'SUPPLIER_ORDERS.ATTACHMENTS.SUBTITLE' | translate" />

    <nz-card>
      <div class="bar">
        <nz-select
          class="order"
          nzShowSearch
          nzServerSearch
          [nzPlaceHolder]="'SUPPLIER_ORDERS.ATTACHMENTS.ORDER' | translate"
          [ngModel]="orderId()"
          (ngModelChange)="select($event)"
          (nzOnSearch)="search($event)"
        >
          @for (order of orders(); track order.id) {
            <nz-option [nzValue]="order.id" [nzLabel]="order.order_number" />
          }
        </nz-select>
      </div>

      @if (orderId()) {
        <div class="bar">
          <nz-select class="kind" [(ngModel)]="kind">
            @for (option of kinds; track option) {
              <nz-option [nzValue]="option" [nzLabel]="'SUPPLIER_ORDERS.ATTACHMENTS.KIND_' + option.toUpperCase() | translate" />
            }
          </nz-select>
          <input nz-input class="title" maxlength="255" [placeholder]="'SUPPLIER_ORDERS.ATTACHMENTS.NAME' | translate" [(ngModel)]="title" />
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.dxf,.dwg,.step,.stp,.iges,.igs,.zip,.txt" (change)="pick($event)" data-testid="attachment-file" />
          <button nz-button nzType="primary" type="button" [disabled]="!file()" [nzLoading]="saving()" (click)="upload()">
            {{ 'SUPPLIER_ORDERS.ATTACHMENTS.SHARE' | translate }}
          </button>
        </div>

        <nz-table #table [nzData]="attachments()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'SUPPLIER_ORDERS.ATTACHMENTS.FILE' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.ATTACHMENTS.NAME' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.ATTACHMENTS.KIND' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.ATTACHMENTS.SHARED_AT' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (attachment of table.data; track attachment.id) {
              <tr data-testid="attachment-row">
                <td>{{ attachment.file_name }}</td>
                <td>{{ attachment.title }}</td>
                <td>{{ 'SUPPLIER_ORDERS.ATTACHMENTS.KIND_' + attachment.kind.toUpperCase() | translate }}</td>
                <td>{{ attachment.shared_at | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>
                  <button nz-button nzSize="small" type="button" data-testid="attachment-reclassify" (click)="reclassify(attachment)">
                    {{ 'SUPPLIER_ORDERS.ATTACHMENTS.RECLASSIFY' | translate }}
                  </button>
                  <button nz-button nzDanger nzSize="small" type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPPLIER_ORDERS.ATTACHMENTS.REMOVE_CONFIRM' | translate" (nzOnConfirm)="remove(attachment)">
                    {{ 'COMMON.DELETE' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-card>
  `,
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
    }
    .order {
      min-width: 280px;
    }
    .kind {
      min-width: 180px;
    }
    .title {
      max-width: 280px;
    }
  `,
})
export class OrderAttachmentsPageComponent implements OnInit {
  private readonly api = inject(OrderAttachmentsApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly kinds = KINDS;
  readonly orders = signal<OrderOption[]>([]);
  readonly orderId = signal<string | null>(null);
  readonly attachments = signal<OrderAttachment[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly file = signal<File | null>(null);
  kind: OrderAttachmentKind = 'drawing';
  title = '';

  ngOnInit(): void {
    this.search('');
  }

  search(term: string): void {
    this.api
      .orders(term)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (orders) => this.orders.set(orders), error: () => this.fail() });
  }

  select(orderId: string | null): void {
    this.orderId.set(orderId);
    this.attachments.set([]);
    this.load();
  }

  pick(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  upload(): void {
    const orderId = this.orderId();
    const file = this.file();
    if (orderId === null || file === null) {
      return;
    }
    this.saving.set(true);
    this.api
      .upload(orderId, file, this.kind, this.title)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.title = '';
          this.load();
        },
        error: () => {
          this.saving.set(false);
          this.fail();
        },
      });
  }

  /** Gives a file already shared the kind and name chosen above. */
  reclassify(attachment: OrderAttachment): void {
    const orderId = this.orderId();
    if (orderId === null) {
      return;
    }
    this.api
      .share(orderId, attachment, this.kind, this.title || (attachment.title ?? ''))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: () => this.fail() });
  }

  remove(attachment: OrderAttachment): void {
    this.api
      .remove(attachment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: () => this.fail() });
  }

  private load(): void {
    const orderId = this.orderId();
    if (orderId === null) {
      return;
    }
    this.loading.set(true);
    this.api
      .list(orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (attachments) => {
          this.attachments.set(attachments);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.fail();
        },
      });
  }

  private fail(): void {
    this.message.error(this.translate.instant('SUPPLIER_PORTAL.ACTION_ERROR'));
  }
}
