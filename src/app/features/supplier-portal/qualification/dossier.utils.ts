import { DossierRequirement } from '@domain/supplier-portal/qualification.models';
import { hasTranslation, SpParams, SpTranslator, translateWith } from '../shared/sp-i18n';
import { expiryColor } from '../supplier-portal.utils';

export interface ExpiryTag {
  color: string;
  /** Dictionary key of the text (`SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS`...). */
  key: string;
  params: SpParams;
}

/** The countdown tag of a document: days left (green, orange within a month), the expiry day, or days since it expired. */
export function expiryTag(daysToExpiry: number | null | undefined): ExpiryTag | null {
  if (daysToExpiry === null || daysToExpiry === undefined) {
    return null;
  }
  if (daysToExpiry < 0) {
    return { color: expiryColor(daysToExpiry), key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRED_DAYS_AGO', params: { days: Math.abs(daysToExpiry) } };
  }
  if (daysToExpiry === 0) {
    return { color: 'orange', key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_TODAY', params: {} };
  }
  return { color: expiryColor(daysToExpiry), key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS', params: { days: daysToExpiry } };
}

/** Name of a required document in the language of the user: the dictionary text of its key, else the name of the requirement. */
export function requirementLabel(i18n: SpTranslator, requirement: DossierRequirement): string {
  const key = requirement.nameKey ?? `SUPPLIER_QUALIFICATION.DOC.${requirement.code}.NAME`;
  return hasTranslation(i18n, key) ? translateWith(i18n, key) : requirement.name;
}

/** True for the file types the review drawer can show inline. */
export function previewKind(mimeType: string | null | undefined): 'pdf' | 'image' | null {
  if (!mimeType) {
    return null;
  }
  if (mimeType === 'application/pdf') {
    return 'pdf';
  }
  return mimeType.startsWith('image/') ? 'image' : null;
}
