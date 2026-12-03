import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  CfDefinition,
  CfDefinitionPayload,
  CfDictionary,
  CfDocumentType,
  CfEntity,
  CfEnvelope,
  CfForm,
  CfGridFilter,
  CfImportResult,
  CfImportStrategy,
  CfLayout,
  CfPreviewRequest,
  CfPrintTemplate,
  CfPrintTemplatePayload,
  CfRecordValues,
  CfReferenceOption,
  CfTemplateEnvelope,
} from '../models';

type Envelope<T> = Observable<CfEnvelope<T>>;

/** The same filters as a plain record, for the grid facades whose filter params are turned into the query string (`cf_filter[key]=operator:value`). */
export function customFieldFilterRecord(filters: CfGridFilter[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const filter of filters) {
    const empty = filter.operator === 'empty' || filter.operator === 'not_empty';
    if (filter.key && (empty || filter.value !== '')) {
      record[filter.key] = `${filter.operator}:${empty ? '' : filter.value}`;
    }
  }
  return record;
}

export function customFieldQuery(filters: CfGridFilter[], sort: string | null = null): HttpParams {
  let params = new HttpParams();
  for (const filter of filters) {
    if (!filter.key) {
      continue;
    }
    const empty = filter.operator === 'empty' || filter.operator === 'not_empty';
    if (empty || filter.value !== '') {
      params = params.set(
        `cf_filter[${filter.key}]`,
        `${filter.operator}:${empty ? '' : filter.value}`,
      );
    }
  }
  return sort ? params.set('cf_sort', sort) : params;
}

