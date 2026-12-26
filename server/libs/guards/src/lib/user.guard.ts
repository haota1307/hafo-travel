import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';

import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  ACCESS_TOKEN_USE,
} from '@common/constants/access-token.constants';
import { MetadataKeys } from '@common/constants/common.constants';
import { Permissions } from '@common/decorators/permission.decorator';
import type { RequestContext } from '@common/interfaces/gateway/request-context.interface';

@Injectable()
export class UserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride(Permissions, [
      context.getHandler(),
      context.getClass(),
    ]);
    const options = this.reflector.getAllAndOverride<{ secured: boolean }>(
      MetadataKeys.SECURED,
      [context.getHandler(), context.getClass()],
    );

    if (options?.secured === false && !requiredPermissions?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestContext>();
    const token =
      /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(
        request.headers.authorization ?? '',
      )?.[1];

    if (!token) {
      throw new UnauthorizedException('Authentication is required');
    }

    let claims: Record<string, unknown>;

    try {
      claims = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Authentication is required');
    }

    const {
      sub,
      profileId,
      roleId,
      roleName,
      permissions,
      iat,
      exp,
      aud,
      tokenUse,
    } = claims;
    const now = Math.floor(Date.now() / 1000);

    if (
      aud !== ACCESS_TOKEN_AUDIENCE ||
      tokenUse !== ACCESS_TOKEN_USE ||
      typeof sub !== 'string' ||
      !sub.trim() ||
      typeof profileId !== 'string' ||
      !/^[a-f0-9]{24}$/.test(profileId) ||
      typeof roleId !== 'string' ||
      !/^[a-f0-9]{24}$/.test(roleId) ||
      typeof roleName !== 'string' ||
      !roleName.trim() ||
      !Array.isArray(permissions) ||
      !permissions.every((permission) => typeof permission === 'string') ||
      typeof iat !== 'number' ||
      !Number.isSafeInteger(iat) ||
      iat > now ||
      typeof exp !== 'number' ||
      !Number.isSafeInteger(exp) ||
      exp <= now ||
      exp - iat > ACCESS_TOKEN_MAX_AGE_SECONDS
    ) {
      throw new UnauthorizedException('Authentication is required');
    }

    request.authExpiresAt = exp * 1000;
    request[MetadataKeys.USER_DATA] = {
      userId: sub,
      profileId,
      role: { id: roleId, name: roleName },
      permissions,
    };

    return true;
  }
}
