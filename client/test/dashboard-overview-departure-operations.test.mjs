import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { DashboardOverview } =
  await import("../features/dashboard/components/dashboard-overview.tsx");
const { DepartureOperationsScreen } =
  await import("../features/departure-operations/components/departure-operations-screen.tsx");
const { DepartureManifest } =
  await import("../features/departure-operations/components/departure-manifest.tsx");
const { DepartureOperationLinkFiltersSchema, taskList } =
  await import("../features/departure-operations/departure-operations.schema.ts");
const { departureOperationPath } =
  await import("../features/departure-operations/departure-operations.paths.ts");
const reader = { actorId: "operator", roleId: "manager" };
const permissions = [
  "UI:dashboard",
  "UI:dashboard/departure-operations",
  "departure_operation.get_all",
];
const key = ["overview", "departure-operations", reader];
const period = {
  dateFrom: "2029-12-23",
  dateTo: "2029-12-29",
  missingMeetingDepartures: 2,
  missingPassengers: 9,
};

test("the crew list shows attendance on the passenger row and only permits marking during gathering", () => {
  const id = "crew-trip";
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    ["departure-operations", reader, "manifest", id, "vi"],
    [
      {
        bookingId: "order",
        bookingCode: "DT-028",
        contactName: "Crew passenger",
        remainingVnd: 0,
        rows: [
          {
            key: "one",
            name: "Crew passenger",
            ageGroup: "adult",
            attendanceStatus: "present",
          },
        ],
      },
    ],
  );
  const props = {
    reader,
    id,
    locale: "vi",
    departureDate: "2029-12-23",
    canUpdate: false,
  };

  const preparing = renderOverview(DepartureManifest, props, { queryClient });
  const gathering = renderOverview(
    DepartureManifest,
    { ...props, showAttendance: true, canMark: true },
    { queryClient },
  );
  const departed = renderOverview(
    DepartureManifest,
    { ...props, showAttendance: true },
    { queryClient },
  );

  assert.doesNotMatch(preparing, />Điểm danh<\/th>/);
  assert.match(gathering, />Điểm danh<\/th>/);
  assert.match(gathering, /<tr[^>]*>.*Crew passenger.*Có mặt.*<\/tr>/s);
  assert.match(gathering, />Cập nhật điểm danh<\/button>/);
  assert.match(departed, /<tr[^>]*>.*Crew passenger.*Có mặt.*<\/tr>/s);
  assert.doesNotMatch(departed, />Cập nhật điểm danh<\/button>/);
});

function render(locale, queryClient, grants = permissions) {
  return renderOverview(
    DashboardOverview,
    {
      departureOperationReader: reader,
      departureReader: null,
      inquiryReader: null,
      retreatLabels: {},
      today: "2029-12-22T17:00:00Z",
      permissions: grants,
    },
    {
      locale,
      queryClient,
      destinations: ["overview", "departure-operations"],
    },
  );
}

test("overview shows live departure operations counts and exact list links in both languages", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(key, period);
    const html = render(locale, queryClient);
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

    assert.match(
      text,
      locale === "vi"
        ? /Chuyến thiếu thông tin tập trung trong 7 ngày tới 2 Hành khách thiếu thông tin trong 7 ngày tới 9/
        : /Departures missing meeting details in the next 7 days 2 Passengers missing information in the next 7 days 9/,
    );
    const href = `/${locale}/dashboard/departure-operations?dateFrom=2029-12-23&amp;dateTo=2029-12-29&amp;excludeDeparted=true`;

    assert.ok(
      html.includes(
        `href="${href}&amp;missingMeeting=true&amp;hasConfirmedBookings=true"`,
      ),
    );
    assert.ok(html.includes(`href="${href}&amp;missingPassengers=true"`));
    assert.doesNotMatch(text, /Dữ liệu mẫu|Sample data/);

    for (const omitted of permissions) {
      const hidden = render(
        locale,
        queryClient,
        permissions.filter((grant) => grant !== omitted),
      );
      assert.doesNotMatch(
        hidden,
        /dateFrom=2029-12-23|Passengers missing information|Hành khách thiếu thông tin/,
      );
    }
  }
});

