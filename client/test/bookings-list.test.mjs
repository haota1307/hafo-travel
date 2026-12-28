import { register } from "node:module";

register("./support/bookings-loader.mjs", import.meta.url);

const { test } = await import("node:test");
const { default: assert } = await import("node:assert/strict");
const { QueryClient } = await import("@tanstack/react-query");
const { renderOverview } =
  await import("./support/dashboard-overview-render.mjs");
const { BookingsScreen } =
  await import("../features/bookings/components/bookings-screen.tsx");
const { bookingActions, bookingSections } =
  await import("../features/bookings/components/booking-sheet.tsx");
const { BookingPayments } =
  await import("../features/bookings/components/booking-payments.tsx");
const reader = { actorId: "staff", roleId: "sales" };
const permissions = [
  "UI:dashboard/bookings",
  "booking.get_all",
  "booking.create",
];

test("booking sections keep passengers and history accessible and gate payments and requests", () => {
  const ids = (record, canReadPayments) =>
    bookingSections(record, canReadPayments).map(({ id }) => id);

  assert.deepEqual(ids({}, false), ["passenger-list", "history"]);
  assert.deepEqual(ids({}, true), ["passenger-list", "payments", "history"]);
  assert.deepEqual(ids({ customerRequest: { status: "pending" } }, false), [
    "passenger-list",
    "history",
    "customer-requests",
  ]);
});

test("cancelled departures have a separate sales page with both read grants", async () => {
  const {
    accessibleDestinations,
    visibleNavigation,
    canViewBookingCancellations,
    navigationPath,
  } = await import("../features/dashboard/sections.ts");
  const grants = [
    ...permissions,
    "UI:dashboard/departure-operations",
    "departure_operation.get_all",
    "departure_operation.get_detail",
  ];
  const queryClient = new QueryClient();
  const renderPage = (cancellations, permissions) =>
    renderOverview(
      BookingsScreen,
      { reader, permissions, cancellations },
      { locale: "en", queryClient },
    );

  assert.equal(canViewBookingCancellations(grants), true);
  assert.equal(canViewBookingCancellations(grants.slice(0, -1)), false);
  assert.equal(canViewBookingCancellations(grants.slice(3)), false);
  assert.equal(
    navigationPath("booking-cancellations"),
    "/dashboard/bookings/cancellations",
  );
  assert.deepEqual(
    visibleNavigation(accessibleDestinations(grants), true)[0].pages,
    ["bookings", "booking-cancellations"],
  );
  assert.match(renderPage(true, grants), /Cancelled departures/);
  assert.equal(
    queryClient.getQueryCache().findAll({ queryKey: ["bookings"] }).length,
    0,
  );
  assert.doesNotMatch(renderPage(false, grants), /Cancelled departures/);
  assert.doesNotMatch(renderPage(true, permissions), /Cancelled departures/);
});

test("the payment tab shows the refund balance to staff with both read grants", () => {
  const booking = {
    id: "c69ec2aa-b6a2-47ec-af9b-78af7bcd1f57",
    status: "cancelled",
    totalVnd: 8_000_000,
    paidVnd: 3_000_000,
    refundedVnd: 1_000_000,
    retainedVnd: 2_000_000,
    remainingVnd: 0,
    refundableVnd: 2_000_000,
  };
  const grants = [...permissions, "UI:dashboard/payments", "payment.read"];
  const html = renderOverview(BookingPayments, {
    booking,
    reader,
    permissions: grants,
  });

  for (const [label, amount] of [
    ["Giá trị đơn", "8\\.000\\.000"],
    ["Đã thu", "3\\.000\\.000"],
    ["Đã hoàn", "1\\.000\\.000"],
    ["Còn giữ", "2\\.000\\.000"],
    ["Còn phải thu", "0"],
    ["Có thể hoàn thêm", "2\\.000\\.000"],
  ]) {
    assert.match(
      html,
      new RegExp(`>${label}</dt><dd[^>]*>${amount}\\s*VND</dd>`),
    );
  }

  for (const deny of ["booking.get_all", "payment.read"]) {
    const restricted = renderOverview(BookingPayments, {
      booking,
      reader,
      permissions: grants.filter((grant) => grant !== deny),
    });

    assert.equal(restricted, "");
  }
});

