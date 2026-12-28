/**
 * Module access map, mirrored from `config/permissions.php` of the API (web-api).
 * Keep it in sync with that file: the API is the authority, this map only decides what the UI shows.
 */

export type AccessMode = 'read' | 'write';

/** Role wildcard: every member of the tenant. */
const ANY_MEMBER = ['*'] as const;
const FINANCE = ['owner', 'admin', 'accountant'] as const;
const FINANCE_READERS = [...FINANCE, 'accountant_readonly', 'external_fiduciary'] as const;
const MANAGERS = ['owner', 'admin'] as const;
const CONTRACT_MANAGERS = [
  'owner',
  'admin',
  'accountant',
  'sales_manager',
  'procurement_manager',
  'service_manager',
] as const;

interface ModuleAccess {
  readonly read: readonly string[];
  readonly write: readonly string[];
  /** Further permission names that open the read or write access of the module. */
  readonly grants?: { readonly read: readonly string[]; readonly write: readonly string[] };
}

export const MODULE_ACCESS: Readonly<Record<string, ModuleAccess>> = {
  crm: { read: ANY_MEMBER, write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager'] },
  invoicing: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager'],
  },
  subscriptions: { read: ANY_MEMBER, write: ['owner', 'admin', 'accountant', 'sales'] },
  projects: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'project_manager', 'technician', 'member'],
  },
  assets: { read: ANY_MEMBER, write: FINANCE },
  service: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'service_manager', 'technician', 'member'],
  },
  automotive: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'service_manager', 'technician', 'member'],
  },
  construction: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'project_manager', 'technician', 'member'],
  },
  professionals: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'project_manager', 'member'],
  },
  manufacturing: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'member'],
  },
  treasury: { read: FINANCE_READERS, write: FINANCE },
  workflow_design: { read: ANY_MEMBER, write: MANAGERS },
  // Backups hold every record of the company, and a restore replaces them.
  system: { read: MANAGERS, write: MANAGERS },
  // Immutable audit trail: owners and administrators, or an auditor granted audit.* on the membership.
  audit_trail: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: ['audit.view', 'audit.verify', 'audit.export', 'audit.worm.manage', 'audit.*'],
      write: ['audit.verify', 'audit.worm.manage', 'audit.*'],
    },
  },
  ledger: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: { read: ['gl.*', 'gl.journals.post'], write: ['gl.*'] },
  },
  procurement: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'purchasing',
      'procurement_manager',
      'department_manager',
      'division_director',
      'cfo',
      'ceo',
      'member',
    ],
  },
  inventory: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'warehouse', 'purchasing', 'technician', 'member'],
    grants: {
      read: [],
      write: [
        'inventory.valuation.manage',
        'inventory.valuation.*',
        'inventory.book.export',
        'inventory.book.*',
        'inventory.*',
      ],
    },
  },
  customs: {
    read: ['owner', 'admin', 'accountant', 'customs', 'warehouse', 'sales'],
    write: ['owner', 'admin', 'accountant', 'customs'],
  },
  documents: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'purchasing',
      'procurement_manager',
      'service_manager',
      'hr',
      'member',
    ],
  },
  contracts: { read: CONTRACT_MANAGERS, write: CONTRACT_MANAGERS },
  assistant: { read: ANY_MEMBER, write: ANY_MEMBER },
  edocument_networks: { read: FINANCE, write: FINANCE },
  workspace: { read: ANY_MEMBER, write: ANY_MEMBER },
  hr: { read: ['owner', 'admin', 'hr', 'payroll'], write: ['owner', 'admin', 'hr', 'payroll'] },
  leave_management: {
    read: ANY_MEMBER,
    write: ANY_MEMBER,
    grants: {
      read: [
        'leave_management.read',
        'leave_management.write',
        'leave_management.approve',
        'leave_management.*',
      ],
      write: ['leave_management.write', 'leave_management.approve', 'leave_management.*'],
    },
  },
  // Marketing Automation (Mod 155): sales runs the outreach, every member reads the dashboards.
  marketing_automation: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'sales', 'sales_manager'],
  },
  // Electronic signatures (FES / FEA / FEQ): every member follows and starts the signature of a document they can see;
  // the provider credentials and the compliance rules are the `configure` ability of owners and administrators.
  electronic_signature: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'purchasing',
      'procurement_manager',
      'hr',
      'member',
    ],
    grants: {
      read: ['electronic_signature.read', 'electronic_signature.write', 'electronic_signature.*'],
      write: ['electronic_signature.write', 'electronic_signature.*'],
    },
  },
  electronic_signature_configure: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: ['electronic_signature.configure', 'electronic_signature.*'],
      write: ['electronic_signature.configure', 'electronic_signature.*'],
    },
  },
  // Intercompany mirror postings, reciprocal reconciliation and consolidated statements (Mod 021): finance roles.
  intercompany: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['intercompany.read', 'intercompany.write', 'intercompany.*', 'gl.*'],
      write: ['intercompany.write', 'intercompany.*', 'gl.*'],
    },
  },
  payroll: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: ['payroll.read', 'payroll.write', 'payroll.*'],
      write: ['payroll.write', 'payroll.*'],
    },
  },
  // Italian payroll closing (Mod 077): the pay data of every employee, so the same rule as payroll. The self-service
  // keys let any member list and open their own payslips.
  italian_payroll: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: ['payroll.read', 'payroll.write', 'payroll.*'],
      write: ['payroll.write', 'payroll.*'],
    },
  },
  italian_payroll_self: { read: ANY_MEMBER, write: ANY_MEMBER },
  workflow: { read: ANY_MEMBER, write: ANY_MEMBER },
  academy: { read: ANY_MEMBER, write: ANY_MEMBER },
  fiscal_retail: { read: FINANCE_READERS, write: ['owner', 'admin', 'accountant', 'sales'] },
  // Fiscal printers, Italian RT / Swiss EFT receipts and daily Z closures (Mod 086): the same roles as the fiscal till.
  fiscal_printers: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'sales',
      'sales_manager',
    ],
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager'],
    grants: {
      read: ['fiscal_printers.read', 'fiscal_printers.write', 'fiscal_printers.*'],
      write: ['fiscal_printers.write', 'fiscal_printers.*'],
    },
  },
  // Health data with fiscal codes: the read-only accountant role stays out.
  health_expenses: { read: FINANCE, write: FINANCE },
  exports: { read: FINANCE_READERS, write: FINANCE },
  reporting: { read: FINANCE_READERS, write: FINANCE },
  analytics: { read: FINANCE_READERS, write: FINANCE },
  communication: { read: FINANCE_READERS, write: ['owner', 'admin', 'accountant', 'sales'] },
  document_trust: { read: FINANCE_READERS, write: FINANCE },
  digital_preservation: { read: FINANCE_READERS, write: FINANCE },
  integrations: { read: MANAGERS, write: MANAGERS },
  payment_links: { read: FINANCE_READERS, write: ['owner', 'admin', 'accountant', 'sales'] },
  associations: {
    read: ['owner', 'admin', 'secretary', 'accountant'],
    write: ['owner', 'admin', 'secretary', 'accountant'],
  },
  workshop: {
    read: [...FINANCE_READERS, 'sales', 'technician', 'service_manager'],
    write: [...FINANCE, 'sales', 'technician', 'service_manager'],
  },
  construction_trades: {
    read: [...FINANCE_READERS, 'sales', 'project_manager', 'technician'],
    write: [...FINANCE, 'sales', 'project_manager', 'technician'],
  },
  childcare: {
    read: ['owner', 'admin', 'childcare_manager', 'educator', 'accountant'],
    write: ['owner', 'admin', 'childcare_manager', 'educator', 'accountant'],
  },
  practice: { read: FINANCE_READERS, write: FINANCE },
  hospitality: {
    read: [...FINANCE_READERS, 'sales', 'member'],
    write: ['owner', 'admin', 'sales', 'member'],
  },
  visitors: { read: ANY_MEMBER, write: ANY_MEMBER },
  supplier_portal: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'purchasing',
      'procurement_manager',
      'quality',
    ],
    write: ['owner', 'admin', 'accountant', 'purchasing', 'procurement_manager', 'quality'],
  },
  travel: { read: ANY_MEMBER, write: ANY_MEMBER },
  // Expense and travel management (Mod 075): every member files their own reports, the API decides who approves.
  // The corporate card reconciliation is the finance ability.
  expense_management: { read: ANY_MEMBER, write: ANY_MEMBER },
  // Tender management (Mod 169): bids, vault documents and offers are commercial and finance work.
  tender_management: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
  },
  expense_management_finance: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['expense_management.settle', 'expense_management.*'],
      write: ['expense_management.settle', 'expense_management.*'],
    },
  },
  // GDO trade terms (Mod 231): finance and sales roles read the contracts, rebates and margins; owners, administrators,
  // accountants and sales managers keep them. Running and reversing the accrual and settling is the `settle` ability, the
  // API reserves it to finance (a member can be granted gdo_trade_terms.settle).
  gdo_trade_terms: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales_manager'],
    grants: {
      read: [
        'gdo_trade_terms.read',
        'gdo_trade_terms.write',
        'gdo_trade_terms.settle',
        'gdo_trade_terms.*',
      ],
      write: ['gdo_trade_terms.write', 'gdo_trade_terms.settle', 'gdo_trade_terms.*'],
    },
  },
  // Statutory financial statements (Mod 167): finance roles prepare, validate and file the dossier; auditors read it.
  statutory_financials: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
    grants: {
      read: [
        'statutory_financials.read',
        'statutory_financials.write',
        'statutory_financials.file',
        'statutory_financials.*',
      ],
      write: ['statutory_financials.write', 'statutory_financials.file', 'statutory_financials.*'],
    },
  },
  gdo_trade_terms_finance: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['gdo_trade_terms.settle', 'gdo_trade_terms.*'],
      write: ['gdo_trade_terms.settle', 'gdo_trade_terms.*'],
    },
  },
  // Industrial laundries and linen / workwear rental (Mod 177): finance, sales and warehouse roles read; finance, sales
  // managers and the warehouse and production staff of the laundry write. Consolidating the monthly bill is the `bill`
  // ability, the API reserves it to finance (a member can be granted industrial_laundry.bill).
  industrial_laundry: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager', 'warehouse', 'production'],
    write: [...FINANCE, 'sales_manager', 'warehouse', 'production'],
    grants: {
      read: [
        'industrial_laundry.read',
        'industrial_laundry.write',
        'industrial_laundry.bill',
        'industrial_laundry.*',
      ],
      write: ['industrial_laundry.write', 'industrial_laundry.bill', 'industrial_laundry.*'],
    },
  },
  industrial_laundry_finance: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['industrial_laundry.bill', 'industrial_laundry.*'],
      write: ['industrial_laundry.bill', 'industrial_laundry.*'],
    },
  },
  // Passenger transport (Mod 176): finance, dispatchers and operations managers read and write bookings, dispatch, fleet, driver
  // compliance, the tachograph archive, service sheets and contracts; sales roles read. Invoicing (single and month-end) is the
  // `bill` ability, the API reserves it to finance (a member can be granted passenger_transport.bill).
  passenger_transport: {
    read: [...FINANCE_READERS, 'dispatcher', 'operations_manager', 'sales', 'sales_manager'],
    write: [...FINANCE, 'dispatcher', 'operations_manager'],
    grants: {
      read: [
        'passenger_transport.read',
        'passenger_transport.write',
        'passenger_transport.bill',
        'passenger_transport.*',
      ],
      write: ['passenger_transport.write', 'passenger_transport.bill', 'passenger_transport.*'],
    },
  },
  // Customer satisfaction (Mod 245): finance, sales, service and quality roles read the surveys and the ISO 9001 analytics; owners,
  // administrators, accountants, sales, operations and support managers write (templates, recovery cases, reports).
  customer_satisfaction: {
    read: [
      ...FINANCE_READERS,
      'sales',
      'sales_manager',
      'operations_manager',
      'support_manager',
      'dispatcher',
      'technician',
    ],
    write: [...FINANCE, 'sales_manager', 'operations_manager', 'support_manager'],
    grants: {
      read: [
        'customer_satisfaction.read',
        'customer_satisfaction.write',
        'customer_satisfaction.*',
      ],
      write: ['customer_satisfaction.write', 'customer_satisfaction.*'],
    },
  },
  // Subcontracting (Mod 065): finance reads and exports the Art. 53 register; production, procurement and operations plan, dispatch
  // and receive. The fine-grained subcontracting.* permissions refine the actions (see SubcontractingPolicy in the API).
  subcontracting: {
    read: [
      ...FINANCE_READERS,
      'production',
      'procurement_manager',
      'operations_manager',
      'sales_manager',
      'technician',
    ],
    write: [...FINANCE, 'production', 'procurement_manager', 'operations_manager'],
    grants: {
      read: [
        'subcontracting.view',
        'subcontracting.read',
        'subcontracting.write',
        'subcontracting.create',
        'subcontracting.dispatch',
        'subcontracting.receive',
        'subcontracting.ledger.export',
        'subcontracting.*',
      ],
      write: [
        'subcontracting.write',
        'subcontracting.create',
        'subcontracting.dispatch',
        'subcontracting.receive',
        'subcontracting.*',
      ],
    },
  },
  // Down-payment chains (Mod 203): sales plans and emits, finance resolves the deposits, settles and credits the advances.
  // DownPaymentPolicy in the API adds the fine-grained down_payments.* permissions.
  down_payments: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales_manager'],
    grants: {
      read: [
        'down_payments.view',
        'down_payments.read',
        'down_payments.write',
        'down_payments.create',
        'down_payments.emit',
        'down_payments.deposit.resolve',
        'down_payments.settle',
        'down_payments.credit_note',
        'down_payments.*',
      ],
      write: [
        'down_payments.write',
        'down_payments.create',
        'down_payments.emit',
        'down_payments.deposit.resolve',
        'down_payments.settle',
        'down_payments.credit_note',
        'down_payments.*',
      ],
    },
  },
  // Swiss eBill (Mod 025): finance reads and writes (settings, sending, recall); sales roles follow the delivery state of their invoices.
  swiss_ebill: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales_manager'],
    grants: {
      read: ['swiss_ebill.read', 'swiss_ebill.write', 'swiss_ebill.*'],
      write: ['swiss_ebill.write', 'swiss_ebill.*'],
    },
  },
  // Collection remittances (Mod 146): finance works the remittances, mandates, credit lines and unpaids; the read-only roles consult them.
  collection_remittances: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: [
        'collection_remittances.read',
        'collection_remittances.write',
        'collection_remittances.*',
        'treasury.*',
      ],
      write: ['collection_remittances.write', 'collection_remittances.*', 'treasury.*'],
    },
  },
  // Bills of exchange and checks portfolio (Mod 229): finance works the vault, the bank lists and the protests; the read-only roles consult them.
  bills_portfolio: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: ['bills_portfolio.read', 'bills_portfolio.write', 'bills_portfolio.*', 'treasury.*'],
      write: ['bills_portfolio.write', 'bills_portfolio.*', 'treasury.*'],
    },
  },
  // Industrial IoT connector, OEE and Andon board (Mod 163): the shop floor roles work it, every member consults it.
  industrial_iot: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'member'],
  },
  // Responsibility center accounting (Mod 226): finance works the centers and internal transfers; the read-only roles consult them.
  responsibility_centers: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: ['responsibility_centers.view', 'responsibility_centers.manage', 'responsibility_centers.*'],
      write: ['responsibility_centers.manage', 'responsibility_centers.*'],
    },
  },
  // Transfer pricing (Mod 226): agreements, cost plus runs, benchmarks, corridor monitor and the country file dossier; approving a run and exporting the
  // dossier are further permissions (tp_runs.approve, tp_country_file.export).
  transfer_pricing: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: [
        'transfer_pricing.read',
        'intercompany_agreements.manage',
        'tp_runs.execute',
        'tp_runs.approve',
        'tp_benchmarks.manage',
        'tp_country_file.export',
        'transfer_pricing.*',
      ],
      write: [
        'intercompany_agreements.manage',
        'tp_runs.execute',
        'tp_runs.approve',
        'tp_benchmarks.manage',
        'transfer_pricing.*',
      ],
    },
  },
  // Corporate insurance and claims (Mod 225): finance keeps the policies, adjustments and claim dossiers; the read-only roles consult them.
  corporate_insurance: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: ['corporate_insurance.read', 'corporate_insurance.write', 'corporate_insurance.*'],
      write: ['corporate_insurance.write', 'corporate_insurance.*'],
    },
  },
  // OpenAPI.com Invoice: finance configures and transmits (SDI, EU, receipts); sales roles follow the delivery state of their invoices.
  openapi_invoice: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales_manager'],
    grants: {
      read: ['openapi_invoice.read', 'openapi_invoice.write', 'openapi_invoice.*'],
      write: ['openapi_invoice.write', 'openapi_invoice.*'],
    },
  },
  // Olive oil mills and grain mills (Mod 297): finance, warehouse and operations managers write; purchasing and sales read.
  olive_mill: {
    read: [...FINANCE_READERS, 'warehouse', 'operations_manager', 'purchasing', 'sales'],
    write: [...FINANCE, 'warehouse', 'operations_manager'],
    grants: {
      read: ['olive_mill.read', 'olive_mill.write', 'olive_mill.*'],
      write: ['olive_mill.write', 'olive_mill.*'],
    },
  },
  // Ski schools, alpine guides and outdoor centres (Mod 286): finance and operations managers write; sales and HR read.
  ski_school: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'hr'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['ski_school.read', 'ski_school.write', 'ski_school.*'],
      write: ['ski_school.write', 'ski_school.*'],
    },
  },
  // Eyewear manufacturing, subcontracting, sample bags and UDI (Mod 378): finance, warehouse, operations and sales write; purchasing reads.
  eyewear: {
    read: [...FINANCE_READERS, 'warehouse', 'operations_manager', 'purchasing', 'sales'],
    write: [...FINANCE, 'warehouse', 'operations_manager', 'sales'],
    grants: {
      read: ['eyewear.read', 'eyewear.write', 'eyewear.*'],
      write: ['eyewear.write', 'eyewear.*'],
    },
  },
  // Smartphone, PC and electronics repair shops (Mod 396): counter staff and technicians write, finance reads and bills.
  erepair: {
    read: [...FINANCE_READERS, 'operations_manager', 'service_manager', 'sales', 'technician', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'sales', 'technician'],
    grants: {
      read: ['erepair.read', 'erepair.write', 'erepair.*'],
      write: ['erepair.write', 'erepair.*'],
    },
  },
  // Workshop and tire shop (Mod 124): every member reads; finance, operations, service, warehouse and sales roles write.
  workshop_tire_shop: {
    read: ANY_MEMBER,
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician', 'warehouse', 'warehouse_manager', 'sales', 'sales_manager'],
    grants: {
      read: ['workshop_tire_shop.read', 'workshop_tire_shop.write', 'workshop_tire_shop.*'],
      write: ['workshop_tire_shop.write', 'workshop_tire_shop.*'],
    },
  },
  // 1D / 2D cutting stock and nesting optimizer (Mod 359): finance and operations managers plan; production roles execute the cuts.
  cutting: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'service_manager', 'technician', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician', 'member'],
    grants: {
      read: ['cutting.read', 'cutting.write', 'cutting.*'],
      write: ['cutting.write', 'cutting.*'],
    },
  },
  // Consignment stock, goods on approval and call-off stock (Mod 186): finance and operations managers write; sales and members read.
  consignment_stock: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'member'],
    write: [...FINANCE, 'operations_manager', 'sales'],
    grants: {
      read: ['consignment_stock.read', 'consignment_stock.write', 'consignment_stock.*'],
      write: ['consignment_stock.write', 'consignment_stock.*'],
    },
  },
  // Returnable transport items (Mod 234): finance, operations, warehouse and sales write; members read.
  rti: {
    read: [...FINANCE_READERS, 'operations_manager', 'warehouse_manager', 'sales', 'member'],
    write: [...FINANCE, 'operations_manager', 'warehouse_manager', 'sales'],
    grants: {
      read: ['rti.read', 'rti.write', 'rti.*'],
      write: ['rti.write', 'rti.*'],
    },
  },
  // Dock scheduling and yard management (Mod 237): operations managers plan and run the gate; sales and members read.
  dock_scheduling: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'manager',
      'operator',
      'production',
      'warehouse',
      'technician',
      'procurement_manager',
      'purchasing',
      'member',
    ],
    grants: {
      read: [
        'dock_scheduling.read',
        'dock_scheduling.write',
        'dock_scheduling.manage',
        'dock_scheduling.*',
      ],
      write: ['dock_scheduling.write', 'dock_scheduling.manage', 'dock_scheduling.*'],
    },
  },
  // CMMS (issue 202): operations managers and technicians write; finance and members read.
  cmms: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'operations_manager', 'service_manager', 'technician'],
    grants: { read: ['cmms.read', 'cmms.write', 'cmms.*'], write: ['cmms.write', 'cmms.*'] },
  },
  // Industrial EAM / CMMS (Mod 149): operations managers and technicians write; finance and members read.
  industrial_eam: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'operations_manager', 'service_manager', 'technician', 'production'],
    grants: {
      read: ['industrial_eam.read', 'industrial_eam.write', 'industrial_eam.*'],
      write: ['industrial_eam.write', 'industrial_eam.*'],
    },
  },
  // Multi-branch (Mod 185): every member reads (the header branch selector needs the list); owners, admins and accountants write.
  multi_branch: {
    read: [...ANY_MEMBER],
    write: [...FINANCE],
    grants: {
      read: ['multi_branch.read', 'multi_branch.write', 'multi_branch.*'],
      write: ['multi_branch.write', 'multi_branch.*'],
    },
  },
  // Job cost allocation and three level full costing (Mod 204): finance writes; project and operations managers and members read.
  job_cost_allocation: {
    read: [...FINANCE_READERS, 'project_manager', 'operations_manager', 'member'],
    write: [...FINANCE],
    grants: {
      read: ['job_cost_allocation.read', 'job_cost_allocation.write', 'job_cost_allocation.*'],
      write: ['job_cost_allocation.write', 'job_cost_allocation.*'],
    },
  },
  // Tax payment compliance (Mod 165): F24, offsets, ravvedimento operoso and Swiss tax installments. Finance writes; operations managers and members read.
  tax_payments: {
    read: [...FINANCE_READERS, 'operations_manager', 'member'],
    write: [...FINANCE],
    grants: {
      read: ['tax_payments.read', 'tax_payments.write', 'tax_payments.*'],
      write: ['tax_payments.write', 'tax_payments.*'],
    },
  },
  // Dangerous goods ADR / SDR / RID, UFI / OPChim and tracked SDS dispatch (Mod 236): finance and operations managers write; sales and members read.
  dangerous_goods: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'member'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['dangerous_goods.read', 'dangerous_goods.write', 'dangerous_goods.*'],
      write: ['dangerous_goods.write', 'dangerous_goods.*'],
    },
  },
  // Packaging, returnable containers and CONAI / SWICO / SENS / INOBAT / VetroSwiss contributions (Mod 151): finance and operations managers write; sales and members read.
  packaging_compliance: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'member'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['packaging_compliance.read', 'packaging_compliance.write', 'packaging_compliance.*'],
      write: ['packaging_compliance.write', 'packaging_compliance.*'],
    },
  },
  // Equine veterinary clinics, riding schools and stables (Mod 377): finance and operations managers write; sales reads.
  equine: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'service_manager', 'technician', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician'],
    grants: {
      read: ['equine.read', 'equine.write', 'equine.*'],
      write: ['equine.write', 'equine.*'],
    },
  },
  // Private security and vigilance (Mod 282): the module "private_security_vigilance" opens the reads; every area of writes has its own module so a role can be
  // granted one area only (guards, licenses, shifts, field operations, dispatch, billing). The guards on the street are members: they scan and close interventions.
  private_security_vigilance: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['private_security_vigilance.read', 'private_security_vigilance.view', 'private_security_vigilance.write', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.write', 'private_security_vigilance.*'],
    },
  },
  private_security_guards: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'hr'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.manage_guards', 'private_security_vigilance.*'],
    },
  },
  private_security_licenses: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'hr'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.manage_licenses', 'private_security_vigilance.*'],
    },
  },
  private_security_shifts: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.schedule_shifts', 'private_security_vigilance.*'],
    },
  },
  private_security_field: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'member'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.field', 'private_security_vigilance.*'],
    },
  },
  private_security_dispatch: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr', 'service_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.dispatch_alarms', 'private_security_vigilance.*'],
    },
  },
  private_security_billing: {
    read: [...FINANCE_READERS, 'operations_manager', 'service_manager'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['private_security_vigilance.view', 'private_security_vigilance.*'],
      write: ['private_security_vigilance.bill_contracts', 'private_security_vigilance.*'],
    },
  },
  // Quality management (non-conformities, CAPA, audits, instruments, SPC, complaints): every member reads; production, technical, service and procurement roles write.
  quality: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'service_manager', 'procurement_manager', 'member'],
  },
  // Integrated QMS + CMMS (Mod 066): every member reads; production, technical and operations roles write. The 8D sign-off and the inspection
  // disposition override are reserved by the API policy to `quality_maintenance.approve`.
  quality_maintenance: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'service_manager', 'operations_manager', 'member'],
    grants: {
      read: ['quality_maintenance.read', 'quality_maintenance.write', 'quality_maintenance.*'],
      write: ['quality_maintenance.write', 'quality_maintenance.*'],
    },
  },
  // Master Data Management (Mod 145): finance, sales and procurement roles check duplicates and merge partners; the readers of the books read.
  mdm: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager', 'procurement_manager', 'operations_manager', 'member'],
    write: [...FINANCE, 'sales', 'sales_manager', 'procurement_manager'],
    grants: {
      read: ['mdm.read', 'mdm.write', 'mdm.*'],
      write: ['mdm.write', 'mdm.*'],
    },
  },
  // Official statistical surveys, UST/BFS and ISTAT (Mod 360): finance roles compile and register the receipt; the readers of the books read.
  statistical_surveys: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'hr',
      'member',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager'],
    grants: {
      read: ['statistical_surveys.read', 'statistical_surveys.write', 'statistical_surveys.*'],
      write: ['statistical_surveys.write', 'statistical_surveys.*'],
    },
  },
  // Software house, system integrator and MSP (Mod 281): service desk and finance roles write; sales and technicians read.
  msp: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'service_manager',
      'sales',
      'technician',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager', 'service_manager', 'technician'],
    grants: { read: ['msp.read', 'msp.write', 'msp.*'], write: ['msp.write', 'msp.*'] },
  },
  // University and higher education student information system (Mod 400): the registrar office (finance and operations roles) writes, teachers
  // (permission `university_sis.teacher`) grade their sessions, students (role member) reach the student endpoints only.
  university_sis: {
    read: [...FINANCE_READERS, 'operations_manager'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: [
        'university_sis.read',
        'university_sis.write',
        'university_sis.teacher',
        'university_sis.registrar',
        'university_sis.*',
      ],
      write: [
        'university_sis.write',
        'university_sis.teacher',
        'university_sis.registrar',
        'university_sis.*',
      ],
    },
  },
  university_sis_student: {
    read: [...FINANCE_READERS, 'operations_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'member'],
    grants: {
      read: [
        'university_sis_student.read',
        'university_sis_student.write',
        'university_sis_student.*',
        'university_sis.teacher',
        'university_sis.*',
      ],
      write: [
        'university_sis_student.write',
        'university_sis_student.*',
        'university_sis.teacher',
        'university_sis.*',
      ],
    },
  },
  // Swimming pools, wellness centers and water treatment (Mod 362): operations and finance roles write; sales and technicians read.
  pool_wellness: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'service_manager', 'technician', 'member'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician'],
    grants: {
      read: ['pool_wellness.read', 'pool_wellness.write', 'pool_wellness.*'],
      write: ['pool_wellness.write', 'pool_wellness.*'],
    },
  },
  // Notary offices (Mod 361): finance and operations managers write; sales and members read.
  notary: {
    read: [...FINANCE_READERS, 'operations_manager', 'sales', 'member'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['notary.read', 'notary.write', 'notary.*'],
      write: ['notary.write', 'notary.*'],
    },
  },
  // International tax rules engine (Mod 184): finance roles read and write; the global reference rates and rules are read-only for every company.
  tax_engine: {
    read: [...FINANCE_READERS, 'operations_manager'],
    write: [...FINANCE],
    grants: {
      read: ['tax_engine.read', 'tax_engine.write', 'tax_engine.*'],
      write: ['tax_engine.write', 'tax_engine.*'],
    },
  },
  // Dynamic multi-currency price lists (Issue #455): finance roles and sales managers write; the sales roles read.
  fx_pricing: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager', 'procurement_manager'],
    write: [...FINANCE, 'sales_manager'],
    grants: {
      read: ['fx_pricing.read', 'fx_pricing.write', 'fx_pricing.*'],
      write: ['fx_pricing.write', 'fx_pricing.*'],
    },
  },
  // Margin protection of quotes and sales orders: whoever writes them evaluates the margin; unlocking is limited by the API to the approvers.
  fx_pricing_guard: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager', 'procurement_manager'],
    write: [...FINANCE, 'sales', 'sales_manager'],
    grants: {
      read: ['fx_pricing_guard.read', 'fx_pricing_guard.write', 'fx_pricing_guard.*', 'approve-margin-override'],
      write: ['fx_pricing_guard.write', 'fx_pricing_guard.*', 'approve-margin-override'],
    },
  },
  // Grants, R&D tax credits, Transizione 5.0 and Innosuisse (Mod 385): finance and operations managers write; HR and members only read.
  grants: {
    read: [...FINANCE_READERS, 'operations_manager'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['grants.read', 'grants.write', 'grants.*'],
      write: ['grants.write', 'grants.*'],
    },
  },
  // Custom fields, form builder and print / PDF template designer (Mod 010): every member reads the definitions and templates, owners and administrators write them.
  custom_fields: {
    read: ANY_MEMBER,
    write: MANAGERS,
    grants: {
      read: ['custom_fields.read', 'custom_fields.write', 'custom_fields.*'],
      write: ['custom_fields.write', 'custom_fields.*'],
    },
  },
  // AI orchestrator (Mod 119): owners and admins configure the routing, residency, budget and keys; finance reads the cost report.
  ai_orchestrator: {
    read: [...FINANCE_READERS],
    write: MANAGERS,
    grants: {
      read: ['ai.orchestrator.view', 'ai.orchestrator.configure', 'ai.orchestrator.*'],
      write: ['ai.orchestrator.configure', 'ai.orchestrator.*'],
    },
  },
  // Calls to the models and the knowledge search: business roles, or a member who holds ai.orchestrator.invoke.
  ai_orchestrator_invoke: {
    read: [
      ...MANAGERS,
      'accountant',
      'sales',
      'sales_manager',
      'operations_manager',
      'procurement_manager',
      'service_manager',
      'project_manager',
      'production',
    ],
    write: MANAGERS,
    grants: {
      read: ['ai.orchestrator.invoke', 'ai.orchestrator.*'],
      write: ['ai.orchestrator.configure', 'ai.orchestrator.*'],
    },
  },
  // AI governance and PII gateway (Mod 208): owners and administrators, or a member (the DPO) granted ai_governance.* permissions; every member
  // reaches the own opt-out and the option lists (ai_governance_self).
  ai_governance: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: [
        'ai_governance.view',
        'ai_governance.manage_policies',
        'ai_governance.manage_budgets',
        'ai_governance.review_hitl',
        'ai_governance.manage_opt_outs',
        'ai_governance.*',
      ],
      write: [
        'ai_governance.manage_policies',
        'ai_governance.manage_budgets',
        'ai_governance.review_hitl',
        'ai_governance.manage_opt_outs',
        'ai_governance.*',
      ],
    },
  },
  ai_governance_self: { read: ANY_MEMBER, write: ANY_MEMBER },
  // Nutrition practice (Mod 270): finance and operations managers write every patient record.
  nutrition: {
    read: [...FINANCE_READERS, 'operations_manager'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['nutrition.read', 'nutrition.write', 'nutrition.*'],
      write: ['nutrition.write', 'nutrition.*'],
    },
  },
  // SIEM, active sessions and technical logs (Mod 113): owners and administrators; a CISO or DPO is granted `siem.read` / `siem.write` on the member.
  siem: {
    read: MANAGERS,
    write: MANAGERS,
    grants: {
      read: ['siem.read', 'siem.write', 'siem.*'],
      write: ['siem.write', 'siem.*'],
    },
  },
  // PagoPA national node and Swiss eBill hub (Mod 351): finance and operations managers write; finance readers read.
  pagopa_ebill: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'sales',
      'sales_manager',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager'],
    grants: {
      read: ['pagopa_ebill.read', 'pagopa_ebill.write', 'pagopa_ebill.*'],
      write: ['pagopa_ebill.write', 'pagopa_ebill.*'],
    },
  },
  // Patient app of the nutrition practice: a patient (member) reaches the own record only, the API enforces it.
  nutrition_patient: {
    read: [...FINANCE_READERS, 'operations_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'member'],
    grants: {
      read: ['nutrition_patient.read', 'nutrition_patient.write', 'nutrition_patient.*', 'nutrition.*'],
      write: ['nutrition_patient.write', 'nutrition_patient.*', 'nutrition.*'],
    },
  },
  // Outpatient surgery clinic (Mod 309): finance and operations managers work the whole clinic.
  surgery_clinic: {
    read: [...FINANCE_READERS, 'operations_manager'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['surgery_clinic.read', 'surgery_clinic.write', 'surgery_clinic.*'],
      write: ['surgery_clinic.write', 'surgery_clinic.*'],
    },
  },
  // Doctor portal of the clinic: a doctor (member) reaches the own surgeries and fees only, the API enforces it.
  surgery_clinic_doctor: {
    read: [...FINANCE_READERS, 'operations_manager', 'member'],
    write: [...FINANCE, 'operations_manager', 'member'],
    grants: {
      read: ['surgery_clinic_doctor.read', 'surgery_clinic_doctor.write', 'surgery_clinic_doctor.*', 'surgery_clinic.*'],
      write: ['surgery_clinic_doctor.write', 'surgery_clinic_doctor.*', 'surgery_clinic.*'],
    },
  },
  // Bonded warehouses, IVA warehouses and AEO (Mod 353): the customs manager and finance roles write; warehouse and operations managers read.
  bonded_warehouses: {
    read: [...FINANCE_READERS, 'customs', 'warehouse', 'operations_manager'],
    write: [...FINANCE, 'customs'],
    grants: {
      read: ['bonded_warehouses.read', 'bonded_warehouses.write', 'bonded_warehouses.*'],
      write: ['bonded_warehouses.write', 'bonded_warehouses.*'],
    },
  },
  // Foreign VAT refund (Mod 227): finance roles work on the ledger, claims and mandates; purchasing and operations managers read.
  foreign_vat_refund: {
    read: [...FINANCE_READERS, 'procurement_manager', 'operations_manager'],
    write: [...FINANCE],
    grants: {
      read: ['foreign_vat_refund.read', 'foreign_vat_refund.write', 'foreign_vat_refund.*'],
      write: ['foreign_vat_refund.write', 'foreign_vat_refund.*'],
    },
  },
  // Green space maintenance (Mod 126): operations, service and crew roles work on sites, contracts, routes, diary and slips.
  green_care: {
    read: [
      ...FINANCE_READERS,
      'operations_manager',
      'service_manager',
      'technician',
      'project_manager',
      'member',
    ],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician', 'member'],
    grants: {
      read: ['green_care.read', 'green_care.write', 'green_care.*'],
      write: ['green_care.write', 'green_care.*'],
    },
  },
  passenger_transport_finance: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['passenger_transport.bill', 'passenger_transport.*'],
      write: ['passenger_transport.bill', 'passenger_transport.*'],
    },
  },
  // Distribution, multi-warehouse and transfers (DRP, Issue #271): every member reads; the warehouse and purchasing roles plan and move stock.
  distribution: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'warehouse',
      'purchasing',
      'operations_manager',
      'sales_manager',
      'technician',
      'member',
    ],
    grants: {
      read: ['distribution.read', 'distribution.write', 'distribution.*'],
      write: ['distribution.write', 'distribution.*'],
    },
  },
  // Franchise network governance (Mod 244): every member reads; the franchise director governs the network (agreements, formulas,
  // pushes, billing), the area manager runs the store audits, the franchisee owner and manager use the portal of their own store.
  franchise_network: {
    read: ANY_MEMBER,
    write: [
      ...FINANCE,
      'franchise_director',
      'area_manager',
      'franchisee_owner',
      'franchisee_manager',
    ],
    grants: {
      read: [
        'franchise_network.read',
        'franchise_network.write',
        'franchise_network.manage',
        'franchise_network.audit',
        'franchise_network.portal',
        'franchise_network.*',
      ],
      write: [
        'franchise_network.write',
        'franchise_network.manage',
        'franchise_network.audit',
        'franchise_network.portal',
        'franchise_network.*',
      ],
    },
  },
  franchise_network_manage: {
    read: ['owner', 'admin', 'franchise_director'],
    write: ['owner', 'admin', 'franchise_director'],
    grants: {
      read: ['franchise_network.manage', 'franchise_network.*'],
      write: ['franchise_network.manage', 'franchise_network.*'],
    },
  },
  franchise_network_audit: {
    read: ['owner', 'admin', 'franchise_director', 'area_manager'],
    write: ['owner', 'admin', 'franchise_director', 'area_manager'],
    grants: {
      read: ['franchise_network.audit', 'franchise_network.manage', 'franchise_network.*'],
      write: ['franchise_network.audit', 'franchise_network.manage', 'franchise_network.*'],
    },
  },
  franchise_network_portal: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'franchisee_owner', 'franchisee_manager'],
    grants: {
      read: ['franchise_network.portal', 'franchise_network.*'],
      write: ['franchise_network.portal', 'franchise_network.*'],
    },
  },
  // Corporate conventions (Mod 358): finance and sales roles read and write the conventions, the till and the welfare vouchers.
  // Invoicing the employer quota and settling welfare vouchers is the `bill` ability, the API reserves it to finance (a member can
  // be granted corporate_conventions.bill).
  corporate_conventions: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales', 'sales_manager'],
    grants: {
      read: [
        'corporate_conventions.read',
        'corporate_conventions.write',
        'corporate_conventions.bill',
        'corporate_conventions.*',
      ],
      write: [
        'corporate_conventions.write',
        'corporate_conventions.bill',
        'corporate_conventions.*',
      ],
    },
  },
  // Product catalog (Mod 052): every member reads; stock, purchasing, sales and finance roles maintain the catalog.
  product_catalog: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'warehouse',
      'purchasing',
      'sales',
      'sales_manager',
      'member',
    ],
    grants: {
      read: ['product_catalog.read', 'product_catalog.write', 'product_catalog.*'],
      write: ['product_catalog.write', 'product_catalog.*'],
    },
  },
  corporate_conventions_finance: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['corporate_conventions.bill', 'corporate_conventions.*'],
      write: ['corporate_conventions.bill', 'corporate_conventions.*'],
    },
  },
  configurator: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager'],
  },
  cpq_configurator: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager', 'production'],
  },
  cpq_configurator_admin: {
    read: ['owner', 'admin', 'sales_manager'],
    write: ['owner', 'admin', 'sales_manager'],
  },
  facility: { read: ANY_MEMBER, write: ANY_MEMBER },
  governance: { read: ANY_MEMBER, write: ANY_MEMBER },
  sustainability: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'production',
      'technician',
      'procurement_manager',
      'member',
    ],
  },
  returns: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'warehouse',
      'purchasing',
      'service_manager',
      'technician',
      'member',
    ],
  },
  // RMA engine (Mod 089): same members as `rma_engine` of the API permission table.
  rma_engine: {
    read: ANY_MEMBER,
    write: [
      ...FINANCE,
      'sales',
      'sales_manager',
      'warehouse',
      'service_manager',
      'technician',
      'member',
    ],
  },
  'credit-management': {
    read: [...FINANCE_READERS, 'sales', 'sales_manager'],
    write: [...FINANCE, 'sales_manager'],
  },
  // Accounts receivable and credit management (Mod 013). The API gates the routes with `module.access:invoicing`
  // (every member reads) and refuses the writes of anyone who is not a credit manager (owner, admin, accountant,
  // sales_manager), so the UI shows the write actions to those roles only.
  receivables: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales_manager'],
  },
  // Accounts payable (Mod 015): finance reads and prepares the payment batches; the CFO approval and the execution of
  // the payment are reserved to owner and admin.
  payables: { read: FINANCE_READERS, write: FINANCE },
  payables_approval: { read: FINANCE_READERS, write: MANAGERS },
  // Cash flow forecasting and liquidity planning (Mod 017): finance reads and plans, the crisis indicators are board matter.
  liquidity_planning: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
    grants: { read: ['liquidity_planning.*'], write: ['liquidity_planning.*'] },
  },
  // Debt, leasing and bank guarantees (Mod 147): finance reads and maintains loans, mortgages, leases, guarantees and the PFN
  // (the grants mirror config/permissions.php of the API).
  debt_and_leasing: {
    read: FINANCE_READERS,
    write: FINANCE,
    grants: {
      read: ['debt_and_leasing.read', 'debt_and_leasing.write', 'debt_and_leasing.*', 'treasury.*'],
      write: ['debt_and_leasing.write', 'debt_and_leasing.*', 'treasury.*'],
    },
  },
  // Corporate crisis monitoring and DSCR (Mod 357): finance reads, computes and maintains the profile.
  crisis_monitoring: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
    grants: { read: ['crisis_monitoring.*'], write: ['crisis_monitoring.*'] },
  },
  // Advanced industrial cost accounting (Mod 148): finance reads and runs the BAB allocation, ABC costing and the inventory valuation; operations
  // and production managers read the results.
  industrial_costing: {
    read: [...FINANCE_READERS, 'operations_manager', 'production'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['industrial_costing.read', 'industrial_costing.write', 'industrial_costing.*'],
      write: ['industrial_costing.write', 'industrial_costing.*'],
    },
  },
  // Manufacturing costing (Mod 067): standard cost rollup, order cost ledger, WIP valuation and variance analysis. Finance, operations and production
  // managers read; finance and operations managers run the rollup and post to the order ledger. Freezing or archiving a standard cost version and
  // settling an order are abilities the API reserves to finance (a member can be granted manufacturing.costing.freeze / manufacturing.costing.settle).
  manufacturing_costing: {
    read: [...FINANCE_READERS, 'operations_manager', 'production'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: [
        'manufacturing.costing.view',
        'manufacturing.costing.manage',
        'manufacturing_costing.read',
        'manufacturing_costing.write',
        'manufacturing_costing.*',
      ],
      write: [
        'manufacturing.costing.manage',
        'manufacturing_costing.write',
        'manufacturing_costing.*',
      ],
    },
  },
  manufacturing_costing_freeze: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['manufacturing.costing.freeze', 'manufacturing_costing.*'],
      write: ['manufacturing.costing.freeze', 'manufacturing_costing.*'],
    },
  },
  manufacturing_costing_settle: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: ['manufacturing.costing.settle', 'manufacturing_costing.*'],
      write: ['manufacturing.costing.settle', 'manufacturing_costing.*'],
    },
  },
  // Group consolidation (Mod 383): finance reads the perimeters, the consolidation matrix and the statements; finance writes (runs, finalizes, posts adjustments).
  group_consolidation: {
    read: [...FINANCE_READERS],
    write: [...FINANCE],
    grants: {
      read: ['group_consolidation.read', 'group_consolidation.write', 'group_consolidation.*'],
      write: ['group_consolidation.write', 'group_consolidation.*'],
    },
  },
  // Strategic financial planning (Mod 228): finance reads, plans scenarios and exports the board pack and the bank model.
  strategic_financial_planning: {
    read: FINANCE_READERS,
    write: FINANCE,
    grants: {
      read: [
        'strategic_financial_planning.read',
        'strategic_financial_planning.write',
        'strategic_financial_planning.*',
        'treasury.*',
      ],
      write: ['strategic_financial_planning.write', 'strategic_financial_planning.*', 'treasury.*'],
    },
  },
  // Certified mail gateway (Mod 306): PEC / IncaMail / PrivaSphere legal acts, peremptory deadlines and certified replies.
  certified_mail: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager'],
    grants: {
      read: [
        'certified_mail.read',
        'certified_mail.write',
        'certified_mail.manage',
        'certified_mail.*',
      ],
      write: ['certified_mail.write', 'certified_mail.manage', 'certified_mail.*'],
    },
  },
  // Sales commissions and agent management (Mod 041): commissions are part of someone's pay. Owners, administrators,
  // accountants and sales managers read and maintain the conditions; the approval, invoicing and payment of a statement,
  // the fiscal parameters and the compliance exports are the `settle` ability, reserved to finance.
  agent_commissions: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'sales_manager'],
    write: ['owner', 'admin', 'accountant', 'sales_manager'],
    grants: {
      read: [
        'agent_commissions.read',
        'agent_commissions.write',
        'agent_commissions.settle',
        'agent_commissions.*',
      ],
      write: ['agent_commissions.write', 'agent_commissions.settle', 'agent_commissions.*'],
    },
  },
  // Withholding taxes on commissions, royalties, occasional work and amateur sports (Mod 356): finance and HR read and
  // maintain the registry and the declarations; posting, the F24 / UniEmens flows and the annual CU are the `settle`
  // ability (owners, administrators and accountants).
  withholding_recipients: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'hr_manager', 'hr'],
    write: ['owner', 'admin', 'accountant', 'hr_manager', 'hr'],
    grants: {
      read: [
        'withholding_recipients.read',
        'withholding_recipients.write',
        'withholding_recipients.settle',
        'withholding_recipients.*',
      ],
      write: [
        'withholding_recipients.write',
        'withholding_recipients.settle',
        'withholding_recipients.*',
      ],
    },
  },
  // Intellectual property, royalties and Patent Box (Mod 384): finance and operations managers write; HR and the readers of the books read.
  intellectual_property: {
    read: [...FINANCE_READERS, 'operations_manager', 'hr'],
    write: [...FINANCE, 'operations_manager'],
    grants: {
      read: ['intellectual_property.read', 'intellectual_property.write', 'intellectual_property.*'],
      write: ['intellectual_property.write', 'intellectual_property.*'],
    },
  },
  withholding_recipients_settle: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['withholding_recipients.settle', 'withholding_recipients.*'],
      write: ['withholding_recipients.settle', 'withholding_recipients.*'],
    },
  },
  // Adventure parks and educational farms (Mod 299): managers and operators run the dressing desk, the PPE register and the
  // school bookings; generating the FatturaPA of a school trip is the `invoice` ability (owners, administrators, accountants).
  // Portal AI chatbot (Mod 307): finance, operations and service staff read the handoff desk and the audit; they and the technicians
  // answer the handed-off conversations; configuring channels and knowledge is the same write ability.
  portal_chatbot: {
    read: [...FINANCE_READERS, 'operations_manager', 'service_manager', 'sales', 'technician'],
    write: [...FINANCE, 'operations_manager', 'service_manager', 'technician'],
    grants: {
      read: ['portal_chatbot.read', 'portal_chatbot.write', 'portal_chatbot.manage', 'portal_chatbot.*'],
      write: ['portal_chatbot.write', 'portal_chatbot.manage', 'portal_chatbot.*'],
    },
  },
  adventure_parks: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'manager', 'operator'],
    write: ['owner', 'admin', 'accountant', 'manager', 'operator'],
    grants: {
      read: ['adventure_parks.read', 'adventure_parks.write', 'adventure_parks.*'],
      write: ['adventure_parks.write', 'adventure_parks.*'],
    },
  },
  // Setup of the park (slots, workshops): reserved to the managers, as `adventure_parks_manage` of the API.
  adventure_parks_manage: {
    read: [...FINANCE, 'manager'],
    write: [...FINANCE, 'manager'],
    grants: {
      read: ['adventure_parks.write', 'adventure_parks.*'],
      write: ['adventure_parks.write', 'adventure_parks.*'],
    },
  },
  adventure_parks_invoice: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['adventure_parks.invoice', 'adventure_parks.*'],
      write: ['adventure_parks.invoice', 'adventure_parks.*'],
    },
  },
  // Beekeeping and honey production (Mod 296): owners, administrators, accountants and members (field staff) read and
  // maintain apiaries, hives, the veterinary register and the honey lots; the agricultural tax profile is the `tax`
  // ability (owners, administrators and accountants).
  beekeeping: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'member'],
    write: ['owner', 'admin', 'accountant', 'member'],
    grants: {
      read: ['beekeeping.read', 'beekeeping.write', 'beekeeping.tax', 'beekeeping.*'],
      write: ['beekeeping.write', 'beekeeping.tax', 'beekeeping.*'],
    },
  },
  beekeeping_tax: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['beekeeping.tax', 'beekeeping.*'],
      write: ['beekeeping.tax', 'beekeeping.*'],
    },
  },
  // Solar PV and BESS O&M (Mod 397): finance, operations managers, technicians and members read and maintain plants,
  // telemetry, thermography, washing and the regulatory calendar; invoices are the `bill` ability (finance only).
  solar_om: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'technician',
      'member',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager', 'technician', 'member'],
    grants: {
      read: ['solar_om.read', 'solar_om.write', 'solar_om.bill', 'solar_om.*'],
      write: ['solar_om.write', 'solar_om.bill', 'solar_om.*'],
    },
  },
  solar_om_billing: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['solar_om.bill', 'solar_om.*'],
      write: ['solar_om.bill', 'solar_om.*'],
    },
  },
  // Dunning and debt collection (Mod 014): finance and sales managers read the proposals and the notices; sending, the
  // legal escalation (Betreibung dossier, messa in mora) and the settings are write abilities.
  debt_collection: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'sales_manager'],
    write: ['owner', 'admin', 'accountant'],
    grants: {
      read: [
        'debt_collection.read',
        'debt_collection.write',
        'debt_collection.escalate',
        'debt_collection.*',
      ],
      write: ['debt_collection.write', 'debt_collection.escalate', 'debt_collection.*'],
    },
  },
  agent_commissions_settle: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['agent_commissions.settle', 'agent_commissions.*'],
      write: ['agent_commissions.settle', 'agent_commissions.*'],
    },
  },
  shift_planning: {
    read: ['owner', 'admin', 'hr', 'production'],
    write: ['owner', 'admin', 'hr', 'production'],
    grants: { read: ['shift_planning.*'], write: ['shift_planning.*'] },
  },
  shift_planning_self: { read: ANY_MEMBER, write: ANY_MEMBER },
  // Attendance and time tracking (Mod 072): the personnel office reads the time of every employee, decides the corrections,
  // closes the month for payroll and manages sites, profiles and the audit; every employee clocks and reads the own time.
  attendance: {
    read: ['owner', 'admin', 'hr'],
    write: ['owner', 'admin', 'hr'],
    grants: { read: ['attendance.*', 'attendance.write'], write: ['attendance.*', 'attendance.write'] },
  },
  attendance_self: { read: ANY_MEMBER, write: ANY_MEMBER },
  // Resource planning and capacity saturation (Mod 079): planners write; members and accountants read the plan.
  resource_planning: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'hr', 'production', 'project_manager'],
    grants: { read: ['resource_planning.*'], write: ['resource_planning.*'] },
  },
  // Dairy, cooperative creamery and alpine pasture vertical (Mod 298): production and quality staff keep the milk intake, the vat
  // batches and the cellar; settlements (`settle`) and the DBMilch.ch / SIAN filings (`regulatory`) are narrower abilities.
  dairy_cheese: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'production',
      'warehouse',
      'quality',
      'technician',
      'member',
    ],
    write: ['owner', 'admin', 'accountant', 'production', 'warehouse', 'quality', 'technician'],
    grants: {
      read: [
        'dairy_cheese.read',
        'dairy_cheese.write',
        'dairy_cheese.settle',
        'dairy_cheese.regulatory',
        'dairy_cheese.*',
      ],
      write: [
        'dairy_cheese.write',
        'dairy_cheese.settle',
        'dairy_cheese.regulatory',
        'dairy_cheese.*',
      ],
    },
  },
  dairy_cheese_settle: {
    read: FINANCE,
    write: [...FINANCE],
    grants: {
      read: ['dairy_cheese.settle', 'dairy_cheese.*'],
      write: ['dairy_cheese.settle', 'dairy_cheese.*'],
    },
  },
  dairy_cheese_regulatory: {
    read: ['owner', 'admin', 'accountant', 'production'],
    write: ['owner', 'admin', 'accountant', 'production'],
    grants: {
      read: ['dairy_cheese.regulatory', 'dairy_cheese.*'],
      write: ['dairy_cheese.regulatory', 'dairy_cheese.*'],
    },
  },
  artisanal_gelato: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'member'],
  },
  talent_planning: {
    read: ['owner', 'admin', 'hr', 'payroll'],
    write: ['owner', 'admin', 'hr', 'payroll'],
  },
  talent_learning: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'hr'],
  },
  fleet: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'production',
      'technician',
      'procurement_manager',
      'member',
    ],
  },
  planning: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'production',
      'procurement_manager',
      'sales_manager',
      'member',
    ],
  },
  controlling: {
    read: [...FINANCE_READERS, 'sales_manager', 'production', 'procurement_manager'],
    write: [...FINANCE, 'production'],
  },
  analytical_accounting: {
    read: [...FINANCE_READERS, 'sales_manager', 'production', 'procurement_manager'],
    write: [...FINANCE],
  },
  budgeting: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'production',
      'procurement_manager',
      'sales_manager',
      'member',
    ],
  },
  // Spend rules, thresholds and actual volumes of the budget control: owners, administrators, accountants and members granted budgeting.control.manage.
  budgeting_control: {
    read: ANY_MEMBER,
    write: [...FINANCE],
    grants: {
      read: ['budgeting.control.manage', 'budgeting.*'],
      write: ['budgeting.control.manage', 'budgeting.*'],
    },
  },
  // Deciding an override (deroga) is the CFO's call: owners, administrators and members granted budgeting.override.approve.
  budgeting_override: {
    read: ANY_MEMBER,
    write: ['owner', 'admin'],
    grants: {
      read: ['budgeting.override.approve', 'budgeting.*'],
      write: ['budgeting.override.approve', 'budgeting.*'],
    },
  },
  business_intelligence: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales_manager',
      'procurement_manager',
      'service_manager',
      'project_manager',
      'member',
    ],
  },
  marketplace: { read: ['owner', 'admin'], write: ['owner', 'admin'] },
  // Recycle bin (restore or destroy deleted records); the notification centre is personal and has no module rule.
  platform: { read: ['owner', 'admin'], write: ['owner', 'admin'] },
  events: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager', 'service_manager', 'member'],
  },
  plm: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'production', 'technician', 'procurement_manager', 'member'],
  },
  rebates: {
    read: [...FINANCE_READERS, 'sales', 'sales_manager', 'procurement_manager'],
    write: [...FINANCE, 'sales_manager', 'procurement_manager'],
  },
  wms: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'production',
      'warehouse',
      'technician',
      'procurement_manager',
      'purchasing',
      'member',
    ],
  },
  transportation: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'warehouse',
      'sales',
      'sales_manager',
      'purchasing',
      'procurement_manager',
      'production',
      'member',
    ],
  },
  leases: { read: FINANCE_READERS, write: FINANCE },
  italian_vat: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
    grants: { read: ['italian_vat.*'], write: ['italian_vat.*'] },
  },
  intrastat: {
    read: [...FINANCE_READERS, 'customs'],
    write: [...FINANCE, 'customs'],
  },
  swiss_vat: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: { read: ['swiss_vat.*'], write: ['swiss_vat.*'] },
  },
  data_migration: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: [
        'data_migration.read',
        'data_migration.view',
        'data_migration.write',
        'data_migration.manage',
        'data_migration.execute',
        'data_migration.rollback',
        'data_migration.*',
      ],
      write: [
        'data_migration.write',
        'data_migration.manage',
        'data_migration.execute',
        'data_migration.rollback',
        'data_migration.*',
      ],
    },
  },
  bulk_operations: {
    read: FINANCE_READERS,
    write: FINANCE,
    grants: {
      read: [
        'bulk_operations.read',
        'bulk_operations.view',
        'bulk_operations.write',
        'bulk_operations.manage',
        'bulk_operations.rollback',
        'bulk_operations.*',
      ],
      write: [
        'bulk_operations.write',
        'bulk_operations.manage',
        'bulk_operations.rollback',
        'bulk_operations.*',
      ],
    },
  },
  sandbox_admin: {
    read: ['owner', 'admin'],
    write: ['owner', 'admin'],
  },
  esterometro: {
    read: FINANCE_READERS,
    write: [...FINANCE],
    grants: {
      read: [
        'esterometro.read',
        'esterometro.view',
        'esterometro.write',
        'esterometro.manage',
        'esterometro.send',
        'esterometro.*',
      ],
      write: ['esterometro.write', 'esterometro.manage', 'esterometro.send', 'esterometro.*'],
    },
  },
  fiduciary_portal: {
    read: [...FINANCE_READERS, 'finance_director'],
    write: [...FINANCE, 'external_fiduciary', 'finance_director'],
    grants: {
      read: ['fiduciary_portal.*', 'gl.*'],
      write: ['fiduciary_portal.*', 'gl.*'],
    },
  },
  sales_bounded_context: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager', 'member'],
    grants: {
      read: ['sales_bc.view', 'sales_bc.manage', 'sales_bc.approve_margin', 'sales_bc.*'],
      write: ['sales_bc.manage', 'sales_bc.approve_margin', 'sales_bc.*'],
    },
  },
  van_sales_and_field_force: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'warehouse',
      'dispatcher',
      'operations_manager',
      'member',
    ],
    grants: {
      read: [
        'van_sales.view',
        'van_sales.manage',
        'van_sales.settle',
        'van_sales.credit_override',
        'van_sales.*',
      ],
      write: ['van_sales.manage', 'van_sales.settle', 'van_sales.credit_override', 'van_sales.*'],
    },
  },
  procurement_period_closing: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'procurement_manager',
      'cfo',
    ],
    write: ['owner', 'admin', 'accountant', 'cfo'],
    grants: { read: ['procurement_period_closing.*'], write: ['procurement_period_closing.*'] },
  },
  forecasting: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'warehouse',
      'purchasing',
      'procurement_manager',
      'sales_manager',
    ],
    write: ['owner', 'admin', 'accountant'],
    grants: {
      read: ['forecasting.view', 'forecasting.simulate', 'forecasting.*'],
      write: ['forecasting.simulate', 'forecasting.*'],
    },
  },
  kpi_dashboards: { read: ANY_MEMBER, write: ANY_MEMBER },
  cpq_quotes: {
    read: ANY_MEMBER,
    write: ['owner', 'admin', 'accountant', 'sales', 'sales_manager'],
  },
  hse: {
    read: [
      'owner',
      'admin',
      'hr',
      'hse',
      'production',
      'technician',
      'service_manager',
      'project_manager',
      'accountant',
      'member',
    ],
    write: ['owner', 'admin', 'hr', 'hse'],
  },
  supplier_catalog: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'purchasing',
      'procurement_manager',
      'department_manager',
      'division_director',
      'cfo',
      'ceo',
      'sales_manager',
      'member',
    ],
    grants: {
      read: ['supplier_catalog.read', 'supplier_catalog.write', 'supplier_catalog.*'],
      write: ['supplier_catalog.write', 'supplier_catalog.*'],
    },
  },
  plugins: { read: ['owner', 'admin'], write: ['owner', 'admin'] },
  bi_dss: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'sales_manager',
      'procurement_manager',
    ],
    write: ['owner', 'admin', 'accountant'],
    grants: {
      read: ['bi.dss.view', 'bi.dss.simulate', 'bi.dss.export', 'bi.dss.admin', 'bi.dss.*'],
      write: ['bi.dss.admin', 'bi.dss.*'],
    },
  },
  pricing: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'sales',
      'sales_manager',
      'procurement_manager',
    ],
    write: ['owner', 'admin', 'accountant', 'sales_manager'],
  },
  omnichannel: {
    read: ANY_MEMBER,
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'service_manager',
      'technician',
      'member',
    ],
  },
  collaboration_personal: { read: ANY_MEMBER, write: ANY_MEMBER },
  voice_assistant: {
    read: ANY_MEMBER,
    write: ANY_MEMBER,
    grants: { read: ['voice-assistant.view'], write: ['voice-assistant.manage-own'] },
  },
  fiscal_engine: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'member',
    ],
    write: ['owner', 'admin', 'accountant'],
    grants: {
      read: ['fiscal_engine.read', 'fiscal_engine.write', 'fiscal_engine.*'],
      write: ['fiscal_engine.write', 'fiscal_engine.*'],
    },
  },
  ocr_inbox: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'purchasing',
      'procurement_manager',
      'quality',
    ],
    write: ['owner', 'admin', 'accountant'],
    grants: { read: ['ocr_inbox.view', 'ocr_inbox.*'], write: ['ocr_inbox.review', 'ocr_inbox.*'] },
  },
  ai_review: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'sales',
      'sales_manager',
      'purchasing',
      'procurement_manager',
      'warehouse',
    ],
    write: [
      'owner',
      'admin',
      'accountant',
      'sales',
      'sales_manager',
      'purchasing',
      'procurement_manager',
    ],
    grants: {
      read: ['ai.suggestions.view', 'ai.suggestions.review', 'ai.*'],
      write: ['ai.suggestions.review', 'ai.*'],
    },
  },
  sovereignty_policy: {
    read: ['owner', 'admin'],
    write: ['owner', 'admin'],
    grants: {
      read: ['sovereignty.policy.read', 'sovereignty.*'],
      write: ['sovereignty.policy.manage', 'sovereignty.*'],
    },
  },
  ai_copilot: {
    read: ANY_MEMBER,
    write: ANY_MEMBER,
    grants: { read: ['ai.copilot.use', 'ai.*'], write: ['ai.copilot.use', 'ai.*'] },
  },
  ai_admin: {
    read: ['owner', 'admin'],
    write: ['owner', 'admin'],
    grants: { read: ['ai.admin.configure', 'ai.*'], write: ['ai.admin.configure', 'ai.*'] },
  },
  ocr_capture: {
    read: ANY_MEMBER,
    write: ANY_MEMBER,
  },
  ocr_settings: {
    read: ['owner', 'admin'],
    write: ['owner', 'admin'],
  },
  print_designer: {
    read: [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'external_fiduciary',
      'operations_manager',
      'sales_manager',
    ],
    write: ['owner', 'admin', 'accountant', 'operations_manager'],
    grants: {
      read: ['print_designer.read', 'print_designer.write', 'print_designer.*'],
      write: ['print_designer.write', 'print_designer.*'],
    },
  },
  platform_scale: {
    read: ANY_MEMBER,
    write: ANY_MEMBER,
  },
  swiss_fiscal: {
    read: ['owner', 'admin', 'accountant', 'accountant_readonly', 'external_fiduciary'],
    write: ['owner', 'admin', 'accountant'],
  },
  bi_dss_admin: {
    read: ['owner', 'admin'],
    write: ['owner', 'admin'],
    grants: { read: ['bi.dss.admin', 'bi.dss.*'], write: ['bi.dss.admin', 'bi.dss.*'] },
  },
};

