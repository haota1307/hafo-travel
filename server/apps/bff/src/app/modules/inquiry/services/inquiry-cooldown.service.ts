import { randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Redis } from 'ioredis';

import { RedisProvider } from '@common/configuration/redis.config';
import { clientIpTracker } from '@common/configuration/throttler.config';
import { DEPARTURE_UNAVAILABLE } from '@common/constants/inquiry.constants';
import type {
  CreatePublicInquiryRequest,
  CreatePublicInquiryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  fingerprintCreateInput,
  IDEMPOTENCY_CONFLICT,
  IDEMPOTENCY_IN_PROGRESS,
} from '@common/utils/create-idempotency.util';
import { normalizeError } from '@common/utils/error.util';
import { RPC_TIMEOUT_MS } from '@common/utils/rpc.util';

const cooldownMs = 5 * 60 * 1000;
const leaseMs = RPC_TIMEOUT_MS + 1000;

const reserveCooldown = `
  local time = redis.call('TIME')
  local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
  local leasedUntil = now + tonumber(ARGV[4])
  local attempt = KEYS[2]

  if attempt and redis.call('EXISTS', attempt) == 1 then
    if redis.call('HGET', attempt, 'fingerprint') ~= ARGV[2] then
      return 'conflict'
    end
    if redis.call('HGET', attempt, 'committed') == '1' then
      return 'committed'
    end
    if tonumber(redis.call('HGET', attempt, 'leasedUntil')) > now then
      return 'pending'
    end

    redis.call('HSET', attempt, 'owner', ARGV[1], 'leasedUntil', leasedUntil)
    return 'accepted'
  end

  if not redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[3], 'NX') then
    return 'limited'
  end

  if attempt then
    redis.call('HSET', attempt, 'fingerprint', ARGV[2], 'ipKey', KEYS[1],
      'ipToken', ARGV[1], 'owner', ARGV[1], 'leasedUntil', leasedUntil)
    redis.call('PEXPIRE', attempt, ARGV[3])
  end
  return 'accepted'
`;

const settleCooldown = `
  local attempt = KEYS[2]
  local owner = ARGV[1]
  local outcome = ARGV[2]
  local ipKey = KEYS[1]
  local ipToken = owner

  if attempt then
    if redis.call('HGET', attempt, 'owner') ~= owner then
      return
    end
    ipKey = redis.call('HGET', attempt, 'ipKey')
    ipToken = redis.call('HGET', attempt, 'ipToken')
  end

  if outcome == 'failed' or (outcome == 'replayed' and ipToken == owner) then
    if redis.call('GET', ipKey) == ipToken then
      redis.call('DEL', ipKey)
    end
  end

  if attempt then
    if outcome == 'failed' or outcome == 'replayed' then
      redis.call('DEL', attempt)
    elseif outcome == 'uncertain' then
      redis.call('HSET', attempt, 'leasedUntil', '0')
    else
      redis.call('HSET', attempt, 'committed', '1')
    end
  end
`;

type CooldownOutcome = 'committed' | 'replayed' | 'failed' | 'uncertain';

@Injectable()
export class InquiryCooldownService {
  private readonly logger = new Logger(InquiryCooldownService.name);
  private readonly redis: Redis;
  private readonly trackIp = clientIpTracker();

  constructor(provider: RedisProvider) {
    this.redis = provider.createClient();
  }

  async submit(
    request: Request,
    input: CreatePublicInquiryRequest,
    submit: (
      input: CreatePublicInquiryRequest,
      replayOnly: boolean,
    ) => Promise<CreatePublicInquiryResponse>,
  ) {
    const { idempotencyKey, ...payload } = input;
    const ipKey = `inquiry:submit:${this.trackIp(request)}`;
    const keys = idempotencyKey
      ? [ipKey, `inquiry:attempt:${idempotencyKey}`]
      : [ipKey];
    const token = randomUUID();
    const reservation = await this.redis.eval(
      reserveCooldown,
      keys.length,
      ...keys,
      token,
      idempotencyKey ? fingerprintCreateInput(payload) : '',
      cooldownMs,
      leaseMs,
    );

    if (reservation === 'conflict') {
      throw new ConflictException(IDEMPOTENCY_CONFLICT);
    }
    if (reservation !== 'accepted') {
      if (idempotencyKey) {
        try {
          const { id } = await submit(input, true);

          return { id };
        } catch (error) {
          if (normalizeError(error).statusCode !== 404) {
            throw error;
          }
        }
      }
      if (reservation === 'pending') {
        throw new ConflictException(IDEMPOTENCY_IN_PROGRESS);
      }

      throw new ThrottlerException();
    }

    let result: CreatePublicInquiryResponse;

    try {
      result = await submit(input, false);
    } catch (error) {
      const { statusCode, message } = normalizeError(error);
      const rejected =
        statusCode === 400 ||
        (statusCode === 409 &&
          (message === DEPARTURE_UNAVAILABLE ||
            message === IDEMPOTENCY_CONFLICT));

      await this.settle(keys, token, rejected ? 'failed' : 'uncertain');

      throw error;
    }

    if (result.notSaved) {
      await this.settle(keys, token, 'failed');

      throw new InternalServerErrorException();
    }
    if (idempotencyKey) {
      await this.settle(
        keys,
        token,
        result.replayed ? 'replayed' : 'committed',
      );
    }

    return { id: result.id };
  }

  private async settle(
    keys: string[],
    token: string,
    outcome: CooldownOutcome,
  ) {
    try {
      await this.redis.eval(
        settleCooldown,
        keys.length,
        ...keys,
        token,
        outcome,
      );
    } catch {
      this.logger.warn('Unable to settle the inquiry cooldown');
    }
  }
}
