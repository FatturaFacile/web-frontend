import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ReturnsLookupsService } from '../returns-lookups.service';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RMA_DISPOSITIONS, RmaAuthorization, RmaDisposition, RmaInspectLine, RmaLine, RmaPhoto } from './rma.models';
import { needsSupplier, photosOfKind } from './rma.util';

interface InspectionDraft {
  received: number;
  disposition: RmaDisposition | null;
  supplierId: string | null;
  notes: string;
  files: NzUploadFile[];
}

/** Warehouse workbench of a return: dock receipt, inspection photos and the disposition of every received line. */
@Component({
  selector: 'app-rma-inspection-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule, NzInputNumberModule, NzModalModule, NzSelectModule, NzTableModule, NzTagModule, NzUploadModule],
  template: `
    @if (editable()) {
      <nz-table [nzData]="rma().lines ?? []" nzSize="small" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.APPROVED_QTY' | translate }}</th>
            <th>{{ 'RMA_ENGINE.RECEIVED_QTY' | translate }}</th>
            <th>{{ 'RMA_ENGINE.DISPOSITION' | translate }}</th>
            <th>{{ 'RMA_ENGINE.INSPECTION_NOTES' | translate }}</th>
            <th>{{ 'RMA_ENGINE.WAREHOUSE_PHOTOS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of rma().lines ?? []; track line.id) {
            <tr>
              <td>
                {{ line.description }}
                @if (customerPhotos(line).length > 0) {
                  <div class="muted">{{ 'RMA_ENGINE.CUSTOMER_PHOTOS' | translate }}: {{ customerPhotos(line).length }}</div>
                  @for (photo of customerPhotos(line); track photo.path) {
                    <button nz-button nzType="link" nzSize="small" type="button" data-test="rma-photo" (click)="openPhoto(photo)">{{ photo.name ?? $index + 1 }}</button>
                  }
                }
              </td>
              <td class="num">{{ line.approved_qty }}</td>
              <td><nz-input-number [nzMin]="0" [nzMax]="+line.approved_qty" [ngModel]="draft(line).received" (ngModelChange)="patch(line, { received: $event ?? 0 })" /></td>
              <td>
                <nz-select style="width: 190px" nzAllowClear [ngModel]="draft(line).disposition" (ngModelChange)="patch(line, { disposition: $event })" [nzPlaceHolder]="'RMA_ENGINE.DISPOSITION' | translate">
                  @for (value of dispositions; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.DISPOSITION_' + value.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
                @if (needsSupplier(draft(line).disposition)) {
                  <nz-select style="width: 190px; margin-top: 6px" nzShowSearch [ngModel]="draft(line).supplierId" (ngModelChange)="patch(line, { supplierId: $event })" [nzPlaceHolder]="'RMA_ENGINE.SUPPLIER' | translate">
                    @for (supplier of lookups.suppliers(); track supplier.id) {
                      <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.label"></nz-option>
                    }
                  </nz-select>
                }
              </td>
              <td><input nz-input [ngModel]="draft(line).notes" (ngModelChange)="patch(line, { notes: $event })" /></td>
              <td>
                <nz-upload [nzBeforeUpload]="collect(line)" [nzFileList]="draft(line).files" nzListType="text" nzAccept="image/*" [nzMultiple]="true">
                  <button nz-button nzSize="small">{{ 'RMA_ENGINE.UPLOAD_PHOTOS' | translate }}</button>
                </nz-upload>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <div class="panel-row">
        <button nz-button [nzLoading]="busy()" (click)="submit(false)">{{ 'RMA_ENGINE.RECEIVE_ONLY' | translate }}</button>
        <button nz-button nzType="primary" [disabled]="!allDecided()" [nzLoading]="busy()" (click)="submit(true)">{{ 'RMA_ENGINE.RECEIVE_INSPECT' | translate }}</button>
      </div>
    } @else {
      <nz-table [nzData]="rma().lines ?? []" nzSize="small" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.RECEIVED_QTY' | translate }}</th>
            <th>{{ 'RMA_ENGINE.DISPOSITION' | translate }}</th>
            <th>{{ 'RMA_ENGINE.INSPECTION_NOTES' | translate }}</th>
            <th>{{ 'RMA_ENGINE.PHOTOS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of rma().lines ?? []; track line.id) {
            <tr>
              <td>{{ line.description }}</td>
              <td class="num">{{ line.received_qty }}</td>
              <td>
                @if (line.inspection_disposition) {
                  <nz-tag>{{ 'RMA_ENGINE.DISPOSITION_' + line.inspection_disposition.toUpperCase() | translate }}</nz-tag>
                }
              </td>
              <td>{{ line.inspection_notes }}</td>
              <td>
                @for (photo of line.photo_attachments; track photo.path) {
                  <button nz-button nzType="link" nzSize="small" type="button" data-test="rma-photo" (click)="openPhoto(photo)">{{ photo.name ?? $index + 1 }}</button>
                } @empty {
                  0
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }
    <nz-modal [nzVisible]="photoUrl() !== null" [nzTitle]="'RMA_ENGINE.PHOTOS' | translate" [nzFooter]="null" (nzOnCancel)="closePhoto()">
      <ng-container *nzModalContent>
        @if (photoUrl(); as url) {
          <img class="photo" data-test="rma-photo-image" [src]="url" [alt]="'RMA_ENGINE.PHOTOS' | translate" />
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .panel-row {
      display: flex;
      gap: 12px;
      margin-top: 12px;
    }
    .num {
      text-align: right;
    }
    .photo {
      max-width: 100%;
    }
    .muted {
      color: var(--text-secondary);
      font-size: 12px;
    }
  `,
})
export class RmaInspectionPanelComponent {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  protected readonly lookups = inject(ReturnsLookupsService);

