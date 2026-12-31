import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { posix } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { createTranslator } from "next-intl";

// Load the real TS helpers without emitting files or adding a test framework.
const modules = new Map();
function moduleUrl(name) {
  if (modules.has(name)) {
    return modules.get(name);
  }

  const path = name.includes("/") ? name : `lib/${name}`;
  const source = readFileSync(
    new URL(`../${path}.ts`, import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const code = outputText.replace(
    /from (['"])([^'"]+)\1/g,
    (_, _quote, dependency) => {
      if (dependency.startsWith("@/")) {
        return `from "${moduleUrl(dependency.slice(2))}"`;
      }
      if (dependency.startsWith(".")) {
        return `from "${moduleUrl(posix.join(posix.dirname(path), dependency))}"`;
      }

      return `from "${import.meta.resolve(dependency)}"`;
    },
  );
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  modules.set(name, url);

  return url;
}

const {
  default: http,
  HttpError,
  EntityError,
} = await import(moduleUrl("http"));
const { getApiValidationErrors, getApiErrorMessage, getApiErrorCode } =
  await import(moduleUrl("api-error"));

test("departure estimates distinguish a free fare from an unpublished fare", async () => {
  const { getDepartureTotal } = await import(
    moduleUrl("features/departures/departure-selection")
  );
  const trip = {
    id: "06aa7744-8a48-42ab-b271-f6db2604d5e1",
    code: "KH-001",
    departureDate: "2030-01-30",
    priceVnd: 3_200_000,
    childPriceVnd: 2_400_000,
  };
  const guests = { adultCount: 2, childCount: 1, infantCount: 0 };

  assert.equal(getDepartureTotal(trip, guests), 8_800_000n);
  assert.equal(
    getDepartureTotal(trip, { ...guests, infantCount: 1 }),
    undefined,
  );
  assert.equal(
    getDepartureTotal(
      { ...trip, infantPriceVnd: 0 },
      { ...guests, infantCount: 1 },
    ),
    8_800_000n,
  );
  assert.equal(
    getDepartureTotal(
      { ...trip, priceVnd: 0xffffffff },
      { ...guests, adultCount: 0x7fffffff },
    ),
    0xffffffffn * 0x7fffffffn + 2_400_000n,
  );
});

test("departure inquiry selection requires valid counts and a specific trip", async () => {
  const { DepartureChoiceSchema, DepartureSnapshotSchema, readGuestCount } =
    await import(moduleUrl("features/departures/departure-selection"));
  const selection = {
    departureId: "06aa7744-8a48-42ab-b271-f6db2604d5e1",
    departureDate: "2030-01-30",
    adultCount: 1,
    childCount: 0,
    infantCount: 0,
  };

  assert.equal(DepartureChoiceSchema.safeParse(selection).success, true);
  assert.equal(
    DepartureChoiceSchema.safeParse({ ...selection, adultCount: 0 }).success,
    false,
  );
  const withoutAdult = { ...selection, adultCount: 0, childCount: 1 };
  assert.equal(DepartureChoiceSchema.safeParse(withoutAdult).success, false);
  assert.equal(
    DepartureSnapshotSchema.safeParse({
      ...withoutAdult,
      departureCode: "KH-001",
    }).success,
    true,
  );
  assert.equal(
    DepartureChoiceSchema.safeParse({ ...selection, departureId: "2030-01-30" })
      .success,
    false,
  );
  assert.equal(readGuestCount("0"), 0);
  assert.equal(readGuestCount("2147483648"), undefined);
  assert.equal(readGuestCount(["1", "2"]), undefined);
});

test("direct connections use the socket address for backend calls", async () => {
  const { registerRequestAddress, clientAddressHeaders } = await import(
    moduleUrl("lib/request-address")
  );
  const previous = process.env.TRUSTED_INGRESS_IPS;
  process.env.TRUSTED_INGRESS_IPS = "";

  try {
    registerRequestAddress();
  } finally {
    if (previous === undefined) {
      delete process.env.TRUSTED_INGRESS_IPS;
    } else {
      process.env.TRUSTED_INGRESS_IPS = previous;
    }
  }

  const server = createServer((_request, response) => {
    response.end(clientAddressHeaders()["X-Forwarded-For"]);
  });

  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}`, {
      headers: { "X-Forwarded-For": "192.0.2.11" },
    });
    assert.equal(await response.text(), "127.0.0.1");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("an inquiry accepts either contact channel and checks every supplied value", async () => {
  const { getInquiryContactSchema } = await import(
    moduleUrl("features/inquiries/inquiry-contact.schema")
  );
  const schema = getInquiryContactSchema((key) => key);
  const contact = { name: "  Minh  ", email: "", phoneNumber: "", message: "" };
  assert.equal(schema.safeParse(contact).success, false);
  assert.equal(
    schema.parse({ ...contact, phoneNumber: "+84 901 234 567" }).name,
    "Minh",
  );
  assert.equal(
    schema.safeParse({ ...contact, email: "minh@example.com" }).success,
    true,
  );
  assert.equal(
    schema.safeParse({
      ...contact,
      email: "minh@example.com",
      phoneNumber: "123",
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ ...contact, email: "minh", phoneNumber: "0901234567" })
      .success,
    false,
  );
});

test("role labels follow the current locale and support older roles", async () => {
  const { getRoleName, getRoleOptionLabel } = await import(
    moduleUrl("features/roles/roles-ui")
  );
  const role = {
    id: "68a3f2f1b3e811435a8ad006",
    name: "operator",
    displayNameVi: "Điều hành tour",
    displayNameEn: "Tour operator",
  };
  const legacyRole = {
    id: role.id,
    name: role.name,
    displayName: "Operations",
  };

  for (const [locale, name, administrator] of [
    ["vi", role.displayNameVi, "Quản trị viên"],
    ["en", role.displayNameEn, "Administrator"],
  ]) {
    const messages = JSON.parse(
      readFileSync(
        new URL(`../messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    );
    const t = createTranslator({ locale, messages, namespace: "roles" });

    assert.equal(getRoleName(role, t, locale), name);
    assert.equal(getRoleOptionLabel(role, t, locale), `${name} · operator`);
    assert.equal(getRoleName(legacyRole, t, locale), "Operations");
    assert.equal(
      getRoleName({ id: role.id, name: role.name }, t, locale),
      "operator",
    );
    assert.equal(
      getRoleName({ ...role, name: "administrator" }, t, locale),
      administrator,
    );
  }
});

test("Audit sends page, inclusive Vietnam dates, search, selected actions and sort", async (t) => {
  const { AuditDateRangeSchema } = await import(
    moduleUrl("features/audit-logs/audit-logs.schema")
  );
  const { auditLogsApiRequest } = await import(
    moduleUrl("features/audit-logs/audit-logs.api")
  );
  const filters = AuditDateRangeSchema.parse({
    from: "2026-12-31",
    to: "2026-12-31",
  });
  assert.equal(filters.from, "2026-12-30T17:00:00.000Z");
  assert.equal(filters.to, "2026-12-31T17:00:00.000Z");
  assert.equal(
    AuditDateRangeSchema.safeParse({ from: "2027-01-01", to: "2026-12-31" })
      .success,
    false,
  );

  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });
  const signal = new AbortController().signal;
  const page = {
    events: [],
    total: 24,
    actionCounts: [
      { action: "role.update", count: 15 },
      { action: "user.lock", count: 9 },
    ],
  };
  globalThis.window = {};
  globalThis.fetch = async (path, options) => {
    const url = new URL(path, "https://local.invalid");
    assert.equal(url.pathname, "/api/backend/audit/events");
    assert.equal(url.searchParams.get("page"), "2");
    assert.equal(url.searchParams.get("limit"), "10");
    assert.equal(url.searchParams.get("from"), filters.from);
    assert.equal(url.searchParams.get("to"), filters.to);
    assert.equal(url.searchParams.get("search"), "Dieu hanh");
    assert.equal(url.searchParams.get("excludeDrafts"), "true");
    assert.deepEqual(url.searchParams.getAll("modules"), ["roles", "accounts"]);
    assert.deepEqual(url.searchParams.getAll("actorTypes"), [
      "staff",
      "unclassified",
    ]);
    assert.equal(url.searchParams.get("sortBy"), "actor");
    assert.equal(url.searchParams.get("sortOrder"), "asc");
    assert.equal(url.searchParams.get("locale"), "vi");
    assert.deepEqual(url.searchParams.getAll("actions"), [
      "role.update",
      "user.lock",
    ]);
    assert.ok(options.signal instanceof AbortSignal);

    return Response.json({
      statusCode: 200,
      message: "OK",
      data: page,
    });
  };

  assert.deepEqual(
    await auditLogsApiRequest.list(
      {
        ...filters,
        actions: ["role.update", "user.lock"],
        modules: ["roles", "accounts"],
        actorTypes: ["staff", "unclassified"],
        excludeDrafts: true,
        search: "Dieu hanh",
        page: 2,
        limit: 10,
        sort: { sortBy: "actor", sortOrder: "asc", locale: "vi" },
      },
      signal,
    ),
    page,
  );
});

