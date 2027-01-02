import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ConsentResponse,
  ConsentSource,
  ContactMergeRecord,
  CRM_CONSENT_CHANNELS,
  CRM_CONSENT_PURPOSES,
  CrmApiService,
  FetchGridModel,
  I18nService,
  PaginatedResponse,
  PermissionsService,
  QueryFilterParams,
} from '@core';
import { BaseTableComponent, ModalActionsDirective, PageHeaderComponent, TableColumnDef, TranslatePipe } from '@shared';
import { Observable } from 'rxjs';

const SOURCES: ConsentSource[] = ['web_form', 'import', 'phone', 'in_person', 'api', 'unsubscribe_link'];

export type ConsentSubject = 'contact' | 'lead';

export interface SubjectOption {
  id: string;
  label: string;
}

/** What contacts and leads have in common, enough to name them in a selector. */
interface SubjectRow {
  id: string;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
}

const label = (row: SubjectRow): string => {
  const name = row.company_name || [row.first_name, row.last_name].filter(Boolean).join(' ');
  return [name || row.id, row.email].filter(Boolean).join(' - ');
};

/** The consent register of contacts and leads, and the merge of duplicate contacts with its history. */
@Component({
  selector: 'app-crm-consents',
  styleUrl: './consents.component.scss',
  imports: [
    BaseTableComponent,
    FormsModule,
    ModalActionsDirective,
    NzButtonModule,
    NzCardModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  templateUrl: './consents.component.html',
})
export class ConsentsComponent {
  private readonly api = inject(CrmApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);
  protected readonly canWrite = computed(() => this.permissions.canWrite('crm'));

  protected readonly channels = CRM_CONSENT_CHANNELS;
  protected readonly purposes = CRM_CONSENT_PURPOSES;
  protected readonly sources = SOURCES;

  protected readonly subjects = signal<SubjectOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly register = signal<ConsentResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected subjectKind: ConsentSubject = 'contact';
  protected subjectId: string | null = null;
  protected channel = 'email';
  protected purpose = 'marketing';
  protected status: 'granted' | 'withdrawn' = 'granted';
  protected source: ConsentSource = 'in_person';
  protected evidence = '';

  protected readonly merges = new FetchGridModel<ContactMergeRecord, QueryFilterParams>((query) => this.api.getContactMerges(query));
  protected readonly contacts = signal<SubjectOption[]>([]);
  protected readonly mergeOpen = signal(false);
  protected readonly merging = signal(false);
  protected survivorId: string | null = null;
  protected mergedId: string | null = null;
  protected fillMissing = true;

  protected readonly mergeColumns = computed<TableColumnDef<ContactMergeRecord>[]>(() => {
    this.i18n.currentLanguage();
    const fixed = { sortable: false, filterable: false, groupable: false };
    return [
      { key: 'created_at', header: this.i18n.translate('CRMX.CONSENTS.MERGED_ON'), filterable: false, groupable: false },
      {
        key: 'survivor_name',
        header: this.i18n.translate('CRMX.CONSENTS.SURVIVOR'),
        valueGetter: (m) => m.survivor_name ?? m.survivor_contact_id,
        ...fixed,
      },
      {
        key: 'merged_snapshot',
        header: this.i18n.translate('CRMX.CONSENTS.MERGED'),
        valueGetter: (m) => this.mergedName(m),
        ...fixed,
      },
      {
        key: 'repointed',
        header: this.i18n.translate('CRMX.CONSENTS.MOVED_RECORDS'),
        valueGetter: (m) => Object.values(m.repointed ?? {}).reduce((sum, count) => sum + count, 0),
        align: 'right',
        ...fixed,
      },
    ];
  });

  constructor() {
    this.search('');
    this.searchContacts('');
  }

  protected changeKind(kind: ConsentSubject): void {
    this.subjectKind = kind;
    this.subjectId = null;
    this.register.set(null);
    this.search('');
  }

  protected search(term: string): void {
    this.searching.set(true);
    const params = { search: term || undefined, per_page: 20 };
    const request: Observable<PaginatedResponse<SubjectRow>> =
      this.subjectKind === 'contact' ? this.api.getContacts(params) : this.api.getLeads(params);
    request.subscribe({
      next: (res) => {
        this.subjects.set((res.data ?? []).map((row) => ({ id: row.id, label: label(row) })));
        this.searching.set(false);
      },
      error: () => this.searching.set(false),
    });
  }

  protected searchContacts(term: string): void {
    this.api.getContacts({ search: term || undefined, per_page: 20 }).subscribe({
      next: (res) => this.contacts.set((res.data ?? []).map((row) => ({ id: row.id, label: label(row) }))),
      error: () => this.contacts.set([]),
    });
  }

  protected selectSubject(id: string | null): void {
    this.subjectId = id;
    this.register.set(null);
    if (id) {
      this.load();
    }
  }

  protected record(): void {
    if (!this.subjectId) {
      return;
    }
    this.saving.set(true);
    this.api
      .storeConsent({
        ...this.subject(),
        channel: this.channel,
        purpose: this.purpose,
        status: this.status,
        source: this.source,
        evidence: this.evidence.trim() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.evidence = '';
          this.message.success(this.i18n.translate('CRMX.COMMON.SAVED'));
          this.load();
        },
        error: () => this.saving.set(false),
      });
  }

  protected openMerge(): void {
    this.survivorId = null;
    this.mergedId = null;
    this.fillMissing = true;
    this.mergeOpen.set(true);
  }

  protected validMerge(): boolean {
    return !!this.survivorId && !!this.mergedId && this.survivorId !== this.mergedId;
  }

  protected merge(): void {
    if (!this.validMerge()) {
      return;
    }
    this.merging.set(true);
    this.api
      .mergeContacts({ survivor_id: this.survivorId!, merged_id: this.mergedId!, fill_missing: this.fillMissing })
      .subscribe({
        next: () => {
          this.merging.set(false);
          this.mergeOpen.set(false);
          this.message.success(this.i18n.translate('CRMX.CONSENTS.MERGE_DONE'));
          this.merges.reload();
          this.searchContacts('');
        },
        error: () => this.merging.set(false),
      });
  }

  private subject(): { contact_id?: string; lead_id?: string } {
    const id = this.subjectId ?? undefined;
    return this.subjectKind === 'contact' ? { contact_id: id } : { lead_id: id };
  }

  private load(): void {
    this.loading.set(true);
    this.api.getConsents(this.subject()).subscribe({
      next: (res) => {
        this.register.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private mergedName(record: ContactMergeRecord): string {
    const snapshot = record.merged_snapshot ?? {};
    const person = [snapshot['first_name'], snapshot['last_name']].filter(Boolean).join(' ');
    return String(snapshot['company_name'] || person || snapshot['email'] || record.merged_contact_id);
  }
}
