import { DecimalPipe, KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DairyAuthority, DairySubmission, TranslateService } from '@core';
import { downloadBlob, TranslatePipe } from '@shared';
import { ComplianceStore } from './compliance.store';
import { enumKey, isPeriod, statusColor } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';

/**
 * Filing of one authority (Mod 298): DBMilch.ch / TSM (monthly producer delivery and milk utilization, with the cheese-milk
 * supplement) or the SIAN telematic milk register (D.M. 27/05/2021). The period is validated first, the movements are previewed,
 * and the file is generated and downloaded; a generated filing is marked as submitted once it was sent to the authority.
 */
@Component({
  selector: 'app-dairy-filing-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    KeyValuePipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <p class="intro">{{ introKey() | translate }}</p>

    <div class="toolbar">
      <label class="field" for="dairy-filing-period-{{ authority() }}">
        <span>{{ 'DAIRY.FIELD.PERIOD' | translate }}</span>
        <input
          type="month"
          class="period"
          id="dairy-filing-period-{{ authority() }}"
          [ngModel]="store.period()"
          (ngModelChange)="store.setPeriod($event)"
        />
      </label>
      <label class="field" for="dairy-filing-format-{{ authority() }}">
        <span>{{ 'DAIRY.FIELD.FORMAT' | translate }}</span>
        <nz-select
          nzId="dairy-filing-format-{{ authority() }}"
          class="format"
          [ngModel]="format()"
          (ngModelChange)="format.set($event)"
        >
          <nz-option nzValue="xml" nzLabel="XML"></nz-option>
          <nz-option nzValue="csv" nzLabel="CSV"></nz-option>
        </nz-select>
      </label>
      <button
        nz-button
        [disabled]="!validPeriod() || store.saving()"
        [nzLoading]="store.saving()"
        (click)="preview()"
      >
        {{ 'DAIRY.FILING.VALIDATE' | translate }}
      </button>
      @if (canFile()) {
        <button
          nz-button
          nzType="primary"
          [disabled]="!canGenerate() || store.saving()"
          (click)="generate()"
        >
          {{ 'DAIRY.FILING.GENERATE' | translate }}
        </button>
      }
    </div>

    @if (!canFile()) {
      <nz-alert
        class="gap"
        nzType="info"
        nzShowIcon
        [nzMessage]="'DAIRY.FILING.READ_ONLY' | translate"
      ></nz-alert>
    }

    @if (current(); as preview) {
      @if (preview.valid) {
        <nz-alert
          class="gap"
          nzType="success"
          nzShowIcon
          [nzMessage]="'DAIRY.FILING.VALID' | translate"
        ></nz-alert>
      } @else {
        <nz-alert
          class="gap"
          nzType="error"
          nzShowIcon
          [nzMessage]="'DAIRY.FILING.INVALID' | translate"
          [nzDescription]="issues(preview.errors)"
        ></nz-alert>
      }
      @if (preview.warnings.length > 0) {
        <nz-alert
          class="gap"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'DAIRY.FILING.WARNINGS' | translate"
          [nzDescription]="issues(preview.warnings)"
        ></nz-alert>
      }

      <div class="totals">
        @for (total of preview.totals | keyvalue; track total.key) {
          <nz-tag>{{ total.key }}: {{ total.value }}</nz-tag>
        }
      </div>

      <nz-table #movementTable nzSize="small" [nzData]="preview.movements" [nzPageSize]="10">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.DATE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.MOVEMENT_TYPE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.DESCRIPTION' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.REFERENCE' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (movement of movementTable.data; track $index) {
            <tr>
              <td>{{ movement.date }}</td>
              <td>{{ movement.type }}</td>
              <td>{{ movement.description }}</td>
              <td>{{ movement.quantity_kg | number: '1.0-2' }}</td>
              <td>{{ movement.reference }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <nz-card class="history" [nzTitle]="'DAIRY.FILING.HISTORY' | translate" nzSize="small">
      <nz-table #historyTable nzSize="small" [nzData]="submissions()" [nzPageSize]="8">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.PERIOD' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FORMAT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.RECORDS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.GENERATED_AT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (submission of historyTable.data; track submission.id) {
            <tr>
              <td>{{ submission.period }}</td>
              <td>{{ submission.format.toUpperCase() }}</td>
              <td>{{ submission.record_count }}</td>
              <td>{{ submission.generated_at }}</td>
              <td>
                <nz-tag [nzColor]="color(submission.status)">{{
                  statusKey(submission.status) | translate
                }}</nz-tag>
                @if (submission.validation_errors.length > 0) {
                  <span class="errors">{{ issues(submission.validation_errors) }}</span>
                }
              </td>
              <td>
                <button nz-button nzType="link" (click)="download(submission)">
                  {{ 'DAIRY.FILING.DOWNLOAD' | translate }}
                </button>
                @if (canFile() && submission.status === 'generated') {
                  <button nz-button nzType="link" (click)="markSubmitted(submission)">
                    {{ 'DAIRY.FILING.MARK_SUBMITTED' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
  styles: `
    .intro {
      color: var(--ant-text-color-secondary, #595959);
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .period {
      height: 32px;
      padding: 0 8px;
      border: 1px solid var(--ant-border-color-base, #d9d9d9);
      border-radius: 6px;
    }

    .format {
      min-width: 100px;
    }

    .gap {
      margin-bottom: 12px;
    }

    .totals {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 12px;
    }

    .history {
      margin-top: 16px;
    }

    .errors {
      font-size: 12px;
      color: var(--ant-error-color, #ff4d4f);
    }
  `,
})
export class FilingPanelComponent {
  readonly authority = input.required<DairyAuthority>();
  readonly canFile = input.required<boolean>();

  readonly store = inject(ComplianceStore);
  private readonly feedback = inject(DairyFeedback);
  private readonly translate = inject(TranslateService);

  /** Translates the issue codes of a validation (`period_open`, `breeder_bdm_missing:BR-01`) into one line. */
  protected issues(codes: readonly string[]): string {
    return codes
      .map((issue) => {
        const [code, reference] = issue.split(':', 2);
        const text = this.translate.instant(`DAIRY.ISSUE.${code.toUpperCase()}`);
        return reference ? `${text} ${reference}` : text;
      })
      .join(' · ');
  }

  protected readonly format = signal<'xml' | 'csv'>('xml');

  protected readonly validPeriod = computed(() => isPeriod(this.store.period()));
  protected readonly current = computed(() => this.store.previews()[this.authority()] ?? null);
  protected readonly canGenerate = computed(
    () => this.validPeriod() && this.current()?.valid === true,
  );
  protected readonly submissions = computed(() => this.store.byAuthority()(this.authority()));
  protected readonly introKey = computed(() =>
    this.authority() === 'dbmilch' ? 'DAIRY.FILING.INTRO_DBMILCH' : 'DAIRY.FILING.INTRO_SIAN',
  );

  protected statusKey(status: string): string {
    return enumKey('submission_status', status);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected async preview(): Promise<void> {
    const outcome = await this.store.preview(this.authority());
    this.feedback.report(outcome, 'DAIRY.FILING.PREVIEW_READY');
  }

  protected async generate(): Promise<void> {
    const outcome = await this.store.generate(this.authority(), this.format());
    this.feedback.report(outcome, 'DAIRY.FILING.GENERATED');
  }

  protected async markSubmitted(submission: DairySubmission): Promise<void> {
    this.feedback.report(await this.store.markSubmitted(submission.id), 'DAIRY.FILING.SUBMITTED');
  }

  protected async download(submission: DairySubmission): Promise<void> {
    const blob = await this.store.download(submission.id);
    if (blob !== null) {
      downloadBlob(blob, submission.file_name);
    }
  }
}
