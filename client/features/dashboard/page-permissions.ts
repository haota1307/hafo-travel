import {
  dashboardPages,
  dashboardPermission,
  pageActions,
  type Destination,
} from "./permissions.generated";

export function getPagePermissions(
  page: Destination,
  permissions: readonly string[],
) {
  const grants = new Set(permissions);
  const { read = [], details = [] } = dashboardPages[page];
  const { create, edit, delete: remove } = pageActions(page);
  const canView =
    grants.has(dashboardPermission(page)) &&
    read.every((code) => grants.has(code));

  function can(code: string) {
    return (
      canView &&
      grants.has(code) &&
      (create.includes(code) || edit.includes(code) || remove.includes(code))
    );
  }

  return {
    canView,
    canViewDetails: canView && details.every((code) => grants.has(code)),
    canCreate: create.length > 0 && create.every(can),
    canEdit: edit.length > 0 && edit.every(can),
    canDelete: remove.length > 0 && remove.every(can),
    can,
  };
}
