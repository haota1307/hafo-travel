export function isPhoneNumber(value: string) {
  return (
    value.length <= 32 &&
    /^\+?[\d ().-]+$/.test(value) &&
    /^\d{7,15}$/.test(value.replace(/\D/g, ""))
  );
}
