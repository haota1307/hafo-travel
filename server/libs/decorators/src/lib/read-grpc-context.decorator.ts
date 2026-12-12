import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';

import type { RequestContext } from '@common/interfaces/gateway/request-context.interface';
import { RPC_TIMEOUT_MS, type GrpcReadContext } from '@common/utils/rpc.util';

const READ_BUDGET_HEADER = 'x-read-retry-budget-ms';

export const ReadGrpcContext = createParamDecorator(
  (_: unknown, context: ExecutionContext): GrpcReadContext => {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestContext>();
    const response = http.getResponse<Response>();
    const budgetHeader = request.get(READ_BUDGET_HEADER);
    const budget =
      budgetHeader && /^\d+$/.test(budgetHeader) ? Number(budgetHeader) : NaN;
    const browserOwnsRetry = Number.isSafeInteger(budget);
    const timeout = browserOwnsRetry
      ? Math.min(budget, RPC_TIMEOUT_MS)
      : RPC_TIMEOUT_MS;
    const controller = new AbortController();

    if (response.destroyed) {
      controller.abort();
    } else {
      response.once('close', () => {
        if (!response.writableEnded) {
          controller.abort();
        }
      });
    }

    return {
      processId: request.processId,
      deadline: (request.startTime ?? Date.now()) + timeout,
      signal: controller.signal,
      maxRetries: browserOwnsRetry ? 0 : 1,
      retryOwned: true,
    };
  },
);
