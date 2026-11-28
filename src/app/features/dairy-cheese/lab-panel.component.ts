import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DAIRY_IMPORT_FORMATS,
  DAIRY_INHIBITOR_RESULTS,
  DairyImportFormat,
  DairyInhibitorResult,
  DairyQualityTestPayload,
} from '@core';
import { TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import { blankToNull, enumKey, flagKey, localQualityFlags, today } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

interface TestForm {
  breederId: string;
  sampleDate: string;
  periodStart: string;
  periodEnd: string;
  fat: number | null;
  protein: number | null;
  casein: number | null;
  urea: number | null;
  tbc: number | null;
  scc: number | null;
  freezingPoint: number | null;
  inhibitors: DairyInhibitorResult;
  laboratory: string;
}

function emptyForm(): TestForm {
  return {
    breederId: '',
    sampleDate: today(),
    periodStart: '',
    periodEnd: '',
    fat: null,
    protein: null,
    casein: null,
    urea: null,
    tbc: null,
    scc: null,
    freezingPoint: null,
    inhibitors: 'negative',
    laboratory: '',
  };
}

/**
 * Laboratory results (Mod 298): the interprofessional analyses per breeder with their anomaly flags, a manual entry dialog and
 * the import wizard for Suisselab / TSM and AIA / ARAL files (upload, preview with the anomalies highlighted, commit).
 */
@Component({
  selector: 'app-dairy-lab-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="'DAIRY.LAB.IMPORT_WIZARD' | translate" nzSize="small">
      @if (canWrite()) {
        <nz-steps [nzCurrent]="importStep()" nzSize="small">
          <nz-step [nzTitle]="'DAIRY.LAB.STEP_FILE' | translate"></nz-step>
          <nz-step [nzTitle]="'DAIRY.LAB.STEP_PREVIEW' | translate"></nz-step>
          <nz-step [nzTitle]="'DAIRY.LAB.STEP_DONE' | translate"></nz-step>
        </nz-steps>

        <div class="toolbar">
          <label class="field" for="dairy-import-format">
            <span>{{ 'DAIRY.FIELD.IMPORT_FORMAT' | translate }}</span>
            <nz-select
              nzId="dairy-import-format"
              class="medium"
              [ngModel]="format()"
              (ngModelChange)="format.set($event)"
            >
              @for (option of formats; track option) {
                <nz-option [nzValue]="option" [nzLabel]="formatKey(option) | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-import-file">
            <span>{{ 'DAIRY.FIELD.FILE' | translate }}</span>
            <input
              id="dairy-import-file"
              type="file"
              accept=".csv,.xml,.txt"
              (change)="pickFile($event)"
            />
          </label>
          <button
            nz-button
            [disabled]="!file() || store.saving()"
            [nzLoading]="store.saving()"
            (click)="preview()"
          >
            {{ 'DAIRY.LAB.PREVIEW' | translate }}
          </button>
        </div>

        @if (store.importResult(); as result) {
          <div class="summary">
            <nz-tag>{{
              'DAIRY.LAB.TOTAL_ROWS' | translate: { count: result.summary.total }
            }}</nz-tag>
            <nz-tag nzColor="green">{{
              'DAIRY.LAB.VALID_ROWS' | translate: { count: result.summary.valid }
            }}</nz-tag>
            <nz-tag nzColor="orange">{{
              'DAIRY.LAB.ANOMALOUS_ROWS' | translate: { count: result.summary.anomalous }
            }}</nz-tag>
            <nz-tag nzColor="red">{{
              'DAIRY.LAB.REJECTED_ROWS' | translate: { count: result.summary.rejected }
            }}</nz-tag>
          </div>

          <nz-table #previewTable nzSize="small" [nzData]="result.rows" [nzPageSize]="10">
            <thead>
              <tr>
                <th>#</th>
                <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.SAMPLE_DATE' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.FAT' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.PROTEIN' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.SCC' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.TBC' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.INHIBITORS' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.NOTES' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of previewTable.data; track row.line) {
                <tr
                  [class.rejected]="row.errors.length > 0"
                  [class.anomalous]="row.errors.length === 0 && row.anomalies.length > 0"
                >
                  <td>{{ row.line }}</td>
                  <td>{{ row.parsed.breeder_name ?? '' }}</td>
                  <td>{{ row.parsed.sample_date ?? '' }}</td>
                  <td>{{ row.parsed.fat_pct ?? '' }}</td>
                  <td>{{ row.parsed.protein_pct ?? '' }}</td>
                  <td>{{ row.parsed.scc_cells_ml ?? '' }}</td>
                  <td>{{ row.parsed.tbc_cfu_ml ?? '' }}</td>
                  <td>{{ inhibitorKey(row.parsed.inhibitors) | translate }}</td>
                  <td>
                    @for (anomaly of row.anomalies; track anomaly) {
                      <nz-tag nzColor="orange">{{ flagKey(anomaly) | translate }}</nz-tag>
                    }
                    @for (error of row.errors; track error) {
                      <nz-tag nzColor="red">{{ error }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <div class="actions">
            @if (!result.committed) {
              <button
                nz-button
                nzType="primary"
                [disabled]="result.summary.valid + result.summary.anomalous === 0 || store.saving()"
                [nzLoading]="store.saving()"
                (click)="commit()"
              >
                {{ 'DAIRY.LAB.COMMIT' | translate }}
              </button>
            }
            <button nz-button (click)="resetImport()">
              {{ 'DAIRY.ACTION.RESET' | translate }}
            </button>
          </div>
        }
      } @else {
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'DAIRY.MSG.READ_ONLY' | translate"
        ></nz-alert>
      }
    </nz-card>

    <nz-card
      class="results"
      [nzTitle]="'DAIRY.LAB.RESULTS' | translate"
      nzSize="small"
      [nzExtra]="extra"
    >
      <div class="toolbar">
        <label class="field" for="dairy-lab-breeder">
          <span>{{ 'DAIRY.FIELD.BREEDER' | translate }}</span>
          <nz-select
            nzId="dairy-lab-breeder"
            class="wide"
            nzAllowClear
            nzShowSearch
            [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
            [ngModel]="store.testBreeder()"
            (ngModelChange)="store.setTestFilters({ testBreeder: $event ?? null })"
          >
            @for (breeder of lookups.breeders(); track breeder.id) {
              <nz-option [nzValue]="breeder.id" [nzLabel]="breeder.name"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="dairy-lab-period">
          <span>{{ 'DAIRY.FIELD.PERIOD' | translate }}</span>
          <input
            nz-input
            id="dairy-lab-period"
            type="month"
            [ngModel]="store.testPeriod()"
            (ngModelChange)="store.setTestFilters({ testPeriod: $event || null })"
          />
        </label>
      </div>

      <nz-table #testTable nzSize="small" [nzData]="store.tests()" [nzPageSize]="15">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.SAMPLE_DATE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FAT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.PROTEIN' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CASEIN' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.UREA' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.TBC' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.SCC' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FREEZING_POINT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.INHIBITORS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FLAGS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (test of testTable.data; track test.id) {
            <tr [class.anomalous]="test.flags.length > 0">
              <td>{{ test.sample_date }}</td>
              <td>{{ test.breeder_name }}</td>
              <td>{{ test.fat_pct | number: '1.2-2' }}</td>
              <td>{{ test.protein_pct | number: '1.2-2' }}</td>
              <td>{{ test.casein_pct | number: '1.2-2' }}</td>
              <td>{{ test.urea_mg_l | number: '1.0-0' }}</td>
              <td>{{ test.tbc_cfu_ml | number: '1.0-0' }}</td>
              <td>{{ test.scc_cells_ml | number: '1.0-0' }}</td>
              <td>{{ test.freezing_point_c }}</td>
              <td>
                <nz-tag [nzColor]="test.inhibitors === 'positive' ? 'red' : 'default'">{{
                  inhibitorKey(test.inhibitors) | translate
                }}</nz-tag>
              </td>
              <td>
                @for (flag of test.flags; track flag) {
                  <nz-tag nzColor="orange">{{ flagKey(flag) | translate }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #extra>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" (click)="openForm()">
          {{ 'DAIRY.LAB.MANUAL_ENTRY' | translate }}
        </button>
      }
    </ng-template>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'DAIRY.LAB.MANUAL_ENTRY' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!formValid()"
      [nzOkLoading]="store.saving()"
      nzWidth="720px"
      (nzOnCancel)="formOpen.set(false)"
      (nzOnOk)="saveForm()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-test-breeder">
            <span>{{ 'DAIRY.FIELD.BREEDER' | translate }}</span>
            <nz-select
              nzId="dairy-test-breeder"
              nzShowSearch
              [ngModel]="form().breederId"
              (ngModelChange)="patch({ breederId: $event })"
            >
              @for (breeder of lookups.breeders(); track breeder.id) {
                <nz-option
                  [nzValue]="breeder.id"
                  [nzLabel]="breeder.code + ' · ' + breeder.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-test-date">
            <span>{{ 'DAIRY.FIELD.SAMPLE_DATE' | translate }}</span>
            <input
              nz-input
              id="dairy-test-date"
              type="date"
              [ngModel]="form().sampleDate"
              (ngModelChange)="patch({ sampleDate: $event })"
            />
          </label>
          <label class="field" for="dairy-test-from">
            <span>{{ 'DAIRY.FIELD.PERIOD_START' | translate }}</span>
            <input
              nz-input
              id="dairy-test-from"
              type="date"
              [ngModel]="form().periodStart"
              (ngModelChange)="patch({ periodStart: $event })"
            />
          </label>
          <label class="field" for="dairy-test-to">
            <span>{{ 'DAIRY.FIELD.PERIOD_END' | translate }}</span>
            <input
              nz-input
              id="dairy-test-to"
              type="date"
              [ngModel]="form().periodEnd"
              (ngModelChange)="patch({ periodEnd: $event })"
            />
          </label>
          <label class="field" for="dairy-test-fat">
            <span>{{ 'DAIRY.FIELD.FAT' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-fat"
              [nzMin]="0"
              [nzMax]="15"
              [nzStep]="0.01"
              [ngModel]="form().fat"
              (ngModelChange)="patch({ fat: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-protein">
            <span>{{ 'DAIRY.FIELD.PROTEIN' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-protein"
              [nzMin]="0"
              [nzMax]="10"
              [nzStep]="0.01"
              [ngModel]="form().protein"
              (ngModelChange)="patch({ protein: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-casein">
            <span>{{ 'DAIRY.FIELD.CASEIN' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-casein"
              [nzMin]="0"
              [nzMax]="10"
              [nzStep]="0.01"
              [ngModel]="form().casein"
              (ngModelChange)="patch({ casein: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-urea">
            <span>{{ 'DAIRY.FIELD.UREA' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-urea"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="form().urea"
              (ngModelChange)="patch({ urea: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-tbc">
            <span>{{ 'DAIRY.FIELD.TBC' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-tbc"
              [nzMin]="0"
              [nzStep]="1000"
              [ngModel]="form().tbc"
              (ngModelChange)="patch({ tbc: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-scc">
            <span>{{ 'DAIRY.FIELD.SCC' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-scc"
              [nzMin]="0"
              [nzStep]="1000"
              [ngModel]="form().scc"
              (ngModelChange)="patch({ scc: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-fp">
            <span>{{ 'DAIRY.FIELD.FREEZING_POINT' | translate }}</span>
            <nz-input-number
              nzId="dairy-test-fp"
              [nzMax]="0"
              [nzStep]="0.001"
              [ngModel]="form().freezingPoint"
              (ngModelChange)="patch({ freezingPoint: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-test-inh">
            <span>{{ 'DAIRY.FIELD.INHIBITORS' | translate }}</span>
            <nz-select
              nzId="dairy-test-inh"
              [ngModel]="form().inhibitors"
              (ngModelChange)="patch({ inhibitors: $event })"
            >
              @for (result of inhibitorResults; track result) {
                <nz-option
                  [nzValue]="result"
                  [nzLabel]="inhibitorKey(result) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-test-lab">
            <span>{{ 'DAIRY.FIELD.LABORATORY' | translate }}</span>
            <input
              nz-input
              id="dairy-test-lab"
              [ngModel]="form().laboratory"
              (ngModelChange)="patch({ laboratory: $event })"
            />
          </label>
        </div>
        @if (liveFlags().length > 0) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            [nzMessage]="'DAIRY.LAB.LIVE_ANOMALIES' | translate"
            [nzDescription]="liveFlagText()"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin: 12px 0;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .wide {
      min-width: 200px;
    }

    .medium {
      min-width: 160px;
    }

    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }

    .summary,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0;
    }

    .results {
      margin-top: 16px;
    }

    tr.anomalous td {
      background: #fffbe6;
    }

    tr.rejected td {
      background: #fff1f0;
    }
  `,
})
export class LabPanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CollectionStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly formats = DAIRY_IMPORT_FORMATS;
  protected readonly inhibitorResults = DAIRY_INHIBITOR_RESULTS;
  protected readonly format = signal<DairyImportFormat>('suisselab');
  protected readonly file = signal<File | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly form = signal<TestForm>(emptyForm());

  protected readonly importStep = computed(() => {
    const result = this.store.importResult();
    if (result === null) {
      return 0;
    }
    return result.committed ? 2 : 1;
  });

  protected readonly formValid = computed(() => {
    const form = this.form();
    return form.breederId !== '' && form.sampleDate !== '';
  });

  protected readonly liveFlags = computed(() => {
    const form = this.form();
    return localQualityFlags({
      inhibitors: form.inhibitors,
      scc_cells_ml: form.scc,
      tbc_cfu_ml: form.tbc,
      freezing_point_c: form.freezingPoint,
    });
  });

  protected readonly liveFlagText = computed(() => this.liveFlags().join(', '));

  protected formatKey(format: string): string {
    return enumKey('import_format', format);
  }

  protected inhibitorKey(result: string | null | undefined): string {
    return enumKey('inhibitor_result', result ?? 'not_tested');
  }

  protected flagKey(code: string): string {
    return flagKey(code);
  }

  protected pickFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files && input.files.length > 0 ? input.files[0] : null);
    this.store.clearImport();
  }

  protected async preview(): Promise<void> {
    const file = this.file();
    if (file === null) {
      return;
    }
    const outcome = await this.store.importTests(file, this.format(), false);
    this.feedback.report(outcome, 'DAIRY.LAB.PREVIEW_READY');
  }

  protected async commit(): Promise<void> {
    const file = this.file();
    if (file === null) {
      return;
    }
    const outcome = await this.store.importTests(file, this.format(), true);
    this.feedback.report(outcome, 'DAIRY.LAB.IMPORTED');
  }

  protected resetImport(): void {
    this.file.set(null);
    this.store.clearImport();
  }

  protected openForm(): void {
    this.form.set(emptyForm());
    this.formOpen.set(true);
  }

  protected patch(change: Partial<TestForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected async saveForm(): Promise<void> {
    const form = this.form();
    const payload: DairyQualityTestPayload = {
      breeder_id: form.breederId,
      sample_date: form.sampleDate,
      period_start: blankToNull(form.periodStart),
      period_end: blankToNull(form.periodEnd),
      fat_pct: form.fat,
      protein_pct: form.protein,
      casein_pct: form.casein,
      urea_mg_l: form.urea,
      tbc_cfu_ml: form.tbc,
      scc_cells_ml: form.scc,
      freezing_point_c: form.freezingPoint,
      inhibitors: form.inhibitors,
      laboratory: blankToNull(form.laboratory),
    };
    const outcome = await this.store.createTest(payload);
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.formOpen.set(false);
    }
  }
}
