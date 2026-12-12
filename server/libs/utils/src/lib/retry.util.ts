import { GatewayTimeoutException, HttpException } from '@nestjs/common';
import {
  defer,
  firstValueFrom,
  Observable,
  retry,
  takeUntil,
  throwError,
  timeout,
  timer,
} from 'rxjs';

export const REQUEST_TIMEOUT_MS = 10_000;

type ReadRetryOptions = {
  deadline?: Date | number;
  signal?: AbortSignal;
  timeoutMs?: number;
  retryOwned?: boolean;
  isTransient: (error: unknown) => boolean;
};

export function requestWithDeadline<T>(
  operation: (deadline: number) => Observable<T>,
  {
    deadline: incomingDeadline,
    signal,
    timeoutMs = REQUEST_TIMEOUT_MS,
    maxRetries,
    isTransient,
  }: ReadRetryOptions & { maxRetries: 0 | 1 | 2 },
): Observable<T> {
  return defer(() => {
    const now = Date.now();
    const deadline = Math.min(
      now + timeoutMs,
      incomingDeadline instanceof Date
        ? incomingDeadline.getTime()
        : (incomingDeadline ?? Infinity),
    );
    const timedOut = () =>
      new GatewayTimeoutException('Service request timed out');
    const remaining = deadline - now;

    if (remaining <= 0) {
      throw timedOut();
    }

    const request = defer(() => {
      if (Date.now() >= deadline) {
        throw timedOut();
      }

      return operation(deadline);
    }).pipe(
      retry({
        count: maxRetries,
        delay(error: unknown, attempt) {
          const delay = attempt * 100;

          if (Date.now() + delay >= deadline || !isTransient(error)) {
            return throwError(() => error);
          }

          return timer(delay);
        },
      }),
      timeout({ first: remaining, with: () => throwError(timedOut) }),
    );

    if (!signal) {
      return request;
    }

    const cancelled = new Observable<never>((subscriber) => {
      const cancel = () =>
        subscriber.error(new HttpException('Request cancelled', 499));

      if (signal.aborted) {
        cancel();

        return;
      }

      signal.addEventListener('abort', cancel, { once: true });

      return () => signal.removeEventListener('abort', cancel);
    });

    return request.pipe(takeUntil(cancelled));
  });
}

export function retryRead<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: ReadRetryOptions,
): Promise<T> {
  return firstValueFrom(
    requestWithDeadline(
      () =>
        new Observable<T>((subscriber) => {
          const controller = new AbortController();
          operation(controller.signal).then(
            (value) => {
              subscriber.next(value);
              subscriber.complete();
            },
            (error: unknown) => subscriber.error(error),
          );

          return () => controller.abort();
        }),
      { ...options, maxRetries: options.retryOwned ? 0 : 2 },
    ),
  );
}
