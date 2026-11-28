import { BE_OK, BeOutcome, failureOf } from './beekeeping.util';

/** The outcome of a write together with the value it answered (null when it failed). */
export type BeResult<T> = BeOutcome & { value: T | null };

/** Runs a call and turns its failure into an outcome the screens can show; it never throws. */
export async function attempt<T>(call: () => Promise<T>): Promise<BeResult<T>> {
  try {
    return { ...BE_OK, value: await call() };
  } catch (error) {
    return { ...(await failureOf(error)), value: null };
  }
}
