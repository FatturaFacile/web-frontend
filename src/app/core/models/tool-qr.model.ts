/** The kinds of content of the QR code generator. */
export type QrContentKind = 'url' | 'text' | 'wifi' | 'email' | 'phone' | 'sms' | 'epc';

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

/** What was entered for a QR code; only the fields of the kind are sent. */
export interface QrContentInput {
  kind: QrContentKind;
  web_address?: string;
  /** Free text, the text of an SMS or the body of an e-mail. */
  text?: string;
  ssid?: string;
  security?: WifiSecurity;
  password?: string;
  hidden?: boolean;
  recipient?: string;
  subject?: string;
  phone?: string;
  name?: string;
  iban?: string;
  bic?: string;
  amount?: number | null;
  remittance?: string;
}

export interface QrContent {
  /** The text to encode; null while there are issues. */
  payload: string | null;
  issues: string[];
}

export interface VcardInput {
  first_name: string;
  last_name: string;
  job_title: string;
  company: string;
  street: string;
  postal_code: string;
  city: string;
  country: string;
  country_name: string;
  phone: string;
  mobile: string;
  email: string;
  website: string;
}

export type VcardCardFormat = 'sheet' | 'card';

export interface VcardPdfInput {
  card: VcardInput;
  format: VcardCardFormat;
  include_qr: boolean;
  /** A `data:image/jpeg;base64,` address. */
  logo: string | null;
}

export interface Vcard {
  vcard: string | null;
  file_name: string;
  /** Whether every character can be printed on the card. */
  printable: boolean;
  issues: string[];
}

export interface PaymentSlipParty {
  name: string;
  street: string;
  house_number: string;
  postal_code: string;
  town: string;
  country: string;
}

export type PaymentSlipCurrency = 'CHF' | 'EUR';

export type PaymentSlipLanguage = 'it' | 'de' | 'fr' | 'en';

export interface PaymentSlipInput {
  creditor: PaymentSlipParty;
  iban: string;
  currency: PaymentSlipCurrency;
  amount: number | null;
  debtor: PaymentSlipParty;
  message: string;
  reference: string;
  /** The digits of a QR reference when none is entered. */
  auto_reference: string;
  language: PaymentSlipLanguage;
}

export interface PaymentSlip {
  issues: string[];
  reference_type: 'QRR' | 'SCOR' | 'NON';
  /** The reference as printed, empty without one. */
  reference: string;
  payload: string | null;
}
