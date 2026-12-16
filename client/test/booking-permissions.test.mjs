import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const {
  applyPermissionChanges,
  canApplyPermissionChanges,
  getPermissionRows,
  getPermissionSelection,
} = await import("../features/roles/role-permissions.ts");
const { PermissionMatrix } =
  await import("../features/roles/components/permission-matrix.tsx");
const permissions = [
  "booking.get_all",
  "booking.create",
  "booking.update",
  "booking.confirm",
  "booking.cancel",
  "booking.change_departure",
  "booking.adjust_price",
];

test("booking access can be completed and revoked without touching obsolete permissions", () => {
  const view = "UI:dashboard/bookings";
  const legacy = "UI:dashboard/tour-quotes";
  const current = [legacy, view];
  const catalog = new Set([view, ...permissions]);
  const changes = new Map([[view, true]]);

  assert.equal(getPermissionSelection([view], new Set(current)).partial, true);
  assert.equal(canApplyPermissionChanges(changes, catalog), true);

  const next = applyPermissionChanges(current, changes);

  assert.deepEqual(next, [...current, "booking.get_all"]);
  assert.equal(getPermissionSelection([view], new Set(next)).checked, true);

  changes.set(view, false);
  assert.equal(canApplyPermissionChanges(changes, catalog), true);
  assert.deepEqual(applyPermissionChanges(next, changes), [legacy]);
  assert.equal(
    canApplyPermissionChanges(new Map([[legacy, true]]), catalog),
    false,
  );
  assert.equal(
    canApplyPermissionChanges(new Map([[view, true]]), new Set([view])),
    false,
  );
});

test("booking operations share Edit without adding global permission columns", () => {
  const catalog = new Set(["UI:dashboard/bookings", ...permissions]);
  const row = getPermissionRows(catalog).find(
    ({ page }) => page === "bookings",
  );

  assert.deepEqual([...row.actions.keys()], ["view", "create", "edit"]);
  assert.deepEqual(
    applyPermissionChanges([], new Map([["UI:dashboard/bookings", true]])),
    ["UI:dashboard/bookings", "booking.get_all"],
  );

  assert.deepEqual(row.actions.get("create"), ["booking.create"]);
  assert.deepEqual(row.actions.get("edit"), permissions.slice(2));

  for (const [locale, labels] of [
    ["vi", ["Xác nhận", "Hủy đơn", "Đổi chuyến", "Điều chỉnh giá"]],
    ["en", ["Confirm", "Cancel booking", "Change departure", "Adjust price"]],
  ]) {
    const html = renderOverview(
      PermissionMatrix,
      {
        roles: [{ id: "sales", name: "sales", permissions: [] }],
        catalog,
        editable: true,
        onChange() {},
      },
      { locale, queryClient: new QueryClient() },
    );

    for (const label of labels) {
      assert.ok(!html.includes(label));
    }
  }
});
