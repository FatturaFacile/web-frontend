import { firstValueFrom, Observable } from 'rxjs';
import { DairyEnvelope } from '@core';
import { DAIRY_OK, DairyOutcome, failureOf } from './dairy-cheese.util';

/** The result of a write: the outcome the screens bind and the data the API answered (null on a failure). */
export interface Attempt<T> {
  outcome: DairyOutcome;
  data: T | null;
}

/** Runs an API call and folds the answer or the problem into an `Attempt`; it never throws. */
export async function attempt<T>(call: Observable<DairyEnvelope<T>>): Promise<Attempt<T>> {
  try {
    const response = await firstValueFrom(call);
    return { outcome: DAIRY_OK, data: response.data };
  } catch (error) {
    return { outcome: await failureOf(error), data: null };
  }
}
