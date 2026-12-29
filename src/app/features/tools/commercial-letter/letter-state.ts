import type {
  DocumentParty,
  LetterCatalog,
  LetterInput,
  LetterWindow,
  ToolDocumentLanguage,
} from '@core/models/tool-documents.model';
import { emptyDocumentParty } from '../documents/document-fields';
import { restoreState } from '../drafts/restore-state';

/** The form of a letter, stored as it is in a draft. */
export interface LetterState {
  sender: DocumentParty;
  senderEmail: string;
  senderPhone: string;
  logo: string;
  recipient: DocumentParty;
  window: LetterWindow;
  place: string;
  date: string;
  subject: string;
  salutation: string;
  body: string;
  closing: string;
  signature: string;
  /** Empty follows the language of the interface. */
  language: ToolDocumentLanguage | '';
}

export function initialLetterState(date: string): LetterState {
  return {
    sender: emptyDocumentParty(),
    senderEmail: '',
    senderPhone: '',
    logo: '',
    recipient: emptyDocumentParty(),
    window: 'right',
    place: '',
    date,
    subject: '',
    salutation: '',
    body: '',
    closing: '',
    signature: '',
    language: '',
  };
}

export function restoreLetterState(
  defaults: LetterState,
  payload: Record<string, unknown>,
): LetterState {
  const state = restoreState(defaults, payload);
  return {
    ...state,
    sender: restoreState(emptyDocumentParty(), { ...state.sender }),
    recipient: restoreState(emptyDocumentParty(), { ...state.recipient }),
    window: state.window === 'left' ? 'left' : 'right',
    logo: state.logo.startsWith('data:image/jpeg;base64,') ? state.logo : '',
  };
}

/** What is sent to the API, or null while there is neither a recipient nor a text. */
export function letterInput(
  state: LetterState,
  language: ToolDocumentLanguage,
): LetterInput | null {
  if (!`${state.recipient.name}${state.subject}${state.body}`.trim()) {
    return null;
  }
  return {
    sender: state.sender,
    sender_email: state.senderEmail,
    sender_phone: state.senderPhone,
    logo: state.logo,
    recipient: state.recipient,
    window: state.window,
    place: state.place,
    date: state.date || null,
    subject: state.subject,
    salutation: state.salutation,
    body: state.body,
    closing: state.closing,
    signature: state.signature,
    language,
  };
}

/** True when the subject or text is the user's own: neither empty nor a template as it came. */
export function hasOwnText(state: LetterState, catalog: LetterCatalog | null): boolean {
  if (!`${state.subject}${state.body}`.trim()) {
    return false;
  }
  return !catalog?.templates.some(
    (template) => template.subject === state.subject && template.body === state.body,
  );
}

/**
 * The texts of the letter in another language: only what still is a default or a template as it came is replaced,
 * what the user wrote stays.
 */
export function translatedLetter(
  state: LetterState,
  from: LetterCatalog,
  to: LetterCatalog,
): Partial<LetterState> {
  const old = from.templates.find(
    (template) => template.subject === state.subject && template.body === state.body,
  );
  const next = to.templates.find((template) => template.id === old?.id);
  const change: Partial<LetterState> = {};
  if (old !== undefined && next !== undefined) {
    change.subject = next.subject;
    change.body = next.body;
  }
  if (old !== undefined && next !== undefined && state.salutation === old.salutation) {
    change.salutation = next.salutation;
  } else if (state.salutation === from.salutation) {
    change.salutation = to.salutation;
  }
  if (state.closing === from.closing) {
    change.closing = to.closing;
  } else if (old !== undefined && next !== undefined && state.closing === old.closing) {
    change.closing = next.closing;
  }
  return change;
}