test("Audit preserves translated actions and before/after values alongside legacy events", async () => {
  const { AuditPageSchema } = await import(
    moduleUrl("features/audit-logs/audit-logs.schema")
  );
  const payment = {
    action: "payment.expire",
    module: "payments",
    target: "payment",
    vi: "Yêu cầu thanh toán hết hạn",
    en: "Payment request expired",
    labels: {
      status: { vi: "Trạng thái", en: "Status" },
      PENDING: { vi: "Chờ thanh toán", en: "Pending" },
      EXPIRED: { vi: "Đã hết hạn", en: "Expired" },
    },
  };
  const occurredAt = "2026-12-01T00:00:00.000Z";
  const page = {
    catalog: [payment],
    events: [
      {
        eventId: "bb09f012-6dc3-4631-9700-02752020ecc6",
        occurredAt,
        action: "user.lock",
        actor: { type: "unclassified", userId: "operator" },
        target: { type: "user", id: "account" },
        changes: { userStatusChanged: { before: "active", after: "locked" } },
      },
      {
        eventId: "bb09f012-6dc3-4631-9700-02752020ecc7",
        occurredAt,
        action: payment.action,
        module: payment.module,
        processId: "expiry-19",
        actor: { type: "system" },
        target: { type: payment.target, id: "request-19" },
        changes: {
          details: {
            fields: [{ name: "status", before: "PENDING", after: "EXPIRED" }],
          },
        },
      },
    ],
    total: 2,
    actionCounts: [
      { action: payment.action, count: 1 },
      { action: "user.lock", count: 1 },
    ],
  };

  assert.deepEqual(AuditPageSchema.parse(page), page);
  assert.equal(
    AuditPageSchema.safeParse({ ...page, catalog: [] }).success,
    false,
  );
  assert.equal(
    AuditPageSchema.safeParse({
      ...page,
      catalog: [{ ...payment, module: "tours" }],
    }).success,
    false,
  );
});

