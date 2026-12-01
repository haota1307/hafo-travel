import {
  getMediaFileMimeType,
  mediaImageMimeType,
  mediaUploadMaxBytes,
} from "@/features/media/media-file";
import { getApiErrorCode } from "@/lib/api-error";

import type { SiteSettingsImageField } from "./site-settings.schema";

const { jpg, png, webp, svg, ico } = mediaImageMimeType;
const sharingImageTypes = [jpg, png, webp];
const logoTypes = [...sharingImageTypes, svg];
const imageFields = {
  logo: { types: logoTypes, errorKey: "images.invalidBrandType" },
  favicon: {
    types: [...logoTypes, ico],
    errorKey: "images.invalidFaviconType",
  },
  sharingImage: { types: sharingImageTypes, errorKey: "images.invalidType" },
} as const satisfies Record<
  SiteSettingsImageField,
  { types: readonly string[]; errorKey: string }
>;

export function getSiteSettingsImageAccept(field: SiteSettingsImageField) {
  const { types } = imageFields[field];

  return (field === "favicon" ? [...types, ".ico"] : types).join(",");
}

export function getSiteSettingsImageError(
  field: SiteSettingsImageField,
  file: File,
) {
  const { types, errorKey } = imageFields[field];
  const mimeType = getMediaFileMimeType(file);

  if (!types.some((type) => type === mimeType)) {
    return errorKey;
  }
  if (file.size < 1 || file.size > mediaUploadMaxBytes) {
    return "images.invalidSize";
  }
}

export function getSiteSettingsSaveError(error: unknown) {
  switch (getApiErrorCode(error)) {
    case "SITE_SETTINGS_CHANGED":
      return "changed";
    case "SITE_SETTINGS_IMAGE_NOT_READY":
      return "imageNotReady";
    case "SITE_SETTINGS_LOGO_FORMAT":
      return imageFields.logo.errorKey;
    case "SITE_SETTINGS_SHARING_IMAGE_FORMAT":
      return imageFields.sharingImage.errorKey;
    default:
      return "saveFailed";
  }
}