test("unavailable departure alerts show an error without counts or filter links", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryOnMount: false } },
  });
  await assert.rejects(
    queryClient.fetchQuery({
      queryKey: key,
      queryFn: () => Promise.reject(new Error("unavailable")),
    }),
  );

  const html = render("en", queryClient);
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

  assert.match(
    text,
    /Departures missing meeting details in the next 7 days Unavailable Passengers missing information in the next 7 days Unavailable/,
  );
  assert.doesNotMatch(html, /href="[^"]*departure-operations|Sample data/);
});

test("both overview links open the list at page one with the matching date and alert filters", () => {
  const locale = "en";
  const queryClient = new QueryClient();
  queryClient.setQueryData(key, period);
  const overview = render(locale, queryClient);
  const matches = overview.matchAll(
    /href="([^\"]+departure-operations\?[^\"]+)"/g,
  );
  const row = {
    id: "test-departure",
    code: "KH-017",
    tourTitle: "Departure A",
    departureDate: "2029-12-23",
    capacity: 10,
    confirmedSeats: 4,
    completePassengers: 1,
    missingPassengers: 3,
    operationStatus: "preparing",
  };

  for (const [match, expected] of [
    { missingMeeting: true, hasConfirmedBookings: true },
    { missingPassengers: true },
  ].entries()) {
    const link = matches.next().value?.[1];
    assert.ok(link, `link ${match + 1}`);
    const query = new URL(link.replaceAll("&amp;", "&"), "http://localhost")
      .searchParams;
    const initialFilters = DepartureOperationLinkFiltersSchema.parse(
      Object.fromEntries(query),
    );

    queryClient.setQueryData(
      [
        "departure-operations",
        reader,
        "list",
        {
          locale,
          page: 1,
          limit: 10,
          search: "",
          dateFrom: period.dateFrom,
          dateTo: period.dateTo,
          excludeDeparted: true,
          ...expected,
        },
      ],
      { items: [row], total: 1 },
    );
    const html = renderOverview(
      DepartureOperationsScreen,
      {
        reader,
        permissions,
        initialFilters,
      },
      { locale, queryClient, destinations: ["departure-operations"] },
    );

    assert.match(html, /KH-017/);
    const body = html.match(/<tbody.*?<\/tbody>/s)?.[0] ?? "";

    assert.doesNotMatch(body, /Unassigned|Meeting details missing|—/);
    assert.match(html, /Dec 23, 2029.*Dec 29, 2029/);
    assert.match(html, /Not yet departed/);
    assert.match(
      html,
      expected.missingMeeting
        ? /Has confirmed bookings/
        : /Needs attention.*Has missing information/,
    );
    queryClient.removeQueries({
      queryKey: ["departure-operations", reader, "list"],
    });
  }
});

