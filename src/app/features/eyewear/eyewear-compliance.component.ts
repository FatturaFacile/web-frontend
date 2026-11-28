import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EW_LOCALES, EwComplianceRecord } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EwComplianceStore, EwLookupStore } from './eyewear.stores';
import { EwFeedback, EwOutcome, feedbackOf } from './eyewear.util';

/**
 * Regulatory compliance and UDI centre: generates the declaration of conformity (EU MDR 2017/745 for the Class I frames, PPE 2016/425 for
 * the sunglasses), the GS1-128 UDI labels and the multilingual filter category leaflet, and downloads them as PDF.
 */
@Component({
  selector: 'app-eyewear-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwComplianceStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_COMPLIANCE' | translate"
      [subtitle]="'eyewear.section.complianceSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ew-doc-model">
        <span>{{ 'eyewear.column.model' | translate }}</span>
        <nz-select
          nzId="ew-doc-model"
          nzAllowClear
          [(ngModel)]="modelId"
          (ngModelChange)="reload()"
        >
          @for (model of lookup.models(); track model.id) {
            <nz-option [nzValue]="model.id" [nzLabel]="model.code + ' ' + model.name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ew-doc-date">
        <span>{{ 'eyewear.field.issuedOn' | translate }}</span>
        <input nz-input id="ew-doc-date" type="date" [(ngModel)]="issuedOn" />
      </label>
      <label class="field" for="ew-doc-locale">
        <span>{{ 'eyewear.field.locale' | translate }}</span>
        <nz-select nzId="ew-doc-locale" [(ngModel)]="locale">
          @for (code of locales; track code) {
            <nz-option
              [nzValue]="code"
              [nzLabel]="'eyewear.locale.' + code | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button
        nz-button
        nzType="primary"
        data-test="generate"
        [disabled]="modelId === null"
        (click)="generate()"
      >
        {{ 'eyewear.action.generateDocuments' | translate }}
      </button>
    </div>

    <div class="layout-two">
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'eyewear.column.number' | translate }}</th>
              <th>{{ 'eyewear.column.model' | translate }}</th>
              <th>{{ 'eyewear.column.framework' | translate }}</th>
              <th>{{ 'eyewear.column.standard' | translate }}</th>
              <th>{{ 'eyewear.column.issuedOn' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (record of table.data; track record.id) {
              <tr data-test="record-row">
                <td>{{ record.declaration_number }}</td>
                <td>{{ record.model_name }}</td>
                <td>
                  <nz-tag [nzColor]="record.framework === 'MDR_2017_745' ? 'blue' : 'gold'">{{
                    'eyewear.framework.' + record.framework | translate
                  }}</nz-tag>
                </td>
                <td>{{ record.standard }}</td>
                <td>{{ record.issued_on }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-record"
                    (click)="store.open(record.id)"
                  >
                    {{ 'eyewear.action.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>

      @if (store.detail(); as record) {
        <section data-test="record-detail">
          <h3>{{ record.declaration_number }}</h3>
          <p class="hint">
            {{ 'eyewear.framework.' + record.framework | translate }} · {{ record.standard }} ·
            {{ 'eyewear.label.labelsCount' | translate: { count: record.udi_labels_count } }}
          </p>
          <div class="toolbar">
            <button nz-button data-test="download-declaration" (click)="declaration(record)">
              {{ 'eyewear.action.downloadDeclaration' | translate }}
            </button>
            <button nz-button data-test="download-labels" (click)="labels(record)">
              {{ 'eyewear.action.downloadLabels' | translate }}
            </button>
            @if (record.framework === 'PPE_2016_425') {
              <button nz-button data-test="download-leaflet" (click)="leaflet(record)">
                {{ 'eyewear.action.downloadLeaflet' | translate }}
              </button>
            }
            <button nz-button (click)="store.close()">
              {{ 'eyewear.action.close' | translate }}
            </button>
          </div>
          <h4>{{ 'eyewear.section.udiLabels' | translate }}</h4>
          @for (label of record.udi_labels ?? []; track label.sku) {
            <p class="mono" data-test="udi-label">{{ label.sku }} · {{ label.human_readable }}</p>
          }
        </section>
      }
    </div>
  `,
})
export class EyewearComplianceComponent implements OnInit {
  protected readonly store = inject(EwComplianceStore);
  protected readonly lookup = inject(EwLookupStore);

  protected readonly locales = EW_LOCALES;
  protected readonly feedback = signal<EwFeedback | null>(null);

  protected modelId: string | null = null;
  protected issuedOn = '';
  protected locale = 'it';

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load()]);
  }

  protected reload(): Promise<void> {
    return this.store.load(this.modelId ?? undefined);
  }

  protected async generate(): Promise<void> {
    if (this.modelId === null) {
      return;
    }
    const outcome = await this.store.generate({
      model_id: this.modelId,
      issued_on: this.issuedOn === '' ? null : this.issuedOn,
    });
    this.feedback.set(feedbackOf(outcome, 'eyewear.message.complianceGenerated'));
  }

  protected async declaration(record: EwComplianceRecord): Promise<void> {
    await this.report(await this.store.downloadDeclaration(record, this.locale));
  }

  protected async labels(record: EwComplianceRecord): Promise<void> {
    await this.report(await this.store.downloadLabels(record));
  }

  protected async leaflet(record: EwComplianceRecord): Promise<void> {
    await this.report(await this.store.downloadLeaflet(record, this.locale));
  }

  private report(outcome: EwOutcome): void {
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