test("the creator links to the staff record only with account access", async () => {
  const { BookingCreator } =
    await import("../features/bookings/components/booking-creator.tsx");
  const { usersQueryKeys } = await import("../features/users/users.queries.ts");
  const queryClient = new QueryClient();
  const userId = "creator-id";
  const access = { actorId: reader.actorId, canRead: true, canOpen: true };
  queryClient.setQueryData(usersQueryKeys.detail(reader.actorId, userId), {
    fullName: "Nguyễn An",
  });

  const link = renderOverview(
    BookingCreator,
    { userId, access },
    { queryClient },
  );
  assert.match(link, /dashboard\/users\?record=creator-id/);
  assert.match(link, />Nguyễn An<\/a>/);

  const restricted = { ...access, canRead: false, canOpen: false };
  assert.equal(
    renderOverview(
      BookingCreator,
      { userId, access: restricted },
      { queryClient },
    ),
    "—",
  );
  assert.equal(
    renderOverview(
      BookingCreator,
      {
        userId: reader.actorId,
        access: { ...restricted, actorName: "Lê Anh" },
      },
      { queryClient },
    ),
    "Lê Anh",
  );
});

test("customer creators use the customer profile only with customer access", async () => {
  const { BookingCreator } =
    await import("../features/bookings/components/booking-creator.tsx");
  const { customersQueryKeys } =
    await import("../features/customers/customers.queries.ts");
  const queryClient = new QueryClient();
  const userId = "customer-id";
  const access = {
    actorId: reader.actorId,
    canRead: false,
    canOpen: false,
    canReadCustomer: true,
  };
  queryClient.setQueryData(customersQueryKeys.detail(reader.actorId, userId), {
    fullName: "Khách đặt tour",
  });

  const html = renderOverview(
    BookingCreator,
    { userId, customer: true, access },
    { queryClient },
  );
  assert.match(html, /dashboard\/customers\?record=customer-id/);
  assert.match(html, /Khách đặt tour/);
  assert.equal(
    renderOverview(
      BookingCreator,
      { userId, customer: true, access: { ...access, canReadCustomer: false } },
      { queryClient },
    ),
    "—",
  );
});

function render(locale, data, grants = permissions) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, staleTime: Infinity },
    },
  });

  const queryKey = [
    "bookings",
    reader,
    locale,
    1,
    10,
    "",
    { status: "confirmed", sortBy: "createdAt", sortOrder: "desc" },
  ];

  if (data) {
    queryClient.setQueryData(queryKey, data);
  }

  if (data instanceof Error) {
    const query = queryClient.getQueryCache().find({ queryKey });

    query.setState({
      data: undefined,
      status: "error",
      fetchStatus: "idle",
      error: data,
    });
  }

  return renderOverview(
    BookingsScreen,
    { reader, permissions: grants },
    { locale, queryClient },
  );
}

