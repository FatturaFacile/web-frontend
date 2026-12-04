import { ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap, tap } from 'rxjs';
import {
  MasterDataApiService,
  MDM_REGISTRY_SCOPES,
  MdmRegistryLookup,
  MdmRegistryResult,
  MdmRegistryScope,
  MdmRegistryWarning,
  MdmVatStatus,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  addressLine,
  canSearchRegistry,
  registryIdentifier,
  registryNameKey,
  warningKey,
} from './master-data.util';

interface SearchQuery {
  term: string;
  scope: MdmRegistryScope;
}

const STATUS_COLORS: Record<MdmVatStatus, string> = {
  Active: 'success',
  Inactive: 'default',
  Liquidation: 'warning',
  Ceased: 'error',
  Unknown: 'default',
};

/**
 * "Create from official registry CH/IT/EU": a debounced live search of the official registries (ZEFIX / UID-Register, Registro Imprese / INI-PEC,
 * VIES) by UID, VAT number, tax code or company name. Every answer is a card with the certified data; one click emits it so the form can autofill.
 */
@Component({
  selector: 'app-mdm-registry-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzInputModule, NzSelectModule, NzSpinModule, NzTagModule, TranslatePipe],
  styles: `
    :host {
      display: block;
      margin-bottom: 20px;
      padding: 16px;
      border: 1px dashed var(--ant-color-primary, #1677ff);
      border-radius: 8px;
    }
    .title {
      margin: 0 0 4px;
      font-weight: 600;
    }
    .hint {
      margin: 0 0 12px;
      color: var(--ant-color-text-secondary, #666);
    }
    .bar {
      display: grid;
      grid-template-columns: minmax(180px, 240px) 1fr;
      gap: 12px;
      align-items: end;
    }
    .field {
      display: grid;
      gap: 4px;
    }
    .results {
      display: grid;
      gap: 8px;
      margin-top: 12px;
    }
    .card {
      display: grid;
      gap: 6px;
      padding: 12px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
    }
    .card-head {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
    }
    .name {
      font-weight: 600;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .meta {
      color: var(--ant-color-text-secondary, #666);
    }
    .notice {
      margin-top: 12px;
    }
  `,
  template: `
    <p class="title">{{ 'MDM.UI.registry.title' | translate }}</p>
    <p class="hint">{{ 'MDM.UI.registry.subtitle' | translate }}</p>
    <div class="bar">
      <div class="field">
        <label for="mdm-registry-scope">{{ 'MDM.UI.registry.scope.label' | translate }}</label>
        <nz-select nzId="mdm-registry-scope" [ngModel]="scope()" (ngModelChange)="onScope($event)">
          @for (option of scopes; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'MDM.UI.registry.scope.' + option | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="mdm-registry-term">{{ 'MDM.UI.registry.title' | translate }}</label>
        <input
          nz-input
          id="mdm-registry-term"
          data-test="registry-term"
          autocomplete="off"
          [ngModel]="term()"
          [placeholder]="'MDM.UI.registry.placeholder' | translate"
          (ngModelChange)="onTerm($event)"
        />
      </div>
    </div>

    @if (loading()) {
      <p class="notice" data-test="registry-loading">
        <nz-spin nzSimple nzSize="small"></nz-spin>
        {{ 'MDM.UI.registry.searching' | translate }}
      </p>
    } @else if (term().trim().length > 0 && !searchable()) {
      <p class="hint notice" data-test="registry-min-chars">{{ 'MDM.UI.registry.minChars' | translate }}</p>
    }

    @if (failed()) {
      <nz-alert
        class="notice"
        data-test="registry-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="'MDM.UI.registry.error' | translate"
      ></nz-alert>
    }
    @for (warning of warnings(); track warning.registry + warning.reason) {
      <nz-alert
        class="notice"
        data-test="registry-warning"
        nzType="warning"
        nzShowIcon
        [nzMessage]="warningText(warning) | translate: { registry: (registryName(warning) | translate) }"
      ></nz-alert>
    }

    @if (searched() && !loading() && !failed() && results().length === 0) {
      <p class="hint notice" data-test="registry-empty">{{ 'MDM.UI.registry.noResults' | translate }}</p>
    }

    <div class="results">
      @for (result of results(); track $index) {
        <div class="card" data-test="registry-result">
          <div class="card-head">
            <span class="name">{{ result.legal_name || ('MDM.UI.registry.noName' | translate) }}</span>
            <button nz-button nzType="primary" nzSize="small" data-test="use-result" (click)="resultSelected.emit(result)">
              {{ 'MDM.UI.registry.useResult' | translate }}
            </button>
          </div>
          <div class="tags">
            @if (identifier(result); as id) {
              <nz-tag nzColor="blue" data-test="identifier">{{ id }}</nz-tag>
            }
            <nz-tag data-test="legal-form">{{ 'MDM.UI.legalForm.' + result.legal_form | translate }}</nz-tag>
            <nz-tag [nzColor]="statusColor(result)" data-test="vat-status">{{
              'MDM.UI.vatStatus.' + result.vat_active_status | translate
            }}</nz-tag>
            <nz-tag>{{ 'MDM.UI.registry.source.' + result.registry_source | translate }}</nz-tag>
          </div>
          @if (address(result); as line) {
            <span class="meta" data-test="address">{{ line }}</span>
          }
        </div>
      }
    </div>
    @if (fromCache() && results().length > 0) {
      <p class="hint notice" data-test="registry-cached">{{ 'MDM.UI.registry.fromCache' | translate }}</p>
    }
  `,
})
export class MdmRegistrySearchComponent {
  private readonly api = inject(MasterDataApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly scopes = MDM_REGISTRY_SCOPES;
  protected readonly term = signal('');
  protected readonly scope = signal<MdmRegistryScope>('auto');
  protected readonly results = signal<MdmRegistryResult[]>([]);
  protected readonly warnings = signal<MdmRegistryWarning[]>([]);
  protected readonly fromCache = signal(false);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly searched = signal(false);
  protected readonly searchable = signal(false);

  /** The user picked a result: the form fills itself from it. */
  readonly resultSelected = output<MdmRegistryResult>();

  private readonly queries = new Subject<SearchQuery>();

  constructor() {
    this.queries
      .pipe(
        debounceTime(350),
        distinctUntilChanged((a, b) => a.term.trim() === b.term.trim() && a.scope === b.scope),
        tap((query) => {
          const ok = canSearchRegistry(query.term);
          this.searchable.set(ok);
          this.failed.set(false);
          this.loading.set(ok);
          if (!ok) {
            this.results.set([]);
            this.warnings.set([]);
            this.searched.set(false);
          }
        }),
        switchMap((query) =>
          !canSearchRegistry(query.term)
            ? of<MdmRegistryLookup | null | 'error'>(null)
            : this.api
                .lookupRegistry({ q: query.term.trim(), scope: query.scope, limit: 10 })
                .pipe(catchError(() => of<'error'>('error'))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((answer) => {
        this.loading.set(false);
        if (answer === null) {
          return;
        }
        this.searched.set(true);
        if (answer === 'error') {
          this.failed.set(true);
          this.results.set([]);
          this.warnings.set([]);

          return;
        }
        this.results.set(answer.results);
        this.warnings.set(answer.meta.warnings);
        this.fromCache.set(answer.meta.from_cache);
      });
  }

  onTerm(value: string): void {
    this.term.set(value);
    this.queries.next({ term: value, scope: this.scope() });
  }

  onScope(value: MdmRegistryScope): void {
    this.scope.set(value);
    this.queries.next({ term: this.term(), scope: value });
  }

  protected identifier(result: MdmRegistryResult): string | null {
    return registryIdentifier(result);
  }

  protected address(result: MdmRegistryResult): string {
    return addressLine(result);
  }

  protected statusColor(result: MdmRegistryResult): string {
    return STATUS_COLORS[result.vat_active_status];
  }

  protected warningText(warning: MdmRegistryWarning): string {
    return warningKey(warning);
  }

  protected registryName(warning: MdmRegistryWarning): string {
    return registryNameKey(warning.registry);
  }
}