test("departure operations keep four primary filters and open accessible records in the list", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(["departure-operations", reader, "task-summaries"], {
    items: [],
    progress: {},
  });
  const id = "7b5acecc-942c-402a-b1b3-9094bda94904";
  queryClient.setQueryData(
    [
      "departure-operations",
      reader,
      "list",
      { locale: "en", page: 1, limit: 10, search: "", excludeDeparted: false },
    ],
    {
      items: [
        {
          id,
          code: "KH-017",
          tourTitle: "Departure A",
          departureDate: "2029-12-23",
          capacity: 10,
          confirmedSeats: 4,
          presentPassengers: 2,
          completePassengers: 1,
          missingPassengers: 3,
          meeting: {
            date: "2029-12-22",
            time: "00:00",
            locationName: "Main station",
            address: "1 Main Street",
          },
          operationStatus: "preparing",
        },
        {
          id: "ec2a5c1b-73b8-4ea3-96d4-9d916bc6be63",
          code: "KH-018",
          tourTitle: "Departure B",
          departureDate: "2029-12-23",
          capacity: 10,
          confirmedSeats: 0,
          presentPassengers: 0,
          completePassengers: 0,
          missingPassengers: 0,
          meeting: {
            date: "2029-12-23",
            time: "06:30",
            locationName: "Main station",
            address: "1 Main Street",
          },
          operationStatus: "preparing",
        },
      ],
      total: 2,
    },
  );
  const html = renderOverview(
    DepartureOperationsScreen,
    { reader, permissions: [...permissions, "departure_operation.get_detail"] },
    { locale: "en", queryClient, destinations: ["departure-operations"] },
  );

  const filters = Array.from(
    html.matchAll(
      /<button[^>]*data-slot="popover-trigger"[^>]*>([\s\S]*?)<\/button>/g,
    ),
    ([, content]) => content.replace(/<[^>]*>/g, "").trim(),
  );
  const header = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";

  assert.match(header, /role="checkbox"/);
  assert.deepEqual(
    Array.from(header.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs), ([, cell]) =>
      cell.replace(/<[^>]*>/g, "").trim(),
    ).slice(1, -1),
    [
      "Departure code / Tour",
      "Seats",
      "Attendance",
      "Guest details",
      "Operator",
      "Meeting",
      "Departure",
      "Status",
    ],
  );
  assert.deepEqual(
    Array.from(
      header.matchAll(
        /<button\b[^>]*aria-haspopup="menu"[^>]*><span>([^<]+)<\/span>/g,
      ),
      ([, label]) => label,
    ),
    ["Departure"],
  );

  assert.match(html, /text-destructive">2<\/span>\/4<\/td>/);
  assert.match(html, /text-destructive">1<\/span>\/4<\/td>/);
  assert.match(html, />00:00 22\/12\/2029<\/time>/);
  assert.match(html, />06:30 23\/12\/2029<\/time>/);
  assert.doesNotMatch(html, /text-destructive">0<\/span>\/0/);
  assert.doesNotMatch(html, /3 missing/);
  assert.match(html, /Tasks across departures \(0\)/);
  assert.doesNotMatch(html, /My tasks|<details/);
  const listOnly = renderOverview(
    DepartureOperationsScreen,
    { reader, permissions },
    { locale: "en", queryClient, destinations: ["departure-operations"] },
  );
  assert.doesNotMatch(listOnly, /Tasks across departures/);

  assert.deepEqual(filters, [
    "Status",
    "Operator",
    "Needs attention",
    "Departure",
  ]);
  assert.match(html, /<button[^>]*><span[^>]*>KH-017<\/span>/);
  assert.equal(
    departureOperationPath(id),
    `/dashboard/departure-operations?record=${id}`,
  );
});

test("cancellation history shows customer explanation and only the financial figures provided", async () => {
  const { CancellationHistory } =
    await import("../features/departure-operations/components/departure-cancellation.tsx");
  const details = {
    reason: "weather",
    explanation: "Storm warning",
    pending: 1,
    confirmed: 2,
    passengers: 9,
  };
  const render = (data) =>
    renderOverview(
      CancellationHistory,
      { detailsJson: JSON.stringify(data) },
      {
        locale: "en",
        queryClient: new QueryClient(),
        destinations: ["departure-operations"],
      },
    );

  const html = render(details);

  assert.match(html, /3 bookings .*1 held, 2 confirmed.*9 passengers/);
  assert.match(html, /Weather or natural disaster.*Storm warning/);
  assert.doesNotMatch(html, /Funds held/);
  assert.match(
    render({ ...details, retainedVnd: 200000 }),
    /Funds held.*200,000/,
  );
});

test("both cancellation views show overdue contact independently of booking status and restrict retained funds", async () => {
  const { CancellationCases } =
    await import("../features/departure-operations/components/cancellation-cases.tsx");

  for (const departureId of ["trip", undefined]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["departure-operations", reader, "cases", departureId],
      {
        completed: false,
        total: 2,
        resolved: 1,
        pending: 1,
        awaitingRefund: 0,
        overdue: 1,
        items: [
          {
            departureId: "trip",
            reconciliationRequired: false,
            bookingId: "resolved-id",
            bookingCode: "DT-024",
            departureCode: "KH-300",
            name: "Mai",
            bookingStatus: "cancelled",
            status: "resolved",
            overdue: false,
            escalation: false,
            history: [],
            directContact: false,
          },
          {
            departureId: "trip",
            reconciliationRequired: false,
            bookingId: "id",
            bookingCode: "DT-025",
            departureCode: "KH-300",
            name: "Lan",
            bookingStatus: "confirmed",
            status: "awaiting_response",
            overdue: true,
            dueAt: "2029-12-28T00:00:00.000Z",
            escalation: true,
            history: [],
            directContact: true,
            contactPhone: "090 123 4567",
            contactEmail: "lan+booking@example.com",
            cancellationEmailFailed: true,
            retainedVnd: departureId ? undefined : 250000,
          },
        ],
      },
    );

    const html = renderOverview(
      CancellationCases,
      {
        reader,
        departureId,
        canEdit: false,
        permissions: departureId
          ? []
          : ["UI:dashboard/bookings", "booking.get_all"],
      },
      {
        locale: "en",
        queryClient,
        destinations: ["departure-operations", "bookings"],
      },
    );

    if (departureId) {
      assert.match(html, /Pending <strong>1/);
      assert.doesNotMatch(html, /0901234567|@example\.com|Send failed/);
    } else {
      assert.doesNotMatch(html, /Overdue <strong>|Pending <strong>/);
      assert.match(html, /href="tel:0901234567"/);
      assert.match(html, /href="mailto:lan%2Bbooking@example\.com"/);
      assert.match(html, /Send failed/);
      assert.match(html, /No email/);
    }

    assert.doesNotMatch(html, /overdue booking/);
    assert.match(html, /aria-label="View contact for booking DT-025"/);
    assert.doesNotMatch(html, /Unassigned|—/);
    assert.doesNotMatch(html, /role="checkbox"/);
    assert.match(html, /Booking code \/ Departure code/);
    assert.match(html, /<td[^>]*sticky end-0[^>]*>.*View contact/s);
    assert.match(html, /DT-025/);
    assert.ok(html.indexOf("DT-025") < html.indexOf("DT-024"));
    assert.doesNotMatch(html, /<th[^>]*>Booking status<\/th>/);
    assert.match(html, /Awaiting response/);
    assert.match(html, /<time[^>]+class="text-destructive"[^>]*>/);
    assert.doesNotMatch(html, /<p class="text-destructive">Overdue<\/p>/);
    assert.match(html, /Manager intervention needed/);
    assert.doesNotMatch(html, /Direct contact required/);
    assert.equal(html.includes("250,000"), !departureId);
  }
});

