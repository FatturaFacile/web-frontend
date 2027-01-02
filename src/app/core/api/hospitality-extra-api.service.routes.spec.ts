import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { HospitalityExtraApiService } from './hospitality-extra-api.service';

const { get, post, put } = apiCaseBuilders<HospitalityExtraApiService>('/hospitality');

const body = { code: 'X' };

describeApiCases('HospitalityExtraApiService routes', HospitalityExtraApiService, [
  get((s) => s.getAccommodations(), '/accommodations'),
  post((s) => s.createAccommodation(body), '/accommodations', body),
  put((s) => s.updateAccommodation('a1', body), '/accommodations/a1', body),
  get((s) => s.getRoomTypes(), '/room-types'),
  post((s) => s.createRoomType(body), '/room-types', body),
  put((s) => s.updateRoomType('r1', body), '/room-types/r1', body),
  get((s) => s.getRatePlans(), '/rate-plans'),
  post((s) => s.createRatePlan(body), '/rate-plans', body),
  put((s) => s.updateRatePlan('p1', body), '/rate-plans/p1', body),
  put((s) => s.updateTable('t1', body), '/tables/t1', body),
  get((s) => s.getReservation('v1'), '/reservations/v1'),
  put((s) => s.updateReservation('v1', body), '/reservations/v1', body),
  get((s) => s.getReservationAvailability({}), '/reservations/availability'),
  post((s) => s.voidFolioEntry('f1'), '/folio-entries/f1/void', {}),
  get((s) => s.getStayAvailability({}), '/stay-availability'),
  get((s) => s.getStayQuote({}), '/stay-quote'),
  get((s) => s.getStays(), '/stays'),
  post((s) => s.createStay(body), '/stays', body),
  get((s) => s.getStay('s1'), '/stays/s1'),
  post((s) => s.cancelStay('s1'), '/stays/s1/cancel', {}),
  post((s) => s.addStayCharge('s1', body), '/stays/s1/charges', body),
  post((s) => s.checkInStay('s1'), '/stays/s1/check-in', {}),
  post((s) => s.checkOutStay('s1'), '/stays/s1/check-out', {}),
  get((s) => s.getStayFolioStatement('s1'), '/stays/s1/folio-statement'),
  post((s) => s.invoiceStay('s1'), '/stays/s1/invoice', {}),
  post((s) => s.markStayNoShow('s1'), '/stays/s1/no-show', {}),
  post((s) => s.addStayPayment('s1', body), '/stays/s1/payments', body),
  get((s) => s.getGroupBlocks(), '/group-blocks'),
  post((s) => s.createGroupBlock(body), '/group-blocks', body),
  get((s) => s.getGroupBlock('g1'), '/group-blocks/g1'),
  put((s) => s.updateGroupBlock('g1', body), '/group-blocks/g1', body),
  post((s) => s.cancelGroupBlock('g1'), '/group-blocks/g1/cancel', {}),
  post((s) => s.setGroupBlockDates('g1', body), '/group-blocks/g1/dates', body),
  post((s) => s.releaseGroupBlock('g1'), '/group-blocks/g1/release', {}),
  post((s) => s.addGroupBlockStays('g1', body), '/group-blocks/g1/stays', body),
  get((s) => s.getHousekeepingTasks(), '/housekeeping-tasks'),
  post((s) => s.createHousekeepingTask(body), '/housekeeping-tasks', body),
  post((s) => s.startHousekeepingTask('h1'), '/housekeeping-tasks/h1/start', {}),
  post((s) => s.completeHousekeepingTask('h1'), '/housekeeping-tasks/h1/complete', {}),
]);
