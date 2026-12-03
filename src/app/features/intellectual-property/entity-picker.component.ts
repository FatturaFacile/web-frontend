import { Component, computed, effect, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe } from '@shared';
import { IpLookup, IpLookupOption } from './ip-lookups.service';

const SEARCH_DELAY_MS = 300;

/**
 * Searchable picker of one record of another module (counterparty, employee, fixed asset, project, expense invoice). The label of
 * a value that is not among the search results is resolved by id, so a saved link always shows its name.
 */
@Component({
  selector: 'app-ip-entity-picker',
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      [nzId]="inputId()"
      [nzDisabled]="disabled()"
      [nzLoading]="loading()"
      [nzPlaceHolder]="'intellectualProperty.picker.search' | translate"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (option of options(); track option.id) {
        <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
      }
    </nz-select>
  `,
})
export class EntityPickerComponent {
  readonly lookup = input.required<IpLookup>();
  readonly inputId = input.required<string>();
  readonly disabled = input(false);
  readonly value = model<string | null>(null);

  readonly loading = signal(false);
  private readonly results = signal<IpLookupOption[]>([]);
  private readonly resolved = signal<IpLookupOption | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ticket = 0;

  readonly options = computed(() => {
    const found = this.results();
    const current = this.resolved();
    return current && !found.some((option) => option.id === current.id)
      ? [current, ...found]
      : found;
  });

  constructor() {
    effect(() => {
      const id = this.value();
      untracked(() => void this.resolve(id));
    });
  }

  private async resolve(id: string | null): Promise<void> {
    if (id === null || this.results().some((option) => option.id === id)) {
      return;
    }
    if (this.resolved()?.id === id) {
      return;
    }
    try {
      this.resolved.set(await firstValueFrom(this.lookup().resolve(id)));
    } catch {
      this.resolved.set({ id, label: id });
    }
  }

  search(term: string): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => void this.run(term), SEARCH_DELAY_MS);
  }

  private async run(term: string): Promise<void> {
    const ticket = ++this.ticket;
    this.loading.set(true);
    try {
      const found = await firstValueFrom(this.lookup().search(term));
      if (ticket === this.ticket) {
        this.results.set(found);
      }
    } catch {
      if (ticket === this.ticket) {
        this.results.set([]);
      }
    } finally {
      if (ticket === this.ticket) {
        this.loading.set(false);
      }
    }
  }
}
