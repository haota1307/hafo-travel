export const ACCOUNT_FULL_NAME_MAX_LENGTH = 201;

export function isAccountFullNameValid(fullName: string) {
  return (
    fullName.length > 0 && [...fullName].length <= ACCOUNT_FULL_NAME_MAX_LENGTH
  );
}
