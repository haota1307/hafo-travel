import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";

const requestPage = globalThis.fetch;

test("dashboard and guest pages follow the current role across locales", async (t) => {
  let permissions = ["UI:dashboard", "UI:dashboard/roles"];
  let googleError = "GOOGLE_EMAIL_CONFIRMATION_REQUIRED";
  const role = {
    id: "68a3f2f1b3e811435a8ad006",
    name: "operator",
    displayName: "Tour operations",
    description: "",
    permissions: ["UI:dashboard/roles"],
    memberCount: 1,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
  let sessionRoleName = role.name;
  const invitations = [];
  const auditPageData = {
    events: [
      {
        eventId: "bb09f012-6dc3-4631-9700-02752020ecc6",
        occurredAt: "2026-11-29T00:00:00.000Z",
        action: "user.lock",
        actor: { userId: "staff", displayName: "Test User" },
        target: { type: "user", id: "employee", displayName: "Test Staff" },
        changes: { userStatusChanged: { before: "active", after: "locked" } },
      },
    ],
  };
  const bff = createServer(async (request, response) => {
    if (request.method === "POST" && request.url === "/inquiries") {
      request.resume();
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({ address: request.headers["x-forwarded-for"] }),
      );

      return;
    }

    if (request.method === "POST" && request.url === "/auth/google") {
      request.resume();
      response.writeHead(403, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 403, message: googleError }));

      return;
    }

    if (
      request.method === "POST" &&
      request.url === "/auth/accept-invitation"
    ) {
      const chunks = [];

      for await (const chunk of request) {
        chunks.push(chunk);
      }

      const body = JSON.parse(Buffer.concat(chunks).toString());
      invitations.push(body);
      const statusCode = body.token === "unused-link" ? 200 : 400;
      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message: "OK", data: {} }));

      return;
    }

    if (request.method === "GET" && request.url === "/site-settings") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({ statusCode: 200, message: "OK", data: null }),
      );

      return;
    }

    const url = new URL(request.url, "https://local.invalid");

    if (request.method === "GET" && url.pathname === "/public/tours") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 200, data: { items: [] } }));

      return;
    }

    if (
      request.method === "GET" &&
      url.pathname.startsWith("/public/website-content/pages/")
    ) {
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode: 404, message: "Not found" }));

      return;
    }

    assert.equal(
      request.headers.authorization,
      "Bearer test.access.token",
      `${request.method} ${url.pathname}`,
    );
    response.setHeader("Content-Type", "application/json");

    if (request.method === "GET" && request.url === "/role") {
      if (!permissions.includes("role.get_all")) {
        response.statusCode = 403;
        response.end(JSON.stringify({ statusCode: 403, message: "Forbidden" }));

        return;
      }

      response.end(
        JSON.stringify({ statusCode: 200, message: "OK", data: [role] }),
      );

      return;
    }

    if (request.method === "GET" && url.pathname === "/audit/events") {
      if (!permissions.includes("audit.get_all")) {
        response.statusCode = 403;
        response.end(JSON.stringify({ statusCode: 403, message: "Forbidden" }));

        return;
      }

      response.end(
        JSON.stringify({ statusCode: 200, message: "OK", data: auditPageData }),
      );

      return;
    }

    assert.equal(request.url, "/user/me");
    response.end(
      JSON.stringify({
        statusCode: 200,
        message: "OK",
        data: {
          permissions,
          user: {
            userId: "staff",
            email: "staff@example.test",
            fullName: "Test User",
            roles: [{ id: role.id, name: sessionRoleName }],
          },
        },
      }),
    );
  });

  async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    return `http://127.0.0.1:${server.address().port}`;
  }

  process.env.API_URL = await listen(bff);
  process.env.TRUSTED_INGRESS_IPS = "127.0.0.1";
  const server = createServer();
  const origin = await listen(server);
  process.env.NEXT_PUBLIC_SITE_URL = origin;
  const app = next({
    dev: false,
    hostname: "127.0.0.1",
    port: server.address().port,
  });
  t.after(() => app.close());
  await app.prepare();
  server.on("request", app.getRequestHandler());
  const signedIn = "__Host-session_access=test.access.token";

  const ingressAddresses = ["192.0.2.10", "192.0.2.11"];
  const observed = await Promise.all(
    ingressAddresses.map(async (ip) => {
      const result = await requestPage(
        new URL("/api/backend/inquiries", origin),
        {
          method: "POST",
          headers: { Origin: origin, "X-Forwarded-For": `192.0.2.99, ${ip}` },
        },
      );

      return (await result.json()).address;
    }),
  );
  assert.deepEqual(observed, ingressAddresses);

  async function open(path, cookie = "") {
    return requestPage(new URL(path, origin), {
      redirect: "manual",
      headers: { Cookie: cookie },
      signal: AbortSignal.timeout(10000),
    });
  }

  async function expectRedirect(path, cookie, expected) {
    const response = await open(path, cookie);
    assert.equal(response.status, 307, path);
    const url = new URL(response.headers.get("location"), origin);
    assert.equal(url.origin, origin);
    assert.equal(url.pathname + url.search, expected);
    await response.text();
  }

  const section = `/en/dashboard/roles?record=${role.id}`;
  const login = "/en/auth/login?next=" + encodeURIComponent(section);
  await expectRedirect(section, "", login);
  assert.equal((await open("/vi/auth/register")).status, 200);
  await expectRedirect(login, signedIn, section);
  await expectRedirect("/vi/auth/register", signedIn, "/vi/dashboard");
  await expectRedirect(
    "/vi/auth/login?next=//example.test",
    signedIn,
    "/vi/dashboard",
  );
  const allowed = await open(section, signedIn);
  assert.equal(allowed.status, 200);
  const allowedHtml = await allowed.text();
  assert.match(allowedHtml, /data-slot="sidebar"/);
  assert.match(allowedHtml, /Access denied<\/h2>/);
  const deniedRoles = await open("/api/backend/role", signedIn);
  assert.equal(deniedRoles.status, 403);
  await deniedRoles.json();
  assert.equal((await open("/vi/dashboard", signedIn)).status, 200);
  await expectRedirect("/en/dashboard/permissions", signedIn, "/en");

  const auditUiPermission = "UI:dashboard/audit-logs";
  const auditApiPermission = "audit.get_all";
  const auditApiPath = "/api/backend/audit/events?limit=20";
  permissions = [auditApiPermission];
  await expectRedirect("/vi/dashboard/audit-logs", signedIn, "/vi");

  permissions = [auditUiPermission, auditApiPermission];

  for (const [locale, label] of [
    ["vi", "Nhật ký hệ thống"],
    ["en", "System audit log"],
  ]) {
    const page = await open(`/${locale}/dashboard/audit-logs`, signedIn);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes(`${label}</h1>`));
    assert.ok(html.includes(`href="/${locale}/dashboard/audit-logs"`));
    assert.doesNotMatch(
      html,
      /Access denied<\/h2>|Không có quyền truy cập<\/h2>/,
    );
  }

  const auditApi = await open(auditApiPath, signedIn);
  assert.equal(auditApi.status, 200);
  assert.deepEqual((await auditApi.json()).data, auditPageData);

  permissions = [auditUiPermission];
  const auditAfterRevoke = await open("/en/dashboard/audit-logs", signedIn);
  assert.equal(auditAfterRevoke.status, 200);
  assert.match(await auditAfterRevoke.text(), /Access denied<\/h2>/);
  const auditApiAfterRevoke = await open(auditApiPath, signedIn);
  assert.equal(auditApiAfterRevoke.status, 403);
  await auditApiAfterRevoke.json();

  permissions = ["UI:dashboard/permissions"];
  const deniedMatrix = await open("/en/dashboard/permissions", signedIn);
  assert.equal(deniedMatrix.status, 200);
  assert.match(await deniedMatrix.text(), /Access denied<\/h2>/);

  permissions = ["UI:dashboard/roles", "role.get_all"];
  const rolePage = await open("/vi/dashboard/roles", signedIn);
  assert.equal(rolePage.status, 200);
  const rolePageHtml = await rolePage.text();
  assert.match(rolePageHtml, /Vai trò<\/h1>/);
  assert.doesNotMatch(rolePageHtml, /Không có quyền truy cập<\/h2>/);
  assert.doesNotMatch(rolePageHtml, /Thêm vai trò<\/button>/);
  assert.doesNotMatch(rolePageHtml, /href="\/vi\/dashboard\/permissions"/);
  await expectRedirect("/vi/dashboard/permissions", signedIn, "/vi");

  permissions = ["UI:dashboard/permissions", "role.get_all"];
  const matrix = await open("/vi/dashboard/permissions", signedIn);
  assert.equal(matrix.status, 200);
  const matrixHtml = await matrix.text();
  assert.match(matrixHtml, /Phân quyền<\/h1>/);
  assert.doesNotMatch(matrixHtml, /Không có quyền truy cập<\/h2>/);
  assert.doesNotMatch(matrixHtml, /href="\/vi\/dashboard\/roles"/);
  await expectRedirect("/vi/dashboard/roles", signedIn, "/vi");

  sessionRoleName = "administrator";
  permissions = ["UI:dashboard/roles", "role.get_all"];
  const legacyAdminMatrix = await open("/vi/dashboard/permissions", signedIn);
  assert.equal(legacyAdminMatrix.status, 200);
  assert.match(await legacyAdminMatrix.text(), /Phân quyền<\/h1>/);
  sessionRoleName = role.name;

  const roleList = await open("/api/backend/role", signedIn);
  assert.equal(roleList.status, 200);
  assert.deepEqual((await roleList.json()).data, [role]);

  permissions = ["UI:dashboard/roles", "role.get_all", "role.create"];
  const roleAdmin = await open("/en/dashboard/roles", signedIn);
  assert.equal(roleAdmin.status, 200);
  assert.match(await roleAdmin.text(), /Add role<\/button>/);

  permissions = ["UI:dashboard"];
  await expectRedirect("/vi/dashboard/users", signedIn, "/vi");
  await expectRedirect(login, signedIn, "/en/dashboard");
  const overview = await open("/vi/dashboard", signedIn);
  assert.equal(overview.status, 200);
  assert.doesNotMatch(await overview.text(), /href="\/vi\/dashboard\//);

  const inquiriesUiPermission = "UI:dashboard/inquiries";
  const inquiriesReadPermission = "inquiry.get_all";
  const inquiriesPath = "/en/dashboard/inquiries?queue=unassigned";
  permissions = [inquiriesReadPermission];
  await expectRedirect(inquiriesPath, signedIn, "/en");

  permissions = [inquiriesUiPermission];
  const deniedInquiries = await open(inquiriesPath, signedIn);
  assert.equal(deniedInquiries.status, 200);
  assert.match(await deniedInquiries.text(), /Access denied<\/h2>/);

  permissions = [inquiriesUiPermission, inquiriesReadPermission];
  const inquiries = await open(inquiriesPath, signedIn);
  assert.equal(inquiries.status, 200);
  const inquiriesHtml = await inquiries.text();
  assert.match(inquiriesHtml, /Inquiries<\/h1>/);
  assert.match(inquiriesHtml, />Unassigned</);
  assert.doesNotMatch(inquiriesHtml, /Add inquiry<\/button>/);

  const departuresUiPermission = "UI:dashboard/departures";
  const departuresReadPermission = "departure.get_all";
  permissions = ["UI:dashboard", inquiriesUiPermission, departuresUiPermission];
  const overviewWithoutRead = await open("/vi/dashboard", signedIn);
  assert.equal(overviewWithoutRead.status, 200);
  assert.doesNotMatch(
    await overviewWithoutRead.text(),
    /Yêu cầu tư vấn gần đây<\/h[23]>|Chuyến sắp khởi hành<\/h[23]>/,
  );

  permissions.push(inquiriesReadPermission);

  for (const [locale, operations, recentInquiries, loading] of [
    ["vi", "Hoạt động điều hành", "Yêu cầu tư vấn gần đây", "Đang tải..."],
    ["en", "Operations", "Recent inquiries", "Loading..."],
  ]) {
    const page = await open(`/${locale}/dashboard`, signedIn);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes(`${operations}</h2>`));
    assert.ok(html.includes(`${recentInquiries}</h3>`));
    assert.ok(html.includes(`>${loading}</span>`));
    assert.ok(
      html.includes(`href="/${locale}/dashboard/inquiries?queue=unassigned"`),
    );
    assert.doesNotMatch(
      html,
      /Chuyến sắp khởi hành<\/h3>|Upcoming departures<\/h3>/,
    );
  }

  permissions = [
    "UI:dashboard",
    departuresUiPermission,
    departuresReadPermission,
  ];
  const departuresOverview = await open("/en/dashboard", signedIn);
  assert.equal(departuresOverview.status, 200);
  const departuresOverviewHtml = await departuresOverview.text();
  assert.match(departuresOverviewHtml, /Upcoming departures<\/h3>/);
  assert.doesNotMatch(departuresOverviewHtml, /Recent inquiries<\/h3>/);

  permissions = [inquiriesUiPermission, inquiriesReadPermission];
  permissions.push("inquiry.create");
  const inquiryManager = await open(inquiriesPath, signedIn);
  assert.equal(inquiryManager.status, 200);
  assert.match(await inquiryManager.text(), /Add inquiry<\/button>/);

  const missingSection = await open("/en/dashboard/unknown-section", signedIn);
  assert.equal(missingSection.status, 404);
  await missingSection.text();

  permissions = ["UI:dashboard/customers", "customer.get_all"];
  const customers = await open("/vi/dashboard/customers", signedIn);
  assert.equal(customers.status, 200);
  const customersHtml = await customers.text();
  assert.match(customersHtml, /Tài khoản khách hàng<\/h1>/);
  assert.match(customersHtml, />Tài khoản<\/span>/);
  assert.match(customersHtml, /Thời gian đăng ký<\/span>/);
  assert.doesNotMatch(customersHtml, /Thêm khách hàng<\/button>/);
  permissions.push("customer.create");
  const managerHtml = await (
    await open("/vi/dashboard/customers", signedIn)
  ).text();
  assert.match(managerHtml, /Thêm khách hàng<\/button>/);
  const customerHeaders = Array.from(
    managerHtml.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs),
    ([, content]) => content.replace(/<[^>]+>/g, "").trim(),
  );
  assert.ok(customerHeaders.includes("Trạng thái"));
  const englishCustomers = await (
    await open("/en/dashboard/customers", signedIn)
  ).text();
  assert.match(englishCustomers, /Customer accounts<\/h1>/);
  assert.match(englishCustomers, /Registration time<\/span>/);
  assert.match(englishCustomers, /Add customer<\/button>/);
  assert.doesNotMatch(customersHtml, /href="\/vi\/dashboard\/users"/);
  await expectRedirect("/vi/dashboard/users", signedIn, "/vi");

  permissions = ["UI:dashboard/users"];
  await expectRedirect("/vi/dashboard/customers", signedIn, "/vi");
  const users = await open("/vi/dashboard/users?record=staff", signedIn);
  assert.equal(users.status, 200);
  const usersHtml = await users.text();
  assert.match(usersHtml, /href="\/vi\/dashboard\/users"/);
  assert.doesNotMatch(usersHtml, /href="\/vi\/dashboard(?:\/roles)?"/);
  assert.doesNotMatch(usersHtml, /Mời tài khoản<\/button>/);
  await expectRedirect("/vi/dashboard", signedIn, "/vi");
  await expectRedirect("/vi/dashboard/roles", signedIn, "/vi");
  await expectRedirect("/vi/dashboard/permissions", signedIn, "/vi");
  await expectRedirect("/en/auth/login", signedIn, "/en/dashboard/users");
  await expectRedirect(login, signedIn, "/en/dashboard/users");
  await expectRedirect(
    "/en/auth/login?next=%2Fen%2Fdashboard%2Fusers%3Frecord%3Dstaff",
    signedIn,
    "/en/dashboard/users?record=staff",
  );

  permissions = [
    "UI:dashboard/users",
    "user.get_all",
    "user.get_by_id",
    "user.create",
    "user.assign_roles",
    "role.get_all",
  ];
  const adminUsers = await open("/vi/dashboard/users", signedIn);
  assert.equal(adminUsers.status, 200);
  const adminUsersHtml = await adminUsers.text();
  assert.match(adminUsersHtml, /Mời tài khoản<\/button>/);
  assert.doesNotMatch(adminUsersHtml, /minhanh@example.com/);

  permissions = ["role.get_all"];

  for (const path of [
    "/vi/dashboard",
    "/vi/dashboard/roles",
    "/vi/dashboard/permissions",
    "/vi/auth/register",
    "/vi/auth/login",
  ]) {
    await expectRedirect(path, signedIn, "/vi");
  }

  for (const action of ["verify-email", "reset-password", "verify-google"]) {
    assert.equal((await open("/en/auth/" + action, signedIn)).status, 200);
  }

  for (const [locale, title] of [
    ["vi", "Kích hoạt tài khoản"],
    ["en", "Activate your account"],
  ]) {
    const invitePage = await open(`/${locale}/auth/accept-invitation`);
    assert.equal(invitePage.status, 200);
    assert.ok((await invitePage.text()).includes(title));
  }

  const renewing = await open(
    section,
    "__Host-session_refresh=test.refresh.token",
  );
  assert.equal(renewing.status, 200);
  assert.doesNotMatch(await renewing.text(), /data-slot="sidebar"/);

  async function googleLogin() {
    return requestPage(new URL("/api/auth/google", origin), {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ credential: "test-credential" }),
      signal: AbortSignal.timeout(10000),
    });
  }

  const confirmation = await googleLogin();
  assert.equal(confirmation.status, 403);
  assert.equal(confirmation.headers.get("set-cookie"), null);
  assert.deepEqual(await confirmation.json(), {
    message: "GOOGLE_EMAIL_CONFIRMATION_REQUIRED",
  });

  googleError = "Upstream error details";
  const forbidden = await googleLogin();
  assert.equal(forbidden.status, 403);
  assert.deepEqual(await forbidden.json(), { message: "AUTH_REQUEST_FAILED" });

  function acceptInvitation(
    token,
    { path = "/api/auth/accept-invitation", from = origin } = {},
  ) {
    return requestPage(new URL(path, origin), {
      method: "POST",
      headers: { Origin: from, "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: "test-password" }),
      signal: AbortSignal.timeout(10000),
    });
  }

  const activation = await acceptInvitation("unused-link");
  assert.equal(activation.status, 200);
  assert.equal(activation.headers.get("set-cookie"), null);
  assert.deepEqual(await activation.json(), { message: "OK" });
  const invalidLink = await acceptInvitation("expired-link");
  assert.equal(invalidLink.status, 400);
  await invalidLink.json();
  const invalidOrigin = await acceptInvitation("unused-link", {
    from: "http://example.test",
  });
  assert.equal(invalidOrigin.status, 403);
  await invalidOrigin.json();
  const genericProxy = await acceptInvitation("unused-link", {
    path: "/api/backend/auth/accept-invitation",
  });
  assert.equal(genericProxy.status, 404);
  await genericProxy.json();
  assert.deepEqual(invitations, [
    { token: "unused-link", password: "test-password" },
    { token: "expired-link", password: "test-password" },
  ]);
});
