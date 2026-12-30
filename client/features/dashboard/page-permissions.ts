import {
  catalogTabs,
  dashboardPages,
  dashboardPermission,
  pageActions,
  type CatalogTab,
  type Destination,
} from "./permissions.generated";

export function getPagePermissions(
  page: Destination,
  permissions: readonly string[],
  tab?: CatalogTab,
) {
  const grants = new Set(permissions);
  const { read = [], details = [] } = dashboardPages[page];
  const { view, create, edit, delete: remove } = pageActions(page, tab);
  const hasCatalogAccess =
    page !== "catalogs" ||
    (tab
      ? view.every((code) => grants.has(code))
      : catalogTabs.some((item) =>
          pageActions(page, item).view.every((code) => grants.has(code)),
        ));
  const canView =
    grants.has(dashboardPermission(page)) &&
    hasCatalogAccess &&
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
