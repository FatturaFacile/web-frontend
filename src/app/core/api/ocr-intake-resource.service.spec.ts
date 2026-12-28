import { OcrIntakeResourceService } from './ocr-intake-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('OcrIntakeResourceService', OcrIntakeResourceService, [
  ['POST', '/ocr-inbox/capture', '/ocr-inbox/capture'],
  ['POST', '/ocr-inbox/documents', '/ocr-inbox/documents'],
]);
