import { FormControl } from '@angular/forms';
import { ContactResource } from '@core';

/** Controls of the public administration section of the customer form (they belong to the form of the drawer). */
export interface PaContactControls {
  /** Recipient code: 7 characters for a private party, the 6-character Codice Univoco Ufficio for a public administration. */
  sdi_code: FormControl<string>;
  is_public_administration: FormControl<boolean>;
  is_healthcare_entity: FormControl<boolean>;
  nso_endpoint_id: FormControl<string>;
}

/** The PA fields of the form that are not the recipient code. */
export interface ContactPaValues {
  is_public_administration: boolean;
  is_healthcare_entity: boolean;
  nso_endpoint_id: string;
}

/** The PA fields of a contact as form values. */
export function contactPaValues(contact: ContactResource): ContactPaValues {
  return {
    is_public_administration: !!contact.is_public_administration,
    is_healthcare_entity: !!contact.is_healthcare_entity,
    nso_endpoint_id: contact.nso_endpoint_id ?? '',
  };
}

export interface ContactPaPayload {
  is_public_administration: boolean;
  is_healthcare_entity: boolean;
  nso_endpoint_id: string | null;
}

/** PA fields of the customer payload: the healthcare data only count for a public administration. */
export function buildContactPaPayload(value: ContactPaValues): ContactPaPayload {
  const publicAdministration = value.is_public_administration;
  const healthcare = publicAdministration && value.is_healthcare_entity;
  return {
    is_public_administration: publicAdministration,
    is_healthcare_entity: healthcare,
    nso_endpoint_id: healthcare ? value.nso_endpoint_id.trim() || null : null,
  };
}
