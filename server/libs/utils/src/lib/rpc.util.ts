import {
  Metadata,
  type CallOptions,
  type ServerUnaryCall,
} from '@grpc/grpc-js';
import { HttpException } from '@nestjs/common';
import {
  catchError,
  defer,
  firstValueFrom,
  type Observable,
  throwError,
} from 'rxjs';

import { normalizeError } from './error.util';
import { REQUEST_TIMEOUT_MS, requestWithDeadline } from './retry.util';
import { getProcessId } from './string.util';

export const RPC_TIMEOUT_MS = REQUEST_TIMEOUT_MS;
export const PROCESS_ID_METADATA = 'x-process-id';

const RETRY_OWNER_METADATA = 'x-retry-owned';

export type GrpcCallContext = {
  processId?: string;
  deadline?: Date | number;
  signal?: AbortSignal;
  retryOwned?: boolean;
};

export type GrpcReadContext = GrpcCallContext & {
  onAttempt?: () => void;
  maxRetries?: 0 | 1 | 2;
  retryStatuses?: readonly number[];
};

type GrpcUnary<TInput, TResult> = (
  request: TInput,
  metadata?: Metadata,
  options?: CallOptions,
) => Observable<TResult>;

export function grpcCallContext(
  metadata: Metadata,
  call?: Pick<ServerUnaryCall<unknown, unknown>, 'getDeadline'> &
    Partial<Pick<ServerUnaryCall<unknown, unknown>, 'cancelled' | 'once'>>,
): GrpcCallContext {
  const processId = metadata.get(PROCESS_ID_METADATA)[0];
  let signal: AbortSignal | undefined;

  if (call?.once) {
    const controller = new AbortController();

    if (call.cancelled) {
      controller.abort();
    } else {
      call.once('cancelled', () => controller.abort());
    }

    signal = controller.signal;
  }

  return {
    processId:
      typeof processId === 'string' && processId ? processId : getProcessId(),
    deadline: call?.getDeadline(),
    signal,
    retryOwned: metadata.get(RETRY_OWNER_METADATA)[0] === '1',
  };
}

export function requestGrpc<TInput, TResult>(
  method: GrpcUnary<TInput, TResult>,
  request: TInput,
  context: GrpcCallContext = {},
  timeoutMs = RPC_TIMEOUT_MS,
): Observable<TResult> {
  return requestGrpcRead(
    method,
    request,
    { ...context, maxRetries: 0 },
    timeoutMs,
  );
}

export function requestGrpcRead<TInput, TResult>(
  method: GrpcUnary<TInput, TResult>,
  request: TInput,
  context: GrpcReadContext = {},
  timeoutMs = RPC_TIMEOUT_MS,
): Observable<TResult> {
  return defer(() => {
    const metadata = new Metadata();
    const maxRetries = context.maxRetries ?? (context.retryOwned ? 0 : 2);
    metadata.set(PROCESS_ID_METADATA, context.processId || getProcessId());

    if (context.retryOwned || maxRetries > 0) {
      metadata.set(RETRY_OWNER_METADATA, '1');
    }

    return requestWithDeadline(
      (deadline) => {
        context.onAttempt?.();

        return method(request, metadata, { deadline });
      },
      {
        ...context,
        maxRetries,
        timeoutMs,
        isTransient(error) {
          const { statusCode } = normalizeError(error);

          return (context.retryStatuses ?? [408, 502, 503, 504]).includes(
            statusCode,
          );
        },
      },
    );
  }).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpException) {
        return throwError(() => error);
      }

      const { statusCode, message } = normalizeError(error);

      return throwError(
        () => new HttpException({ statusCode, message }, statusCode),
      );
    }),
  );
}

export function requestGrpcData<TInput, TResult>(
  method: GrpcUnary<TInput, TResult>,
  request: TInput,
  context: GrpcCallContext = {},
  timeoutMs = RPC_TIMEOUT_MS,
): Promise<TResult> {
  return firstValueFrom(requestGrpc(method, request, context, timeoutMs));
}

export function requestGrpcReadData<TInput, TResult>(
  method: GrpcUnary<TInput, TResult>,
  request: TInput,
  context: GrpcReadContext = {},
  timeoutMs = RPC_TIMEOUT_MS,
): Promise<TResult> {
  return firstValueFrom(requestGrpcRead(method, request, context, timeoutMs));
}
