import type { DocumentParty, ToolDocumentLanguage } from '@core/models/tool-documents.model';

/** The languages a document can be written in, independent of the language of the interface. */
export const DOCUMENT_LANGUAGES: readonly { language: ToolDocumentLanguage; key: string }[] = [
  { language: 'it', key: 'TOOLS.DOCUMENT.LANGUAGE_IT' },
  { language: 'de', key: 'TOOLS.DOCUMENT.LANGUAGE_DE' },
  { language: 'fr', key: 'TOOLS.DOCUMENT.LANGUAGE_FR' },
  { language: 'en', key: 'TOOLS.DOCUMENT.LANGUAGE_EN' },
];

/** The chosen document language, or the one of the interface while none is chosen. */
export function documentLanguage(chosen: string, locale: string): ToolDocumentLanguage {
  const wanted = chosen || locale.slice(0, 2);
  return DOCUMENT_LANGUAGES.find((option) => option.language === wanted)?.language ?? 'en';
}

export function emptyDocumentParty(): DocumentParty {
  return { name: '', street: '', house_number: '', postal_code: '', town: '', country: 'CH' };
}
