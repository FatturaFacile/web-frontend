import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GR_REGULARIZATION_DOCUMENTS, GrInvoiceCheck, GrRegularizationDocument } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsFeedbackComponent } from './grants-shared.components';
import { GrantsInspectorStore, GrantsProjectsStore } from './grants.stores';
import {
  blankToNull,
  complianceColor,
  enumKey,
  feedbackOf,
  GrFeedback,
  isOpenAnomaly,
} from './grants.util';

/**
 * FatturaPA compliance inspector: the scanned supplier invoices with the CUP and the statutory clause found or missing, the XML snippet with the matched
 * tags (CodiceCUP, Causale, AltriDatiGestionali) and the one click regularisation workflow (TD20, supplier integration, credit note and re-issue).
 */
@Component({
  selector: 'app-grants-invoice-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    GrantsFeedbackComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [GrantsInspectorStore, GrantsProjectsStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_INSPECTOR' | translate"
      [subtitle]="'GRANTS.INSPECTOR.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="gi-project">{{ 'GRANTS.FIELD.project_id' | translate }}</label>
        <nz-select
          nzAllowClear
          id="gi-project"
          data-test="project-filter"
          [ngModel]="projectId()"
          (ngModelChange)="filterProject($event)"
        >
          @for (project of projects.items(); track project.id) {
            <nz-option
              [nzValue]="project.id"
              [nzLabel]="project.code + ' · ' + project.title"
            ></nz-option>
          }
        </nz-select>
      </div>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label
        nz-checkbox
        data-test="open-only"
        [ngModel]="openOnly()"
        (ngModelChange)="toggleOpen($event)"
        >{{ 'GRANTS.INSPECTOR.openOnly' | translate }}</label
      >
      <span class="spacer"></span>
      <span data-test="open-count"
        ><nz-tag nzColor="error">{{
          'GRANTS.INSPECTOR.openCount' | translate: { count: store.openCount() }
        }}</nz-tag></span
      >
      <button nz-button nzType="primary" data-test="scan" (click)="openScan()">
        {{ 'GRANTS.INSPECTOR.scan' | translate }}
      </button>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      [nzNoResult]="'GRANTS.INSPECTOR.empty' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'GRANTS.COL.invoice' | translate }}</th>
          <th>{{ 'GRANTS.COL.supplier' | translate }}</th>
          <th>{{ 'GRANTS.FIELD.cup_code' | translate }}</th>
          <th>{{ 'GRANTS.COL.clause' | translate }}</th>
          <th>{{ 'GRANTS.COL.status' | translate }}</th>
          <th>{{ 'GRANTS.COL.date' | translate }}</th>
          <th>{{ 'GRANTS.COL.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (check of table.data; track check.id) {
          <tr [attr.data-test]="'check-' + check.id">
            <td>{{ check.invoice_number ?? '—' }}</td>
            <td>{{ check.supplier_name ?? '—' }}</td>
            <td>
              <nz-tag [nzColor]="check.cup_found ? 'success' : 'error'">{{
                (check.cup_found ? 'GRANTS.COL.found' : 'GRANTS.COL.missing') | translate
              }}</nz-tag>
            </td>
            <td>
              <nz-tag [nzColor]="check.clause_found ? 'success' : 'error'">{{
                (check.clause_found ? 'GRANTS.COL.found' : 'GRANTS.COL.missing') | translate
              }}</nz-tag>
            </td>
            <td>
              <nz-tag [nzColor]="color(check)">{{
                statusKey(check.compliance_status) | translate
              }}</nz-tag>
            </td>
            <td>{{ check.created_at | date: 'short' }}</td>
            <td>
              <button type="button" nz-button nzType="link" nzSize="small" data-test="details" (click)="select(check)">{{
                'GRANTS.ACTION.details' | translate
              }}</button>
              @if (isOpen(check)) {
                ·
                <button type="button" nz-button nzType="link" nzSize="small" data-test="regularize" (click)="openRegularize(check)">{{
                  'GRANTS.ACTION.regularize' | translate
                }}</button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (store.selected(); as check) {
      <h3 class="section-title">
        {{ 'GRANTS.INSPECTOR.detail' | translate }}: {{ check.invoice_number ?? check.id }}
      </h3>
      <p class="hint">
        {{ 'GRANTS.INSPECTOR.expectedCup' | translate }}:
        <strong>{{ check.expected_cup_code ?? '—' }}</strong> ·
        {{ 'GRANTS.INSPECTOR.expectedClause' | translate }}:
        <strong>{{ check.expected_statutory_clause ?? '—' }}</strong>
      </p>
      <nz-table
        #fields
        nzSize="small"
        [nzData]="check.xml_matched_fields ?? []"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'GRANTS.INSPECTOR.xmlField' | translate }}</th>
            <th>{{ 'GRANTS.INSPECTOR.xmlValue' | translate }}</th>
            <th>{{ 'GRANTS.INSPECTOR.matched' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (field of fields.data; track $index) {
            <tr>
              <td>
                <code>{{ field.field }}</code>
              </td>
              <td>{{ field.value }}</td>
              <td>
                <nz-tag [nzColor]="field.matched ? 'success' : 'default'">{{
                  (field.matched ? 'GRANTS.COL.found' : 'GRANTS.COL.missing') | translate
                }}</nz-tag>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <h4 class="section-title">{{ 'GRANTS.INSPECTOR.snippet' | translate }}</h4>
      <pre class="xml-snippet" data-test="xml-snippet">{{ check.xml_snippet }}</pre>
      @if (check.regularization_draft; as draft) {
        <h4 class="section-title">{{ 'GRANTS.INSPECTOR.checklist' | translate }}</h4>
        <ol data-test="checklist">
          @for (step of draft.steps; track step) {
            <li>{{ stepKey(step) | translate }}</li>
          }
        </ol>
      }
    }

    <nz-modal
      [nzVisible]="scanOpen()"
      [nzTitle]="'GRANTS.INSPECTOR.scan' | translate"
      [nzOkText]="'GRANTS.INSPECTOR.scanRun' | translate"
      [nzCancelText]="'GRANTS.ACTION.cancel' | translate"
      [nzOkDisabled]="!scanProject() || !scanXml().trim()"
      (nzOnOk)="runScan()"
      (nzOnCancel)="scanOpen.set(false)"
      nzWidth="720"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="gs-project">{{ 'GRANTS.FIELD.project_id' | translate }}</label>
          <nz-select
            id="gs-project"
            data-test="scan-project"
            [ngModel]="scanProject()"
            (ngModelChange)="scanProject.set($event)"
          >
            @for (project of projects.items(); track project.id) {
              <nz-option
                [nzValue]="project.id"
                [nzLabel]="project.code + ' · ' + project.title"
              ></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="gs-file">{{ 'GRANTS.INSPECTOR.xmlFile' | translate }}</label>
          <input
            id="gs-file"
            type="file"
            accept=".xml,text/xml"
            data-test="scan-file"
            (change)="readFile($event)"
          />
        </div>
        <div class="field">
          <label for="gs-xml">{{ 'GRANTS.FIELD.xml' | translate }}</label>
          <textarea
            nz-input
            id="gs-xml"
            rows="10"
            data-test="scan-xml"
            [ngModel]="scanXml()"
            (ngModelChange)="scanXml.set($event)"
          ></textarea>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="regularizeTarget() !== null"
      [nzTitle]="'GRANTS.INSPECTOR.regularizeTitle' | translate"
      [nzOkText]="'GRANTS.INSPECTOR.generateDraft' | translate"
      [nzCancelText]="'GRANTS.ACTION.close' | translate"
      (nzOnOk)="generateDraft()"
      (nzOnCancel)="regularizeTarget.set(null)"
      nzWidth="640"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="gr-doc">{{ 'GRANTS.FIELD.document_type' | translate }}</label>
          <nz-select
            id="gr-doc"
            data-test="document-type"
            [ngModel]="documentType()"
            (ngModelChange)="documentType.set($event)"
          >
            @for (type of documentTypes; track type) {
              <nz-option [nzValue]="type" [nzLabel]="docKey(type) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="gr-notes">{{ 'GRANTS.FIELD.notes' | translate }}</label>
          <textarea
            nz-input
            id="gr-notes"
            rows="2"
            [ngModel]="notes()"
            (ngModelChange)="notes.set($event)"
          ></textarea>
        </div>
        @if (regularizeTarget(); as target) {
          @if (target.regularization_draft; as draft) {
            <h4 class="section-title">{{ 'GRANTS.INSPECTOR.checklist' | translate }}</h4>
            <ol data-test="draft-steps">
              @for (step of draft.steps; track step) {
                <li>{{ stepKey(step) | translate }}</li>
              }
            </ol>
            <p>
              @if (draft.draft.cup) {
                <span
                  >{{ 'GRANTS.FIELD.cup_code' | translate }}:
                  <strong data-test="draft-cup">{{ draft.draft.cup }}</strong></span
                >
              }
              @if (draft.draft.causale) {
                <br /><span
                  >{{ 'GRANTS.FIELD.statutory_clause_template' | translate }}:
                  <strong data-test="draft-clause">{{ draft.draft.causale }}</strong></span
                >
              }
            </p>
            <button
              nz-button
              nzType="primary"
              data-test="complete"
              (click)="completeRegularization(target)"
            >
              {{ 'GRANTS.INSPECTOR.complete' | translate }}
            </button>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class GrantsInvoiceInspectorComponent implements OnInit {
  protected readonly store = inject(GrantsInspectorStore);
  protected readonly projects = inject(GrantsProjectsStore);

  protected readonly documentTypes = GR_REGULARIZATION_DOCUMENTS;
  protected readonly feedback = signal<GrFeedback | null>(null);
  protected readonly projectId = signal<string | null>(null);
  protected readonly openOnly = signal(false);

  protected readonly scanOpen = signal(false);
  protected readonly scanProject = signal<string | null>(null);
  protected readonly scanXml = signal('');

  protected readonly regularizeTarget = signal<GrInvoiceCheck | null>(null);
  protected readonly documentType = signal<GrRegularizationDocument>('TD20');
  protected readonly notes = signal('');

  /** The target of the regularisation modal follows the check the store holds, so the draft shows up after generation. */
  private readonly latest = computed(() => this.store.selected());

  ngOnInit(): void {
    void this.projects.load({});
    void this.reload();
  }

  protected color(check: GrInvoiceCheck): 'success' | 'processing' | 'error' {
    return complianceColor(check.compliance_status);
  }

  protected isOpen(check: GrInvoiceCheck): boolean {
    return isOpenAnomaly(check.compliance_status);
  }

  protected statusKey(status: string): string {
    return enumKey('COMPLIANCE_STATUS', status);
  }

  protected docKey(type: string): string {
    return `GRANTS.REG.DOC.${type}`;
  }

  protected stepKey(step: string): string {
    return `GRANTS.REG.STEP.${step}`;
  }

  protected reload(): Promise<void> {
    return this.store.load({
      project_id: this.projectId() ?? undefined,
      open_only: this.openOnly(),
    });
  }

  protected filterProject(id: string | null): void {
    this.projectId.set(id);
    void this.reload();
  }

  protected toggleOpen(value: boolean): void {
    this.openOnly.set(value);
    void this.reload();
  }

  protected select(check: GrInvoiceCheck): void {
    this.store.select(check);
  }

  protected openScan(): void {
    this.scanProject.set(this.projectId());
    this.scanXml.set('');
    this.scanOpen.set(true);
  }

  protected async readFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.item(0);
    if (file) {
      this.scanXml.set(await file.text());
    }
  }

  protected async runScan(): Promise<void> {
    const project = this.scanProject();
    if (!project) {
      return;
    }
    const outcome = await this.store.scan({ project_id: project, xml: this.scanXml() });
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.invoice_scanned'));
    if (outcome.ok) {
      this.scanOpen.set(false);
    }
  }

  protected openRegularize(check: GrInvoiceCheck): void {
    this.store.select(check);
    this.documentType.set(check.regularization_document_type ?? 'TD20');
    this.notes.set(check.regularization_notes ?? '');
    this.regularizeTarget.set(check);
  }

  protected async generateDraft(): Promise<void> {
    const target = this.regularizeTarget();
    if (!target) {
      return;
    }
    const outcome = await this.store.draft(
      target.id,
      this.documentType(),
      blankToNull(this.notes()),
    );
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.regularization_drafted'));
    if (outcome.ok) {
      this.regularizeTarget.set(this.latest());
    }
  }

  protected async completeRegularization(target: GrInvoiceCheck): Promise<void> {
    const outcome = await this.store.complete(target.id, blankToNull(this.notes()));
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.regularization_completed'));
    if (outcome.ok) {
      this.regularizeTarget.set(null);
    }
  }
}
