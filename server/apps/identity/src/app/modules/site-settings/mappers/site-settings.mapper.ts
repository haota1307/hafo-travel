import { settingsActions } from '@common/constants/audit/settings';
import type { SiteSettings } from '@common/interfaces/grpc/identity/v1/identity';
import type { SiteSettingsDocument } from '@common/schemas/site-settings.schema';

export function changedSettingsFields(
  current: SiteSettingsDocument | null,
  updated: SiteSettingsDocument,
) {
  const fields = settingsActions['settings.update'].fields;
  const names = Object.keys(fields) as Array<keyof typeof fields>;

  return names
    .filter((name) => {
      if (name === 'assistant') {
        return Object.entries(updated.assistant ?? {}).some(
          ([key, value]) =>
            Reflect.get(current?.assistant ?? {}, key) !== value,
        );
      }

      if (name === 'logo' || name === 'favicon' || name === 'sharingImage') {
        return current?.[name]?.mediaId !== updated[name]?.mediaId;
      }

      return (current?.values[name] ?? '') !== updated.values[name];
    })
    .map((name) => ({ name }));
}

export function siteSettingsProfileMapper({
  assistant,
  version,
  values,
  logo,
  favicon,
  sharingImage,
}: SiteSettingsDocument): SiteSettings {
  return {
    assistant,
    version,
    values,
    logo: logo ?? undefined,
    favicon: favicon ?? undefined,
    sharingImage: sharingImage ?? undefined,
  };
}