test("returned trips show attendance, safety checks for editors and overdue warnings", async () => {
  const { DepartureCompletion, DepartureCompletionForm } =
    await import("../features/departure-operations/components/departure-completion.tsx");

  for (const canEdit of [true, false]) {
    const html = renderOverview(
      DepartureCompletion,
      {
        reader,
        canEdit,
        operation: {
          id: "trip",
          confirmedSeats: 6,
          presentPassengers: 5,
          absentPassengers: 1,
          returnOverdue: true,
          expectedReturnDate: "2030-01-12",
        },
      },
      {
        locale: "vi",
        queryClient: new QueryClient(),
        destinations: ["departure-operations"],
      },
    );
    assert.doesNotMatch(html, /<form|<input|<textarea|Thêm công việc/);
    assert.equal(/<button[^>]*>Xác nhận kết thúc chuyến/.test(html), canEdit);

    for (const operationStatus of ["completed", "departed"]) {
      const corrected = renderOverview(
        DepartureCompletion,
        {
          reader,
          canEdit,
          operation: {
            id: "trip",
            operationStatus,
            previouslyCompleted: true,
            confirmedSeats: 6,
          },
        },
        {
          locale: "vi",
          queryClient: new QueryClient(),
          destinations: ["departure-operations"],
        },
      );

      assert.equal(
        corrected.includes("Mở lại chuyến đã hoàn thành"),
        canEdit && operationStatus === "completed",
      );
      assert.doesNotMatch(corrected, /Thêm công việc/);
    }

    assert.match(html, /Quá ngày về dự kiến/);
    assert.match(html, /Đăng ký 6 · Tham gia 5 · Vắng 1/);
  }

  const form = renderOverview(
    DepartureCompletionForm,
    {
      reader,
      operation: { id: "trip", confirmedSeats: 6 },
      onCancel: () => {},
    },
    {
      locale: "vi",
      queryClient: new QueryClient(),
      destinations: ["departure-operations"],
    },
  );

  assert.match(form, /Thêm công việc/);
  assert.match(form, /Đã lập đủ phiếu thu tiền mặt/);
  assert.match(form, /Bao gồm phụ thu/);
  assert.match(form, /Đã xác minh tình trạng tất cả khách/);
});

