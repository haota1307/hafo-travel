export const ACCOUNT_FULL_NAME_MAX_LENGTH = 201;

export function isAccountFullNameValid(fullName: string) {
  return (
    fullName.length > 0 && [...fullName].length <= ACCOUNT_FULL_NAME_MAX_LENGTH
  );
}

export type AccountName = {
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
};

export function getAccountFullName({
  fullName,
  firstName,
  lastName,
}: AccountName) {
  return (
    fullName?.trim() ||
    [lastName?.trim(), firstName?.trim()].filter(Boolean).join(' ')
  );
}
