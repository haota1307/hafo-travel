import { register } from "node:module";

register("./support/bookings-loader.mjs", import.meta.url);

const { test } = await import("node:test");
const { default: assert } = await import("node:assert/strict");
const { QueryClient } = await import("@tanstack/react-query");
const { renderOverview } =
  await import("./support/dashboard-overview-render.mjs");
const { BookingsScreen } =
  await import("../features/bookings/components/bookings-screen.tsx");
const { bookingActions } =
  await import("../features/bookings/components/booking-sheet.tsx");
const reader = { actorId: "staff", roleId: "sales" };
const permissions = ["booking.get_all", "booking.create"];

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
        status: "confirmed",
      },
    ],
    total: 1,
    filterDepartures: [],
  };

  for (const locale of ["vi", "en"]) {
    const html = render(locale, data);
    assert.match(
      html,
      locale === "vi"
        ? /Mã đơn \/ Mã chuyến.*?<\/th>.*?Tên người đặt/s
        : /Booking code \/ Departure code.*?<\/th>.*?Contact name/s,
    );
    assert.match(html, locale === "vi" ? /Chọn tất cả/ : /Select all/);
    assert.match(
      html,
      locale === "vi" ? /Chọn dòng · DT-888/ : /Select row · DT-888/,
    );
    assert.match(html, />DT-888<.*?>KH-002<.*?<\/td>.*?>Real Customer</s);
    assert.match(html, /Real Tour/);
    assert.match(html, /12\/01\/2030</);
    assert.match(html, />3</);
    assert.match(html, /21[.,]700[.,]000/);
    assert.doesNotMatch(html, /selectAll|Dữ liệu mẫu|Sample data/);
    assert.match(
      html,
      locale === "vi"
        ? /Hành trình.*Trạng thái.*Ngày đặt.*Ngày khởi hành.*<table/s
        : /Tour.*Status.*Booking date.*Departure date.*<table/s,
    );
    assert.doesNotMatch(html, /Ngày đặt từ|Booked from|Chọn ngày|Select date/);
    assert.equal(
      html.match(/<th\b[^>]*>.*?aria-haspopup="menu".*?<\/th>/gs)?.length,
      7,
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