test("completion history shows the actual Vietnam return time and exceptions", async () => {
  const { CompletionHistory } =
    await import("../features/departure-operations/components/departure-completion.tsx");
  const detailsJson = JSON.stringify({
    actualReturnAt: "2030-01-12T13:00:00.000Z",
    outcome: "changed",
    description: "Bỏ điểm tham quan",
    exceptions: "Khách tự về",
    returned: true,
    passengersAccountedFor: true,
    safetyControlled: true,
    emergenciesReceived: true,
  });

  const html = renderOverview(
    CompletionHistory,
    { detailsJson },
    {
      locale: "vi",
      queryClient: new QueryClient(),
      destinations: ["departure-operations"],
    },
  );

  assert.match(html, /20:00/);
  assert.match(html, /Hoàn thành có thay đổi chương trình/);
  assert.match(html, /Khách tự về/);
});

test("task tab separates overdue warnings, shows amounts by kind and restricts edits", async () => {
  const { DepartureTasks } =
    await import("../features/departure-operations/components/departure-tasks.tsx");
  const queryClient = new QueryClient();
  const item = {
    kind: "complaint",
    status: "processing",
    operatorName: "Lan",
    operatorId: "1",
    dueDate: "2030-01-12",
    amountVnd: 30000,
    overdue: true,
    content: "Meal",
    history: [
      {
        status: "pending",
        operatorName: "Lan",
        dueDate: "2030-01-12",
        occurredAt: "2030-01-10T00:00:00Z",
        actorUserId: "manager",
      },
    ],
  };
  queryClient.setQueryData(["departure-operations", reader, "tasks", "trip"], {
    obligations: [
      {
        kind: "debt",
        bookingId: "one",
        bookingCode: "DT-001",
        amountVnd: 3000000,
      },
      {
        kind: "debt",
        bookingId: "two",
        bookingCode: "DT-002",
        amountVnd: 5000000,
      },
      {
        kind: "refund",
        bookingId: "three",
        bookingCode: "DT-003",
        amountVnd: 500000,
      },
    ],
    items: [
      { ...item, id: "b", overdue: false },
      { ...item, id: "a", bookingId: "one", content: "Follow up with guest" },
      {
        ...item,
        id: "voided",
        kind: "remittance",
        amountVnd: 0,
        status: "completed",
        result: "receipt_voided",
        overdue: false,
      },
      {
        ...item,
        id: "cost",
        kind: "supplier",
        party: "Green Hotel",
        amountVnd: 650000,
        overdue: false,
      },
    ],
  });

  for (const canEdit of [false, true]) {
    const html = renderOverview(
      DepartureTasks,
      { reader, id: "trip", canEdit, completed: true },
      { locale: "en", queryClient, destinations: ["departure-operations"] },
    );
    assert.match(html, /8,000,000/);
    assert.match(html, /500,000/);
    assert.match(html, /60,000/);
    assert.match(html, /Green Hotel/);
    assert.match(html, /Cash receipt voided/);
    assert.match(html, /650,000/);
    assert.match(html, /In progress/);
    assert.match(html, /manager/);
    assert.equal(html.split("Overdue").length, 2);
    assert.ok(html.indexOf("Follow up with guest") < html.indexOf("Meal"));
    assert.match(html, /Follow up with guest[\s\S]*?DT-001[\s\S]*?Meal/);
    assert.doesNotMatch(html, />one</);
    assert.equal(html.includes("Add task"), canEdit);
    assert.equal(html.split(">Assign<").length - 1, canEdit ? 3 : 0);
    assert.equal(html.includes(">Edit<"), canEdit);
    assert.doesNotMatch(html, /Save task|<form/);
  }
});