test("the dashboard opens the overview status filter and renders real bookings in both languages", () => {
  const data = {
    items: [
      {
        id: "c69ec2aa-b6a2-47ec-af9b-78af7bcd1f57",
        code: "DT-888",
        departureCode: "KH-002",
        name: "Real Customer",
        tourTitle: "Real Tour",
        departureDate: "2030-01-12",
        adultCount: 2,
        childCount: 1,
        infantCount: 0,
        totalVnd: 21700000,
        paymentStatus: "partial",
        paidVnd: 3000000,
        remainingVnd: 18700000,
        status: "confirmed",
      },
    ],
    total: 1,
    filterDepartures: [],
    pendingCustomerRequestCount: 2,
  };

  for (const locale of ["vi", "en"]) {
    const html = render(locale, data);
    assert.match(
      html,
      locale === "vi"
        ? /Mã đơn \/ chuyến.*?<\/th>.*?Tên người đặt/s
        : /Booking code \/ Departure code.*?<\/th>.*?Contact name/s,
    );
    assert.match(html, locale === "vi" ? /Chọn tất cả/ : /Select all/);
    assert.match(
      html,
      locale === "vi" ? /Chọn dòng · DT-888/ : /Select row · DT-888/,
    );
    assert.match(html, />DT-888<.*?>KH-002<.*?<\/td>.*?>Real Customer</s);
    assert.doesNotMatch(
      html.match(/<tbody.*?<\/tbody>/s)?.[0] ?? "",
      /Real Tour/,
    );
    assert.match(html, /12\/01\/2030</);
    assert.match(html, />3</);
    assert.match(html, /21[.,]700[.,]000/);
    assert.doesNotMatch(html, /selectAll|Dữ liệu mẫu|Sample data/);
    const toolbar = html.split("<table", 1)[0];
    const filterLabels = Array.from(
      toolbar.matchAll(
        /<button[^>]*data-slot="popover-trigger"[^>]*>([\s\S]*?)<\/button>/g,
      ),
      ([, content]) =>
        content
          .replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
    );
    assert.deepEqual(
      filterLabels,
      locale === "vi"
        ? [
            "Trạng thái 1 Đã xác nhận",
            "Yêu cầu đang chờ (2)",
            "Ngày khởi hành",
            "Bộ lọc khác",
          ]
        : [
            "Status 1 Confirmed",
            "Pending requests (2)",
            "Departure date",
            "More filters",
          ],
    );
    assert.doesNotMatch(html, /Ngày đặt từ|Booked from|Chọn ngày|Select date/);
    const header = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";
    const sortable = Array.from(
      header.matchAll(
        /<button\b[^>]*aria-haspopup="menu"[^>]*><span>([^<]+)<\/span>/g,
      ),
      ([, label]) => label,
    );

    assert.deepEqual(
      sortable,
      locale === "vi"
        ? ["Ngày khởi hành", "Tổng tiền"]
        : ["Departure date", "Total"],
    );
    assert.match(
      header,
      locale === "vi"
        ? /Tên người đặt.*Ngày khởi hành.*Số khách.*Tổng tiền.*Trạng thái.*Yêu cầu của khách/s
        : /Contact name.*Departure date.*Guests.*Total.*Status.*Customer requests/s,
    );
    assert.doesNotMatch(header, />Hành trình<|>Tour</);

    const grants = [...permissions, "UI:dashboard/payments", "payment.read"];
    const withPayments = render(locale, data, grants);

    const paymentToolbar = withPayments.split("<table", 1)[0];
    assert.doesNotMatch(
      paymentToolbar,
      locale === "vi" ? /Thanh toán/ : /Payment/,
    );
    const paymentHeader = withPayments.match(/<thead.*?<\/thead>/s)?.[0] ?? "";
    const paymentRows = withPayments.match(/<tbody.*?<\/tbody>/s)?.[0] ?? "";

    assert.match(
      paymentRows,
      locale === "vi" ? />Còn phải thu<\/span>/ : />Payment due<\/span>/,
    );
    assert.match(
      paymentRows,
      locale === "vi"
        ? /aria-description="Đã xác nhận, còn phải thu\./
        : /aria-description="Confirmed with payment due\./,
    );
    assert.match(paymentRows, /whitespace-nowrap rounded-full/);
    assert.doesNotMatch(paymentHeader, />Thanh toán<|>Payment</);
    assert.equal(
      (paymentRows.match(/rounded-full bg-current/g) ?? []).length,
      1,
    );
    assert.match(withPayments, /3[.,]000[.,]000.*18[.,]700[.,]000/s);

    const overdue = render(
      locale,
      { ...data, items: [{ ...data.items[0], departureDate: "2000-01-01" }] },
      grants,
    );
    assert.match(
      overdue,
      locale === "vi" ? />Quá hạn thu<\/span>/ : />Payment overdue<\/span>/,
    );

    for (const [refundStatus, refundedVnd, label] of [
      [
        "partially_refunded",
        1000000,
        locale === "vi" ? "Hoàn một phần" : "Partial refund",
      ],
      [
        "fully_refunded",
        21700000,
        locale === "vi" ? "Đã hoàn tiền" : "Refunded",
      ],
    ]) {
      const result = render(
        locale,
        {
          items: [
            {
              ...data.items[0],
              paymentStatus: "paid",
              paidVnd: 21700000,
              remainingVnd: 0,
              refundStatus,
              refundedVnd,
            },
          ],
          total: 1,
        },
        grants,
      );
      assert.ok(result.includes(`>${label}</span>`));
      assert.doesNotMatch(result, />Đã thanh toán<|>Paid</);
      assert.match(
        result,
        /aria-description="[^"]*21[.,]700[.,]000[^"]*(Đã hoàn|Refunded)[^"]*(Còn phải thu|Balance due)[^"0-9]*0/,
      );
    }

    for (const [status, paymentStatus, paidVnd, label] of [
      [
        "confirmed",
        "paid",
        21700000,
        locale === "vi" ? "Đã thu đủ" : "Paid in full",
      ],
      ["cancelled", "unpaid", 0, locale === "vi" ? "Đã hủy" : "Cancelled"],
      [
        "cancelled",
        "partial",
        3000000,
        locale === "vi" ? "Hủy, còn giữ tiền" : "Cancelled, funds held",
      ],
    ]) {
      const result = render(
        locale,
        {
          ...data,
          items: [
            {
              ...data.items[0],
              status,
              paymentStatus,
              paidVnd,
              remainingVnd: 0,
            },
          ],
        },
        grants,
      );
      const rows = result.match(/<tbody.*?<\/tbody>/s)?.[0] ?? "";

      assert.ok(rows.includes(`>${label}</span>`));
      assert.equal((rows.match(/rounded-full bg-current/g) ?? []).length, 1);
    }

    for (const deny of ["payment.read", "UI:dashboard/payments"]) {
      const restricted = render(
        locale,
        data,
        grants.filter((grant) => grant !== deny),
      );

      assert.doesNotMatch(
        restricted,
        /Thanh toán|Payment|Partially paid|18[.,]700[.,]000/,
      );
    }
  }
});