/** Members with these roles can never write, on any route. */
export const READ_ONLY_ROLES: readonly string[] = ['accountant_readonly'];

const normalize = (value: string): string => value.trim().toLowerCase();

/**
 * Whether a member with these roles (in the active tenant) and extra permissions may read or write a module.
 * Unknown modules are denied, so a typo hides the entry instead of showing it.
 */
export function canAccessModule(
  module: string,
  mode: AccessMode,
  roles: readonly string[],
  permissions: readonly string[] = [],
): boolean {
  const access = MODULE_ACCESS[module];
  if (!access) {
    return false;
  }
  const memberRoles = roles.map(normalize);
  const granted = new Set(permissions.map(normalize));
  // A deny permission closes the module (or its write access) to the member whatever the role says; the owner is never locked out.
  if (
    !memberRoles.includes('owner') &&
    (granted.has(`deny:${module}`) || granted.has(`deny:${module}.${mode}`))
  ) {
    return false;
  }
  if (mode === 'write' && memberRoles.some((role) => READ_ONLY_ROLES.includes(role))) {
    return false;
  }

  const allowed = access[mode];
  if (allowed.includes('*') || memberRoles.some((role) => allowed.includes(role))) {
    return true;
  }

  if (granted.has('*') || granted.has(`${module}.${mode}`)) {
    return true;
  }
  return (access.grants?.[mode] ?? []).some((name) => granted.has(normalize(name)));
}
