import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BulkFeedbackComponent } from '../components/bulk-common.components';
import {
  BulkImportStepMappingComponent,
  BulkImportStepPreviewComponent,
  BulkImportStepRunComponent,
  BulkImportStepUploadComponent,
} from '../components/bulk-import-steps.components';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkImportStore } from '../store/bulk-import.store';

/** `/bulk-operations/import`: the guided import in four steps (file, mapping and dedupe, preview, execution). */
@Component({
  selector: 'app-bulk-import-wizard-page',
  imports: [
    RouterLink,
    NzButtonModule,
    NzStepsModule,
    PageHeaderComponent,
    TranslatePipe,
    BulkFeedbackComponent,
    BulkImportStepMappingComponent,
    BulkImportStepPreviewComponent,
    BulkImportStepRunComponent,
    BulkImportStepUploadComponent,
  ],
  providers: [BulkImportStore],
  styleUrl: '../bulk-operations.scss',
  template: `
    <app-page-header
      [title]="'BULKUI.wizard.title' | translate"
      [subtitle]="'BULKUI.wizard.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <a nz-button routerLink="/bulk-operations">
        <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
        {{ 'BULKUI.wizard.history' | translate }}
      </a>
    </div>

    <nz-steps [nzCurrent]="store.step()" nzSize="small">
      <nz-step [nzTitle]="'BULKUI.wizard.step1' | translate"></nz-step>
      <nz-step [nzTitle]="'BULKUI.wizard.step2' | translate"></nz-step>
      <nz-step [nzTitle]="'BULKUI.wizard.step3' | translate"></nz-step>
      <nz-step [nzTitle]="'BULKUI.wizard.step4' | translate"></nz-step>
    </nz-steps>

    <div class="section-title">
      <app-bulk-feedback
        [feedback]="store.feedback()"
        (closed)="store.clearFeedback()"
      ></app-bulk-feedback>
      @switch (store.step()) {
        @case (0) {
          <app-bulk-import-step-upload></app-bulk-import-step-upload>
        }
        @case (1) {
          <app-bulk-import-step-mapping></app-bulk-import-step-mapping>
        }
        @case (2) {
          <app-bulk-import-step-preview></app-bulk-import-step-preview>
        }
        @case (3) {
          <app-bulk-import-step-run></app-bulk-import-step-run>
        }
      }
    </div>
  `,
})
export class BulkImportWizardPageComponent implements OnInit {
  protected readonly store = inject(BulkImportStore);
  private readonly catalog = inject(BulkCatalogStore);

  ngOnInit(): void {
    void this.catalog.load();
  }
}
