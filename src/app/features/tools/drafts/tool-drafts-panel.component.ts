import { Component, effect, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { DraftToolId, ToolDraftInput } from '@core/models/tool-draft.model';
import { TranslatePipe } from '@shared';
import { TOOL_DRAFTS_PAGE_SIZE, ToolDraftsStore } from './tool-drafts.store';

/** The version of the input shape the tools of this panel store. */
export const TOOL_DRAFT_SCHEMA_VERSION = 1;

/**
 * The saved inputs of a tool: save, open, rename and delete, with autosave of the open draft. The tool passes its
 * input as `value` and refills itself when `restore` is emitted.
 */
@Component({
  selector: 'app-tool-drafts-panel',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzPopconfirmModule,
    TranslatePipe,
  ],
  providers: [ToolDraftsStore],
  templateUrl: './tool-drafts-panel.component.html',
  styleUrl: './tool-drafts-panel.component.scss',
})
export class ToolDraftsPanelComponent implements OnInit {
  readonly tool = input.required<DraftToolId>();
  readonly value = input.required<object>();
  /** The title of a new draft when none is typed. */
  readonly defaultTitle = input('');
  readonly restore = output<Record<string, unknown>>();
  /** The list of drafts was read or changed. */
  readonly changed = output<void>();

  protected readonly store = inject(ToolDraftsStore);
  protected readonly title = signal('');
  protected readonly pageSize = TOOL_DRAFTS_PAGE_SIZE;

  /** The content the store already knows, so that refilling the form does not save it again. */
  private synced = '';

  constructor() {
    effect(() => {
      if (this.store.revision() > 0) {
        untracked(() => this.refill());
      }
    });
    effect(() => {
      const value = this.value();
      untracked(() => this.report(value));
    });
    effect(() => {
      this.store.items();
      untracked(() => this.changed.emit());
    });
  }

  ngOnInit(): void {
    this.store.setTool(this.tool());
    void this.store.list();
  }

  protected rename(title: string): void {
    this.title.set(title);
    if (this.store.current() !== null) {
      this.store.edit(this.draft(this.value()));
    }
  }

  /** Stores the input as a new draft; with a draft already open this makes a copy. */
  protected async save(): Promise<void> {
    const value = this.value();
    const draft = this.draft(value);
    if (await this.store.create({ ...draft, title: draft.title || this.defaultTitle().trim() })) {
      this.synced = JSON.stringify(value);
      // A default title becomes the typed one, so that later saves keep it.
      this.title.set(this.title().trim() || (this.store.current()?.title ?? ''));
    }
  }

  /** Opens a stored draft, saving the open one first. */
  open(id: string): void {
    void this.store.open(id);
  }

  /** Stores the input, as a new draft when none is open; the identifier of the draft, or null if it failed. */
  async ensureSaved(): Promise<string | null> {
    if (this.store.current() === null) {
      await this.save();
    } else if (!(await this.store.flush())) {
      return null;
    }
    return this.store.current()?.id ?? null;
  }

  /** Saves what is pending and leaves the open draft, so that a tool can start afresh without overwriting it. */
  close(): Promise<void> {
    return this.store.flush().then(() => this.store.close());
  }

  protected reload(): void {
    void this.store.reload();
  }

  protected remove(id: string): void {
    void this.store.remove(id);
  }

  protected page(page: number): void {
    void this.store.list(page);
  }

  private refill(): void {
    const current = this.store.current();
    this.title.set(current?.title ?? '');
    if (current !== null) {
      this.synced = JSON.stringify(current.payload);
      this.restore.emit(current.payload);
    }
  }

  private report(value: object): void {
    if (this.store.current() === null) {
      return;
    }
    const content = JSON.stringify(value);
    if (content !== this.synced) {
      this.synced = content;
      this.store.edit(this.draft(value));
    }
  }

  private draft(value: object): ToolDraftInput {
    return {
      title: this.title().trim(),
      schema_version: TOOL_DRAFT_SCHEMA_VERSION,
      payload: value,
    };
  }
}
