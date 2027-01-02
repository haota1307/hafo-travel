import { randomUUID, createHash } from 'node:crypto';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request, Response } from 'express';
import type { ClientGrpc } from '@nestjs/microservices';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { RedisProvider } from '@common/configuration/redis.config';
import { defaultAssistantLimits } from '@common/constants/assistant-limits';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { clientIpTracker } from '@common/configuration/throttler.config';
import {
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ConfigService } from '@nestjs/config';

const admit = `
local function count(key)
 return tonumber(redis.call('GET',key) or 0)
end
local function add(key,ttl)
 if redis.call('INCR',key)==1 then redis.call('EXPIRE',key,ttl) end
end
local function retry(key)
 return -math.max(1,math.ceil(redis.call('PTTL',key)/1000))
end
if count(KEYS[2])>=tonumber(ARGV[2]) then return retry(KEYS[2]) end
if redis.call('EXISTS',KEYS[1])==1 then return 429 end
local over=count(KEYS[3])>=tonumber(ARGV[3])
if ARGV[5]=='user' then
 if over then return 429 end
else
 if over or count(KEYS[4])>=tonumber(ARGV[4]) then
  if ARGV[5]=='paced' then
   local key=count(KEYS[4])>=tonumber(ARGV[4]) and KEYS[7] or KEYS[6]
   if not redis.call('SET',key,'1','EX',60,'NX') then return retry(key) end
  elseif ARGV[5]=='verified' then
   redis.call('SET',KEYS[5],'1','EX',900)
  elseif redis.call('EXISTS',KEYS[5])==0 then
   return 428
  end
 end
 add(KEYS[4],172800)
end
redis.call('SET',KEYS[1],ARGV[1],'EX',50)
add(KEYS[2],60)
add(KEYS[3],172800)
return 200
`;

@Injectable()
export class ChatAccess {
  private readonly redis;
  private readonly address = clientIpTracker();

  constructor(
    private readonly config: ConfigService,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identity: ClientGrpc,
    redis: RedisProvider,
  ) {
    this.redis = redis.createClient({
      maxRetriesPerRequest: 1,
      commandTimeout: 2000,
    });
  }

  async enter(
    request: Request,
    response: Response,
    context: GrpcReadContext,
    userId?: string,
  ) {
    const service = this.identity.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
    const { settings } = await requestGrpcReadData(
      service.getSiteSettings,
      {},
      context,
    );
    const limits = settings?.assistant ?? defaultAssistantLimits;
    const ip = createHash('sha256').update(this.address(request)).digest('hex');
    const session = request.get('x-guest-id');
    const owner = userId
      ? 'user:' + userId
      : 'guest:' + (session && isUUID(session, '4') ? session : ip);
    const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const id = randomUUID();
    const keys = [
      'chat:active:' + owner,
      'chat:minute:' + owner,
      'chat:' + day + ':' + owner,
      'chat:' + day + ':ip:' + ip,
      'chat:verified:' + owner + ':' + ip,
      'chat:pace:' + owner,
      'chat:pace:ip:' + ip,
    ];
    const check = (mode: string) =>
      this.redis.eval(
        admit,
        keys.length,
        ...keys,
        id,
        userId ? limits.userPerMinute : limits.guestPerMinute,
        userId ? limits.userDailyLimit : limits.guestDailyLimit,
        limits.guestIpDailyLimit,
        mode,
      );
    const secret = this.config.get<string>('TURNSTILE_SECRET_KEY');
    let status = await check(userId ? 'user' : secret ? 'guest' : 'paced');

    if (status === 428 && secret) {
      const token = request.get('x-turnstile-token');

      if (token && token.length <= 2048) {
        const verification = await fetch(
          'https://challenges.cloudflare.com/turnstile/v0/siteverify',
          {
            method: 'POST',
            body: new URLSearchParams({ secret, response: token }),
            signal: AbortSignal.timeout(5000),
          },
        );

        if (verification.ok) {
          const result = (await verification.json()) as {
            success: boolean;
            action?: string;
          };

          if (result.success && result.action === 'chat') {
            status = await check('verified');
          }
        }
      }
    }
    if (typeof status === 'number' && status < 0) {
      response.setHeader('Retry-After', String(-status));
    }

    if (status !== 200) {
      throw new HttpException('CHAT_BUSY', status === 428 ? 428 : 429);
    }

    const release = () => {
      void this.redis
        .eval(
          "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end",
          1,
          keys[0],
          id,
        )
        .catch(() => undefined);
    };
    response.once('close', release);

    if (response.destroyed) {
      release();
      throw new HttpException('CHAT_CLOSED', 499);
    }
  }
}
