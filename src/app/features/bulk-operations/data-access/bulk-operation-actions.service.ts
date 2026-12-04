import { inject, Injectable } from '@angular/core';
import { downloadBlob } from '@shared/utils/download-blob';
import { firstValueFrom } from 'rxjs';
import { fileNameFor } from '../bulk-operations.util';
import { BulkFileFormat, BulkOperation } from '../models/bulk-operations.models';
import { BulkOperationsApi } from './bulk-operations-api.service';

/** File downloads and rollback of an operation, shared by the history table, the detail drawer and the wizard. */
@Injectable({ providedIn: 'root' })
export class BulkOperationActions {
  private readonly api = inject(BulkOperationsApi);

  async downloadErrorReport(operation: BulkOperation, format: BulkFileFormat): Promise<void> {
    const blob = await firstValueFrom(this.api.downloadErrorReport(operation.id, format));
    downloadBlob(blob, `${fileNameFor(operation.id, operation.file_name, 'errors')}.${format}`);
  }

  async downloadOutput(operation: BulkOperation): Promise<void> {
    const blob = await firstValueFrom(this.api.downloadOutput(operation.id));
    downloadBlob(blob, operation.file_name ?? `bulk-${operation.id}-export`);
  }

  async downloadTemplate(
    entity: string,
    format: BulkFileFormat,
    delimiter: string,
    bom: boolean,
    locale: string,
  ): Promise<void> {
    const blob = await firstValueFrom(
      this.api.downloadTemplate(entity, format, delimiter, bom, locale),
    );
    downloadBlob(blob, `${entity}-template.${format}`);
  }

  rollback(operation: BulkOperation): Promise<BulkOperation> {
    return firstValueFrom(this.api.rollback(operation.id));
  }
}
