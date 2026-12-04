import { F24Delegation, F24DelegationLine, F24Payload, F24Section, F24TaxCode } from '@core';

export const F24_SECTIONS: readonly F24Section[] = ['erario', 'inps', 'regioni', 'imu', 'inail'];

/** Sections whose lines name an institution (INPS office, INAIL code) and a reference number. */
export const SECTIONS_WITH_INSTITUTION: readonly F24Section[] = ['inps', 'inail'];

export interface F24LineForm {
  section: F24Section;
  taxCode: string;
  institutionCode: string;
  referenceNumber: string;
  installment: string;
  referencePeriod: string;
  referenceYear: string;
  debit: string;
  credit: string;
}

export interface F24Form {
  id: string | null;
  fiscalCode: string;
  name: string;
  firstName: string;
  birthDate: string;
  birthPlace: string;
  birthProvince: string;
  gender: string;
  paymentDate: string;
  lines: F24LineForm[];
}

export const emptyLine = (section: F24Section = 'erario'): F24LineForm => ({
  section,
  taxCode: '',
  institutionCode: '',
  referenceNumber: '',
  installment: '',
  referencePeriod: '',
  referenceYear: String(new Date().getFullYear()),
  debit: '',
  credit: '',
});

export const emptyForm = (): F24Form => ({
  id: null,
  fiscalCode: '',
  name: '',
  firstName: '',
  birthDate: '',
  birthPlace: '',
  birthProvince: '',
  gender: '',
  paymentDate: '',
  lines: [emptyLine()],
});

/** The form of an existing delegation. */
export function formFromDelegation(delegation: F24Delegation): F24Form {
  return {
    id: delegation.id,
    fiscalCode: delegation.taxpayer_fiscal_code,
    name: delegation.taxpayer_name,
    firstName: delegation.taxpayer_first_name ?? '',
    birthDate: delegation.taxpayer_birth_date ?? '',
    birthPlace: delegation.taxpayer_birth_place ?? '',
    birthProvince: delegation.taxpayer_birth_province ?? '',
    gender: delegation.taxpayer_gender ?? '',
    paymentDate: delegation.payment_date,
    lines: (delegation.lines ?? []).map((line) => ({
      section: line.section,
      taxCode: line.tax_code,
      institutionCode: line.institution_code ?? '',
      referenceNumber: line.reference_number ?? '',
      installment: line.installment ?? '',
      referencePeriod: line.reference_period ?? '',
      referenceYear: line.reference_year ?? '',
      debit: line.debit_amount === '0.00' ? '' : line.debit_amount,
      credit: line.credit_amount === '0.00' ? '' : line.credit_amount,
    })),
  };
}

const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/** The request body: empty optional fields become null and empty amounts zero. */
export function toPayload(form: F24Form): F24Payload {
  return {
    taxpayer_fiscal_code: form.fiscalCode.trim().toUpperCase(),
    taxpayer_name: form.name.trim(),
    taxpayer_first_name: orNull(form.firstName),
    taxpayer_birth_date: orNull(form.birthDate),
    taxpayer_birth_place: orNull(form.birthPlace),
    taxpayer_birth_province: orNull(form.birthProvince)?.toUpperCase() ?? null,
    taxpayer_gender: orNull(form.gender),
    payment_date: form.paymentDate,
    lines: form.lines.map(
      (line): F24DelegationLine => ({
        section: line.section,
        tax_code: line.taxCode,
        institution_code: orNull(line.institutionCode),
        reference_number: orNull(line.referenceNumber),
        installment: orNull(line.installment),
        reference_period: orNull(line.referencePeriod),
        reference_year: orNull(line.referenceYear),
        debit_amount: line.debit.trim() === '' ? '0' : line.debit.trim(),
        credit_amount: line.credit.trim() === '' ? '0' : line.credit.trim(),
      }),
    ),
  };
}

const cents = (value: string): number => Math.round((Number.parseFloat(value.replace(',', '.')) || 0) * 100);

/** Debit, credit and balance of the lines, in whole cents so decimals never drift. */
export function formTotals(form: F24Form): { debit: string; credit: string; payable: string } {
  const debit = form.lines.reduce((sum, line) => sum + cents(line.debit), 0);
  const credit = form.lines.reduce((sum, line) => sum + cents(line.credit), 0);
  const fmt = (c: number): string => (c / 100).toFixed(2);
  return { debit: fmt(debit), credit: fmt(credit), payable: fmt(debit - credit) };
}

/** The codes of a section for the code selector. */
export function codesOfSection(codes: readonly F24TaxCode[], section: F24Section): F24TaxCode[] {
  return codes.filter((code) => code.section === section);
}

/** Whether the form can be sent: taxpayer, date and at least one line with a code and an amount. */
export function isFormComplete(form: F24Form): boolean {
  return (
    form.fiscalCode.trim().length >= 11 &&
    form.name.trim() !== '' &&
    form.paymentDate !== '' &&
    form.lines.length > 0 &&
    form.lines.every((line) => line.taxCode !== '' && (cents(line.debit) > 0 || cents(line.credit) > 0))
  );
}
