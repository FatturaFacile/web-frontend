import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { InventoryOpsApiService } from './inventory-ops-api.service';

const { get, post, put, patch } = apiCaseBuilders<InventoryOpsApiService>('/inventory');

const body = { code: 'X' };
const input = body as never;

describeApiCases('InventoryOpsApiService routes', InventoryOpsApiService, [
  get((s) => s.getPickLists(), '/pick-lists'),
  post((s) => s.createPickList(input), '/pick-lists', body),
  get((s) => s.getPickList('p1'), '/pick-lists/p1'),
  get((s) => s.getPickListNextStop('p1'), '/pick-lists/p1/next-stop'),
  post((s) => s.confirmPickListLine('p1', 'l1'), '/pick-lists/p1/lines/l1/confirm', {}),
  post((s) => s.cancelPickList('p1'), '/pick-lists/p1/cancel', {}),
  post((s) => s.shipPickList('p1'), '/pick-lists/p1/ship', {}),
  post((s) => s.createPackingList('p1'), '/pick-lists/p1/packing-list', {}),
  post((s) => s.calculatePacking(body), '/packing/calculate', body),
  get((s) => s.getPackingList('k1'), '/packing-lists/k1'),
  get((s) => s.getWaves(), '/waves'),
  post((s) => s.releaseWave(body), '/waves', body),
  get((s) => s.getWave('w1'), '/waves/w1'),
  post((s) => s.cancelWave('w1'), '/waves/w1/cancel', {}),
  post((s) => s.terminalAction('pick', body), '/terminal/pick', body),
  post((s) => s.createWarehouseLocation('h1', body), '/warehouses/h1/locations', body),
  get((s) => s.getWarehouseZones('h1'), '/warehouses/h1/zones'),
  patch((s) => s.updateZone('z1', body), '/zones/z1', body),
  patch((s) => s.updateBin('b1', body), '/bins/b1', body),
  get((s) => s.getTransferOrders(), '/transfer-orders'),
  post((s) => s.createTransferOrder(body), '/transfer-orders', body),
  get((s) => s.getTransferOrder('t1'), '/transfer-orders/t1'),
  post((s) => s.transitionTransferOrder('t1', 'ship'), '/transfer-orders/t1/ship', {}),
  get((s) => s.getCarriers(), '/carriers'),
  post((s) => s.createCarrier(input), '/carriers', body),
  post((s) => s.bookShipment(body), '/shipments', body),
  get((s) => s.getShipment('s1'), '/shipments/s1'),
  post((s) => s.addShipmentTrackingEvent('s1', body), '/shipments/s1/tracking', body),
  post((s) => s.refreshShipment('s1'), '/shipments/s1/refresh', {}),
  get((s) => s.getSafetySheets(), '/safety-sheets'),
  post((s) => s.createSafetySheet(body), '/safety-sheets', body),
  get((s) => s.getSafetySheetVersions('y1'), '/safety-sheets/y1/versions'),
  post((s) => s.addSafetySheetVersion('y1', body), '/safety-sheets/y1/versions', body),
  get((s) => s.getSafetySheetDeliveries('d1'), '/safety-sheets/deliveries/d1'),
  post((s) => s.sendSafetySheets('d1'), '/safety-sheets/deliveries/d1/send', {}),
  get((s) => s.getWeighbridgeVehicles(), '/weighbridge/vehicles'),
  post((s) => s.createWeighbridgeVehicle(body), '/weighbridge/vehicles', body),
  post((s) => s.recordWeighbridgeReading(body), '/weighbridge/readings', body),
  get((s) => s.getLatestWeighbridgeReading(), '/weighbridge/readings/latest'),
  get((s) => s.getWeighbridgeTickets(), '/weighbridge/tickets'),
  post((s) => s.openWeighbridgeTicket(body), '/weighbridge/tickets', body),
  post((s) => s.recordSecondWeighing('k1'), '/weighbridge/tickets/k1/second-weighing', {}),
  post((s) => s.billWeighbridgeTicket('k1'), '/weighbridge/tickets/k1/bill', {}),
  get((s) => s.getPortalRequests(), '/portal-requests'),
  post((s) => s.approvePortalRequest('q1'), '/portal-requests/q1/approve', {}),
  post((s) => s.rejectPortalRequest('q1'), '/portal-requests/q1/reject', {}),
  get((s) => s.lookupWarranty({ serial: 'A' }), '/warranties/lookup', { serial: 'A' }),
  put((s) => s.recordSerialWarranty('n1', body), '/serials/n1/warranty', body),
  get((s) => s.getRepairOrders(), '/repair-orders'),
  post((s) => s.createRepairOrder(body), '/repair-orders', body),
  get((s) => s.getRepairOrder('r1'), '/repair-orders/r1'),
  post((s) => s.advanceRepairOrder('r1', { status: 'done' }), '/repair-orders/r1/status', {
    status: 'done',
  }),
  post((s) => s.addRepairOrderPart('r1', body), '/repair-orders/r1/parts', body),
  post((s) => s.invoiceRepairOrder('r1'), '/repair-orders/r1/invoice', {}),
]);

describeBlobCases('InventoryOpsApiService', InventoryOpsApiService, [
  ['/inventory/shipments/s1/label', (s) => s.getShipmentLabel('s1')],
  ['/inventory/safety-sheets/versions/v1/file', (s) => s.downloadSafetySheetVersion('v1')],
]);
