import {
  Controller,
  Get,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { Authorization } from '@common/decorators/authorization.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import type { RequestContext } from '@common/interfaces/gateway/request-context.interface';
import { NotificationEventsService } from '@bff/notification/services/notification-events.service';

@ApiTags('Notifications')
@Authorization({ secured: true })
@Controller('notifications/events')
export class NotificationEventsController {
  constructor(private readonly events: NotificationEventsService) {}

  @Get()
  stream(
    @UserData() actor: AuthenticatedActor,
    @Req() request: RequestContext,
    @Res() response: Response,
  ) {
    const lifetimeMs = Math.min(
      120_000,
      (request.authExpiresAt ?? 0) - Date.now(),
    );

    if (lifetimeMs <= 0) {
      throw new UnauthorizedException('Authentication is required');
    }
    if (response.destroyed) {
      return;
    }

    response.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders();

    const subscription = this.events.watch(actor.userId, lifetimeMs).subscribe({
      next: (event) => {
        if (!response.write(event)) {
          response.end();
        }
      },
      complete: () => response.end(),
    });

    response.once('close', () => subscription.unsubscribe());
  }
}
