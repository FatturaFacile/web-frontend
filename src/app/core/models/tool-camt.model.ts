export type CamtMovementStatus = 'booked' | 'pending' | 'info';

export interface CamtBalance {
  amount: number;
  currency: string;
  date: string | null;
}

export interface CamtStatement {
  index: number;
  file_name: string;
  kind: string;
  id: string | null;
  account: string;
  currency: string;
  owner: string | null;
  bank: string | null;
  from: string | null;
  to: string | null;
  opening: CamtBalance | null;
  closing: CamtBalance | null;
}

export interface CamtMovement {
  row: number;
  statement: number;
  booking_date: string | null;
  value_date: string | null;
  /** Signed: positive is money in. */
  amount: number;
  currency: string;
  status: CamtMovementStatus;
  reversal: boolean;
  counterparty: string | null;
  counterparty_iban: string | null;
  description: string | null;
  reference: string | null;
  bank_reference: string | null;
  batch: number;
  original_amount: number | null;
  original_currency: string | null;
}

export interface CamtView {
  statements: CamtStatement[];
  movements: CamtMovement[];
  skipped_files: number;
}