test("Audit displays readable names and codes for identifiable records", async () => {
  const { getAuditActorName, getAuditTarget } = await import(
    moduleUrl("features/audit-logs/audit-logs-ui")
  );
  const t = Object.assign((key) => key, {
    has: (key) => key === "targets.user",
  });
  const entry = {
    labels: { departure: { vi: "Chuy\u1ebfn", en: "Departure" } },
  };
  const event = {
    actor: { type: "staff", userId: "user-19", displayName: "user-19" },
    target: { type: "departure", id: "internal-id" },
    changes: { details: { fields: [] } },
  };

  assert.equal(getAuditActorName(event, t), "unknownActor");
  assert.deepEqual(getAuditTarget(event, t, t, "vi", entry), {
    type: "Chuy\u1ebfn",
    name: undefined,
    code: undefined,
  });
  assert.deepEqual(
    getAuditTarget(
      {
        ...event,
        target: {
          ...event.target,
          code: "KH-006",
          displayNameVi: " ",
          displayNameEn: "Da Lat",
        },
      },
      t,
      t,
      "vi",
      entry,
    ),
    { type: "Chuy\u1ebfn", name: "Da Lat", code: "KH-006" },
  );
  assert.deepEqual(
    getAuditTarget(
      {
        ...event,
        target: { type: "user", id: "user-19", code: "user-19" },
      },
      t,
      t,
      "en",
    ),
    { type: "targets.user", name: undefined, code: undefined },
  );

  for (const type of ["guest", "system"]) {
    assert.equal(
      getAuditActorName({ actor: { type } }, t),
      "actorTypes." + type,
    );
  }
});

test("Audit reads older events without display names or a recorded prior role", async () => {
  const { AuditPageSchema } = await import(
    moduleUrl("features/audit-logs/audit-logs.schema")
  );
  const event = {
    eventId: "bb09f012-6dc3-4631-9700-02752020ecc6",
    occurredAt: "2026-11-29T00:00:00.000Z",
    actor: { userId: "staff" },
    action: "user.assign_roles",
    target: { type: "user", id: "staff2" },
    changes: {
      userRolesAssigned: {
        after: { id: "68a3f2f1b3e811435a8ad006", name: "operator" },
      },
    },
  };
  const forbiddenAction = { ...event, action: "user.lock" };
  const textChange = {
    ...event,
    action: "role.update",
    target: { type: "role", id: "68a3f2f1b3e811435a8ad006" },
    changes: {
      roleUpdated: {
        description: { before: "Original description", after: "" },
        displayNameVi: { after: "Điều hành tour" },
      },
    },
  };

  assert.deepEqual(
    AuditPageSchema.parse({
      events: [event, textChange],
      total: 2,
      actionCounts: [],
    }).events,
    [event, textChange],
  );
  assert.equal(
    AuditPageSchema.safeParse({
      events: [forbiddenAction],
      total: 1,
      actionCounts: [],
    }).success,
    false,
  );
});

test("navigation, icons and permission rows cover the same pages once", async () => {
  const {
    navigation,
    sectionIcons,
    permissionDestinations,
    dashboardPermission,
  } = await import(moduleUrl("features/dashboard/sections"));
  const { getPermissionRows, permissionActions } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const rows = getPermissionRows();

  assert.deepEqual(
    navigation.flatMap((group) => group.pages),
    permissionDestinations,
  );
  assert.deepEqual(
    Object.keys(sectionIcons).sort(),
    [...permissionDestinations].sort(),
  );
  assert.deepEqual(
    [...new Set(rows.map((row) => row.page))],
    permissionDestinations,
  );

  for (const { page, tab, actions } of rows) {
    if (!tab) {
      assert.deepEqual(actions.get("view"), [dashboardPermission(page)]);
    }

    assert.ok(
      [...actions.keys()].every((action) => permissionActions.includes(action)),
    );
  }
});

test("revoking a page leaves unrelated legacy read permissions intact", async () => {
  const { applyPermissionChanges } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const codes = [
    "role.get_all",
    "UI:dashboard/users",
    "user.get_all",
    "user.get_by_id",
  ];

  assert.deepEqual(
    applyPermissionChanges(codes, new Map([["UI:dashboard/users", false]])),
    ["role.get_all"],
  );
});

test("shared read permissions still require each page and survive independent revocation", async () => {
  const { applyPermissionChanges } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const { dashboardPermission } = await import(
    moduleUrl("features/dashboard/sections")
  );

  for (const [page, other, read] of [
    ["transactions", "payments", "payment.read"],
    ["permissions", "roles", "role.get_all"],
  ]) {
    const first = dashboardPermission(page);
    const second = dashboardPermission(other);
    const both = applyPermissionChanges(
      [],
      new Map([
        [first, true],
        [second, true],
      ]),
    );

    for (const [keep, drop] of [
      [page, other],
      [other, page],
    ]) {
      const remaining = applyPermissionChanges(
        both,
        new Map([[dashboardPermission(drop), false]]),
      );

      assert.equal(
        getPagePermissions(keep, [dashboardPermission(keep)]).canView,
        false,
      );
      assert.equal(getPagePermissions(keep, remaining).canView, true);
      assert.equal(getPagePermissions(drop, remaining).canView, false);
      assert.ok(remaining.includes(read));
    }

    assert.deepEqual(
      applyPermissionChanges(both, new Map([[read, false]])),
      [],
    );
  }
});

test("every dashboard action grants its page and revoking a page removes its operations", async () => {
  const { applyPermissionChanges, getPermissionRows } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const { accessibleDestinations } = await import(
    moduleUrl("features/dashboard/sections")
  );

  for (const { page, actions } of getPermissionRows()) {
    for (const [action, codes] of actions) {
      if (action === "view") {
        continue;
      }

      const granted = applyPermissionChanges(
        ["obsolete"],
        new Map(codes.map((code) => [code, true])),
      );
      assert.deepEqual(
        accessibleDestinations(granted),
        [page],
        page + " " + action,
      );
      const revoked = applyPermissionChanges(
        granted,
        new Map(actions.get("view").map((code) => [code, false])),
      );
      assert.deepEqual(revoked, ["obsolete"], page + " " + action);
    }
  }
});

