import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { SiteSettingsController } from '@bff/site-settings/controllers/site-settings.controller';

it('keeps assistant limits out of public settings and returns them to the dashboard', async () => {
  const assistant = {
    guestDailyLimit: 10,
    guestPerMinute: 4,
    guestIpDailyLimit: 40,
    userDailyLimit: 50,
    userPerMinute: 10,
  };
  const getSiteSettings = () => of({ settings: { version: 1, assistant } });
  const module = await Test.createTestingModule({
    controllers: [SiteSettingsController],
    providers: [
      {
        provide: GRPC_SERVICES.IDENTITY_SERVICE,
        useValue: { getService: () => ({ getSiteSettings }) },
      },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');

  try {
    const url = (await app.getUrl()) + '/site-settings';
    expect(await (await fetch(url)).json()).toEqual({ version: 1 });
    expect(await (await fetch(url + '/admin')).json()).toEqual({
      version: 1,
      assistant,
    });
  } finally {
    await app.close();
  }
});
