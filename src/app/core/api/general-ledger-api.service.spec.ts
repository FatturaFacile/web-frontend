import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { GeneralLedgerApiService } from '@core';

interface Case {
  name: string;
  call: (s: GeneralLedgerApiService) => Observable<unknown>;
  method: string;
  path: string;
  params?: Record<string, string>;
  body?: unknown;
}

const range = { from: '2026-01-01', to: '2026-12-31' };

const CASES: Case[] = [
  { name: 'getSettings', call: (s) => s.getSettings(), method: 'GET', path: '/settings' },
  {
    name: 'updateSettings',
    call: (s) =>
      s.updateSettings({ posting_accounts: { fx_realised_gain: 'a1' }, manual_journal_approval_required: true }),
    method: 'PUT',
    path: '/settings',
    body: { posting_accounts: { fx_realised_gain: 'a1' }, manual_journal_approval_required: true },
  },
  { name: 'getAccountList', call: (s) => s.getAccountList({ per_page: 500 }), method: 'GET', path: '/accounts', params: { per_page: '500' } },
  { name: 'getJournals', call: (s) => s.getJournals({ status: 'pending_approval' }), method: 'GET', path: '/journals', params: { status: 'pending_approval' } },
  { name: 'getJournal', call: (s) => s.getJournal('j1'), method: 'GET', path: '/journals/j1' },
  { name: 'reverseJournalEntry', call: (s) => s.reverseJournalEntry('j1'), method: 'POST', path: '/journals/j1/reverse', body: {} },
  {
    name: 'createAccount',
    call: (s) => s.createAccount({ account_code: '2', name: 'Bank', account_type: 'asset', normal_balance: 'debit' }),
    method: 'POST',
    path: '/accounts',
    body: { account_code: '2', name: 'Bank', account_type: 'asset', normal_balance: 'debit' },
  },
  { name: 'getAccount', call: (s) => s.getAccount('a1'), method: 'GET', path: '/accounts/a1' },
  {
    name: 'updateAccount',
    call: (s) => s.updateAccount('a1', { account_code: '1', name: 'Cash', account_type: 'asset', normal_balance: 'debit' }),
    method: 'PUT',
    path: '/accounts/a1',
    body: { account_code: '1', name: 'Cash', account_type: 'asset', normal_balance: 'debit' },
  },
  { name: 'deleteAccount', call: (s) => s.deleteAccount('a1'), method: 'DELETE', path: '/accounts/a1' },
  { name: 'submitJournal', call: (s) => s.submitJournal('j1'), method: 'POST', path: '/journals/j1/submit', body: {} },
  { name: 'approveJournal', call: (s) => s.approveJournal('j1'), method: 'POST', path: '/journals/j1/approve', body: {} },
  {
    name: 'rejectJournal',
    call: (s) => s.rejectJournal('j1', 'wrong'),
    method: 'POST',
    path: '/journals/j1/reject',
    body: { reason: 'wrong' },
  },
  {
    name: 'getRecurringJournals',
    call: (s) => s.getRecurringJournals({ status: 'active' }),
    method: 'GET',
    path: '/recurring-journals',
    params: { status: 'active' },
  },
  { name: 'getRecurringJournal', call: (s) => s.getRecurringJournal('r1'), method: 'GET', path: '/recurring-journals/r1' },
  {
    name: 'createRecurringJournal',
    call: (s) =>
      s.createRecurringJournal({
        name: 'Rent',
        description: 'Rent',
        frequency: 'monthly',
        start_date: '2026-01-01',
        lines: [{ account_id: 'a1', debit_amount: 10, credit_amount: null }],
      }),
    method: 'POST',
    path: '/recurring-journals',
    body: {
      name: 'Rent',
      description: 'Rent',
      frequency: 'monthly',
      start_date: '2026-01-01',
      lines: [{ account_id: 'a1', debit_amount: 10, credit_amount: null }],
    },
  },
  {
    name: 'setRecurringJournalStatus',
    call: (s) => s.setRecurringJournalStatus('r1', 'paused'),
    method: 'POST',
    path: '/recurring-journals/r1/status',
    body: { status: 'paused' },
  },
  {
    name: 'runRecurringJournal',
    call: (s) => s.runRecurringJournal('r1', '2026-02-01'),
    method: 'POST',
    path: '/recurring-journals/r1/run',
    body: { as_of: '2026-02-01' },
  },
  {
    name: 'runScheduledJournals',
    call: (s) => s.runScheduledJournals(),
    method: 'POST',
    path: '/scheduled-journals/run',
    body: { as_of: null },
  },
  {
    name: 'getAccruals',
    call: (s) => s.getAccruals({ accrual_type: 'prepaid_expense', cutoff_date: '2026-12-31' }),
    method: 'GET',
    path: '/accruals',
    params: { accrual_type: 'prepaid_expense', cutoff_date: '2026-12-31' },
  },
  { name: 'getAccrual', call: (s) => s.getAccrual('c1'), method: 'GET', path: '/accruals/c1' },
  {
    name: 'createAccrual',
    call: (s) =>
      s.createAccrual({
        accrual_type: 'prepaid_expense',
        description: 'Insurance',
        total_amount: 1200,
        coverage_start: '2026-07-01',
        coverage_end: '2027-06-30',
        cutoff_date: '2026-12-31',
        income_statement_account_id: 'a1',
        balance_sheet_account_id: 'a2',
      }),
    method: 'POST',
    path: '/accruals',
    body: {
      accrual_type: 'prepaid_expense',
      description: 'Insurance',
      total_amount: 1200,
      coverage_start: '2026-07-01',
      coverage_end: '2027-06-30',
      cutoff_date: '2026-12-31',
      income_statement_account_id: 'a1',
      balance_sheet_account_id: 'a2',
    },
  },
  { name: 'getCloseChecklist', call: (s) => s.getCloseChecklist('p1'), method: 'GET', path: '/fiscal-periods/p1/close-checklist' },
  {
    name: 'addCloseTask',
    call: (s) => s.addCloseTask('p1', { title: 'Bank rec', is_blocking: true }),
    method: 'POST',
    path: '/fiscal-periods/p1/close-tasks',
    body: { title: 'Bank rec', is_blocking: true },
  },
  {
    name: 'setCloseTaskStatus',
    call: (s) => s.setCloseTaskStatus('p1', 't1', 'done', 'ok'),
    method: 'POST',
    path: '/fiscal-periods/p1/close-tasks/t1/status',
    body: { status: 'done', note: 'ok' },
  },
  { name: 'getFiscalYears', call: (s) => s.getFiscalYears(), method: 'GET', path: '/fiscal-years' },
  { name: 'getFiscalYear', call: (s) => s.getFiscalYear('y1'), method: 'GET', path: '/fiscal-years/y1' },
  {
    name: 'createFiscalYear',
    call: (s) => s.createFiscalYear({ year_code: '2027', start_date: '2027-01-01', end_date: '2027-12-31' }),
    method: 'POST',
    path: '/fiscal-years',
    body: { year_code: '2027', start_date: '2027-01-01', end_date: '2027-12-31' },
  },
  { name: 'closeFiscalYear', call: (s) => s.closeFiscalYear('y1'), method: 'POST', path: '/fiscal-years/y1/close', body: {} },
  {
    name: 'carryForwardFiscalYear',
    call: (s) => s.carryForwardFiscalYear('y1'),
    method: 'POST',
    path: '/fiscal-years/y1/carry-forward',
    body: {},
  },
  {
    name: 'getFxRevaluations',
    call: (s) => s.getFxRevaluations({ revaluation_date: '2026-12-31' }),
    method: 'GET',
    path: '/fx-revaluations',
    params: { revaluation_date: '2026-12-31' },
  },
  {
    name: 'runFxRevaluation',
    call: (s) => s.runFxRevaluation({ revaluation_date: '2026-12-31', currency: 'USD' }),
    method: 'POST',
    path: '/fx-revaluations',
    body: { revaluation_date: '2026-12-31', currency: 'USD' },
  },
  { name: 'getCostCenters', call: (s) => s.getCostCenters(), method: 'GET', path: '/cost-centers' },
  {
    name: 'createCostCenter',
    call: (s) => s.createCostCenter({ code: 'CC1', name: 'Sales' }),
    method: 'POST',
    path: '/cost-centers',
    body: { code: 'CC1', name: 'Sales' },
  },
  {
    name: 'updateCostCenter',
    call: (s) => s.updateCostCenter('c1', { code: 'CC1', name: 'Sales', is_active: false }),
    method: 'PUT',
    path: '/cost-centers/c1',
    body: { code: 'CC1', name: 'Sales', is_active: false },
  },
  { name: 'getProfitCenters', call: (s) => s.getProfitCenters(), method: 'GET', path: '/profit-centers' },
  {
    name: 'createProfitCenter',
    call: (s) => s.createProfitCenter({ code: 'PC1', name: 'North' }),
    method: 'POST',
    path: '/profit-centers',
    body: { code: 'PC1', name: 'North' },
  },
  {
    name: 'updateProfitCenter',
    call: (s) => s.updateProfitCenter('c1', { code: 'PC1', name: 'North' }),
    method: 'PUT',
    path: '/profit-centers/c1',
    body: { code: 'PC1', name: 'North' },
  },
  {
    name: 'getTrialBalanceReport',
    call: (s) => s.getTrialBalanceReport({ ...range, cost_center_id: 'c1' }),
    method: 'GET',
    path: '/reports/trial-balance',
    params: { ...range, cost_center_id: 'c1' },
  },
  {
    name: 'getAccountLedger',
    call: (s) => s.getAccountLedger({ account_id: 'a1', ...range, page: 2 }),
    method: 'GET',
    path: '/reports/account-ledger',
    params: { account_id: 'a1', ...range, page: '2' },
  },
  {
    name: 'getBalanceSheetReport',
    call: (s) => s.getBalanceSheetReport({ as_of: '2026-12-31', compare_as_of: '2025-12-31' }),
    method: 'GET',
    path: '/reports/balance-sheet',
    params: { as_of: '2026-12-31', compare_as_of: '2025-12-31' },
  },
  {
    name: 'getIncomeStatementReport',
    call: (s) => s.getIncomeStatementReport({ ...range, compare_from: '2025-01-01', compare_to: '2025-12-31' }),
    method: 'GET',
    path: '/reports/income-statement',
    params: { ...range, compare_from: '2025-01-01', compare_to: '2025-12-31' },
  },
  {
    name: 'getDimensionReport',
    call: (s) => s.getDimensionReport({ dimension: 'project', ...range }),
    method: 'GET',
    path: '/reports/dimensions',
    params: { dimension: 'project', ...range },
  },
  {
    name: 'exportAuditTrail',
    call: (s) => s.exportAuditTrail({ ...range, format: 'csv' }),
    method: 'GET',
    path: '/audit-trail/export',
    params: { ...range, format: 'csv' },
  },
  {
    name: 'exportJournalBook',
    call: (s) => s.exportJournalBook({ fiscal_year_id: 'y1' }),
    method: 'GET',
    path: '/journal-book/export',
    params: { fiscal_year_id: 'y1' },
  },
  {
    name: 'getVatRegister',
    call: (s) => s.getVatRegister('sales', range),
    method: 'GET',
    path: '/vat-registers/sales',
    params: { ...range, format: 'json' },
  },
  { name: 'getBudgets', call: (s) => s.getBudgets({ fiscal_year_id: 'y1' }), method: 'GET', path: '/budgets', params: { fiscal_year_id: 'y1' } },
  { name: 'getBudget', call: (s) => s.getBudget('b1'), method: 'GET', path: '/budgets/b1' },
  {
    name: 'createBudget',
    call: (s) => s.createBudget({ fiscal_year_id: 'y1', name: 'Budget 2027' }),
    method: 'POST',
    path: '/budgets',
    body: { fiscal_year_id: 'y1', name: 'Budget 2027' },
  },
  {
    name: 'replaceBudgetLines',
    call: (s) => s.replaceBudgetLines('b1', [{ account_id: 'a1', cost_center_id: null, period_number: 1, amount: 100 }]),
    method: 'PUT',
    path: '/budgets/b1/lines',
    body: { lines: [{ account_id: 'a1', cost_center_id: null, period_number: 1, amount: 100 }] },
  },
  { name: 'newBudgetVersion', call: (s) => s.newBudgetVersion('b1'), method: 'POST', path: '/budgets/b1/new-version', body: {} },
  { name: 'approveBudget', call: (s) => s.approveBudget('b1'), method: 'POST', path: '/budgets/b1/approve', body: {} },
  {
    name: 'getBudgetVariance',
    call: (s) => s.getBudgetVariance('b1', 'c1'),
    method: 'GET',
    path: '/budgets/b1/variance',
    params: { cost_center_id: 'c1' },
  },
  { name: 'getBudgetRollingForecast', call: (s) => s.getBudgetRollingForecast('b1'), method: 'GET', path: '/budgets/b1/rolling-forecast' },
  { name: 'getAccountListNoParams', call: (s) => s.getAccountList(), method: 'GET', path: '/accounts' },
  { name: 'getAccountTemplates', call: (s) => s.getAccountTemplates(), method: 'GET', path: '/account-templates' },
  { name: 'importAccountTemplate', call: (s) => s.importAccountTemplate('it_oic'), method: 'POST', path: '/account-templates/it_oic/import', body: {} },
  { name: 'getAccountsTree', call: (s) => s.getAccountsTree({ template_code: 'it_oic', postable: true }), method: 'GET', path: '/accounts-tree', params: { template_code: 'it_oic', postable: 'true' } },
  { name: 'getAccountsTreeNoParams', call: (s) => s.getAccountsTree(), method: 'GET', path: '/accounts-tree' },
  { name: 'getAccountDetail', call: (s) => s.getAccountDetail('a1'), method: 'GET', path: '/accounts/a1' },
  { name: 'moveAccount', call: (s) => s.moveAccount('a1', 'p1'), method: 'POST', path: '/accounts/a1/move', body: { parent_account_id: 'p1' } },
  { name: 'exportAccounts', call: (s) => s.exportAccounts('csv', { template_code: 'it_oic' }), method: 'GET', path: '/accounts/export', params: { format: 'csv', template_code: 'it_oic' } },
  { name: 'provisionAccountTemplate', call: (s) => s.provisionAccountTemplate('ch_kmu', { include_default_mappings: true, locale: 'de' }), method: 'POST', path: '/account-templates/ch_kmu/import', body: { include_default_mappings: true, locale: 'de' } },
  { name: 'provisionAccountTemplateDefault', call: (s) => s.provisionAccountTemplate('ch_kmu'), method: 'POST', path: '/account-templates/ch_kmu/import', body: {} },
  { name: 'getAccountMappings', call: (s) => s.getAccountMappings({ source_standard: 'OIC' }), method: 'GET', path: '/account-mappings', params: { source_standard: 'OIC' } },
  { name: 'getAccountMappingsNoParams', call: (s) => s.getAccountMappings(), method: 'GET', path: '/account-mappings' },
  { name: 'createAccountMapping', call: (s) => s.createAccountMapping({ source_account_id: 'a1', target_standard: 'IFRS', target_code: '1000' } as never), method: 'POST', path: '/account-mappings' },
  { name: 'updateAccountMapping', call: (s) => s.updateAccountMapping('m1', { target_code: '1010' } as never), method: 'PUT', path: '/account-mappings/m1' },
  { name: 'deleteAccountMapping', call: (s) => s.deleteAccountMapping('m1'), method: 'DELETE', path: '/account-mappings/m1' },
  { name: 'seedDefaultAccountMappingsWithStd', call: (s) => s.seedDefaultAccountMappings('OIC'), method: 'POST', path: '/account-mappings/seed-defaults', body: { source_standard: 'OIC' } },
  { name: 'seedDefaultAccountMappingsEmpty', call: (s) => s.seedDefaultAccountMappings(), method: 'POST', path: '/account-mappings/seed-defaults', body: {} },
  { name: 'getJournalsNoParams', call: (s) => s.getJournals(), method: 'GET', path: '/journals' },
  { name: 'getRecurringJournalsNoParams', call: (s) => s.getRecurringJournals(), method: 'GET', path: '/recurring-journals' },
  { name: 'runRecurringJournalNoDate', call: (s) => s.runRecurringJournal('r1'), method: 'POST', path: '/recurring-journals/r1/run', body: { as_of: null } },
  { name: 'getAccrualsNoParams', call: (s) => s.getAccruals(), method: 'GET', path: '/accruals' },
  { name: 'previewAccrual', call: (s) => s.previewAccrual({ accrual_type: 'prepaid_expense', total_amount: 100 } as never), method: 'POST', path: '/accruals/preview' },
  { name: 'getAccrualsSummary', call: (s) => s.getAccrualsSummary({ fiscal_year_id: 'y1' } as never), method: 'GET', path: '/accruals/summary', params: { fiscal_year_id: 'y1' } },
  { name: 'getAccrualsSummaryNoParams', call: (s) => s.getAccrualsSummary(), method: 'GET', path: '/accruals/summary' },
  { name: 'generateAccrualClosingEntries', call: (s) => s.generateAccrualClosingEntries(), method: 'POST', path: '/accruals/closing-entries', body: {} },
  { name: 'generateAccrualReversals', call: (s) => s.generateAccrualReversals(), method: 'POST', path: '/accruals/reversals', body: {} },
  { name: 'exportAccrualsReconciliation', call: (s) => s.exportAccrualsReconciliation({ fiscal_year_id: 'y1' } as never, 'xlsx'), method: 'GET', path: '/accruals/reconciliation-export', params: { fiscal_year_id: 'y1', format: 'xlsx' } },
  { name: 'exportAccrualsReconciliationDefault', call: (s) => s.exportAccrualsReconciliation(), method: 'GET', path: '/accruals/reconciliation-export', params: { format: 'csv' } },
  { name: 'setCloseTaskStatusNoNote', call: (s) => s.setCloseTaskStatus('p1', 't1', 'done'), method: 'POST', path: '/fiscal-periods/p1/close-tasks/t1/status', body: { status: 'done', note: null } },
  { name: 'getFiscalYearsWithParams', call: (s) => s.getFiscalYears({ page: 1 }), method: 'GET', path: '/fiscal-years', params: { page: '1' } },
  { name: 'reopenFiscalYear', call: (s) => s.reopenFiscalYear('y1', 'adjustment'), method: 'POST', path: '/fiscal-years/y1/reopen', body: { reason: 'adjustment' } },
  { name: 'approveFiscalYearAtAgm', call: (s) => s.approveFiscalYearAtAgm('y1', 'AGM-2026'), method: 'POST', path: '/fiscal-years/y1/approve-agm', body: { resolution_reference: 'AGM-2026' } },
  { name: 'approveFiscalYearAtAgmNoRef', call: (s) => s.approveFiscalYearAtAgm('y1'), method: 'POST', path: '/fiscal-years/y1/approve-agm', body: { resolution_reference: null } },
  { name: 'getFxRevaluationsNoParams', call: (s) => s.getFxRevaluations(), method: 'GET', path: '/fx-revaluations' },
  { name: 'getCostCentersWithParams', call: (s) => s.getCostCenters({ page: 1 }), method: 'GET', path: '/cost-centers', params: { page: '1' } },
  { name: 'getProfitCentersWithParams', call: (s) => s.getProfitCenters({ page: 1 }), method: 'GET', path: '/profit-centers', params: { page: '1' } },
  { name: 'getVatCodePacks', call: (s) => s.getVatCodePacks(), method: 'GET', path: '/vat-code-packs' },
  { name: 'importVatCodePack', call: (s) => s.importVatCodePack('IT' as never), method: 'POST', path: '/vat-code-packs/IT/import', body: {} },
  { name: 'exportFec', call: (s) => s.exportFec({ fiscal_year_id: 'y1' }), method: 'GET', path: '/fec/export', params: { fiscal_year_id: 'y1' } },
  { name: 'exportSiiVatBook', call: (s) => s.exportSiiVatBook('issued' as never, range), method: 'GET', path: '/sii/issued/export', params: range },
  { name: 'getUsTaxJurisdictions', call: (s) => s.getUsTaxJurisdictions({ state: 'CA' }), method: 'GET', path: '/us-tax/jurisdictions', params: { state: 'CA' } },
  { name: 'getUsTaxJurisdictionsNoParams', call: (s) => s.getUsTaxJurisdictions(), method: 'GET', path: '/us-tax/jurisdictions' },
  { name: 'createUsTaxJurisdiction', call: (s) => s.createUsTaxJurisdiction({ state: 'CA', name: 'California' } as never), method: 'POST', path: '/us-tax/jurisdictions' },
  { name: 'createUsTaxRate', call: (s) => s.createUsTaxRate('j1', { rate: 0.0725 } as never), method: 'POST', path: '/us-tax/jurisdictions/j1/rates' },
  { name: 'getUsTaxNexus', call: (s) => s.getUsTaxNexus(), method: 'GET', path: '/us-tax/nexus' },
  { name: 'createUsTaxNexus', call: (s) => s.createUsTaxNexus({ state: 'CA' } as never), method: 'POST', path: '/us-tax/nexus' },
  { name: 'calculateUsSalesTax', call: (s) => s.calculateUsSalesTax({ amount: 100 } as never), method: 'POST', path: '/us-tax/calculate' },
  { name: 'updateUsTaxJurisdiction', call: (s) => s.updateUsTaxJurisdiction('j1', { name: 'CA' } as never), method: 'PUT', path: '/us-tax/jurisdictions/j1' },
  { name: 'deleteUsTaxJurisdiction', call: (s) => s.deleteUsTaxJurisdiction('j1'), method: 'DELETE', path: '/us-tax/jurisdictions/j1' },
  { name: 'updateUsTaxRate', call: (s) => s.updateUsTaxRate('r1', { rate: 0.08 } as never), method: 'PUT', path: '/us-tax/rates/r1' },
  { name: 'deleteUsTaxRate', call: (s) => s.deleteUsTaxRate('r1'), method: 'DELETE', path: '/us-tax/rates/r1' },
  { name: 'updateUsTaxNexus', call: (s) => s.updateUsTaxNexus('n1', { active: true } as never), method: 'PUT', path: '/us-tax/nexus/n1' },
  { name: 'deleteUsTaxNexus', call: (s) => s.deleteUsTaxNexus('n1'), method: 'DELETE', path: '/us-tax/nexus/n1' },
  { name: 'preloadUsTaxRatesWithStates', call: (s) => s.preloadUsTaxRates(['CA']), method: 'POST', path: '/us-tax/preload', body: { states: ['CA'] } },
  { name: 'preloadUsTaxRatesEmpty', call: (s) => s.preloadUsTaxRates(), method: 'POST', path: '/us-tax/preload', body: {} },
  { name: 'lookupUsTaxRate', call: (s) => s.lookupUsTaxRate({ state: 'CA', zip: '94105' } as never), method: 'GET', path: '/us-tax/lookup', params: { state: 'CA', zip: '94105' } },
  { name: 'getUsTaxExemptionCertificates', call: (s) => s.getUsTaxExemptionCertificates({ state: 'CA' }), method: 'GET', path: '/us-tax/exemption-certificates', params: { state: 'CA' } },
  { name: 'getUsTaxExemptionCertificatesNoParams', call: (s) => s.getUsTaxExemptionCertificates(), method: 'GET', path: '/us-tax/exemption-certificates' },
  { name: 'createUsTaxExemptionCertificate', call: (s) => s.createUsTaxExemptionCertificate({ contact_id: 'c1' } as never), method: 'POST', path: '/us-tax/exemption-certificates' },
  { name: 'updateUsTaxExemptionCertificate', call: (s) => s.updateUsTaxExemptionCertificate('c1', { state: 'NY' } as never), method: 'PUT', path: '/us-tax/exemption-certificates/c1' },
  { name: 'deleteUsTaxExemptionCertificate', call: (s) => s.deleteUsTaxExemptionCertificate('c1'), method: 'DELETE', path: '/us-tax/exemption-certificates/c1' },
  { name: 'getUs1099Recipients', call: (s) => s.getUs1099Recipients(), method: 'GET', path: '/us-1099/recipients' },
  { name: 'createUs1099Recipient', call: (s) => s.createUs1099Recipient({ name: 'Acme' } as never), method: 'POST', path: '/us-1099/recipients' },
  { name: 'updateUs1099Recipient', call: (s) => s.updateUs1099Recipient('r1', { name: 'Acme2' } as never), method: 'PUT', path: '/us-1099/recipients/r1' },
  { name: 'deleteUs1099Recipient', call: (s) => s.deleteUs1099Recipient('r1'), method: 'DELETE', path: '/us-1099/recipients/r1' },
  { name: 'getUs1099Payments', call: (s) => s.getUs1099Payments({ year: 2026 }), method: 'GET', path: '/us-1099/payments', params: { year: '2026' } },
  { name: 'getUs1099PaymentsNoParams', call: (s) => s.getUs1099Payments(), method: 'GET', path: '/us-1099/payments' },
  { name: 'createUs1099Payment', call: (s) => s.createUs1099Payment({ amount: 1000 } as never), method: 'POST', path: '/us-1099/payments' },
  { name: 'updateUs1099Payment', call: (s) => s.updateUs1099Payment('p1', { amount: 1200 } as never), method: 'PUT', path: '/us-1099/payments/p1' },
  { name: 'deleteUs1099Payment', call: (s) => s.deleteUs1099Payment('p1'), method: 'DELETE', path: '/us-1099/payments/p1' },
  { name: 'getUs1099SupplierPayments', call: (s) => s.getUs1099SupplierPayments({ year: 2026 }), method: 'GET', path: '/us-1099/supplier-payments', params: { year: '2026' } },
  { name: 'getUs1099SupplierPaymentsNoParams', call: (s) => s.getUs1099SupplierPayments(), method: 'GET', path: '/us-1099/supplier-payments' },
  { name: 'getFrenchCa3', call: (s) => s.getFrenchCa3(range), method: 'GET', path: '/fr/ca3', params: range },
  { name: 'exportFrenchCa3', call: (s) => s.exportFrenchCa3(range), method: 'GET', path: '/fr/ca3/export', params: range },
  { name: 'getSpanishModelo303', call: (s) => s.getSpanishModelo303(range), method: 'GET', path: '/es/modelo-303', params: range },
  { name: 'exportSpanishModelo303', call: (s) => s.exportSpanishModelo303(range), method: 'GET', path: '/es/modelo-303/export', params: range },
  { name: 'getSpanishModelo390', call: (s) => s.getSpanishModelo390(2026), method: 'GET', path: '/es/modelo-390', params: { year: '2026' } },
  { name: 'getGermanUstva', call: (s) => s.getGermanUstva(range), method: 'GET', path: '/de/ustva', params: range },
  { name: 'exportGermanUstva', call: (s) => s.exportGermanUstva(range), method: 'GET', path: '/de/ustva/export', params: range },
  { name: 'exportDatev', call: (s) => s.exportDatev({ from: '2026-01-01', to: '2026-12-31' } as never), method: 'GET', path: '/de/datev/export', params: range },
  { name: 'getLetterings', call: (s) => s.getLetterings('a1'), method: 'GET', path: '/letterings', params: { account_id: 'a1' } },
  { name: 'getLetteringsNoParams', call: (s) => s.getLetterings(), method: 'GET', path: '/letterings' },
  { name: 'createLettering', call: (s) => s.createLettering({ journal_line_ids: ['l1', 'l2'] }), method: 'POST', path: '/letterings', body: { journal_line_ids: ['l1', 'l2'] } },
  { name: 'deleteLettering', call: (s) => s.deleteLettering('AA'), method: 'DELETE', path: '/letterings/AA' },
  { name: 'getUs1099Summary', call: (s) => s.getUs1099Summary(2026), method: 'GET', path: '/us-1099/summary', params: { year: '2026' } },
  { name: 'getBudgetsNoParams', call: (s) => s.getBudgets(), method: 'GET', path: '/budgets' },
  { name: 'getBudgetVarianceNoCostCenter', call: (s) => s.getBudgetVariance('b1'), method: 'GET', path: '/budgets/b1/variance' },
];

describe('GeneralLedgerApiService', () => {
  let service: GeneralLedgerApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/general-ledger`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GeneralLedgerApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GeneralLedgerApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it.each(CASES)('$name sends $method $path', (c) => {
    c.call(service).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}${c.path}`);
    expect(req.request.method).toBe(c.method);
    for (const [key, value] of Object.entries(c.params ?? {})) {
      expect(req.request.params.get(key)).toBe(value);
    }
    if (c.body !== undefined) {
      expect(req.request.body).toEqual(c.body);
    }
    req.flush(c.name.startsWith('export') ? new Blob(['x']) : { success: true, message: 'ok', data: {} });
  });

  it('fetches VAT codes lookup from tax endpoint', () => {
    service.getVatCodesLookup().subscribe();
    const req = httpMock.expectOne('/api/v1/tax/vat-codes');
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'ok', data: [] });
  });
});
