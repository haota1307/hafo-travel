import type { SiteSettings } from '@common/interfaces/grpc/identity/v1/identity';
import type { SiteSettingsDocument } from '@common/schemas/site-settings.schema';

export function siteSettingsProfileMapper({
  version,
  values,
  logo,
  favicon,
  sharingImage,
}: SiteSettingsDocument): SiteSettings {
  return {
    version,
    values,
    logo: logo ?? undefined,
    favicon: favicon ?? undefined,
    sharingImage: sharingImage ?? undefined,
  };
}
