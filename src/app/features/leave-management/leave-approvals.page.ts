import { LeaveApprovalsResourceService } from '@core/api/leave-approvals-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'leave_management';

const LEAVE_TYPES = [
  'AnnualVacation_Ferie_Ferien',
  'IT_PermessiROL',
  'IT_ExFestivita',
  'SickLeave_Malattia',
  'Accident_Infortunio_SUVA_INAIL',
  'MaternityPaternity_Congedo',
  'IT_Legge104_Permessi',
  'CH_MilitaryCivilService_EO_APG',
  'PaidSpecialLeave_MarriageBereavement',
  'UnpaidLeave',
] as const;

const CHAIN_FIELDS = [
  req(rf.text('name', { maxLength: 160 })),
  req(rf.select('leave_type', LEAVE_TYPES)),
  rf.select('country', ['CH', 'IT']),
  req(
    rf.lines('steps', [
      rf.text('label', { maxLength: 120 }),
      req(rf.select('approver_kind', ['line_manager', 'role', 'user'])),
      rf.select('approver_role', ['owner', 'admin', 'hr', 'payroll', 'department_manager']),
      rf.lookup('approver_user_id', 'members'),
    ]),
  ),
  rf.bool('is_active', { defaultValue: true }),
];

/** Approval steps waiting for the current user and the multi-step approval chains of the leave types. */
export const LEAVE_APPROVALS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.LEAVE_APPROVALS',
  api: LeaveApprovalsResourceService,
  tabs: [
    {
      id: 'pending',
      titleKey: 'RES.P.leave_pending_approvals',
      module: MODULE,
      detailPath: '/leave-management/requests/{leave_request_id}',
      list: {
        path: '/leave-management/approvals/pending',
        columns: [
          ...cols('step_order', 'label'),
          tagCol('approver_kind'),
          ...cols('approver_role'),
          tagCol('decision'),
        ],
      },
      rowActions: [
        act(
          'POST',
          'RES.A.decide_leave_step',
          '/leave-management/requests/{leave_request_id}/decisions',
          {
            fields: [
              req(rf.select('decision', ['approve', 'reject'])),
              rf.textarea('comment', { requiredIf: { field: 'decision', value: 'reject' } }),
            ],
          },
        ),
      ],
    },
    {
      id: 'chains',
      titleKey: 'RES.P.leave_approval_chains',
      module: MODULE,
      list: {
        path: '/leave-management/approval-chains',
        columns: [
          ...cols('name'),
          tagCol('leave_type'),
          ...cols('country'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_approval_chain', '/leave-management/approval-chains', {
        fields: CHAIN_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/leave-management/approval-chains/{id}', {
          fields: CHAIN_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/leave-management/approval-chains/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
  ],
};