  readonly rma = input.required<RmaAuthorization>();
  readonly updated = output<RmaAuthorization>();

  protected readonly dispositions = RMA_DISPOSITIONS;
  protected readonly busy = signal(false);
  private readonly drafts = signal<Record<string, InspectionDraft>>({});
  protected readonly editable = computed(() => ['approved', 'in_transit', 'received'].includes(this.rma().status));
  protected readonly allDecided = computed(() =>
    (this.rma().lines ?? []).every((line) => {
      const draft = this.draft(line);
      return draft.received <= 0 || (draft.disposition !== null && (!needsSupplier(draft.disposition) || draft.supplierId !== null || line.supplier_id !== null));
    }),
  );
  protected readonly needsSupplier = needsSupplier;
  /** Object URL of the photo open in the viewer. */
  protected readonly photoUrl = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.closePhoto());
    effect(() => {
      const lines = this.rma().lines ?? [];
      this.drafts.set(
        Object.fromEntries(
          lines.map((line) => [
            line.id,
            { received: +(+line.received_qty > 0 ? line.received_qty : line.approved_qty), disposition: line.inspection_disposition, supplierId: line.supplier_id, notes: line.inspection_notes ?? '', files: [] },
          ]),
        ),
      );
    });
    effect(() => {
      if (this.editable()) {
        this.lookups.loadSuppliers();
      }
    });
  }

  protected draft(line: RmaLine): InspectionDraft {
    return this.drafts()[line.id] ?? { received: 0, disposition: null, supplierId: null, notes: '', files: [] };
  }

  protected customerPhotos(line: RmaLine): RmaLine['photo_attachments'] {
    return photosOfKind(line, 'customer');
  }

  protected openPhoto(photo: RmaPhoto): void {
    this.api.getPhoto(photo.path).subscribe({
      next: (blob) => {
        this.closePhoto();
        this.photoUrl.set(URL.createObjectURL(blob));
      },
      error: () => this.message.error(this.translate.instant('RMA_ENGINE.LOAD_ERROR')),
    });
  }

  protected closePhoto(): void {
    const url = this.photoUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.photoUrl.set(null);
    }
  }

  protected patch(line: RmaLine, change: Partial<InspectionDraft>): void {
    this.drafts.update((current) => ({ ...current, [line.id]: { ...this.draft(line), ...change } }));
  }

  /** Keeps the picked photos until the inspection is submitted (the upload happens then). */
  protected collect(line: RmaLine): (file: NzUploadFile) => boolean {
    return (file) => {
      this.patch(line, { files: [...this.draft(line).files, file] });
      return false;
    };
  }

  protected submit(inspect: boolean): void {
    this.busy.set(true);
    const lines = this.rma().lines ?? [];
    const files = lines.flatMap((line) => this.draft(line).files.map((file) => ({ line, file: file as unknown as File })));
    const send = (uploaded: Record<string, RmaInspectLine['photos']>): void => {
      const payload: RmaInspectLine[] = lines.map((line) => {
        const draft = this.draft(line);
        return {
          line_id: line.id,
          received_qty: this.rma().status === 'received' ? undefined : draft.received,
          disposition: inspect ? draft.disposition : null,
          supplier_id: draft.supplierId,
          notes: draft.notes === '' ? null : draft.notes,
          photos: uploaded[line.id] ?? [],
        };
      });
      this.api.receiveAndInspect(this.rma().id, { source: 'web', lines: payload }).subscribe({
        next: (response) => {
          this.busy.set(false);
          this.message.success(this.translate.instant('RMA_ENGINE.INSPECTED_OK'));
          this.updated.emit(response.data);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR'));
        },
      });
    };

    if (files.length === 0) {
      send({});
      return;
    }

    this.api.uploadPhotos(files.map((entry) => entry.file), 'warehouse').subscribe({
      next: (response) => {
        const byLine: Record<string, NonNullable<RmaInspectLine['photos']>> = {};
        files.forEach((entry, index) => {
          (byLine[entry.line.id] ??= []).push(response.data[index]);
        });
        send(byLine);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR'));
      },
    });
  }
}
