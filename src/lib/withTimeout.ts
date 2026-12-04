export const REQUEST_TIMEOUT_MESSAGE = 'Connection interrupted — tap to retry';

export class RequestTimeoutError extends Error {
  readonly isTimeout = true;
  constructor(message = REQUEST_TIMEOUT_MESSAGE) {
    super(message);
    this.name = 'RequestTimeoutError';
  }
}

export function isTimeoutError(error: unknown): error is RequestTimeoutError {
  return error instanceof RequestTimeoutError;
}

/** Races a request against a deadline so flaky gym Wi-Fi never leaves a spinner stuck. */
export async function withTimeout<T>(task: PromiseLike<T>, ms = 10_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RequestTimeoutError()), ms);
  });
  try {
    return await Promise.race([Promise.resolve(task), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}