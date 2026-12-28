import { act, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

/** Which accounts sit in a sales territory, moving an account to another territory, and the customer 360 summary of a dossier. */
export const TERRITORY_ACCOUNTS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.CRM_TERRITORY_ACCOUNTS',
  tabs: [
    {
      id: 'territory-accounts',
      titleKey: 'RES.P.crm_territory_accounts',
      module: 'crm',
      list: { path: '/crm/territories', columns: [...cols('code', 'name')] },
      rowActions: [
        act('GET', 'RES.A.crm_territory_accounts', '/crm/territories/{id}/accounts', { showResult: true }),
        act('POST', 'RES.A.crm_assign_account_territory', '/crm/accounts/{account_id}/territory', {
          fields: [req(rf.uuid('account_id')), req(rf.uuid('territory_id'))],
        }),
      ],
    },
    {
      id: 'customer-dossiers',
      titleKey: 'RES.P.customer_dossiers',
      module: 'sales_bounded_context',
      detailPath: '/sales-bounded-context/dossiers/{id}/summary',
      list: {
        path: '/sales-bounded-context/dossiers',
        columns: [
          ...cols('customer_code', 'company_name'),
          tagCol('hierarchy_role'),
          ...cols('country', 'credit_limit', 'currency'),
          tagCol('insolvency_status'),
        ],
      },
    },
  ],
};