test("free departures show immediate confirmation instead of a hold deadline in both languages", async () => {
  const { BookingForm } =
    await import("../features/bookings/components/booking-form.tsx");
  const departure = {
    id: "departure",
    code: "KH-002",
    tourTitle: "City tour",
    departureDate: "2099-01-12",
    priceVnd: 0,
  };
  const props = {
    initialValues: { departureId: departure.id },
    departures: [departure],
    canConfirm: false,
    pending: false,
  };

  for (const locale of ["vi", "en"]) {
    const html = renderOverview(BookingForm, props, { locale });

    assert.match(
      html,
      locale === "vi" ? /Không cần thanh toán/ : /No payment required/,
    );
    assert.doesNotMatch(html, /booking-hold-date|booking-hold-time/);
  }

  const payable = renderOverview(BookingForm, {
    ...props,
    departures: [{ ...departure, priceVnd: 1 }],
  });

  assert.match(payable, /booking-hold-date/);
});

test("restricted booking responses keep the booking total without inventing a balance", async () => {
  const { bookingSchema } =
    await import("../features/bookings/bookings.schema.ts");
  const { BookingBalanceNotice } =
    await import("../features/bookings/components/booking-balance-notice.tsx");
  const booking = bookingSchema.parse({
    id: "booking",
    code: "DT-001",
    name: "Customer",
    departureId: "departure",
    departureCode: "KH-001",
    tourId: "tour",
    tourTitle: "City tour",
    departureDate: "2030-01-12",
    adultCount: 1,
    childCount: 0,
    infantCount: 0,
    adultPriceVnd: 1000000,
    totalVnd: 1000000,
    guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
    status: "pending",
    holdExpiresAt: "2029-12-01T05:00:00Z",
    createdAt: "2029-12-01T03:00:00Z",
    createdBy: "staff",
  });

  assert.equal(booking.totalVnd, 1000000);
  assert.equal(booking.paymentStatus, undefined);
  assert.equal(booking.paidVnd, undefined);
  assert.equal(booking.remainingVnd, undefined);
  assert.equal(
    renderOverview(BookingBalanceNotice, { booking, newTotal: 500000 }),
    "",
  );
});

