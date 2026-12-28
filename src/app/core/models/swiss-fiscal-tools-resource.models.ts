/** DTOs of the `SWISS_FISCAL_TOOLS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SwissVatRate {
  code: string;
  percent: string;
}

export interface ReadCamt054Request {
  xml: string;
}

export interface Camt054Entry {
  reference: string | null;
  reference_valid: boolean;
  amount: string;
  currency: string;
  credit: boolean;
  booking_date: string | null;
  value_date: string | null;
  debtor: string | null;
}