test("knowledge editors can enable sources without receiving create or delete rights", async () => {
  const { applyPermissionChanges } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const codes = applyPermissionChanges(
    [],
    new Map([["knowledge.update", true]]),
  );

  assert.ok(codes.includes("knowledge.read"));
  const access = getPagePermissions("knowledge", codes);
  assert.equal(access.canView, true);
  assert.equal(access.canEdit, true);
  assert.equal(access.canCreate, false);
  assert.equal(access.canDelete, false);
  assert.deepEqual(
    applyPermissionChanges(codes, new Map([["UI:dashboard/knowledge", false]])),
    [],
  );
});

test("page permissions keep partial payment grants separate and require page access", async () => {
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const codes = ["UI:dashboard/payments", "payment.read", "payment.create"];
  const access = getPagePermissions("payments", codes);

  assert.equal(access.canView, true);
  assert.equal(access.canCreate, false);
  assert.equal(access.can("payment.create"), true);
  assert.equal(access.can("payment.collect_cash"), false);
  assert.equal(access.can("payment.sync"), false);
  assert.equal(access.canDelete, false);
  assert.equal(getPagePermissions("transactions", codes).canView, false);
  assert.equal(
    getPagePermissions("payments", codes.slice(1)).can("payment.create"),
    false,
  );
});

test("Review readers can only open the review dashboard and need both view permissions", async () => {
  const { accessibleDestinations } = await import(
    moduleUrl("features/dashboard/sections")
  );
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const { applyPermissionChanges, getPermissionRows } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const actions = getPermissionRows().find(
    ({ page }) => page === "reviews",
  )?.actions;
  const view = actions.get("view");
  const edit = actions.get("edit");

  assert.deepEqual(view, ["UI:dashboard/reviews"]);
  assert.deepEqual(edit, ["review.reply", "review.moderate"]);

  for (const code of ["UI:dashboard/reviews", "review.get_all"]) {
    assert.deepEqual(accessibleDestinations([code]), []);
  }

  const reader = applyPermissionChanges(
    [],
    new Map(view.map((code) => [code, true])),
  );
  assert.deepEqual(accessibleDestinations(reader), ["reviews"]);
  assert.equal(getPagePermissions("bookings", reader).canViewDetails, false);
  assert.equal(getPagePermissions("reviews", reader).canEdit, false);
  const responder = applyPermissionChanges(
    [],
    new Map([["review.reply", true]]),
  );
  const access = getPagePermissions("reviews", responder);

  assert.equal(access.can("review.reply"), true);
  assert.equal(access.can("review.moderate"), false);
  const moderator = applyPermissionChanges(
    [],
    new Map([["review.moderate", true]]),
  );
  assert.equal(
    getPagePermissions("reviews", moderator).can("review.reply"),
    false,
  );
  assert.equal(
    getPagePermissions("reviews", moderator).can("review.moderate"),
    true,
  );
  const staff = applyPermissionChanges(
    [],
    new Map(edit.map((code) => [code, true])),
  );
  assert.equal(getPagePermissions("reviews", staff).canEdit, true);
  assert.deepEqual(
    applyPermissionChanges(staff, new Map(edit.map((code) => [code, false]))),
    reader,
  );
  assert.deepEqual(
    applyPermissionChanges(responder, new Map([["review.reply", false]])),
    reader,
  );
  assert.deepEqual(
    applyPermissionChanges(
      responder,
      new Map(view.map((code) => [code, false])),
    ),
    [],
  );
});

test("catalog navigation shows only readable pages under Administration before accounts", async () => {
  const {
    accessibleCatalogs,
    accessibleDestinations,
    navigationPath,
    visibleNavigation,
  } = await import(moduleUrl("features/dashboard/sections"));
  const permissions = [
    "UI:dashboard/users",
    "UI:dashboard/catalogs",
    "age_policy.get_all",
    "meeting_point.get_all",
    "UI:dashboard/content",
  ];
  const catalogs = accessibleCatalogs(permissions);
  const destinations = accessibleDestinations(permissions);

  assert.deepEqual(visibleNavigation(destinations, false, catalogs), [
    {
      label: "administration",
      pages: ["content", "meetingPoints", "agePolicies", "users"],
    },
  ]);
  assert.deepEqual(catalogs.map(navigationPath), [
    "/dashboard/catalogs/meeting-points",
    "/dashboard/catalogs/age-policies",
  ]);
  assert.deepEqual(accessibleCatalogs(["meeting_point.get_all"]), []);
});

test("Catalog pages grant and revoke actions independently under one dashboard entry", async () => {
  const { applyPermissionChanges, getPermissionRows, permissionActions } =
    await import(moduleUrl("features/roles/role-permissions"));
  const { accessibleDestinations } = await import(
    moduleUrl("features/dashboard/sections")
  );
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const rows = getPermissionRows().filter(({ page }) => page === "catalogs");

  assert.deepEqual(
    rows.map(({ tab }) => tab),
    ["destinations", "meetingPoints", "agePolicies"],
  );
  assert.deepEqual(accessibleDestinations(["UI:dashboard/catalogs"]), []);

  let grants = [];

  for (const { actions } of rows) {
    assert.deepEqual([...actions.keys()], permissionActions);

    grants = applyPermissionChanges(
      grants,
      new Map(actions.get("edit").map((code) => [code, true])),
    );

    assert.deepEqual(accessibleDestinations(grants), ["catalogs"]);
  }

  for (const { tab, actions } of rows) {
    const remaining = applyPermissionChanges(
      grants,
      new Map(actions.get("view").map((code) => [code, false])),
    );

    assert.deepEqual(accessibleDestinations(remaining), ["catalogs"]);

    for (const other of rows) {
      const access = getPagePermissions("catalogs", remaining, other.tab);

      assert.equal(access.canView, tab !== other.tab);
      assert.equal(access.canEdit, tab !== other.tab);
      assert.equal(access.canCreate, false);
      assert.equal(access.canDelete, false);
    }
  }

  assert.deepEqual(
    applyPermissionChanges(grants, new Map([["UI:dashboard/catalogs", false]])),
    [],
  );
});

