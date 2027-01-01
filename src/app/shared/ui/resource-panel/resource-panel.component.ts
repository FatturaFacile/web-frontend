import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, Injector, input, OnInit, signal, Type } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ResourceApiService, unwrapResponse } from '@core/api/resource-api.service';
import { ResourceGateway } from '@core/api/resource-gateway';
import { PermissionsService } from '@core/auth/permissions.service';
import { ResourceRow } from '@core/models/resource.model';
import { SignatureRequestService } from '@core/services/signature-request.service';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, of, switchMap } from 'rxjs';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { IconActionDirective, ModalActionsDirective } from '../action-icon';
import { ResourceDetailComponent } from './resource-detail.component';
import { ResourceFormComponent } from './resource-form.component';
import { ResourceLabelsService } from './resource-labels.service';
import { ResourceLookupService, ResourceOption } from './resource-lookup.service';
import {
  ResourceAction,
  ResourceColumn,
  ResourceField,
  ResourcePanelConfig,
} from './resource-panel.types';
import { getByPath, isPathResolvable, labelPrintHtml, resolvePath, rowIdAliases } from './resource-panel.utils';

interface ActiveForm {
  action: ResourceAction;
  row: ResourceRow | null;
}

/** Generic list / report panel with create form, row actions and toolbar actions driven by a config. */
@Component({
  selector: 'app-resource-panel',
  styleUrl: './resource-panel.component.scss',
  imports: [
    NgComponentOutlet,
    FormsModule,
    IconActionDirective,
    ModalActionsDirective,
    RouterLink,
    NzButtonModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    ResourceDetailComponent,
    ResourceFormComponent,
    TranslatePipe,
  ],
  templateUrl: './resource-panel.component.html',
})
export class ResourcePanelComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly lookups = inject(ResourceLookupService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly permissions = inject(PermissionsService);
  private readonly signatures = inject(SignatureRequestService);
  protected readonly labels = inject(ResourceLabelsService);

  readonly config = input.required<ResourcePanelConfig>();
  /** Typed service of the page; the untyped gateway serves the pages without one. */
  readonly api = input<Type<ResourceGateway>>();
  /** Values of path placeholders fixed by the host page (for example the `{id}` of a detail page). */
  readonly context = input<Record<string, unknown>>({});

  private readonly gateway = computed<Pick<ResourceApiService, 'list' | 'request' | 'blob'>>(() =>
    this.injector.get<ResourceApiService | ResourceGateway>(this.api() ?? ResourceApiService),
  );

  protected readonly rows = signal<ResourceRow[]>([]);
  protected readonly total = signal<number | null>(null);
  protected readonly report = signal<unknown>(null);
  protected readonly loading = signal(false);
  protected readonly pageIndex = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly filters = signal<Record<string, unknown>>({});
  protected readonly scopeValue = signal<string | null>(null);
  protected readonly form = signal<ActiveForm | null>(null);
  /** Fields of the open form: those bound to a scope value (`scopeValues`) only appear while the scope matches. */
  protected readonly formFields = computed(() => {
    const scope = this.scopeValue();
    return (this.form()?.action.fields ?? []).filter(
      (field) => !field.scopeValues || (scope !== null && field.scopeValues.includes(scope)),
    );
  });
  protected readonly result = signal<unknown>(null);
  protected readonly resultOpen = signal(false);
  /** Id of the row whose detail is open, for its digital dossier. */
  protected readonly dossierId = signal<string | null>(null);
  /** The dossier component is loaded on demand: the shared layer does not import a feature statically. */
  protected readonly dossierComponent = signal<Type<unknown> | null>(null);

  protected readonly canWrite = computed(() => this.permissions.canWrite(this.config().module));
  protected readonly scopeField = computed(() => this.config().list.scope ?? null);
  protected readonly scopeOptions = signal<ResourceOption[]>([]);
  protected readonly filterLookups = signal<Record<string, ResourceOption[]>>({});
  /** A panel without a list endpoint (an empty `list.path`): only its toolbar actions are offered. */
  protected readonly toolbarOnly = computed(() => this.config().list.path === '');
  protected readonly isReport = computed(() => this.config().list.report === true);
  protected readonly scopeSources = computed(() => {
    const scope = this.scopeField();
    return { ...this.context(), ...(scope ? { [scope.key]: this.scopeValue() } : {}) };
  });
  protected readonly ready = computed(() =>
    isPathResolvable(this.config().list.path, this.scopeSources()),
  );
  protected readonly visibleToolbar = computed(() =>
    (this.config().toolbar ?? []).filter((action) => this.isAllowed(action)),
  );

  ngOnInit(): void {
    this.scopeOptionsStream().subscribe((options) => this.scopeOptions.set(options));
    for (const filter of this.config().list.filters ?? []) {
      if (filter.defaultValue !== undefined) {
        this.filters.update((current) => ({ ...current, [filter.key]: filter.defaultValue }));
      }
      if (filter.lookup) {
        this.lookups
          .options(filter.lookup)
          .subscribe((options) =>
            this.filterLookups.update((all) => ({ ...all, [filter.key]: options })),
          );
      }
    }
    if (!this.config().list.manual) {
      this.load();
    }
  }

  protected scopeOptionsStream(): Observable<ResourceOption[]> {
    const scope = this.config().list.scope;
    if (scope?.lookup) {
      return this.lookups.options(scope.lookup);
    }
    return of((scope?.options ?? []).map((value) => ({ value, label: this.labels.value(value) })));
  }

  protected filterOptions(field: ResourceField): ResourceOption[] {
    if (field.lookup) {
      return this.filterLookups()[field.key] ?? [];
    }
    return (field.options ?? []).map((value) => ({ value, label: this.labels.value(value) }));
  }

  protected setScope(value: string | null): void {
    this.scopeValue.set(value);
    this.pageIndex.set(1);
    this.load();
  }

  protected setFilter(key: string, value: unknown): void {
    this.filters.update((current) => ({ ...current, [key]: value }));
    this.pageIndex.set(1);
    if (!this.config().list.manual) {
      this.load();
    }
  }

  protected onQueryParams(params: NzTableQueryParams): void {
    if (params.pageIndex !== this.pageIndex() || params.pageSize !== this.pageSize()) {
      this.pageIndex.set(params.pageIndex);
      this.pageSize.set(params.pageSize);
      this.load();
    }
  }

  protected load(): void {
    const list = this.config().list;
    if (this.toolbarOnly()) {
      return;
    }
    if (!this.ready()) {
      this.rows.set([]);
      this.report.set(null);
      return;
    }
    const path = resolvePath(list.path, this.scopeSources());
    this.loading.set(true);
    const query = list.report
      ? { ...this.filters() }
      : { ...this.filters(), page: this.pageIndex(), per_page: this.pageSize() };
    this.gateway().list(path, query).subscribe({
      next: (result) => {
        this.rows.set(result.rows);
        this.total.set(result.total);
        this.report.set(list.report ? result.raw : null);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.rows.set([]);
        this.loading.set(false);
        this.notifyError(err);
      },
    });
  }

  protected isAllowed(action: ResourceAction, row?: ResourceRow): boolean {
    if (action.method !== 'GET' && !this.canWrite()) {
      return false;
    }
    return !row || !action.visible || action.visible(row);
  }

  protected rowActions(row: ResourceRow): ResourceAction[] {
    return (this.config().rowActions ?? []).filter((action) => this.isAllowed(action, row));
  }

  protected run(action: ResourceAction, row: ResourceRow | null = null): void {
    if (action.signable && row) {
      this.requestSignature(action, row);
      return;
    }
    if (action.fields && action.fields.length > 0) {
      this.form.set({ action, row: row ?? (action.prefill ? this.reportRecord() : null) });
      return;
    }
    this.confirmed(action).subscribe(() => this.execute(action, row, action.body ?? {}));
  }

  /** Emits once the action may run; completes without a value when the user cancels the confirmation. */
  private confirmed(action: ResourceAction): Observable<void> {
    const { confirmKey } = action;
    if (!confirmKey) {
      return of(undefined);
    }
    return new Observable<void>((observer) => {
      this.modal.confirm({
        nzTitle: this.labels.text(confirmKey),
        nzOkDanger: action.danger === true,
        nzOkText: this.labels.text('RES.ACTION.CONFIRM'),
        nzCancelText: this.labels.text('RES.ACTION.CANCEL'),
        nzOnOk: () => {
          observer.next();
          observer.complete();
        },
        nzOnCancel: () => observer.complete(),
      });
    });
  }

  private requestSignature(action: ResourceAction, row: ResourceRow): void {
    const fields = action.signableFields ?? {};
    const text = (key: string | undefined): string | null => {
      const value = key ? getByPath(row, key) : null;
      return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
    };
    this.signatures.open({
      signableType: action.signable!,
      signableId: String(row['id']),
      label: text(fields.label),
      amount: text(fields.amount),
      currency: text(fields.currency),
    });
  }

  private reportRecord(): ResourceRow | null {
    const data = unwrapResponse(this.report());
    return typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as ResourceRow)
      : null;
  }

  protected view(row: ResourceRow): void {
    const path = this.config().detailPath;
    if (!path) {
      return;
    }
    this.dossierId.set(this.config().dossierType ? String(row['id'] ?? '') || null : null);
    if (this.config().dossierType && this.dossierComponent() === null) {
      void import('../../../features/dms/dossier/entity-dossier.component').then((module) =>
        this.dossierComponent.set(module.EntityDossierComponent),
      );
    }
    this.gateway()
      .request('GET', resolvePath(path, row, this.scopeSources(), rowIdAliases(path, row)))
      .subscribe({
        next: (data) => this.showResult(data),
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected saveFn(): (body: Record<string, unknown>) => Observable<unknown> {
    const active = this.form();
    return (body) =>
      active
        ? this.confirmed(active.action).pipe(
            switchMap(() => this.request(active.action, active.row, body)),
          )
        : of(null);
  }

  protected onSaved(result: unknown): void {
    const active = this.form();
    this.form.set(null);
    this.message.success(this.labels.text('RES.MSG.DONE'));
    this.lookups.clear();
    if (active?.action.showResult) {
      this.showResult(result);
    }
    this.load();
  }

  protected cellText(row: ResourceRow, column: ResourceColumn): string {
    const value = getByPath(row, column.key);
    if (value === null || value === undefined) {
      return '';
    }
    if (column.type === 'datetime') {
      return String(value).replace('T', ' ').slice(0, 16);
    }
    if (column.type === 'date') {
      return String(value).slice(0, 10);
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  protected cellValue(row: ResourceRow, column: ResourceColumn): unknown {
    return getByPath(row, column.key);
  }

  protected readonly progressFormat = (percent: number): string => `${percent}%`;

  /** Share (0-100) of the column value over its `totalKey` value; 0 when the total is missing or zero. */
  protected progressPercent(row: ResourceRow, column: ResourceColumn): number {
    const part = Number(getByPath(row, column.key));
    const total = Number(column.totalKey ? getByPath(row, column.totalKey) : 0);
    if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
  }

  protected linkOf(row: ResourceRow): string {
    return resolvePath(this.config().rowLink?.route ?? '', row);
  }

  protected rowKey(index: number, row: ResourceRow): string {
    return String(row['id'] ?? index);
  }

  private execute(
    action: ResourceAction,
    row: ResourceRow | null,
    body: Record<string, unknown>,
  ): void {
    this.request(action, row, body).subscribe({
      next: (result) => {
        if (!action.download) {
          this.message.success(this.labels.text('RES.MSG.DONE'));
        }
        if (action.showResult) {
          this.showResult(result);
        }
        this.load();
      },
      error: (err: unknown) => this.notifyError(err),
    });
  }

  private request(
    action: ResourceAction,
    row: ResourceRow | null,
    body: Record<string, unknown>,
  ): Observable<unknown> {
    const scope = this.scopeSources();
    const path = resolvePath(action.path, row, scope, body, rowIdAliases(action.path, row));
    const pathOnly = [...action.path.matchAll(/\{(\w+)}/g)]
      .map((m) => m[1])
      .filter((key) => !row?.[key] && !scope[key]);
    body = Object.fromEntries(Object.entries(body).filter(([key]) => !pathOnly.includes(key)));
    if (action.download) {
      return new Observable((subscriber) => {
        this.gateway()
          .blob(
            action.method,
            path,
            action.method === 'GET' ? undefined : body,
            action.method === 'GET' ? body : undefined,
          )
          .subscribe({
            next: (blob) => {
              this.saveBlob(blob, action.key);
              subscriber.next(blob);
              subscriber.complete();
            },
            error: (err: unknown) => subscriber.error(err),
          });
      });
    }
    if (action.printLabel) {
      return new Observable((subscriber) => {
        this.gateway().request('GET', path, undefined, { ...action.body, ...body }).subscribe({
          next: (result) => {
            this.printLabel(result);
            subscriber.next(result);
            subscriber.complete();
          },
          error: (err: unknown) => subscriber.error(err),
        });
      });
    }
    if (action.method === 'GET') {
      return this.gateway().request('GET', path, undefined, body);
    }
    return this.gateway().request(action.method, path, body);
  }

  /** Opens the GS1-128 label of the response in a window and starts printing. */
  private printLabel(result: unknown): void {
    const html = labelPrintHtml(result, this.labels.text('RES.A.print_output_label'));
    if (!html) {
      this.message.error(this.labels.text('RES.ERR.REQUEST_FAILED'));
      return;
    }
    // A hidden frame prints without a popup, which browsers block after an asynchronous request.
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
    frame.onload = (): void => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 60_000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  }

  private saveBlob(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private showResult(data: unknown): void {
    this.result.set(data);
    this.resultOpen.set(true);
  }

  private notifyError(err: unknown): void {
    const status = err instanceof Object && 'status' in err ? Number(err.status) : 0;
    const key =
      status === 403
        ? 'RES.ERR.FORBIDDEN'
        : status === 404
          ? 'RES.ERR.NOT_FOUND'
          : status === 409
            ? 'RES.ERR.CONFLICT'
            : 'RES.ERR.REQUEST_FAILED';
    const body =
      err instanceof Object && 'error' in err && err.error instanceof Object
        ? (err.error as { message?: unknown; errors?: Record<string, unknown> })
        : null;
    // A 422 states the refused rule in `errors`; its `message` only says that the data was invalid.
    const first = status === 422 ? Object.values(body?.errors ?? {})[0] : undefined;
    const rule: unknown = Array.isArray(first) ? first[0] : undefined;
    const detail = typeof rule === 'string' ? rule : body?.message ? String(body.message) : '';
    this.message.error(detail && status !== 403 ? detail : this.labels.text(key));
  }
}
