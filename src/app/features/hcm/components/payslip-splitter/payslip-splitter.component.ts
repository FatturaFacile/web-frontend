import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { HcmDocumentType, PayslipSplitBatch } from '../../hcm.models';
import { HcmDossierService } from '../../hcm.service';

@Component({
  selector: 'app-hcm-payslip-splitter',
  standalone: true,
  imports: [FormsModule, NzButtonModule, NzCardModule, NzSelectModule, NzTableModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="splitter-heading">
      <h1 id="splitter-heading">HCM.SPLITTER.TITLE</h1>
      <nz-card>
        <div class="flex gap-4 mb-4">
          <nz-select [(ngModel)]="documentType" aria-label="Document Type">
            <nz-option nzValue="Payslip_Cedolino" nzLabel="HCM.DOC.PAYSLIP"></nz-option>
            <nz-option nzValue="IT_CertificazioneUnica_CU" nzLabel="HCM.DOC.CU"></nz-option>
            <nz-option nzValue="CH_Lohnausweis" nzLabel="HCM.DOC.LOHNAUSWEIS"></nz-option>
          </nz-select>
          <input type="file" accept="application/pdf" (change)="onFileSelected($event)" aria-label="Upload cumulative PDF" />
          <button nz-button nzType="primary" [disabled]="!selectedFile || uploading()" (click)="upload()">
            Split & Publish
          </button>
        </div>
        @if (batch(); as result) {
          <p>Total: {{ result.total_pages }} | Matched: {{ result.matched_pages }} | Unmatched: {{ result.unmatched_pages }}</p>
        }
      </nz-card>
    </section>
  `,
})
export class PayslipSplitterComponent {
  private readonly service = inject(HcmDossierService);
  documentType: HcmDocumentType = 'Payslip_Cedolino';
  selectedFile: File | null = null;
  readonly uploading = signal(false);
  readonly batch = signal<PayslipSplitBatch | null>(null);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
  }

  upload(): void {
    if (!this.selectedFile) return;
    const formData = new FormData();
    formData.append('file', this.selectedFile);
    formData.append('document_type', this.documentType);
    formData.append('period_year', String(new Date().getFullYear()));
    this.uploading.set(true);
    this.service.splitAndPublishPayslips(formData).subscribe({
      next: (res) => {
        this.batch.set(res.data);
        this.uploading.set(false);
      },
      error: () => this.uploading.set(false),
    });
  }
}
