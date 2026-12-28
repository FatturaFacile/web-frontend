import { col, cols, ResourcePanelConfig } from '@shared';
import { RECEIVABLES_MODULE } from './receivables.util';

/** Bookings of the bad debt provision to the general ledger. */
export const PROVISION_POSTINGS_PANEL: ResourcePanelConfig = {
  id: 'provision-postings',
  titleKey: 'RES.P.provision_postings',
  module: RECEIVABLES_MODULE,
  list: {
    path: '/invoicing/receivables/provision/postings',
    columns: [
      col('as_of', 'date'),
      ...cols(
        'currency',
        'total_provision',
        'previous_provision',
        'adjustment_amount',
        'journal_entry_id',
      ),
      col('created_at', 'datetime'),
    ],
  },
};
