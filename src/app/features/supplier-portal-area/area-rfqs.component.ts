import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AreaRecord, SupplierPortalAreaApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { text } from './supplier-area.utils';

/** The requests for quotation the supplier was invited to. */
@Component({
  selector: 'app-area-rfqs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzAlertModule, NzEmptyModule, NzTableModule, NzTagModule, RouterLink, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.RFQS_TITLE' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="rfqs()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.RFQ_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.RFQ_SUBJECT' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.DEADLINE' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (rfq of table.data; track rfq['id']) {
          <tr>
            <td>{{ text(rfq, 'rfq_number') }}</td>
            <td>{{ text(rfq, 'title') }}</td>
            <td>{{ text(rfq, 'response_deadline') | date: 'dd/MM/yyyy' }}</td>
            <td>
              <nz-tag>{{ text(rfq, 'status') }}</nz-tag>
              @if (rfq['can_quote'] === true) {
                <nz-tag nzColor="green">{{ 'SUPPLIER_AREA.OPEN_FOR_QUOTE' | translate }}</nz-tag>
              }
            </td>
            <td><a [routerLink]="['/supplier-portal-area/rfqs', rfq['id']]">{{ 'SUPPLIER_AREA.OPEN' | translate }}</a></td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!loading() && rfqs().length === 0) {
      <nz-empty [nzNotFoundContent]="'SUPPLIER_AREA.RFQS_EMPTY' | translate" />
    }
  `,
})
export class AreaRfqsComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rfqs = signal<AreaRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly text = text;

  ngOnInit(): void {
    this.api
      .getRfqs()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rfqs.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
