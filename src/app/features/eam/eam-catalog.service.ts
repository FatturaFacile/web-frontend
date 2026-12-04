import { computed, inject, Pipe, PipeTransform, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EamApiService } from './eam-api.service';
import {
  EamCatalogs,
  EamChecklistTemplate,
  EamEnumName,
  EamEnumOption,
  EamFailureCode,
  EamJurisdiction,
  EamJurisdictionInfo,
} from './eam.models';
import {
  failureCauses,
  failureLabel,
  failureModes,
  mechanismFamilies,
  mechanismsOf,
} from './eam.util';

const EMPTY_CATALOGS: EamCatalogs = {
  failure_codes: [],
  checklist_templates: [],
  jurisdictions: [],
  enums: {},
};

/** Catalogs served by `GET /eam/catalogs`, loaded once: enumeration labels, ISO 14224 failure codes, checklist templates and jurisdictions. */
@Service()
export class EamCatalogService {
  private readonly api = inject(EamApiService);
  private loading: Promise<void> | null = null;

  readonly catalogs = signal<EamCatalogs>(EMPTY_CATALOGS);
  readonly loaded = signal(false);

  readonly failureCodes = computed<EamFailureCode[]>(() => this.catalogs().failure_codes ?? []);
  readonly templates = computed<EamChecklistTemplate[]>(
    () => this.catalogs().checklist_templates ?? [],
  );
  readonly jurisdictions = computed<EamJurisdictionInfo[]>(
    () => this.catalogs().jurisdictions ?? [],
  );

  /** Loads the catalogs on the first call; the following calls share the result. */
  load(): Promise<void> {
    if (this.loaded()) {
      return Promise.resolve();
    }

    this.loading ??= (async () => {
      try {
        const data = (await firstValueFrom(this.api.getCatalogs())).data;
        this.catalogs.set({ ...EMPTY_CATALOGS, ...(Array.isArray(data) ? {} : data) });
        this.loaded.set(true);
      } catch {
        // The selects stay empty and the raw values are shown; the next call retries.
      } finally {
        this.loading = null;
      }
    })();

    return this.loading;
  }

  enumOptions(name: EamEnumName): EamEnumOption[] {
    return this.catalogs().enums?.[name] ?? [];
  }

  /** The localised label of an enumeration value (the raw value while the catalogs are not loaded). */
  enumLabel(name: EamEnumName, value: string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    return this.enumOptions(name).find((option) => option.value === value)?.label ?? value;
  }

  /** The ISO 14224 equipment classes (the class of an asset). */
  readonly equipmentClasses = computed<EamFailureCode[]>(() =>
    this.failureCodes().filter((code) => code.level === 'equipment_class'),
  );

  /** The failure modes: the code a work order submits as `failure_code_iso14224`. */
  readonly failureModes = computed<EamFailureCode[]>(() => failureModes(this.failureCodes()));

  /** The mechanism families (mechanical, material, instrumentation, electrical, external). */
  readonly mechanismFamilies = computed<EamFailureCode[]>(() =>
    mechanismFamilies(this.failureCodes()),
  );

  readonly failureCauses = computed<EamFailureCode[]>(() => failureCauses(this.failureCodes()));

  /** The mechanisms below a family. */
  mechanismsOf(family: string | null): EamFailureCode[] {
    return mechanismsOf(this.failureCodes(), family);
  }

  /** The label of a failure code, the code itself when it is not in the catalog. */
  failureLabel(code: string | null): string | null {
    return failureLabel(this.failureCodes(), code);
  }

  templatesFor(
    kind: 'loto' | 'inspection',
    jurisdiction?: EamJurisdiction | null,
  ): EamChecklistTemplate[] {
    return this.templates().filter(
      (template) =>
        template.kind === kind && (!jurisdiction || template.jurisdiction === jurisdiction),
    );
  }

  jurisdiction(code: EamJurisdiction): EamJurisdictionInfo | null {
    return this.jurisdictions().find((info) => info.code === code) ?? null;
  }
}

/** `{{ order.status | eamEnum: 'workOrderStatus' }}`: the label of an enumeration value from the catalogs (impure: it follows the catalog signal). */
@Pipe({ name: 'eamEnum', pure: false })
export class EamEnumPipe implements PipeTransform {
  private readonly catalog = inject(EamCatalogService);

  transform(value: string | null | undefined, name: EamEnumName): string {
    return this.catalog.enumLabel(name, value);
  }
}

/** Broadcasts that EAM data changed (a breakdown reported from the header, a work order action), so the open screens reload. */
@Service()
export class EamEventsService {
  /** Increments on every change of work orders / assets. */
  readonly changes = signal(0);

  notify(): void {
    this.changes.update((value) => value + 1);
  }
}
