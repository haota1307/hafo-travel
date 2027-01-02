import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession } from 'mongoose';

import {
  SiteSettingsDestination,
  type SiteSettingsDocument,
  type SiteSettingsModel,
} from '@common/schemas/site-settings.schema';

const settingsId = 'site-settings';

@Injectable()
export class SiteSettingsRepository {
  constructor(
    @InjectModel(SiteSettingsDestination.name)
    private readonly settingsModel: SiteSettingsModel,
  ) {}

  get() {
    return this.settingsModel.findById(settingsId).lean().exec();
  }

  update(
    version: number,
    settings: Pick<
      SiteSettingsDocument,
      'assistant' | 'values' | 'logo' | 'favicon' | 'sharingImage'
    >,
    session: ClientSession,
  ) {
    return this.settingsModel
      .findOneAndUpdate(
        { _id: settingsId, version },
        { $set: { ...settings, version: version + 1 } },
        {
          session,
          upsert: version === 0,
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .lean()
      .exec();
  }
}
