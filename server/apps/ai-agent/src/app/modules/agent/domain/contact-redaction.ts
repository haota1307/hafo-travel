const emailInText = /[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/gu;
const phoneNumberInText =
  /(?<![\p{L}\d-])(?:\+\d{1,3}[\s.-]?)?(?:\(?\d\)?[ .-]?){8,13}\d(?![\p{L}\d-])/gu;

export function redact(text: string) {
  return text
    .replace(emailInText, '[email]')
    .replace(phoneNumberInText, '[phone]');
}

export function safeJson(value: unknown) {
  return JSON.stringify(value, (_key, field) =>
    typeof field === 'string' ? redact(field) : field,
  );
}
