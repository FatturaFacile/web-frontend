import { Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DockCertificate } from '@core';
import { TranslatePipe } from '@shared';
import { dateTimeLabel, downloadJson, liabilityColor } from './dock-scheduling.util';

/**
 * Compliance certificate of a visit: the legal basis, the metrics of the dwell time, the hashed timestamps of the milestones and the integrity
 * hash of the chain, ready to print or to export as JSON for a demurrage dispute.
 */
@Component({
  selector: 'app-dock-certificate-modal',
  imports: [NzButtonModule, NzDescriptionsModule, NzModalModule, NzTagModule, TranslatePipe],
  styleUrl: './dock-scheduling.scss',
  template: `
    <nz-modal
      nzWidth="760px"
      [nzVisible]="certificate() !== null"
      [nzTitle]="'DOCK_SCHEDULING.UI.certificate_title' | translate"
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (certificate(); as cert) {
          <div #printable class="certificate" data-test="cert-body">
            <section class="cert-section">
              <h3>{{ cert.certificate_number }}</h3>
              <p class="hint">
                {{ 'DOCK_SCHEDULING.UI.issued_at' | translate }}: {{ stamp(cert.issued_at) }} ·
                {{ 'DOCK_SCHEDULING.UI.legal_basis' | translate }}: {{ cert.legal_basis }}
              </p>
              <nz-tag
                [nzColor]="liability(cert.liability_classification)"
                data-test="cert-liability"
              >
                {{ 'DOCK_SCHEDULING.UI.LIABILITY.' + cert.liability_classification | translate }}
              </nz-tag>
              <nz-tag [nzColor]="cert.chain_valid ? 'green' : 'red'" data-test="cert-chain">
                {{
                  (cert.chain_valid
                    ? 'DOCK_SCHEDULING.UI.chain_valid'
                    : 'DOCK_SCHEDULING.UI.chain_broken'
                  ) | translate
                }}
              </nz-tag>
            </section>

            <section class="cert-section">
              <nz-descriptions nzSize="small" nzBordered [nzColumn]="2">
                <nz-descriptions-item
                  [nzTitle]="'DOCK_SCHEDULING.UI.booking_reference' | translate"
                >
                  {{ cert.appointment.booking_reference }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.reference_number' | translate">
                  {{
                    'DOCK_SCHEDULING.UI.REFERENCE_TYPE.' + cert.appointment.reference_type
                      | translate
                  }}
                  {{ cert.appointment.reference_number ?? '' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.carrier' | translate">
                  {{ cert.carrier.company ?? '-' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.tractor_plate' | translate">
                  {{ cert.carrier.tractor_plate ?? '-' }} {{ cert.carrier.trailer_plate ?? '' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.driver_name' | translate">
                  {{ cert.carrier.driver_name ?? '-' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.pallet_count' | translate">
                  {{ cert.appointment.pallet_count }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.grace_period' | translate">
                  {{
                    'DOCK_SCHEDULING.UI.minutes_value'
                      | translate: { minutes: cert.grace_period_minutes }
                  }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.total_dwell' | translate">
                  {{
                    'DOCK_SCHEDULING.UI.minutes_value'
                      | translate: { minutes: cert.metrics.total_yard_dwell_minutes ?? 0 }
                  }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.excess_dwell' | translate">
                  {{
                    'DOCK_SCHEDULING.UI.minutes_value'
                      | translate: { minutes: cert.metrics.excess_dwell_minutes ?? 0 }
                  }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'DOCK_SCHEDULING.UI.carrier_delay' | translate">
                  {{
                    'DOCK_SCHEDULING.UI.minutes_value'
                      | translate: { minutes: cert.metrics.carrier_delay_minutes ?? 0 }
                  }}
                </nz-descriptions-item>
              </nz-descriptions>
            </section>

            <section class="cert-section">
              <h4>{{ 'DOCK_SCHEDULING.UI.milestones' | translate }}</h4>
              <dl class="milestones" data-test="cert-milestones">
                @for (item of cert.milestones; track item.milestone) {
                  <dt>{{ 'DOCK_SCHEDULING.UI.MILESTONE.' + item.milestone | translate }}</dt>
                  <dd>
                    {{ stamp(item.occurred_at) || '-' }}
                    @if (item.hash) {
                      <span class="hash"> {{ item.hash }}</span>
                    }
                  </dd>
                }
              </dl>
            </section>

            <section class="cert-section">
              <h4>{{ 'DOCK_SCHEDULING.UI.integrity_hash' | translate }}</h4>
              <span class="hash" data-test="cert-hash">{{ cert.integrity_hash }}</span>
            </section>
          </div>
        }
      </ng-container>
      <ng-template #footer>
        <button nz-button type="button" data-test="cert-close" (click)="closed.emit()">
          {{ 'DOCK_SCHEDULING.UI.close' | translate }}
        </button>
        <button nz-button type="button" data-test="cert-export" (click)="exportJson()">
          {{ 'DOCK_SCHEDULING.UI.export_json' | translate }}
        </button>
        <button nz-button nzType="primary" type="button" data-test="cert-print" (click)="print()">
          {{ 'DOCK_SCHEDULING.UI.print' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class DockCertificateModalComponent {
  readonly certificate = input<DockCertificate | null>(null);
  readonly closed = output<void>();

  private readonly printable = viewChild<ElementRef<HTMLElement>>('printable');

  protected readonly fileName = computed(
    () => `${this.certificate()?.certificate_number ?? 'certificate'}.json`,
  );

  protected stamp = dateTimeLabel;
  protected liability = liabilityColor;

  protected exportJson(): void {
    const cert = this.certificate();
    if (cert !== null) {
      downloadJson(this.fileName(), cert);
    }
  }

  /** Prints the rendered certificate (already translated) from a clean window, so the page behind it stays out of the paper. */
  protected print(): void {
    const node = this.printable()?.nativeElement;
    if (!node || typeof window === 'undefined') {
      return;
    }
    const popup = window.open('', '_blank', 'width=900,height=700');
    if (!popup) {
      return;
    }
    popup.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title></title>` +
        '<style>body{font-family:sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%}' +
        'td,th{border:1px solid #bbb;padding:4px 8px;text-align:left}.hash{font-family:monospace;font-size:11px;word-break:break-all}' +
        'dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px}dd{margin:0}</style></head><body>' +
        node.innerHTML +
        '</body></html>',
    );
    popup.document.title = this.certificate()?.certificate_number ?? '';
    popup.document.close();
    popup.focus();
    popup.print();
  }
}
