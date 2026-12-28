import { PreservationEvidenceResourceService } from '@core/api/preservation-evidence-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol, whenIn } from '@shared';

const MODULE = 'digital_preservation';

const DOSSIER_TEXT = { maxLength: 20000 } as const;

/** Evidence of the preserved archive: the GeBueV manifests, the Merkle proofs and the procedure dossiers. */
export const PRESERVATION_EVIDENCE_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PRESERVATION_EVIDENCE',
  api: PreservationEvidenceResourceService,
  tabs: [
    {
      id: 'preservation-manifests',
      titleKey: 'RES.P.preservation_manifests',
      module: MODULE,
      list: {
        path: '/preservation/batches',
        columns: [
          col('batch_number', undefined, 'RES.F.preservation_batch'),
          ...cols('jurisdiction', 'document_category'),
          tagCol('status'),
          ...cols('item_count'),
          col('sealed_at', 'datetime'),
          col('retention_until', 'date'),
        ],
      },
      rowActions: [
        act('GET', 'RES.A.gebuev_manifest', '/preservation/batches/{id}/gebuev-manifest', {
          showResult: true,
          // The manifest exists only for a sealed batch of the Swiss regime.
          visible: (row) => row['jurisdiction'] !== 'IT' && Boolean(row['sealed_at']),
        }),
      ],
    },
    {
      id: 'preservation-proofs',
      titleKey: 'RES.P.preservation_proofs',
      module: MODULE,
      list: {
        path: '/preservation/items',
        filters: [rf.text('search')],
        columns: [
          col('batch_number', undefined, 'RES.F.preservation_batch'),
          ...cols('file_name', 'document_number', 'counterpart_name'),
          col('document_date', 'date'),
          tagCol('batch_status'),
        ],
      },
      rowActions: [
        act('GET', 'RES.A.merkle_proof', '/preservation/items/{id}/merkle-proof', {
          showResult: true,
          visible: (row) => row['batch_status'] !== 'draft',
        }),
      ],
    },
    {
      id: 'procedure-dossiers',
      titleKey: 'RES.P.procedure_dossiers',
      module: MODULE,
      list: {
        path: '/preservation/gebuev/dossiers',
        columns: [
          ...cols('version', 'title'),
          tagCol('status'),
          col('valid_from', 'date'),
          col('approved_at', 'datetime'),
        ],
      },
      create: act('POST', 'RES.A.new_procedure_dossier', '/preservation/gebuev/dossiers', {
        fields: [
          req(rf.text('title', { maxLength: 200 })),
          req(rf.textarea('organisation_description', DOSSIER_TEXT)),
          req(rf.textarea('responsibilities', DOSSIER_TEXT)),
          req(rf.textarea('process_description', DOSSIER_TEXT)),
          req(rf.textarea('technical_description', DOSSIER_TEXT)),
          req(rf.textarea('security_measures', DOSSIER_TEXT)),
          req(rf.textarea('periodic_check_policy', DOSSIER_TEXT)),
          req(rf.date('valid_from')),
        ],
      }),
      rowActions: [
        act('POST', 'RES.A.approve', '/preservation/gebuev/dossiers/{id}/approve', {
          confirm: true,
          visible: whenIn('status', 'draft'),
        }),
      ],
    },
  ],
};
