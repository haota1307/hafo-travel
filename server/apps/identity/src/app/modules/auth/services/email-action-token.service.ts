import { createHmac, randomUUID } from 'node:crypto';

import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type {
  EmailAction,
  EmailActionClaims,
} from '@common/schemas/email-outbox.schema';

import type { AuthConfiguration } from '@identity/config/auth.configuration';
import { EmailOutboxRepository } from '@identity/email-outbox/repositories/email-outbox.repository';

export type { EmailAction };

const EMAIL_ACTION_TTL_SECONDS = 1800;

@Injectable()
export class EmailActionTokenService {
  private readonly key: Buffer;

  constructor(
    private readonly jwt: JwtService,
    configuration: ConfigService,
    @Optional() private readonly outbox?: EmailOutboxRepository,
  ) {
    const { RF_TOKEN_KEY } =
      configuration.getOrThrow<AuthConfiguration>('AUTH_CONFIG');
    this.key = createHmac('sha256', RF_TOKEN_KEY)
      .update('identity/email-actions/v1')
      .digest();
  }

  issue(
    action: EmailAction,
    subject: string,
    claims: EmailActionClaims = {},
    delivery?: { requestId: string; startedAt: Date },
  ) {
    return this.jwt.signAsync(
      {
        ...claims,
        version: claims.version ?? '',
        jti: randomUUID(),
        ...(delivery && {
          deliveryId: delivery.requestId,
          iat: Math.floor(delivery.startedAt.getTime() / 1000),
        }),
      },
      {
        secret: this.key,
        algorithm: 'HS256',
        audience: action,
        subject,
        expiresIn: EMAIL_ACTION_TTL_SECONDS,
      },
    );
  }

  async read(action: EmailAction, token: string) {
    const claims = await this.jwt
      .verifyAsync<{
        sub: string;
        version: string;
        email?: string;
        customer?: boolean;
        deliveryId?: string;
      }>(token, {
        secret: this.key,
        algorithms: ['HS256'],
        audience: action,
        maxAge: EMAIL_ACTION_TTL_SECONDS,
      })
      .catch(() => undefined);

    if (
      typeof claims?.sub !== 'string' ||
      !claims.sub ||
      typeof claims.version !== 'string'
    ) {
      throw new BadRequestException('Invalid or expired link');
    }

    const isSuperseded = claims.deliveryId
      ? !(await this.outbox?.validLink(action, claims.sub, claims.deliveryId))
      : await this.outbox?.hasCurrentLegacyReplacement(
          action,
          claims.sub,
          claims.email,
        );

    if (isSuperseded) {
      throw new BadRequestException('Invalid or expired link');
    }

    return claims;
  }
}
