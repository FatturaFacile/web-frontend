import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NsoCycle, NsoOrder } from '@core';
import { TranslatePipe } from '@shared';
import { NsoOrdersStore, PaDictionaryStore } from './pa.stores';

/** Import of a UBL 2.1 document of the NSO: pasted XML or an XML file, and the ordering cycle when the document does not state it. */
@Component({
  selector: 'app-nso-order-import',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styles: [
    '.field { display: grid; gap: 4px; margin-bottom: var(--space-3, 12px); }',
    '.muted { color: var(--text-secondary, rgba(0, 0, 0, 0.65)); }',
    '.actions { display: flex; justify-content: flex-end; gap: var(--space-2, 8px); }',
    'nz-alert { display: block; margin-bottom: var(--space-3, 12px); }',
  ],
  template: `
    <p class="muted">{{ 'PA.UI.nso.import_hint' | translate }}</p>

    @if (error(); as text) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="text" data-testid="nso-import-error" />
    }

    <div class="field">
      <label for="nso-import-xml">{{ 'PA.UI.nso.import_xml' | translate }}</label>
      <textarea
        nz-input
        id="nso-import-xml"
        rows="8"
        spellcheck="false"
        data-testid="nso-import-xml"
        [ngModel]="xml()"
        (ngModelChange)="xml.set($event)"
      ></textarea>
    </div>

    <div class="field">
      <label for="nso-import-file">{{ 'PA.UI.nso.import_file' | translate }}</label>
      <input
        id="nso-import-file"
        type="file"
        accept=".xml,text/xml,application/xml"
        data-testid="nso-import-file"
        (change)="pickFile($event)"
      />
    </div>

    <div class="field">
      <label for="nso-import-cycle">{{ 'PA.UI.nso.import_cycle' | translate }}</label>
      <nz-select
        nzId="nso-import-cycle"
        nzAllowClear
        [ngModel]="cycle()"
        (ngModelChange)="cycle.set($event ?? null)"
      >
        @for (value of cycles(); track value) {
          <nz-option [nzValue]="value" [nzLabel]="'PA.NSO.CYCLE.' + value | translate" />
        }
      </nz-select>
    </div>

    <div class="actions">
      <button
        nz-button
        nzType="primary"
        type="button"
        data-testid="nso-import-submit"
        [disabled]="!ready()"
        [nzLoading]="store.busy()"
        (click)="submit()"
      >
        {{ 'PA.UI.nso.import' | translate }}
      </button>
    </div>
  `,
})
export class NsoOrderImportComponent {
  protected readonly store = inject(NsoOrdersStore);
  private readonly dictionary = inject(PaDictionaryStore);
  private readonly message = inject(NzMessageService);

  /** The imported order. */
  readonly imported = output<NsoOrder>();

  protected readonly xml = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly cycle = signal<NsoCycle | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly cycles = computed(() => this.dictionary.catalogs()?.nso_cycles ?? []);
  protected readonly ready = computed(() => this.file() !== null || this.xml().trim() !== '');

  constructor() {
    void this.dictionary.load();
  }

  protected pickFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.item(0) ?? null);
  }

  protected async submit(): Promise<void> {
    if (!this.ready()) {
      return;
    }
    const file = this.file();
    const outcome = await this.store.importOrder({
      ...(file ? { file } : { xml: this.xml().trim() }),
      cycle: this.cycle(),
    });
    if (outcome.ok && outcome.order) {
      this.error.set(null);
      this.xml.set('');
      this.file.set(null);
      if (outcome.message) {
        this.message.success(outcome.message);
      }
      this.imported.emit(outcome.order);
    } else {
      this.error.set(outcome.error);
    }
  }
}
