export const locales = ['vi', 'en'] as const;

export type TourLocale = (typeof locales)[number];

export const maxTourSlugLength = 120;

export const maxTourDuration = 365;

export const maxUnsignedInteger = 4_294_967_295;

export const tourSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const reservedTourSlugs = new Set([
  'account',
  'api',
  'auth',
  'contacts',
  'dashboard',
  'en',
  'experiences',
  'privacy-policy',
  'template',
  'terms-and-conditions',
  'vi',
  '7-day-mystic-mountain-retreat-in-romania',
  'retreat',
  'photography-retreat-tour-in-magical-morocco',
  'morocco-holiday-desert-moon',
  '8-day-juice-detox-retreat-in-portugal',
  '7-day-solo-travelers-retreat-fun-in-bali',
  'coaches',
  'trai-nghiem',
]);
