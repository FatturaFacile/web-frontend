import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PD_LANGUAGES, PdDocumentType, PdLanguage } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PdCanvasBridge } from './designer-bridge';
import { DesignerCanvasComponent } from './designer-canvas.component';
import { DesignerInspectorComponent } from './designer-inspector.component';
import { DesignerSidebarComponent } from './designer-sidebar.component';
import { PdDesignerStore, PdLetterheadStore } from './pd.stores';
import { PdFeedbackComponent, PdViolationsComponent } from './pd-shared.components';
import { PreviewModalComponent } from './preview-modal.component';
import { VersionHistoryComponent } from './version-history.component';

/** The WYSIWYG document designer: palette and field tree, millimetre canvas with protected zones, inspector, history and preview. */
@Component({
  selector: 'app-pd-designer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PdDesignerStore, PdLetterheadStore, PdCanvasBridge],
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzLayoutModule,
    NzSegmentedModule,
    NzSelectModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    DesignerCanvasComponent,
    DesignerInspectorComponent,
    DesignerSidebarComponent,
    PdFeedbackComponent,
    PdViolationsComponent,
    PreviewModalComponent,
    VersionHistoryComponent,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <app-page-header
      [title]="'PRINTD.UI.designer.title' | translate"
      [subtitle]="store.draft().name || ('PRINTD.UI.designer.untitled' | translate)"
    ></app-page-header>

    <div class="pd-toolbar">
      <a nz-button routerLink="/print-designer/templates">
        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
        {{ 'PRINTD.UI.designer.back' | translate }}
      </a>

      <label class="pd-toolbar-field">
        <span>{{ 'PRINTD.UI.designer.letterhead' | translate }}</span>
        <nz-select
          nzAllowClear
          style="min-width: 200px"
          [ngModel]="store.draft().letterhead_profile_id"
          [nzPlaceHolder]="'PRINTD.UI.designer.noLetterhead' | translate"
          (ngModelChange)="store.setMeta({ letterhead_profile_id: $event })"
        >
          @for (profile of letterheads.profiles(); track profile.id) {
            <nz-option [nzValue]="profile.id" [nzLabel]="profile.brand_name"></nz-option>
          }
        </nz-select>
      </label>
      <a nz-button routerLink="/print-designer/letterheads">{{
        'PRINTD.UI.designer.manageLetterheads' | translate
      }}</a>

      <div class="pd-spacer"></div>

      <span class="pd-toolbar-field">
        <span id="pd-lang-label">{{ 'PRINTD.UI.designer.previewLanguage' | translate }}</span>
        <nz-segmented
          aria-labelledby="pd-lang-label"
          [nzOptions]="languageOptions"
          [ngModel]="store.previewLanguage()"
          (ngModelChange)="store.setPreviewLanguage($event)"
        ></nz-segmented>
      </span>

      @if (store.compliance().six_certified) {
        <nz-tag nzColor="green"
          ><i class="fa-solid fa-circle-check" aria-hidden="true"></i>
          {{ 'PRINTD.UI.zone.sixCertified' | translate }}</nz-tag
        >
      }
      @if (store.compliance().fattura_pa_compliant) {
        <nz-tag nzColor="green"
          ><i class="fa-solid fa-circle-check" aria-hidden="true"></i>
          {{ 'PRINTD.UI.zone.fatturaCompliant' | translate }}</nz-tag
        >
      }

      <button nz-button type="button" (click)="store.validate()">
        {{ 'PRINTD.UI.designer.validate' | translate }}
      </button>
      <button
        nz-button
        type="button"
        [disabled]="store.templateId() === null"
        (click)="openHistory()"
      >
        <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
        {{ 'PRINTD.UI.designer.history' | translate }}
      </button>
      <button
        nz-button
        type="button"
        [disabled]="store.templateId() === null"
        (click)="preview.set(true)"
      >
        <i class="fa-solid fa-eye" aria-hidden="true"></i>
        {{ 'PRINTD.UI.designer.preview' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        [nzLoading]="store.saving()"
        [disabled]="store.draft().name.trim() === ''"
        (click)="save()"
      >
        {{ 'PRINTD.UI.designer.save' | translate }}
      </button>
    </div>

    <app-pd-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-pd-feedback>
    <app-pd-violations [violations]="store.violations()"></app-pd-violations>

    <nz-layout class="pd-layout">
      <nz-sider nzWidth="280" nzTheme="light" class="pd-sider">
        <app-pd-sidebar></app-pd-sidebar>
      </nz-sider>
      <nz-content class="pd-content">
        <app-pd-canvas></app-pd-canvas>
      </nz-content>
      <nz-sider nzWidth="320" nzTheme="light" class="pd-sider">
        <app-pd-inspector></app-pd-inspector>
      </nz-sider>
    </nz-layout>

    <app-pd-version-history [(open)]="history"></app-pd-version-history>
    <app-pd-preview-modal [(open)]="preview"></app-pd-preview-modal>
  `,
})
export class DesignerComponent implements OnInit {
  protected readonly store = inject(PdDesignerStore);
  protected readonly letterheads = inject(PdLetterheadStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly history = signal(false);
  protected readonly preview = signal(false);
  protected readonly languageOptions = PD_LANGUAGES.map((value) => ({
    value,
    label: value.toUpperCase(),
  }));

  async ngOnInit(): Promise<void> {
    void this.letterheads.load();
    const id = this.route.snapshot.paramMap.get('id');
    const type = this.route.snapshot.queryParamMap.get('type') as PdDocumentType | null;
    if (id === null) {
      this.store.reset(type ?? 'invoice');
    } else {
      await this.store.load(id);
    }
    await this.store.loadBindings(this.store.draft().document_type);
  }

  protected async save(): Promise<void> {
    const wasNew = this.store.templateId() === null;
    const id = await this.store.save();
    if (id !== null && wasNew) {
      await this.router.navigate(['/print-designer/templates', id], { replaceUrl: true });
    }
  }

  protected async openHistory(): Promise<void> {
    await this.store.loadVersions();
    this.history.set(true);
  }

  protected setLanguage(language: PdLanguage): void {
    this.store.setPreviewLanguage(language);
  }
}
