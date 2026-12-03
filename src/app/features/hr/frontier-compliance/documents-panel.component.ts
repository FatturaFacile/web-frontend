import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  FrontierAttendanceAttestation,
  FrontierCrossBorderApiService,
  FrontierSalaryCertificate,
  I18nService,
  MunicipalCompensation,
  PayrollApiService,
  PayslipRecord,
} from '@core';
import { downloadBlob, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { CrudOption } from '../shared/crud/crud.types';
import { reportHttpError } from '../shared/hr-http.util';
import { CrossBorderBreakdownComponent } from './cross-border-breakdown.component';

/** Swiss salary certificate and presence attestation per employee and year, municipal compensation and the payslip breakdown. */
@Component({
  selector: 'app-frontier-documents-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
    CrossBorderBreakdownComponent,
  ],
  template: `
    <div class="mb-3">
      <label for="doc-employee">{{ 'xborder.field.employee' | translate }}</label><br />
      <nz-select id="doc-employee" class="w-field-lg" nzShowSearch [ngModel]="employeeId()" (ngModelChange)="selectEmployee($event)">
        @for (option of employees(); track option.value) {
          <nz-option [nzValue]="option.value" [nzLabel]="option.label ?? option.value" />
        }
      </nz-select>
    </div>

    @if (employeeId(); as id) {
      <nz-card [nzTitle]="'xborder.docs.certificateTitle' | translate">
        <button nz-button nzType="primary" (click)="loadCertificate(id)">{{ 'xborder.docs.preview' | translate }}</button>
        <button nz-button class="ml-2" [disabled]="!certificate()" (click)="certificatePdf(id)">{{ 'xborder.docs.downloadPdf' | translate }}</button>
        @if (certificate(); as c) {
          <nz-descriptions class="mt-3" nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }">
            <nz-descriptions-item [nzTitle]="'xborder.field.employee' | translate">{{ c.employee.name }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.employer' | translate">{{ c.employer.name }} {{ c.employer.uid }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.period' | translate">{{ c.period.from }} – {{ c.period.to }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.breakdown.grossChf' | translate">{{ c.boxes.gross_chf }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.breakdown.socialTotal' | translate">{{ c.boxes.social_chf }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.breakdown.withheldTax' | translate">{{ c.boxes.withholding_tax_chf }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.breakdown.netChf' | translate">{{ c.boxes.net_chf }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.box15' | translate">
              @for (code of c.box_15.codes; track code) {
                <div>{{ 'xborder.code.' + code | translate }}{{ box15Value(c, code) }}</div>
              }
            </nz-descriptions-item>
          </nz-descriptions>
        }
      </nz-card>

      <nz-card class="mt-3" [nzTitle]="'xborder.docs.attestationTitle' | translate">
        <button nz-button nzType="primary" (click)="loadAttestation(id)">{{ 'xborder.docs.preview' | translate }}</button>
        <button nz-button class="ml-2" [disabled]="!attestation()" (click)="attestationPdf(id)">{{ 'xborder.docs.downloadPdf' | translate }}</button>
        @if (attestation(); as a) {
          <nz-descriptions class="mt-3" nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }">
            <nz-descriptions-item [nzTitle]="'xborder.docs.daysSwitzerland' | translate">{{ a.days_in_switzerland }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.remoteDaysItaly' | translate">{{ a.remote_days_italy }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.businessTravelDays' | translate">{{ a.business_travel_days }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.leaveDays' | translate">{{ a.leave_days }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.dailyReturnDays' | translate">{{ a.daily_return_days }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.docs.nightsAway' | translate">{{ a.nights_away }}</nz-descriptions-item>
          </nz-descriptions>
          <nz-alert
            class="mt-2"
            [nzType]="a.daily_return_compliant ? 'success' : 'warning'"
            nzShowIcon
            [nzMessage]="(a.daily_return_compliant ? 'xborder.docs.dailyReturnOk' : 'xborder.docs.dailyReturnKo') | translate"
          />
        }
      </nz-card>

      <nz-card class="mt-3" [nzTitle]="'xborder.breakdown.title' | translate">
        <app-cross-border-breakdown [employeeId]="id" [payslips]="payslips()" />
      </nz-card>
    }

    <nz-card class="mt-3" [nzTitle]="'xborder.docs.municipalTitle' | translate">
      <button nz-button nzType="primary" (click)="loadMunicipal()">{{ 'xborder.docs.preview' | translate }}</button>
      <button nz-button class="ml-2" (click)="exportMunicipal()">{{ 'xborder.docs.exportCsv' | translate }}</button>
      @if (municipal(); as m) {
        <nz-table class="mt-3" #table [nzData]="m.rows" [nzFrontPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'xborder.field.istat' | translate }}</th>
              <th>{{ 'xborder.field.municipality' | translate }}</th>
              <th>{{ 'xborder.field.province' | translate }}</th>
              <th>{{ 'xborder.docs.workers' | translate }}</th>
              <th>{{ 'xborder.docs.daysWorkedCh' | translate }}</th>
              <th>{{ 'xborder.breakdown.grossChf' | translate }}</th>
              <th>{{ 'xborder.breakdown.withheldTax' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of table.data; track r.istat_code) {
              <tr>
                <td>{{ r.istat_code }}</td>
                <td>{{ r.name }}</td>
                <td>{{ r.province }}</td>
                <td>{{ r.workers_count }}</td>
                <td>{{ r.days_worked_ch }}</td>
                <td>{{ r.gross_chf }}</td>
                <td>{{ r.withholding_tax_chf }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <th colspan="3">{{ 'xborder.docs.totals' | translate }}</th>
              <th>{{ m.totals.workers_count }}</th>
              <th>{{ m.totals.days_worked_ch }}</th>
              <th>{{ m.totals.gross_chf }}</th>
              <th>{{ m.totals.withholding_tax_chf }}</th>
            </tr>
          </tfoot>
        </nz-table>
      }
    </nz-card>
  `,
})
export class DocumentsPanelComponent {
  readonly employees = input<CrudOption[]>([]);
  readonly year = input.required<number>();

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly payrollApi = inject(PayrollApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly employeeId = signal<string | null>(null);
  protected readonly certificate = signal<FrontierSalaryCertificate | null>(null);
  protected readonly attestation = signal<FrontierAttendanceAttestation | null>(null);
  protected readonly municipal = signal<MunicipalCompensation | null>(null);
  protected readonly payslips = signal<PayslipRecord[]>([]);

  constructor() {
    effect(() => {
      const id = this.employeeId();
      const year = this.year();
      this.certificate.set(null);
      this.attestation.set(null);
      this.payslips.set([]);
      if (id) {
        this.payrollApi.getPayslips({ employee_id: id, year, per_page: 100 }).subscribe({
          next: (res) => this.payslips.set(res.data),
          error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
        });
      }
    });
  }

  protected selectEmployee(id: string | null): void {
    this.employeeId.set(id);
  }

  /** The value shown after the label of a Box 15 annotation. */
  protected box15Value(certificate: FrontierSalaryCertificate, code: string): string {
    if (code === 'teleworking_ratio') {
      return `: ${certificate.box_15.telework_ratio_percent}%`;
    }
    if (code === 'residence_municipality' && certificate.box_15.residence_municipality) {
      return `: ${certificate.box_15.residence_municipality.name} (${certificate.box_15.residence_municipality.istat_code})`;
    }
    return '';
  }

  protected loadCertificate(id: string): void {
    this.api.getSalaryCertificate(id, this.year()).subscribe({
      next: (res) => this.certificate.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected certificatePdf(id: string): void {
    this.api.salaryCertificatePdf(id, this.year()).subscribe({
      next: (blob) => downloadBlob(blob, `salary-certificate-${this.year()}-${id}.pdf`),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected loadAttestation(id: string): void {
    this.api.getAttendanceAttestation(id, this.year()).subscribe({
      next: (res) => this.attestation.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected attestationPdf(id: string): void {
    this.api.attendanceAttestationPdf(id, this.year()).subscribe({
      next: (blob) => downloadBlob(blob, `attendance-attestation-${this.year()}-${id}.pdf`),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected loadMunicipal(): void {
    this.api.getMunicipalCompensation(this.year()).subscribe({
      next: (res) => this.municipal.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected exportMunicipal(): void {
    this.api.municipalCompensationExport(this.year()).subscribe({
      next: (blob) => downloadBlob(blob, `municipal-compensation-${this.year()}.csv`),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }
}
