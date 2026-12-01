import { Controller, Get } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { clientIpTracker } from '../src/lib/throttler.config';

@Controller()
class TestController {
  @Get()
  read() {
    return 'ok';
  }
}

describe('per-client rate limit', () => {
  it.each([
    ['127.0.0.1', 200],
    ['', 429],
  ] as const)(
    'handles different clients with trusted Next IPs "%s"',
    async (proxies, secondClientStatus) => {
      const module = await Test.createTestingModule({
        imports: [
          ThrottlerModule.forRoot([
            { ttl: 60000, limit: 1, getTracker: clientIpTracker(proxies) },
          ]),
        ],
        controllers: [TestController],
        providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
      }).compile();
      const app = module.createNestApplication();

      try {
        await app.listen(0, '127.0.0.1');
        const url = await app.getUrl();
        const read = async (ip: string) => {
          const response = await fetch(url, {
            headers: { 'X-Forwarded-For': ip },
          });
          await response.text();

          return response.status;
        };

        expect(await read('192.0.2.10')).toBe(200);
        expect(await read('192.0.2.10')).toBe(429);
        expect(await read('192.0.2.11')).toBe(secondClientStatus);
      } finally {
        await app.close();
      }
    },
  );
});
