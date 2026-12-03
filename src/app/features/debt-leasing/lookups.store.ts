import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AccountingApiService,
  contactDisplayName,
  CrmApiService,
  DebtLeasingApiService,
  DlDictionary,
  TreasuryApiService,
} from '@core';
import { failureOf } from './debt-leasing.util';

export interface DlOption {
  id: string;
  label: string;
  currency?: string | null;
}

export interface LookupsState {
  dictionary: DlDictionary | null;
  contacts: DlOption[];
  bankAccounts: DlOption[];
  accounts: DlOption[];
  loaded: boolean;
  error: string | null;
}

/** Pickers of the screens: the dictionary of the module, banks / lessors / beneficiaries, bank accounts and ledger accounts. */
export const DebtLeasingLookupsStore = signalStore(
  withState<LookupsState>({
    dictionary: null,
    contacts: [],
    bankAccounts: [],
    accounts: [],
    loaded: false,
    error: null,
  }),
  withMethods(
    (
      store,
      api = inject(DebtLeasingApiService),
      crm = inject(CrmApiService),
      treasury = inject(TreasuryApiService),
      accounting = inject(AccountingApiService),
    ) => ({
      /** Loads the pickers once; a picker that fails stays empty and the screens keep working. */
      loadAll: async (): Promise<void> => {
        if (store.loaded()) {
          return;
        }
        patchState(store, { loaded: true });
        const [dictionary, contacts, banks, accounts] = await Promise.allSettled([
          firstValueFrom(api.getDictionary()),
          firstValueFrom(crm.getContacts({ per_page: 200 })),
          firstValueFrom(treasury.getBankAccounts()),
          firstValueFrom(accounting.getAccounts({ per_page: 500 })),
        ]);
        patchState(store, {
          dictionary: dictionary.status === 'fulfilled' ? dictionary.value.data : null,
          contacts:
            contacts.status === 'fulfilled'
              ? contacts.value.data.map((contact) => ({
                  id: contact.id,
                  label: contactDisplayName(contact),
                }))
              : [],
          bankAccounts:
            banks.status === 'fulfilled'
              ? banks.value.data.map((bank) => ({
                  id: bank.id,
                  label: `${bank.bank_name} · ${bank.iban}`,
                  currency: bank.currency,
                }))
              : [],
          accounts:
            accounts.status === 'fulfilled'
              ? accounts.value.data.map((account) => ({
                  id: account.id,
                  label: `${account.account_code} ${account.name}`,
                }))
              : [],
          error: dictionary.status === 'rejected' ? failureOf(dictionary.reason).errorKey : null,
        });
      },
    }),
  ),
);