test("Catalog grants expose only the requested destination actions and retain shared uploads", async () => {
  const { applyPermissionChanges, getPermissionRows } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const { getPagePermissions } = await import(
    moduleUrl("features/dashboard/page-permissions")
  );
  const row = getPermissionRows().find(({ tab }) => tab === "destinations");

  assert.deepEqual(
    [...row.actions.keys()],
    ["view", "create", "edit", "delete"],
  );
  const change = (codes, action, checked) =>
    applyPermissionChanges(
      codes,
      new Map(row.actions.get(action).map((code) => [code, checked])),
    );

  for (const [action, property] of [
    ["view", "canView"],
    ["create", "canCreate"],
    ["edit", "canEdit"],
    ["delete", "canDelete"],
  ]) {
    const codes = change([], action, true);
    const access = getPagePermissions("catalogs", codes, "destinations");

    assert.equal(access.canView, true);
    assert.equal(access[property], true);
    assert.equal(
      codes.includes("media.upload"),
      action === "create" || action === "edit",
    );
    assert.deepEqual(change(codes, "view", false), []);
  }

  const both = change(change([], "create", true), "edit", true);
  const editing = change(both, "create", false);

  assert.equal(
    getPagePermissions("catalogs", editing, "destinations").canCreate,
    false,
  );
  assert.equal(editing.includes("media.upload"), true);
  assert.equal(change(editing, "edit", false).includes("media.upload"), false);
});

test("Edit grants and revokes the page's grouped permissions", async () => {
  const {
    applyPermissionChanges,
    getPermissionRows,
    getPermissionSelection,
    permissionActions,
  } = await import(moduleUrl("features/roles/role-permissions"));
  const rows = getPermissionRows();

  assert.deepEqual(permissionActions, ["view", "create", "edit", "delete"]);

  for (const [page, expected] of [
    ["tours", ["tour.update", "tour.publish"]],
    [
      "departure-operations",
      [
        "departure_operation.update",
        "departure_operation.attendance",
        "departure_operation.notify",
        "departure_operation.confirm",
        "departure_operation.reopen",
        "departure_operation.export",
      ],
    ],
    [
      "bookings",
      [
        "booking.update",
        "booking.confirm",
        "booking.cancel",
        "booking.change_departure",
        "booking.adjust_price",
      ],
    ],
    [
      "content",
      [
        "website-content.update",
        "website-content.publish",
        "website-content.archive",
      ],
    ],
  ]) {
    const row = rows.find((item) => item.page === page);
    const edit = row.actions.get("edit");

    assert.deepEqual(edit, expected);
    assert.equal(
      getPermissionSelection(edit, new Set([edit[0]])).partial,
      true,
    );

    const original = applyPermissionChanges(
      ["role.get_all"],
      new Map(row.actions.get("view").map((code) => [code, true])),
    );
    const granted = applyPermissionChanges(
      original,
      new Map(edit.map((code) => [code, true])),
    );

    assert.equal(getPermissionSelection(edit, new Set(granted)).checked, true);
    assert.deepEqual(
      applyPermissionChanges(
        granted,
        new Map(edit.map((code) => [code, false])),
      ),
      original,
    );
  }
});

test("dashboard navigation keeps overview separate and hides empty groups", async () => {
  const { accessibleDestinations, visibleNavigation } = await import(
    moduleUrl("features/dashboard/sections")
  );
  const destinations = accessibleDestinations([
    "UI:dashboard",
    "UI:dashboard/bookings",
    "UI:dashboard/payments",
    "UI:dashboard/transactions",
    "UI:dashboard/customers",
  ]);

  assert.deepEqual(visibleNavigation(destinations), [
    { pages: ["overview"] },
    { label: "sales", pages: ["bookings"] },
    { label: "paymentManagement", pages: ["payments", "transactions"] },
    { label: "administration", pages: ["customers"] },
  ]);
  assert.deepEqual(visibleNavigation(["departures", "tours"]), [
    { label: "tourManagement", pages: ["tours", "departures"] },
  ]);
  assert.deepEqual(visibleNavigation([]), []);
});

