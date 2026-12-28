import { AiToolsResourceService } from '@core/api/ai-tools-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const SUGGESTION_STATUSES = [
  'pending',
  'auto_approved',
  'approved',
  'edited_approved',
  'rejected',
  'expired',
  'failed',
] as const;

const SUGGESTION_KINDS = [
  'sales_quote',
  'purchase_order',
  'support_ticket',
  'contact',
  'accounting_coding',
  'reconciliation_match',
  'anomaly',
  'late_payment_risk',
  'churn_risk',
  'reorder',
  'cash_flow_alert',
] as const;

const isFactMap = (value: unknown): boolean => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const facts = Object.values(value);
  return (
    facts.length >= 1 && facts.length <= 30 && facts.every((fact) => String(fact).length <= 500)
  );
};

/** Tools of the cognitive engine: proposals from texts and movements, the ERP copilot and its knowledge index. */
export const AI_TOOLS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.AI_TOOLS',
  api: AiToolsResourceService,
  tabs: [
    {
      id: 'ai-suggestions',
      titleKey: 'RES.P.ai_suggestions',
      module: 'ai_review',
      detailPath: '/ai/suggestions/{id}',
      list: {
        path: '/ai/suggestions',
        filters: [rf.select('status', SUGGESTION_STATUSES), rf.select('kind', SUGGESTION_KINDS)],
        columns: [
          tagCol('kind'),
          tagCol('source_type'),
          ...cols('source_reference', 'confidence'),
          col('amount', 'decimal'),
          tagCol('status'),
          col('created_at', 'datetime'),
        ],
      },
      toolbar: [
        act('POST', 'RES.A.ai_extract_suggestion', '/ai/suggestions/extract', {
          fields: [
            req(rf.select('kind', ['sales_quote', 'purchase_order', 'support_ticket', 'contact'])),
            req(
              rf.select('source_type', [
                'email',
                'rfq',
                'delivery_note',
                'support_ticket',
                'document',
              ]),
            ),
            req(rf.textarea('text', { maxLength: 20000 })),
            rf.text('source_reference', { maxLength: 120 }),
            rf.select('locale', ['it', 'en', 'de', 'fr']),
          ],
          showResult: true,
        }),
        act('POST', 'RES.A.ai_propose_coding', '/ai/accounting/coding', {
          fields: [
            req(rf.textarea('description', { maxLength: 2000 })),
            rf.decimal('amount'),
            rf.text('counterparty', { maxLength: 255 }),
            req(rf.select('source_type', ['bank_transaction', 'expense_receipt', 'document'])),
            rf.text('source_reference', { maxLength: 120 }),
          ],
          showResult: true,
        }),
        act('POST', 'RES.A.ai_propose_reconciliation', '/ai/accounting/reconciliation', {
          fields: [
            rf.integer('limit', { min: 1, max: 500, defaultValue: 200 }),
            rf.bool('with_anomaly_scan'),
          ],
          showResult: true,
        }),
      ],
    },
    {
      id: 'ai-copilot',
      titleKey: 'RES.P.ai_copilot',
      module: 'ai_copilot',
      list: { path: '', columns: [] },
      toolbar: [
        act('POST', 'RES.A.ai_ask_copilot', '/ai/copilot/query', {
          fields: [
            req(rf.textarea('question', { maxLength: 2000 })),
            rf.select('mode', ['auto', 'analytics', 'knowledge']),
          ],
          showResult: true,
        }),
        act('POST', 'RES.A.ai_draft_text', '/ai/copilot/drafts', {
          fields: [
            req(rf.select('purpose', ['customer_email', 'payment_reminder', 'quote_cover_letter'])),
            req(rf.select('language', ['it-CH', 'de-CH', 'fr-CH', 'en', 'it-IT'])),
            req(rf.json('facts', { jsonCheck: isFactMap })),
            rf.textarea('instructions', { maxLength: 500 }),
          ],
          showResult: true,
        }),
      ],
    },
    {
      id: 'ai-copilot-index',
      titleKey: 'RES.P.ai_copilot_index',
      module: 'ai_admin',
      list: { path: '', columns: [] },
      toolbar: [
        act('POST', 'RES.A.ai_rebuild_index', '/ai/copilot/index/rebuild', {
          fields: [rf.integer('limit', { min: 1, max: 500 })],
          showResult: true,
        }),
      ],
    },
  ],
};