test("price adjustments warn about the excess and show a zero balance in both languages", async () => {
  const { BookingPriceAdjustment } =
    await import("../features/bookings/components/booking-price-adjustment.tsx");
  const booking = {
    status: "confirmed",
    departureDate: "2099-01-12",
    adultCount: 1,
    childCount: 0,
    infantCount: 0,
    adultPriceVnd: 10_000_000,
    discountVnd: 8_000_000,
    totalVnd: 2_000_000,
    paidVnd: 3_000_000,
  };

  for (const locale of ["vi", "en"]) {
    const html = renderOverview(
      BookingPriceAdjustment,
      { booking, reader, locale, canAdjustPrice: true },
      { locale },
    );

    assert.match(
      html,
      locale === "vi"
        ? /Thanh toán thừa.*1\.000\.000/s
        : /Overpaid.*1,000,000/s,
    );
    assert.match(
      html,
      locale === "vi" ? /Còn phải thu.*>0/s : /Balance due.*VND\s*0/s,
    );
  }
});

test("edit mode requires a permitted operation on an active booking", () => {
  const now = new Date("2030-01-01T12:00:00Z");
  const booking = { status: "confirmed", departureDate: "2030-01-02" };
  const edit = { canUpdate: true };
  const pending = {
    ...booking,
    status: "pending",
    holdExpiresAt: "2030-01-01T13:00:00Z",
  };

  const ids = (record, permissions, time = now) =>
    bookingActions(record, permissions, time).map(({ id }) => id);

  assert.deepEqual(ids(booking, {}), []);
  assert.deepEqual(ids(booking, edit), ["edit", "passengers"]);
  assert.deepEqual(ids(booking, { canConfirm: true }), []);
  assert.deepEqual(ids(pending, { canConfirm: true }), ["confirm"]);
  assert.deepEqual(
    ids(pending, {
      canCancel: true,
      canAdjustPrice: true,
      canChangeDeparture: true,
    }),
    ["edit", "adjust-price", "cancel"],
  );
  assert.deepEqual(ids(pending, edit, new Date(pending.holdExpiresAt)), []);
  assert.deepEqual(ids({ ...booking, status: "cancelled" }, edit), []);
  assert.deepEqual(ids(booking, edit, new Date("2030-01-02T17:00:00Z")), []);
  const after = new Date("2030-01-03T17:00:00Z");
  const permissions = {
    ...edit,
    canCancel: true,
    canAdjustPrice: true,
    canChangeDeparture: true,
  };

  for (const departureOperationStatus of ["departed", "completed"]) {
    const trip = { ...booking, departureOperationStatus };

    assert.deepEqual(ids(trip, permissions, after), ["adjust-price"]);
    assert.deepEqual(ids(trip, edit, after), []);
    assert.deepEqual(
      ids({ ...pending, departureOperationStatus }, permissions, after),
      [],
    );
  }
});

test("the dashboard distinguishes loading, empty and denied booking access", () => {
  assert.match(render("en"), /Loading…/);
  assert.match(
    render("en", { items: [], total: 0, filterDepartures: [] }),
    /No bookings found/,
  );
  const failed = render("en", new Error("Network failure"));
  assert.match(failed, /500/);
  assert.doesNotMatch(failed, /Loading\u2026|No bookings found/);
  const denied = render("en", undefined, ["booking.create"]);
  assert.doesNotMatch(denied, /Add booking|Loading…|No bookings found/);
});
