import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { WorkflowApiService } from './workflow-api.service';

const { get, post, put, remove } = apiCaseBuilders<WorkflowApiService>('/workflows');

const body = {} as never;

describeApiCases('WorkflowApiService routes', WorkflowApiService, [
  get((s) => s.getMyTasks(), '/my-tasks'),
  get((s) => s.getMyPending(), '/my-pending'),
  get((s) => s.getMyHistory(), '/my-history'),
  get((s) => s.getMyRequests({ page: 2 }), '/my-requests', { page: '2' }),
  get((s) => s.getSlaReport(), '/sla-report'),
  post((s) => s.recordDecision('s1', body), '/steps/s1/decide'),
  post((s) => s.consumeRemoteApproval({ token: 't', decision: 'approved' }), '/remote-approval'),
  get((s) => s.getInstances(), '/instances'),
  get((s) => s.getInstance('i1'), '/instances/i1'),
  post((s) => s.startInstance(body), '/instances'),
  post((s) => s.cancelInstance('i1', 'why'), '/instances/i1/cancel', { reason: 'why' }),
  get((s) => s.getInstanceAuditTrail('i1'), '/instances/i1/audit-trail'),
  get((s) => s.verifyInstanceAuditTrail('i1'), '/instances/i1/audit-trail/verify'),
  get((s) => s.getDefinitions(), '/definitions'),
  get((s) => s.getDefinition('d1'), '/definitions/d1'),
  post((s) => s.createDefinition(body), '/definitions'),
  put((s) => s.updateDefinition('d1', {}), '/definitions/d1', {}),
  remove((s) => s.deleteDefinition('d1'), '/definitions/d1'),
  post((s) => s.publishDefinition('d1'), '/definitions/d1/publish', {}),
  post((s) => s.addNode('d1', body), '/definitions/d1/nodes'),
  put((s) => s.updateNode('d1', 'n1', {}), '/definitions/d1/nodes/n1', {}),
  remove((s) => s.deleteNode('d1', 'n1'), '/definitions/d1/nodes/n1'),
  post((s) => s.addTransition('d1', body), '/definitions/d1/transitions'),
  put((s) => s.updateTransition('d1', 't1', {}), '/definitions/d1/transitions/t1', {}),
  remove((s) => s.deleteTransition('d1', 't1'), '/definitions/d1/transitions/t1'),
  get((s) => s.getDelegations(), '/delegations'),
  post((s) => s.createDelegation(body), '/delegations'),
  {
    ...post((s) => s.createDelegation(body), '/delegations'),
    reply: { id: 'd1' },
    expected: { success: true, data: { id: 'd1' } },
  },
  remove((s) => s.deleteDelegation('g1'), '/delegations/g1'),
  get((s) => s.getEscalationRules(), '/escalation-rules'),
  post((s) => s.createEscalationRule(body), '/escalation-rules'),
  put((s) => s.updateEscalationRule('e1', {}), '/escalation-rules/e1', {}),
  remove((s) => s.deleteEscalationRule('e1'), '/escalation-rules/e1'),
  get((s) => s.getPendingCount(), '/pending-count'),
  get((s) => s.getSubjectTypes(), '/subject-types'),
  get((s) => s.getMatrices(), '/matrices'),
  get((s) => s.getMatrix('m1'), '/matrices/m1'),
  post((s) => s.createMatrix(body), '/matrices'),
  put((s) => s.updateMatrix('m1', body), '/matrices/m1'),
  post((s) => s.simulateMatrix(body), '/matrices/simulate'),
  get((s) => s.getCalendars(), '/calendars'),
  post((s) => s.createCalendar(body), '/calendars'),
  put((s) => s.updateCalendar('c1', body), '/calendars/c1'),
  get((s) => s.getHolidays('c1'), '/calendars/c1/holidays'),
  post((s) => s.addHoliday('c1', body), '/calendars/c1/holidays'),
  remove((s) => s.deleteHoliday('c1', 'h1'), '/calendars/c1/holidays/h1'),
  post((s) => s.seedHolidays('c1', body), '/calendars/c1/seed-holidays'),
  get((s) => s.getInstanceTimeline('i1'), '/instances/i1/timeline'),
  post((s) => s.withdrawInstance('i1'), '/instances/i1/withdraw', {}),
  post((s) => s.cancelInstanceWithReason('i1', 'why'), '/instances/i1/cancel', { reason: 'why' }),
  get((s) => s.getRemoteApprovalPreview('a b', 'approve'), '/remote-approval/a%20b', {
    action: 'approve',
  }),
  post((s) => s.confirmRemoteApproval('a b', body), '/remote-approval/a%20b/confirm'),
]);

describeBlobCases('WorkflowApiService', WorkflowApiService, [
  ['/workflows/instances/i1/evidence', (s) => s.downloadInstanceEvidence('i1')],
  ['/workflows/sla-report/export', (s) => s.exportSlaReport('xlsx')],
]);