/** Endpoints of the custom fields, form builder and print template module (Mod 010). */
@Service()
export class CustomFieldsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/custom-fields`;

  // --- Dictionary and runtime form ---

  getDictionary(): Envelope<CfDictionary> {
    return this.http.get<CfEnvelope<CfDictionary>>(`${this.base}/dictionary`);
  }

  getForm(entity: CfEntity): Envelope<CfForm> {
    return this.http.get<CfEnvelope<CfForm>>(`${this.base}/forms/${entity}`);
  }

  evaluateFormula(
    entity: CfEntity,
    expression: string,
    context: Record<string, unknown>,
  ): Envelope<{ result: unknown; variables: string[] }> {
    return this.http.post<CfEnvelope<{ result: unknown; variables: string[] }>>(
      `${this.base}/formula/evaluate`,
      { entity_type: entity, expression, context },
    );
  }

  searchReferences(target: string, term: string, limit = 20): Envelope<CfReferenceOption[]> {
    const params = new HttpParams().set('q', term).set('limit', limit);
    return this.http.get<CfEnvelope<CfReferenceOption[]>>(`${this.base}/references/${target}`, {
      params,
    });
  }

  // --- Definitions and layouts ---

  listDefinitions(entity: CfEntity | null, withArchived = false): Envelope<CfDefinition[]> {
    let params = new HttpParams();
    if (entity) {
      params = params.set('entity_type', entity);
    }
    if (withArchived) {
      params = params.set('with_archived', '1');
    }
    return this.http.get<CfEnvelope<CfDefinition[]>>(`${this.base}/definitions`, { params });
  }

  createDefinition(payload: CfDefinitionPayload): Envelope<CfDefinition> {
    return this.http.post<CfEnvelope<CfDefinition>>(`${this.base}/definitions`, payload);
  }

  updateDefinition(id: string, payload: CfDefinitionPayload): Envelope<CfDefinition> {
    return this.http.put<CfEnvelope<CfDefinition>>(`${this.base}/definitions/${id}`, payload);
  }

  archiveDefinition(id: string): Envelope<null> {
    return this.http.delete<CfEnvelope<null>>(`${this.base}/definitions/${id}`);
  }

  restoreDefinition(id: string): Envelope<CfDefinition> {
    return this.http.post<CfEnvelope<CfDefinition>>(`${this.base}/definitions/${id}/restore`, {});
  }

  reorderDefinitions(
    entity: CfEntity,
    items: { id: string; position: number; tab_key: string | null; section_key: string | null }[],
  ): Envelope<null> {
    return this.http.post<CfEnvelope<null>>(`${this.base}/definitions/reorder`, {
      entity_type: entity,
      items,
    });
  }

  getLayout(entity: CfEntity): Envelope<{ entity_type: CfEntity; layout: CfLayout }> {
    return this.http.get<CfEnvelope<{ entity_type: CfEntity; layout: CfLayout }>>(
      `${this.base}/layouts/${entity}`,
    );
  }

  saveLayout(
    entity: CfEntity,
    layout: CfLayout,
  ): Envelope<{ entity_type: CfEntity; layout: CfLayout }> {
    return this.http.put<CfEnvelope<{ entity_type: CfEntity; layout: CfLayout }>>(
      `${this.base}/layouts/${entity}`,
      { layout },
    );
  }

  // --- Values of a record and export ---

  getRecordValues(entity: CfEntity, id: string): Envelope<CfRecordValues> {
    return this.http.get<CfEnvelope<CfRecordValues>>(`${this.base}/records/${entity}/${id}`);
  }

  saveRecordValues(
    entity: CfEntity,
    id: string,
    values: Record<string, unknown>,
  ): Envelope<CfRecordValues> {
    return this.http.put<CfEnvelope<CfRecordValues>>(`${this.base}/records/${entity}/${id}`, {
      custom_fields: values,
    });
  }

  exportRecords(
    entity: CfEntity,
    format: 'csv' | 'xlsx',
    columns: string[],
    filters: CfGridFilter[],
    sort: string | null,
  ): Observable<Blob> {
    let params = customFieldQuery(filters, sort).set('format', format);
    columns.forEach((column, index) => {
      params = params.set(`columns[${index}]`, column);
    });
    return this.http.get(`${this.base}/export/${entity}`, { params, responseType: 'blob' });
  }

  // --- Print templates ---

  listTemplates(documentType: CfDocumentType | null = null): Envelope<CfPrintTemplate[]> {
    let params = new HttpParams();
    if (documentType) {
      params = params.set('document_type', documentType);
    }
    return this.http.get<CfEnvelope<CfPrintTemplate[]>>(`${this.base}/print-templates`, { params });
  }

  getTemplate(id: string): Envelope<CfPrintTemplate> {
    return this.http.get<CfEnvelope<CfPrintTemplate>>(`${this.base}/print-templates/${id}`);
  }

  createTemplate(payload: CfPrintTemplatePayload): Envelope<CfPrintTemplate> {
    return this.http.post<CfEnvelope<CfPrintTemplate>>(`${this.base}/print-templates`, payload);
  }

  updateTemplate(id: string, payload: CfPrintTemplatePayload): Envelope<CfPrintTemplate> {
    return this.http.put<CfEnvelope<CfPrintTemplate>>(
      `${this.base}/print-templates/${id}`,
      payload,
    );
  }

  deleteTemplate(id: string): Envelope<null> {
    return this.http.delete<CfEnvelope<null>>(`${this.base}/print-templates/${id}`);
  }

  duplicateTemplate(id: string): Envelope<CfPrintTemplate> {
    return this.http.post<CfEnvelope<CfPrintTemplate>>(
      `${this.base}/print-templates/${id}/duplicate`,
      {},
    );
  }

  setDefaultTemplate(id: string): Envelope<CfPrintTemplate> {
    return this.http.post<CfEnvelope<CfPrintTemplate>>(
      `${this.base}/print-templates/${id}/default`,
      {},
    );
  }

  exportTemplate(id: string): Envelope<CfTemplateEnvelope> {
    return this.http.get<CfEnvelope<CfTemplateEnvelope>>(
      `${this.base}/print-templates/${id}/export`,
    );
  }

  importTemplate(
    envelope: CfTemplateEnvelope,
    strategy: CfImportStrategy,
  ): Envelope<CfImportResult> {
    return this.http.post<CfEnvelope<CfImportResult>>(`${this.base}/print-templates/import`, {
      envelope,
      strategy,
    });
  }

  previewTemplate(request: CfPreviewRequest): Observable<Blob> {
    return this.http.post(`${this.base}/print-templates/preview`, request, {
      responseType: 'blob',
    });
  }

  documentPdf(
    entity: CfDocumentType,
    id: string,
    templateId: string | null = null,
  ): Observable<Blob> {
    let params = new HttpParams();
    if (templateId) {
      params = params.set('template_id', templateId);
    }
    return this.http.get(`${this.base}/documents/${entity}/${id}/pdf`, {
      params,
      responseType: 'blob',
    });
  }

  assignTemplate(
    entity: CfDocumentType,
    id: string,
    templateId: string | null,
  ): Envelope<{ print_template_id: string | null }> {
    return this.http.put<CfEnvelope<{ print_template_id: string | null }>>(
      `${this.base}/documents/${entity}/${id}/template`,
      { print_template_id: templateId },
    );
  }
}