test("payment pages have independent access and one CRUD row each", async () => {
  const { applyPermissionChanges, getPermissionRows, getPermissionSelection } =
    await import(moduleUrl("features/roles/role-permissions"));
  const { accessibleDestinations } = await import(
    moduleUrl("features/dashboard/sections")
  );
  const pages = getPermissionRows(
    new Set([
      "UI:dashboard/payments",
      "UI:dashboard/transactions",
      "UI:dashboard/refunds",
      "refund.create",
      "refund.read",
      "refund.void",
      "payment.read",
      "payment.create",
      "payment.collect_cash",
      "payment.cancel",
      "payment.void_cash",
      "payment.reconcile",
      "payment.sync",
    ]),
  );
  assert.deepEqual(
    pages.map(({ page }) => page),
    ["payments", "transactions", "refunds"],
  );
  const [requests, receipts, refunds] = pages.map(({ actions }) =>
    Object.fromEntries(actions),
  );

  assert.deepEqual(requests, {
    view: ["UI:dashboard/payments"],
    create: ["payment.create", "payment.collect_cash"],
    edit: ["payment.cancel", "payment.void_cash"],
  });
  assert.deepEqual(receipts, {
    view: ["UI:dashboard/transactions"],
    edit: ["payment.reconcile", "payment.sync"],
  });

  function change(current, codes, checked = true) {
    return applyPermissionChanges(
      current,
      new Map(codes.map((code) => [code, checked])),
    );
  }

  assert.deepEqual(refunds, {
    view: ["UI:dashboard/refunds"],
    create: ["refund.create"],
    edit: ["refund.void"],
  });
  const refundManager = change([], [...refunds.create, ...refunds.edit]);
  assert.deepEqual(accessibleDestinations(refundManager), ["refunds"]);
  assert.ok(refundManager.includes("refund.read"));
  assert.deepEqual(change(refundManager, refunds.view, false), []);

  const collector = change([], requests.create);
  assert.deepEqual(accessibleDestinations(collector), ["payments"]);
  assert.ok(collector.includes("payment.read"));
  assert.equal(
    getPermissionSelection(requests.create, new Set(["payment.create"]))
      .partial,
    true,
  );
  const both = change(collector, receipts.edit);
  const reviewer = change(both, requests.view, false);
  assert.deepEqual(accessibleDestinations(reviewer), ["transactions"]);
  assert.ok(reviewer.includes("payment.read"));
  assert.equal(reviewer.includes("payment.collect_cash"), false);
  assert.deepEqual(change(reviewer, receipts.view, false), []);
});

test("Audit view grants and revokes the page and API permissions together", async () => {
  const { applyPermissionChanges, getPermissionRows, getPermissionSelection } =
    await import(moduleUrl("features/roles/role-permissions"));
  const permissions = ["UI:dashboard/audit-logs", "audit.get_all"];
  const row = getPermissionRows(new Set(permissions)).find(
    ({ page }) => page === "audit-logs",
  );
  const view = row?.actions.get("view");
  assert.deepEqual(view, [permissions[0]]);
  assert.equal(row.actions.size, 1);
  assert.deepEqual(getPermissionSelection(view, new Set(view)), {
    checked: false,
    partial: true,
  });

  const granted = applyPermissionChanges([], new Map([[permissions[0], true]]));
  assert.deepEqual(granted, permissions);
  assert.deepEqual(
    applyPermissionChanges(granted, new Map([[permissions[0], false]])),
    [],
  );

  const { getPermissionLabel } = await import(
    moduleUrl("features/roles/roles-ui")
  );

  for (const [locale, navLabel, apiLabel] of [
    ["vi", "Nhật ký hệ thống", "Xem nhật ký hệ thống"],
    ["en", "System audit log", "View the system audit log"],
  ]) {
    const messages = JSON.parse(
      readFileSync(
        new URL(`../messages/${locale}.json`, import.meta.url),
        "utf8",
      ),
    );
    const t = createTranslator({ locale, messages, namespace: "roles" });

    assert.equal(getPermissionLabel(permissions[0], t), navLabel);
    assert.equal(getPermissionLabel(permissions[1], t), apiLabel);
  }
});

test("The permission matrix maps website content and settings to page actions", async () => {
  const { accessibleDestinations } = await import(
    moduleUrl("features/dashboard/sections")
  );
  const { applyPermissionChanges, getPermissionRows } = await import(
    moduleUrl("features/roles/role-permissions")
  );
  const contentView = "UI:dashboard/content";
  const settingsView = "UI:dashboard/site-settings";
  const settingsEdit = ["site-settings.update", "media.upload"];
  const mediaView = "media.get_by_id";
  const permissions = [contentView, settingsView, ...settingsEdit, mediaView];
  const rows = getPermissionRows(new Set(permissions));

  assert.deepEqual(accessibleDestinations([contentView]), ["content"]);
  assert.deepEqual(accessibleDestinations([settingsView]), ["site-settings"]);
  assert.deepEqual(
    rows.map(({ page }) => page),
    ["content", "site-settings"],
  );
  assert.deepEqual(
    rows.find(({ page }) => page === "content")?.actions,
    new Map([["view", [contentView]]]),
  );
  assert.deepEqual(
    rows.find(({ page }) => page === "site-settings")?.actions,
    new Map([
      ["view", [settingsView]],
      ["edit", settingsEdit],
    ]),
  );
  assert.deepEqual(
    applyPermissionChanges(
      permissions,
      new Map(settingsEdit.map((permission) => [permission, false])),
    ),
    [contentView, settingsView, mediaView],
  );
});

