import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe } from '@shared';
import { DigitalPreservationApiService } from './digital-preservation-api.service';
import { PreservationBatch } from './digital-preservation.models';
import { SwissIntegrityApiService } from './swiss-integrity-api.service';
import {
  SWISS_CHECK_TYPES,
  SwissDossierList,
  SwissIntegrityReport,
  SwissPeriodicCheck,
} from './swiss-integrity.models';

/** GeBüV / Olico audit of a sealed CH/DUAL batch (report, periodic checks) and the procedure documentation dossiers. */
@Component({
  selector: 'app-swiss-integrity-panel',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="'PRESERVATION.SWISS.TITLE' | translate" data-testid="swiss-integrity-panel">
      <p class="mb-3 opacity-80">{{ 'PRESERVATION.SWISS.INTRO' | translate }}</p>

      @if (error(); as errorKey) {
        <nz-alert class="mb-3" nzType="error" nzShowIcon [nzMessage]="errorKey | translate" />
      }

      <div class="mb-3 flex flex-wrap items-center gap-2">
        <nz-select
          class="min-w-64"
          data-testid="swiss-batch-select"
          [ngModel]="batchId()"
          [nzPlaceHolder]="'PRESERVATION.SWISS.SELECT_BATCH' | translate"
          (ngModelChange)="selectBatch($event)"
        >
          @for (b of batches(); track b.id) {
            <nz-option [nzValue]="b.id" [nzLabel]="b.batch_number" />
          }
        </nz-select>
        @if (batchesLoaded() && batches().length === 0) {
          <span class="opacity-75" data-testid="swiss-no-batches">{{ 'PRESERVATION.SWISS.NO_BATCHES' | translate }}</span>
        }
      </div>

      @if (batchId()) {
        <h4>{{ 'PRESERVATION.SWISS.REPORT' | translate }}</h4>
        @if (report(); as r) {
          <nz-alert
            class="mb-3"
            nzShowIcon
            data-testid="swiss-verdict"
            [nzType]="r.compliant ? 'success' : 'error'"
            [nzMessage]="(r.compliant ? 'PRESERVATION.SWISS.COMPLIANT' : 'PRESERVATION.SWISS.NOT_COMPLIANT') | translate"
            [nzDescription]="(r.generated_at | date: 'medium') ?? null"
          />
          <nz-table #reportTable [nzData]="reportRows(r)" [nzFrontPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'PRESERVATION.SWISS.CHECK' | translate }}</th>
                <th>{{ 'COMMON.STATUS' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of reportTable.data; track row.key) {
                <tr>
                  <td>{{ 'PRESERVATION.SWISS.SECTION.' + row.key | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="row.ok ? 'green' : 'red'">
                      {{ (row.ok ? 'PRESERVATION.SWISS.PASS' : 'PRESERVATION.SWISS.FAIL') | translate }}
                    </nz-tag>
                  </td>
                  <td class="text-xs opacity-75">{{ row.detail }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p class="mt-2 text-xs opacity-75" data-testid="swiss-manifest-hash">
            {{ 'PRESERVATION.SWISS.MANIFEST_HASH' | translate }}: {{ r.manifest_sha256 }}
          </p>
          @if (r.verification.failures.length > 0) {
            <nz-table #failureTable [nzData]="r.verification.failures" [nzFrontPagination]="false" nzSize="small">
              <thead>
                <tr>
                  <th>{{ 'PRESERVATION.SWISS.FAILURE_TYPE' | translate }}</th>
                  <th>{{ 'PRESERVATION.SWISS.REFERENCE' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (f of failureTable.data; track $index) {
                  <tr>
                    <td>{{ f.type }}</td>
                    <td>{{ f.reference }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }

        <div class="mb-2 mt-4 flex items-center justify-between">
          <h4 class="m-0">{{ 'PRESERVATION.SWISS.PERIODIC_CHECKS' | translate }}</h4>
          <button nz-button nzType="primary" type="button" data-testid="swiss-run-checks" [nzLoading]="running()" (click)="runChecks()">
            {{ 'PRESERVATION.SWISS.RUN_CHECKS' | translate }}
          </button>
        </div>
        <nz-table #checkTable [nzData]="checks()" [nzFrontPagination]="false" [nzLoading]="loading()" nzSize="small" data-testid="swiss-checks">
          <thead>
            <tr>
              <th>{{ 'PRESERVATION.SWISS.CHECK' | translate }}</th>
              <th>{{ 'COMMON.STATUS' | translate }}</th>
              <th>{{ 'PRESERVATION.SWISS.FILES_CHECKED' | translate }}</th>
              <th>{{ 'PRESERVATION.SWISS.FILES_FAILED' | translate }}</th>
              <th>{{ 'PRESERVATION.SWISS.PERFORMED_AT' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (c of checkTable.data; track c.id) {
              <tr>
                <td>{{ 'PRESERVATION.SWISS.TYPE.' + c.check_type | translate }}</td>
                <td>
                  <nz-tag [nzColor]="c.passed ? 'green' : 'red'">
                    {{ (c.passed ? 'PRESERVATION.SWISS.PASS' : 'PRESERVATION.SWISS.FAIL') | translate }}
                  </nz-tag>
                </td>
                <td>{{ c.files_checked }}</td>
                <td>{{ c.files_failed }}</td>
                <td>{{ c.performed_at | date: 'medium' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      }

      <h4 class="mt-4">{{ 'PRESERVATION.SWISS.DOSSIER' | translate }}</h4>
      <nz-table #dossierTable [nzData]="dossiers().versions" [nzFrontPagination]="false" nzSize="small" data-testid="swiss-dossiers">
        <thead>
          <tr>
            <th>{{ 'PRESERVATION.SWISS.VERSION' | translate }}</th>
            <th>{{ 'PRESERVATION.SWISS.DOSSIER_TITLE' | translate }}</th>
            <th>{{ 'PRESERVATION.SWISS.VALID_FROM' | translate }}</th>
            <th>{{ 'COMMON.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (d of dossierTable.data; track d.id) {
            <tr>
              <td>{{ d.version }}</td>
              <td>{{ d.title }}</td>
              <td>{{ d.valid_from }}</td>
              <td>
                <nz-tag [nzColor]="d.status === 'approved' ? 'green' : d.status === 'draft' ? 'gold' : 'default'">
                  {{ 'PRESERVATION.SWISS.DOSSIER_STATUS.' + d.status | translate }}
                </nz-tag>
              </td>
              <td>
                @if (d.status === 'draft') {
                  <button nz-button nzSize="small" type="button" data-testid="swiss-approve-dossier" (click)="approve(d.id)">
                    {{ 'PRESERVATION.SWISS.APPROVE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class SwissIntegrityPanelComponent implements OnInit {
  private readonly api = inject(SwissIntegrityApiService);
  private readonly preservation = inject(DigitalPreservationApiService);

  readonly batches = signal<PreservationBatch[]>([]);
  readonly batchesLoaded = signal(false);
  readonly batchId = signal<string | null>(null);
  readonly report = signal<SwissIntegrityReport | null>(null);
  readonly checks = signal<SwissPeriodicCheck[]>([]);
  readonly dossiers = signal<SwissDossierList>({ active: null, versions: [] });
  readonly loading = signal(false);
  readonly running = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadBatches();
    void this.loadDossiers();
  }

  async loadBatches(): Promise<void> {
    try {
      const page = await firstValueFrom(this.preservation.batches({ per_page: 100 }));
      this.batches.set(page.data.filter((b) => b.jurisdiction !== 'IT' && b.status !== 'draft'));
    } catch {
      this.error.set('PRESERVATION.SWISS.LOAD_FAILED');
    } finally {
      this.batchesLoaded.set(true);
    }
  }

  async loadDossiers(): Promise<void> {
    try {
      this.dossiers.set((await firstValueFrom(this.api.dossiers())).data);
    } catch {
      this.error.set('PRESERVATION.SWISS.LOAD_FAILED');
    }
  }

  async selectBatch(id: string | null): Promise<void> {
    this.batchId.set(id);
    this.report.set(null);
    this.checks.set([]);
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      this.checks.set((await firstValueFrom(this.api.periodicChecks(id))).data);
      this.report.set((await firstValueFrom(this.api.integrityReport(id))).data);
    } catch {
      this.error.set('PRESERVATION.SWISS.LOAD_FAILED');
    } finally {
      this.loading.set(false);
    }
  }

  async runChecks(): Promise<void> {
    const id = this.batchId();
    if (!id) {
      return;
    }
    this.running.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.runPeriodicChecks(id));
      await this.selectBatch(id);
    } catch {
      this.error.set('PRESERVATION.SWISS.ACTION_FAILED');
    } finally {
      this.running.set(false);
    }
  }

  async approve(id: string): Promise<void> {
    this.error.set(null);
    try {
      await firstValueFrom(this.api.approveDossier(id));
      await this.loadDossiers();
      const batch = this.batchId();
      if (batch) {
        await this.selectBatch(batch);
      }
    } catch {
      this.error.set('PRESERVATION.SWISS.ACTION_FAILED');
    }
  }

  reportRows(r: SwissIntegrityReport): { key: string; ok: boolean; detail: string }[] {
    const periodic = SWISS_CHECK_TYPES.filter((t) => r.periodic_checks[t].due || r.periodic_checks[t].last_passed !== true).length;
    return [
      { key: 'retention', ok: r.retention.ok, detail: `${r.retention.retention_until ?? '—'} / ${r.retention.minimum_until}` },
      { key: 'procedure', ok: r.procedure_documentation.ok, detail: r.procedure_documentation.version === null ? '—' : `v${r.procedure_documentation.version}` },
      { key: 'periodic', ok: r.periodic_checks.ok, detail: periodic === 0 ? '' : String(periodic) },
      { key: 'verification', ok: r.verification.ok, detail: String(r.verification.checked_files) },
      { key: 'chain', ok: r.verification.chain.ok, detail: '' },
      { key: 'auditChain', ok: r.verification.audit_chain.ok, detail: '' },
      { key: 'timestamp', ok: r.verification.timestamp.valid !== false, detail: r.verification.timestamp.valid === null ? '—' : '' },
    ];
  }
}
