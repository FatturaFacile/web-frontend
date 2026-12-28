import { ResourcePageQuery } from './resource.model';

/** DTOs of the `ITALIAN_VAT_SECTIONS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SectionsQuery extends ResourcePageQuery {
  register_type?: 'sales' | 'purchases';
}

export interface ItalianVatSection {
  id: string;
  register_type: string;
  code: string;
  name: string;
  document_kind: string | null;
  is_active: boolean;
}

export interface CreateSectionRequest {
  register_type: 'sales' | 'purchases';
  code: string;
  name: string;
  is_active?: boolean;
}

export interface UpdateSectionRequest {
  name: string;
  is_active?: boolean;
}