test("Template preferences remain readable across locale-prefixed routes and reset", async (t) => {
  const originalDocument = globalThis.document;
  t.after(() => {
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  });
  let pathname = "/vi/template";
  const cookies = new Map();
  globalThis.document = {
    get cookie() {
      return [...cookies.values()]
        .filter(
          ({ path }) =>
            pathname === path ||
            pathname.startsWith(path.endsWith("/") ? path : `${path}/`),
        )
        .map(({ name, value }) => `${name}=${value}`)
        .join("; ");
    },
    set cookie(serialized) {
      const [pair, ...attributes] = serialized.split("; ");
      const [name, value] = pair.split("=");
      const options = Object.fromEntries(
        attributes.map((attribute) => attribute.split("=")),
      );
      const path = options.path;
      const key = `${name}:${path}`;

      if (options["max-age"] === "0") {
        cookies.delete(key);
      } else {
        cookies.set(key, { name, value, path });
      }
    },
  };
  const source = readFileSync(
    new URL("../template/lib/cookies.ts", import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const { getCookie, setCookie, removeCookie } = await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );

  for (const name of [
    "template-theme",
    "template-font",
    "template-dir",
    "template-sidebar",
  ]) {
    setCookie(name, "saved");
    assert.equal(getCookie(name), "saved");
    pathname = "/en/template/settings/appearance";
    assert.equal(getCookie(name), "saved");
    document.cookie = `${name}=legacy; path=/template`;
    removeCookie(name);
    assert.equal(getCookie(name), undefined);
    pathname = "/template";
    assert.equal(getCookie(name), undefined);
    pathname = "/vi/template";
  }
});

test("HTTP transport and BFF envelope contract", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const originalApiUrl = process.env.API_URL;
  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
  });
  process.env.API_URL = "http://backend.test/api";
  let calls = [];
  let reply = () =>
    Response.json(
      {
        statusCode: 200,
        message: "Success",
        code: "Success",
        data: { id: 1 },
        processId: "request-1",
        duration: "1 ms",
      },
      { status: 201 },
    );
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    options.signal?.throwIfAborted();

    return reply();
  };
  assert.deepEqual(
    await http.post("/items", {
      name: "Example",
    }),
    { status: 201, payload: { id: 1 } },
  );
  assert.equal(calls.at(-1).url, "http://backend.test/api/items");
  globalThis.window = {};
  await http.get("/items?page=2");
  assert.equal(calls.at(-1).url, "/api/backend/items?page=2");
  await http.get("/internal", { baseUrl: "" });
  assert.equal(calls.at(-1).url, "/internal");
  await http.get("https://other.test/data");
  assert.equal(calls.at(-1).url, "https://other.test/data");

  reply = () =>
    Response.json({ statusCode: 200, message: "Success", data: [{ id: 1 }] });
  assert.deepEqual((await http.get("/items")).payload, [{ id: 1 }]);
  const page = { items: [{ id: 1 }], total: 1, page: 1, limit: 2 };
  reply = () =>
    Response.json({ statusCode: 200, message: "Success", data: page });
  assert.deepEqual((await http.get("/items")).payload, page);
  reply = () =>
    Response.json({ statusCode: 200, message: "Success", data: null });
  assert.equal((await http.get("/empty")).payload, null);
  reply = () => new Response(null, { status: 204 });
  assert.equal((await http.delete("/items/1")).payload, null);
  reply = () => new Response("plain text");
  assert.equal((await http.get("/text")).payload, "plain text");
  reply = () => Response.json({ raw: true });
  assert.deepEqual((await http.get("/raw")).payload, { raw: true });

  for (const status of [400, 422, 401, 500]) {
    calls = [];
    const body = {
      statusCode: status,
      message: ["email must be an email", "password should not be empty"],
      data: null,
      processId: "request-1",
      duration: "1 ms",
    };
    reply = () => Response.json(body, { status });
    await assert.rejects(http.get("/failure"), (error) => {
      assert.ok(error instanceof HttpError);
      assert.equal(error instanceof EntityError, status === 422);
      assert.deepEqual(error.payload, body);
      assert.equal(error.status, status);
      assert.deepEqual(getApiValidationErrors(error), {});
      assert.equal(getApiErrorMessage(error, "Fallback"), "Fallback");

      return true;
    });
    assert.equal(calls.length, 1, "No automatic refresh or retry");
  }

  const codeError = new HttpError(400, { message: "INVALID_INPUT" });
  assert.equal(getApiErrorCode(codeError), "INVALID_INPUT");
  assert.equal(getApiErrorMessage(codeError, "Fallback"), "Fallback");
  assert.equal(
    getApiErrorCode(new HttpError(400, { message: ["INVALID_INPUT"] })),
    "INVALID_INPUT",
  );
  assert.deepEqual(
    getApiValidationErrors(
      new HttpError(400, {
        message: [
          { path: "email", message: "Required" },
          { path: ["profile", "name"], message: "Too short" },
          { path: "__proto__", message: "Ignored" },
        ],
      }),
    ),
    { email: ["Required"], "profile.name": ["Too short"] },
  );
  reply = () =>
    Response.json({ statusCode: 200, message: "Success", data: null });
  await http.post("/items", { name: "Sample item" });
  assert.equal(calls.at(-1).options.body, '{"name":"Sample item"}');
  assert.equal(
    calls.at(-1).options.headers.get("content-type"),
    "application/json",
  );
  const form = new FormData();
  form.append("name", "Sample item");
  await http.post("/upload", form);
  assert.equal(calls.at(-1).options.body, form);
  assert.equal(calls.at(-1).options.headers.has("content-type"), false);
  const controller = new AbortController();
  controller.abort();
  const callsBeforeAbort = calls.length;
  await assert.rejects(http.get("/slow", { signal: controller.signal }), {
    name: "AbortError",
  });
  assert.equal(calls.length, callsBeforeAbort);
});

