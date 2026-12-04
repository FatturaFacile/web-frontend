import { EbillChannelType, EbillParticipantStatus } from './swiss-ebill.model';
import { QueryFilterParams } from './api.models';
import { HierarchyType } from './customer-360.model';
import { MdmLegalForm, MdmRegistrySource, MdmVatStatus } from './master-data.models';

export type ContactType = 'client' | 'customer' | 'supplier' | 'both' | 'lead';

/** A contact is a company (company name required) or a person (last name required). */
export type ContactLegalType = 'company' | 'person';

export interface ContactAddress {
  street: string;
  house_number?: string | null;
  postal_code: string;
  city: string;
  state_canton?: string | null;
  country: string;
  /** Custom field values and their display values (Mod 010). */
  custom_fields?: Record<string, unknown> | null;
  custom_fields_display?: Record<string, unknown> | null;
}

/** Contact (client/supplier) as exchanged with `/crm/contacts`. */
export interface ContactResource {
  id: string;
  type: ContactType;
  legal_type?: ContactLegalType | null;
  country: string;
  /** Custom field values and their display values (Mod 010). */
  custom_fields?: Record<string, unknown> | null;
  custom_fields_display?: Record<string, unknown> | null;
  /** Language the contact receives documents in (frozen on a document when it is created). */
  document_language?: string | null;
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  vat_number: string | null;
  fiscal_code: string | null;
  uid_number: string | null;
  /** Swiss eBill enrollment (Mod 025), read-only: changed through the participant directory. */
  ebill_recipient_id?: string | null;
  ebill_status?: EbillParticipantStatus;
  ebill_channel_type?: EbillChannelType | null;
  ebill_verified_at?: string | null;
  ebill_opt_in_preferred?: boolean;
  eori_number?: string | null;
  default_incoterm?: string | null;
  /** 7 characters for a private recipient, 6 (Codice Univoco Ufficio of IPA) for a public administration. */
  sdi_code: string | null;
  /** Public administration invoicing (issue #285). */
  is_public_administration?: boolean;
  is_healthcare_entity?: boolean;
  /** Read-only: set by the IPA verification. */
  ipa_office_name?: string | null;
  ipa_administration_name?: string | null;
  ipa_status?: 'verified' | 'not_found' | 'inactive' | 'unavailable' | null;
  ipa_verified_at?: string | null;
  /** PEPPOL endpoint of the entity for the NSO orders (`0201:ABC123`). */
  nso_endpoint_id?: string | null;
  /** Parent company of the corporate hierarchy. */
  parent_id?: string | null;
  hierarchy_type?: HierarchyType | null;
  pec: string | null;
  iban: string | null;
  qr_iban: string | null;
  payment_terms_days: number | null;
  /** Certified registry metadata (Mod 145), written when the form was filled from an official registry. */
  registry_source?: MdmRegistrySource | null;
  rea_number_province?: string | null;
  share_capital?: number | string | null;
  legal_form?: MdmLegalForm | null;
  vat_active_status?: MdmVatStatus | null;
  registry_last_verified_at?: string | null;
  /** Billing address sent on save. */
  address?: ContactAddress | null;
  /** Addresses of the contact as returned by the API (the billing one is `type: 'billing'`). */
  addresses?: (ContactAddress & { id?: string; type?: string })[];
}

/** Body of `POST`/`PUT /crm/contacts`. */
export type ContactPayload = Omit<
  ContactResource,
  | 'id'
  | 'addresses'
  | 'custom_fields_display'
  | 'ipa_office_name'
  | 'ipa_administration_name'
  | 'ipa_status'
  | 'ipa_verified_at'
>;
export type CreateContactPayload = ContactPayload;
export type UpdateContactPayload = Partial<ContactPayload>;

export interface ContactFilterParams extends QueryFilterParams {
  type?: ContactType;
  country?: string;
}

/** The billing address of a contact, whichever way the API delivered it. */
export function contactBillingAddress(c: ContactResource): ContactAddress | null {
  return c.address ?? c.addresses?.find((a) => a.type === 'billing') ?? c.addresses?.[0] ?? null;
}

export function contactDisplayName(c: ContactResource): string {
  return c.company_name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '-';
}