test("post-trip tasks render invoices whose history has no amount", async () => {
  const { DepartureTasks } =
    await import("../features/departure-operations/components/departure-tasks.tsx");
  const departureId = "7b8d3a08-5734-4e38-8bef-9faa087c5315";
  const taskId = "5e38bff1-a6c6-4ac4-a52a-948b7718c1be";
  const queryClient = new QueryClient();
  const tasks = taskList.parse({
    items: [
      {
        id: taskId,
        departureId,
        kind: "invoice",
        content: "Kiểm tra thông tin xuất hóa đơn",
        operatorId: "operator",
        operatorName: "Điều hành",
        dueDate: "2029-12-23",
        revision: 1,
        status: "pending",
        historyJson: JSON.stringify([
          {
            actorUserId: "operator",
            occurredAt: "2029-12-22T00:00:00Z",
            operatorName: "Điều hành",
            dueDate: "2029-12-23",
            status: "pending",
            amountVnd: null,
          },
        ]),
      },
    ],
  });
  queryClient.setQueryData(
    ["departure-operations", reader, "tasks", departureId],
    tasks,
  );

  assert.equal(tasks.items[0].history[0].amountVnd, undefined);
  const html = renderOverview(
    DepartureTasks,
    { reader, id: departureId, canEdit: false, completed: true },
    { queryClient },
  );
  assert.match(html, /Kiểm tra thông tin xuất hóa đơn/);
  assert.doesNotMatch(html, /Không thể xử lý công việc/);
});

test("staff can identify overdue work across trips and open the corresponding tasks", async () => {
  const { TaskOverview } =
    await import("../features/departure-operations/components/task-overview.tsx");
  const items = ["KH-010", "KH-021"].map((departureCode, i) => ({
    id: String(i),
    departureId: String(i),
    departureCode,
    operatorId: "1",
    operatorName: "Lan",
    dueDate: "2030-01-12",
    status: "processing",
    kind: "invoice",
    content: "Check receipt",
    mine: true,
    overdue: i === 0,
    dueToday: i === 1,
  }));
  items.push({
    ...items[0],
    id: "missing",
    operatorName: "",
    operatorId: "",
    dueDate: "",
    mine: false,
    overdue: false,
    kind: "debt",
    content: "DT-123",
  });
  const html = renderOverview(
    TaskOverview,
    { items, canViewAll: true, onView: () => {} },
    {
      locale: "en",
      queryClient: new QueryClient(),
      destinations: ["departure-operations"],
    },
  );
  assert.match(html, /role="group" aria-label="Tasks across departures"/);
  assert.match(html, /Assignee/);
  assert.match(
    html,
    /<span class="text-destructive">3<\/span> tasks to handle/,
  );
  assert.match(html, /Awaiting assignment/);
  assert.match(html, /KH-010/);
  assert.match(html, /KH-021/);
  assert.equal(html.split("Check receipt").length, 3);
});