test("BFF reads try again once on transient failures and stop when denied or cancelled", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  const scenarios = {
    "/website-content?locale=vi": [503, 200],
    "/website-content/page-1?locale=vi": [502, 502, 200],
    "/public/website-content/links?locale=vi": ["network", 200],
    "/website-content/page-2?locale=vi": [403, 200],
    "/website-content/page-3?locale=vi": ["abort", 200],
  };
  const abort = new AbortController();
  const budgets = [];
  globalThis.fetch = async (url, options) => {
    const path = url.replace(/^\/api\/backend/, "");
    const outcome = scenarios[path].shift();
    budgets.push(Number(options.headers.get("x-read-retry-budget-ms")));

    if (outcome === "network") {
      throw new TypeError("Failed to fetch");
    }
    if (outcome === "abort") {
      abort.abort();
      options.signal.throwIfAborted();
    }

    return Response.json({ path }, { status: outcome });
  };

  const listPath = "/website-content?locale=vi";
  const detailPath = "/website-content/page-1?locale=vi";
  const publicPath = "/public/website-content/links?locale=vi";
  const deniedPath = "/website-content/page-2?locale=vi";
  const cancelledPath = "/website-content/page-3?locale=vi";

  assert.deepEqual((await http.getAuthenticated(listPath)).payload, {
    path: listPath,
  });
  assert.ok(budgets[1] > 0 && budgets[1] < budgets[0]);
  await assert.rejects(http.getAuthenticated(detailPath), { status: 502 });
  assert.deepEqual(scenarios[detailPath], [200]);
  assert.deepEqual((await http.get(publicPath)).payload, { path: publicPath });
  await assert.rejects(http.getAuthenticated(deniedPath), { status: 403 });
  assert.deepEqual(scenarios[deniedPath], [200]);
  await assert.rejects(
    http.getAuthenticated(cancelledPath, { signal: abort.signal }),
    { name: "AbortError" },
  );
  assert.deepEqual(scenarios[cancelledPath], [200]);
});

test("Concurrent authenticated reads rotate once and retry with the new session", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.window = {};
  let active = false;
  let rotations = 0;

  t.after(() => {
    globalThis.fetch = originalFetch;

    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  globalThis.fetch = async (url, options) => {
    if (url === "/api/auth/refresh") {
      assert.equal(options.method, "POST");
      rotations++;
      active = true;

      return Response.json({ message: "OK" });
    }

    assert.ok(url.startsWith("/api/backend/"));

    return active
      ? Response.json({ statusCode: 200, message: "OK", data: "ok" })
      : new Response(null, { status: 401 });
  };

  const results = await Promise.all([
    http.getAuthenticated("/user/me"),
    http.getAuthenticated("/role"),
  ]);
  assert.deepEqual(
    results.map((result) => result.payload),
    ["ok", "ok"],
  );
  assert.equal(rotations, 1);

  globalThis.fetch = async () => new Response(null, { status: 403 });
  await assert.rejects(
    http.getAuthenticated("/role"),
    (error) => error.status === 403,
  );
  await assert.rejects(
    http.getAuthenticated("https://example.org/role"),
    /relative BFF path/,
  );
});

test("A cancelled authenticated read cannot start a queued session rotation", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  const queued = Promise.withResolvers();
  const unlock = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const requests = [];
  const abort = new AbortController();
  Object.defineProperty(globalThis, "window", {
    value: {},
    configurable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: async (_name, operation) => {
          queued.resolve();
          await unlock.promise;

          try {
            return await operation();
          } finally {
            finished.resolve();
          }
        },
      },
    },
  });
  t.after(() => {
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      delete globalThis.window;
    }

    Object.defineProperty(globalThis, "navigator", previousNavigator);
  });
  t.mock.method(globalThis, "fetch", async (path) => {
    requests.push(path);

    return new Response(null, { status: 401 });
  });

  const read = http.getAuthenticated("/role", { signal: abort.signal });
  await queued.promise;
  abort.abort();
  await assert.rejects(read, { name: "AbortError" });
  unlock.resolve();
  await finished.promise;

  assert.deepEqual(requests, ["/api/backend/role"]);
});

test("An expired authenticated read cannot rotate the session after a late probe", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    value: {},
    configurable: true,
  });
  t.after(() => {
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      delete globalThis.window;
    }
  });

  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  const requests = [];
  let probeBudget;
  t.mock.method(globalThis, "fetch", async (path, options) => {
    requests.push(path);

    if (path === "/api/backend/role") {
      clock = 8000;
    } else if (path === "/api/backend/user/me") {
      probeBudget = Number(options.headers.get("x-read-retry-budget-ms"));
      clock = 10_001;
    }

    return new Response(null, { status: 401 });
  });

  await assert.rejects(http.getAuthenticated("/role"), {
    name: "TimeoutError",
  });

  assert.equal(probeBudget, 2000);
  assert.deepEqual(requests, ["/api/backend/role", "/api/backend/user/me"]);
});

test("Both locales have matching keys and every demo ICU message formats", () => {
  const load = (file) =>
    JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const en = load("../messages/en.json");
  const vi = load("../messages/vi.json");
  const mapping = load("../template/i18n/source-message-keys.json");
  assert.equal(vi.home.description, "Nền tảng ứng dụng");
  assert.equal(vi.errors.UNKNOWN_ERROR, "Đã xảy ra lỗi. Vui lòng thử lại.");

  for (const namespace of Object.keys(en)) {
    assert.deepEqual(
      Object.keys(en[namespace]).sort(),
      Object.keys(vi[namespace]).sort(),
    );
  }

  const values = {
    count: 2,
    page: 1,
    total: 5,
    email: "test@example.com",
    word: "DELETE",
    status: "active",
    priority: "high",
    label: "Test",
  };

  for (const [locale, messages] of Object.entries({ en, vi })) {
    const translate = createTranslator({
      locale,
      messages,
      namespace: "template",
      onError: (error) => {
        throw error;
      },
    });

    for (const key of Object.values(mapping)) {
      assert.equal(typeof translate(key, values), "string");
    }

    if (locale === "en") {
      assert.equal(
        translate(mapping["Deleted {count} task(s)"], { count: 1 }),
        "Deleted 1 task",
      );
      assert.equal(
        translate(mapping["Deleted {count} task(s)"], { count: 2 }),
        "Deleted 2 tasks",
      );
    } else {
      assert.equal(translate(mapping["Change language"]), "Đổi ngôn ngữ");
    }
  }
});
