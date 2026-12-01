import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { MspReleaseNote, MspReleaseNotePayload, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspReleaseNotesStore } from './msp.stores';
import { blankToNull, feedbackOf, markdownBlocks, MspFeedback } from './msp.util';

/** What the release note form holds. */
export interface MspReleaseDraft {
  product_name: string;
  version: string;
  title: string;
  summary: string;
  body: string;
}

export function blankRelease(): MspReleaseDraft {
  return { product_name: '', version: '', title: '', summary: '', body: '' };
}

export function draftOfRelease(note: MspReleaseNote | null): MspReleaseDraft {
  return note === null
    ? blankRelease()
    : {
        product_name: note.product_name,
        version: note.version,
        title: note.title,
        summary: note.summary ?? '',
        body: note.body ?? '',
      };
}

export function releaseComplete(draft: MspReleaseDraft): boolean {
  return [draft.product_name, draft.version, draft.title, draft.body].every(
    (value) => value.trim() !== '',
  );
}

export function releasePayloadOf(draft: MspReleaseDraft): MspReleaseNotePayload {
  return {
    product_name: draft.product_name.trim(),
    version: draft.version.trim(),
    title: draft.title.trim(),
    summary: blankToNull(draft.summary),
    body: draft.body,
    customer_ids: null,
  };
}

/** Release notes of the software products: drafts are edited here (markdown with a preview) and published to the customer portal. */
@Component({
  selector: 'app-msp-release-notes',
  imports: [
    DatePipe,
    FormsModule,
    MspNoticeComponent,
    MspTagComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [MspReleaseNotesStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_RELEASE_NOTES' | translate"
      [subtitle]="'MSP.UI.release.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <div class="toolbar">
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-release" (click)="openDrawer(null)">
        {{ 'MSP.UI.release.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table #table nzSize="small" [nzData]="store.items()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MSP.UI.release.product' | translate }}</th>
            <th>{{ 'MSP.UI.release.version' | translate }}</th>
            <th>{{ 'MSP.UI.release.title' | translate }}</th>
            <th>{{ 'MSP.UI.column.status' | translate }}</th>
            <th>{{ 'MSP.UI.release.publishedAt' | translate }}</th>
            <th>{{ 'MSP.UI.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (note of table.data; track note.id) {
            <tr data-test="release-row">
              <td>{{ note.product_name }}</td>
              <td class="mono">{{ note.version }}</td>
              <td>{{ note.title }}</td>
              <td>
                <app-msp-tag
                  enumName="release_note_status"
                  [value]="note.status"
                  [color]="note.status === 'published' ? 'green' : 'default'"
                  [icon]="note.status === 'published' ? 'fa-solid fa-bullhorn' : 'fa-solid fa-pen'"
                ></app-msp-tag>
              </td>
              <td>{{ note.published_at | date: 'medium' }}</td>
              <td>
                @if (note.status === 'draft') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="publish-release"
                    (click)="confirmPublish(note)"
                  >
                    {{ 'MSP.UI.release.publish' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="edit-release"
                    [attr.aria-label]="'MSP.UI.action.edit' | translate"
                    (click)="openDrawer(note)"
                  >
                    <i class="fa-solid fa-pen" aria-hidden="true"></i>
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.aria-label]="'MSP.UI.action.delete' | translate"
                    (click)="confirmDelete(note)"
                  >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>
                  </button>
                }
              </td>
            </tr>
          } @empty {
            @if (!store.loading()) {
              <tr>
                <td colspan="6" class="hint" data-test="release-empty">
                  {{ 'MSP.UI.release.empty' | translate }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="drawerOpen()"
      [nzTitle]="(editing() === null ? 'MSP.UI.release.new' : 'MSP.UI.release.edit') | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (drawerFeedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="release-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="msp-release-product">
            <span>{{ 'MSP.UI.release.product' | translate }} *</span>
            <input
              nz-input
              id="msp-release-product"
              data-test="release-product"
              [ngModel]="draft().product_name"
              (ngModelChange)="patch({ product_name: $event })"
            />
          </label>
          <label class="field" for="msp-release-version">
            <span>{{ 'MSP.UI.release.version' | translate }} *</span>
            <input
              nz-input
              id="msp-release-version"
              data-test="release-version"
              [ngModel]="draft().version"
              (ngModelChange)="patch({ version: $event })"
            />
          </label>
          <label class="field wide" for="msp-release-title">
            <span>{{ 'MSP.UI.release.title' | translate }} *</span>
            <input
              nz-input
              id="msp-release-title"
              [ngModel]="draft().title"
              (ngModelChange)="patch({ title: $event })"
            />
          </label>
          <label class="field wide" for="msp-release-summary">
            <span>{{ 'MSP.UI.release.summary' | translate }}</span>
            <input
              nz-input
              id="msp-release-summary"
              [ngModel]="draft().summary"
              (ngModelChange)="patch({ summary: $event })"
            />
          </label>
          <label class="field wide" for="msp-release-body">
            <span>{{ 'MSP.UI.release.body' | translate }} *</span>
            <textarea
              nz-input
              id="msp-release-body"
              class="lines-input"
              rows="10"
              data-test="release-body"
              [ngModel]="draft().body"
              (ngModelChange)="patch({ body: $event })"
            ></textarea>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.release.preview' | translate }}</h4>
        <div class="markdown-preview" data-test="release-preview">
          @for (block of preview(); track $index) {
            @switch (block.kind) {
              @case ('heading') {
                <h4>{{ block.text }}</h4>
              }
              @case ('item') {
                <ul>
                  <li>{{ block.text }}</li>
                </ul>
              }
              @default {
                <p>{{ block.text }}</p>
              }
            }
          } @empty {
            <p class="hint">{{ 'MSP.UI.release.previewEmpty' | translate }}</p>
          }
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="release-save"
            [nzLoading]="saving()"
            [disabled]="!complete()"
            (click)="save()"
          >
            {{ 'MSP.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="drawerOpen.set(false)">
            {{ 'MSP.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class MspReleaseNotesComponent implements OnInit {
  protected readonly store = inject(MspReleaseNotesStore);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<MspReleaseNote | null>(null);
  protected readonly saving = signal(false);
  protected readonly draft = signal<MspReleaseDraft>(blankRelease());
  protected readonly complete = computed(() => releaseComplete(this.draft()));
  protected readonly preview = computed(() => markdownBlocks(this.draft().body));

  ngOnInit(): void {
    void this.store.load();
  }

  protected openDrawer(note: MspReleaseNote | null): void {
    this.editing.set(note);
    this.draft.set(draftOfRelease(note));
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
  }

  protected patch(change: Partial<MspReleaseDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected async save(): Promise<void> {
    if (!this.complete()) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.save(
      releasePayloadOf(this.draft()),
      this.editing()?.id ?? null,
    );
    this.saving.set(false);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.release.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.release.saved'));
    }
  }

  protected confirmPublish(note: MspReleaseNote): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.release.publishTitle'),
      nzContent: this.i18n.translate('MSP.UI.release.publishContent', { title: note.title }),
      nzOkText: this.i18n.translate('MSP.UI.release.publish'),
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.publish(note.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.release.published'));
      },
    });
  }

  protected confirmDelete(note: MspReleaseNote): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.release.deleteTitle'),
      nzContent: this.i18n.translate('MSP.UI.release.deleteContent', { title: note.title }),
      nzOkText: this.i18n.translate('MSP.UI.action.delete'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.remove(note.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.release.deleted'));
      },
    });
  }
}
