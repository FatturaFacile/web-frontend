import { ErrorHandler, inject } from '@angular/core';
import { SiemErrorReporter } from './siem-error-reporter';
import { TelemetryService } from './telemetry.service';

/**
 * Sends every unhandled error to the active span (scrubbed) and to the SIEM technical log, and keeps Angular's default behaviour of
 * logging it.
 */
export class TelemetryErrorHandler implements ErrorHandler {
  private readonly telemetry = inject(TelemetryService);
  private readonly siem = inject(SiemErrorReporter, { optional: true });

  handleError(error: unknown): void {
    try {
      this.telemetry.recordError(error);
    } catch {
      // Reporting must never raise a second error.
    }
    try {
      this.siem?.report(error);
    } catch {
      // Same for the SIEM log.
    }
    console.error(error);
  }
}
