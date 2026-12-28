import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime.js";
import { createElement } from "react";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { PaymentsScreen } =
  await import("../features/payments/components/payments-screen.tsx");
const reader = { actorId: "staff", roleId: "finance" };
const grants = [
  "UI:dashboard/payments",
  "payment.read",
  "UI:dashboard/transactions",
];

test("payment permissions show two page rows under four fixed action columns", async () => {
  const { PermissionMatrix } =
    await import("../features/roles/components/permission-matrix.tsx");
  const permissions = [
    ...grants,
    "payment.create",
    "payment.collect_cash",
    "payment.cancel",
    "payment.void_cash",
    "payment.reconcile",
    "payment.sync",
  ];
  const html = renderOverview(PermissionMatrix, {
    roles: [{ id: "staff", name: "Staff", permissions }],
    catalog: new Set(permissions),
    editable: true,
    onChange() {},
  });
  assert.match(html, /Xem.*Tạo.*Sửa.*Xóa/s);
  assert.match(html, /Thanh toán.*Yêu cầu thanh toán.*Giao dịch nhận tiền/s);
  assert.equal(html.match(/scope="row"/g)?.length, 2);
  assert.equal(html.match(/<td /g)?.length, 8);
  assert.doesNotMatch(
    html,
    /Ghi nhận tiền mặt|Hủy phiếu thu|Đối soát giao dịch|Đồng bộ giao dịch/,
  );
});

function render({
  locale = "vi",
  queueTotal = 17,
  permissions = grants,
  kind = "requests",
  query = "",
  data,
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
  const params = new URLSearchParams(query);
  const filters = {
    sortBy: kind === "requests" ? "createdAt" : "occurredAt",
    sortOrder: "desc",
  };
  queryClient.setQueryData(
    [
      "payments",
      reader,
      "transactions",
      1,
      1,
      { status: "RECONCILIATION_REQUIRED" },
    ],
    { items: [], total: queueTotal },
  );
  const queryKey = ["payments", reader, kind, 1, 10, filters];

  if (data instanceof Error) {
    queryClient.getQueryCache().build(queryClient, { queryKey }).setState({
      status: "error",
      fetchStatus: "idle",
      error: data,
    });
  } else if (data) {
    queryClient.setQueryData(queryKey, data);
  }

  return renderOverview(
    SearchParamsContext.Provider,
    {
      value: params,
      children: createElement(PaymentsScreen, { reader, permissions, kind }),
    },
    { locale, queryClient },
  );
}

test("request filters, sortable columns and statuses use the dashboard language", () => {
  const data = {
    total: 4,
    items: ["PENDING", "SUCCEEDED", "EXPIRED", "CANCELLED"].map(
      (status, i) => ({
        paymentId: String(i),
        paymentCode: "DH" + i,
        customerName: "Linh",
        bookingCode: "DT-001",
        amount: 3000000,
        method: i === 1 ? "cash" : "transfer",
        paymentType: i === 1 ? "supplement" : "deposit",
        createdAt: "2026-01-01T21:00:00Z",
        createdBy: "hidden-creator",
        status,
      }),
    ),
  };

  for (const locale of ["vi", "en"]) {
    const html = render({ locale, data });
    const header = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";

    assert.doesNotMatch(html, locale === "vi" ? /Làm mới/ : /Refresh/);
    assert.match(
      html,
      locale === "vi"
        ? /placeholder="[^"]*mã thanh toán[^"]*".*Loại thanh toán.*Phương thức.*Trạng thái.*Ngày tạo.*Ngày hết hạn.*<table/s
        : /placeholder="[^"]*payment code[^"]*".*Payment type.*Method.*Status.*Created at.*Expiry date.*<table/s,
    );
    assert.deepEqual(
      Array.from(
        header.matchAll(
          /<button\b[^>]*aria-haspopup="menu"[^>]*><span>([^<]+)<\/span>/g,
        ),
        ([, label]) => label,
      ),
      locale === "vi" ? ["Số tiền", "Ngày tạo"] : ["Amount", "Created at"],
    );
    assert.match(
      html,
      locale === "vi"
        ? /Chọn tất cả.*Chọn dòng · DH0/s
        : /Select all.*Select row · DH0/s,
    );
    assert.doesNotMatch(
      header,
      /Hạn thanh toán|Ngày thanh toán|Người tạo|Expires at|Paid at|Created by/,
    );
    assert.doesNotMatch(html, /hidden-creator/);
    assert.match(
      html,
      locale === "vi"
        ? /Đặt cọc.*Chuyển khoản.*Chờ thanh toán.*Thanh toán bổ sung.*Tiền mặt.*Thành công.*Hết hạn.*Đã hủy/s
        : /Deposit.*Transfer.*Pending.*Additional payment.*Cash.*Successful.*Expired.*Cancelled/is,
    );
  }
});

test("only sync operators see the bank history action on the transactions page", () => {
  const kind = "transactions";
  const permissions = [...grants, "payment.sync"];
  const label = /Đồng bộ giao dịch/;

  assert.doesNotMatch(render({ permissions }), label);
  assert.doesNotMatch(render({ kind }), label);
  assert.doesNotMatch(
    render({ kind, permissions: [...grants, "payment.reconcile"] }),
    label,
  );
  assert.match(render({ kind, permissions }), label);
  assert.match(
    render({ kind, permissions, locale: "en" }),
    /Sync transactions/,
  );
});

test("empty lists hide selection and pagination and explain the next permitted action", () => {
  const data = { items: [], total: 0 };
  const html = render({
    data,
    queueTotal: 0,
    permissions: [...grants, "payment.create"],
  });
  assert.match(html, /Chọn đơn đặt tour/);
  assert.doesNotMatch(html, /Chọn tất cả|Số dòng mỗi trang|0 cần đối soát/);
  assert.doesNotMatch(render({ data }), /Chọn đơn đặt tour/);
  assert.doesNotMatch(render({ data }), /17 cần đối soát|role="tab"/);
  assert.match(render({ data, kind: "transactions" }), /17 cần đối soát/);
  assert.match(
    render({ data, kind: "transactions", locale: "en" }),
    /17 to reconcile/,
  );
});

test("only payment creators can open the collection form", () => {
  assert.doesNotMatch(render(), /Tạo QR chuyển khoản/);
  assert.match(
    render({ permissions: [...grants, "payment.create"] }),
    /Tạo QR chuyển khoản/,
  );
  assert.match(
    render({ permissions: [...grants, "payment.create"], locale: "en" }),
    /Create transfer QR/,
  );
});

test("cash collection has a separate permission and shows the receipt without bank details", async () => {
  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const permissions = [...grants, "payment.collect_cash"];
  assert.doesNotMatch(
    render({ permissions: [...grants, "payment.create"] }),
    /Ghi nhận tiền mặt/,
  );
  assert.match(render({ permissions }), /Ghi nhận tiền mặt/);
  assert.doesNotMatch(render({ permissions }), /Tạo QR chuyển khoản/);
  assert.match(render({ permissions, locale: "en" }), /Record cash receipt/);
  const record = {
    transactionId: "receipt-id",
    method: "cash",
    amount: 3_000_000,
    occurredAt: "2026-12-19T02:03:04.000Z",
    status: "MATCHED",
    collectedBy: "cashier",
    note: "Front desk",
  };
  const detail = renderOverview(PaymentDetails, { record, reader });
  assert.match(detail, /Tiền mặt.*cashier.*Ghi chú.*Front desk/s);
  assert.doesNotMatch(detail, /Ngân hàng|Tài khoản|QR/);
});

test("only supervisors can void active cash receipts and all readers can see the original reason", async () => {
  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const record = {
    transactionId: "receipt-id",
    paymentId: "payment-id",
    paymentCode: "DH111",
    referenceId: "booking-id",
    method: "cash",
    amount: 5_000_000,
    occurredAt: "2026-12-19T02:03:04.000Z",
    status: "MATCHED",
    cashVoided: false,
  };
  const props = {
    record,
    reader,
    permissions: [...grants, "payment.void_cash"],
  };

  assert.match(renderOverview(PaymentDetails, props), /Hủy phiếu thu/);
  assert.match(
    renderOverview(PaymentDetails, props, { locale: "en" }),
    /Void cash receipt/,
  );
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      ...props,
      permissions: [...grants, "payment.collect_cash", "payment.cancel"],
    }),
    /Hủy phiếu thu/,
  );
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      ...props,
      record: { ...record, method: "transfer" },
    }),
    /Hủy phiếu thu/,
  );

  const queryClient = new QueryClient();
  const voided = { ...record, cashVoided: true };
  queryClient.setQueryData(["payment-activity", reader, record.paymentId], {
    transactions: [voided],
    history: [
      {
        action: "CANCELLED",
        paymentCode: "DH110",
        actorUserId: "other",
        performedAt: "2026-12-19T02:00:00.000Z",
        reason: "QR",
      },
      {
        action: "SUCCEEDED",
        paymentCode: "DH111",
        actorUserId: "cashier",
        performedAt: "2026-12-19T02:01:00.000Z",
      },
      {
        action: "CANCELLED",
        paymentCode: "DH111",
        actorUserId: "manager",
        reason: "Wrong deposit",
        performedAt: "2026-12-19T02:21:00.000Z",
      },
    ],
  });
  const detail = renderOverview(
    PaymentDetails,
    { ...props, record: voided, permissions: grants },
    { queryClient },
  );

  assert.doesNotMatch(detail, /Hủy phiếu thu|other/);
  assert.doesNotMatch(
    renderOverview(
      PaymentDetails,
      { ...props, record: voided },
      { queryClient },
    ),
    /Hủy phiếu thu/,
  );
  assert.match(detail, /Phiếu thu đã hủy.*manager.*Wrong deposit/s);

  const { PaymentActivity } =
    await import("../features/payments/components/payment-activity.tsx");

  for (const [locale, title] of [
    ["vi", /Đã ghi nhận tiền mặt.*Phiếu thu đã hủy/s],
    ["en", /Cash receipt recorded.*Voided cash receipt/s],
  ]) {
    const history = renderOverview(
      PaymentActivity,
      { reader, paymentId: record.paymentId, tab: "history" },
      { queryClient, locale },
    );
    assert.match(history, title);
    assert.match(history, /DH111.*manager.*Wrong deposit/s);
  }
});

test("pending transfers show the downloadable QR, beneficiary and copy the original bank details", async () => {
  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const record = {
    paymentId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
    paymentCode: "DHABC12",
    referenceId: "31301399-817a-4c9f-9661-b51621499c1b",
    bookingCode: "DT-001",
    createdBy: "staff",
    amount: 1250000,
    status: "PENDING",
    createdAt: "2026-01-01T21:00:00Z",
    expiresAt: "2030-01-01T21:15:00Z",
    bankTransfer: {
      bankCode: "VCB",
      accountNumber: "001234",
      accountName: "NGUYEN AN",
      transferContent: "DHABC12",
    },
  };
  const html = renderOverview(PaymentDetails, {
    record,
    reader,
    permissions: grants,
  });
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      record,
      reader,
      permissions: ["UI:dashboard/payments", "payment.read"],
    }),
    />Giao dịch</,
  );

  assert.match(html, /Tổng quan.*Giao dịch.*Lịch sử/s);
  assert.doesNotMatch(html, /dashboard\/bookings/);
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      record,
      reader,
      permissions: [...grants, "payment.create"],
    }),
    /Hủy yêu cầu/,
  );

  const edit = { record, reader, permissions: [...grants, "payment.cancel"] };

  assert.match(renderOverview(PaymentDetails, edit), /Hủy yêu cầu/);
  assert.match(
    renderOverview(PaymentDetails, edit, { locale: "en" }),
    /Cancel request/,
  );

  for (const status of ["SUCCEEDED", "CANCELLED", "EXPIRED"]) {
    assert.doesNotMatch(
      renderOverview(PaymentDetails, {
        ...edit,
        record: { ...record, status },
      }),
      /Hủy yêu cầu/,
    );
  }

  const permissions = [...grants, "UI:dashboard/bookings", "booking.get_all"];
  const linked = renderOverview(
    PaymentDetails,
    { record, reader, permissions },
    { locale: "en" },
  );

  assert.match(linked, /Overview.*Transactions.*History/s);
  assert.ok(
    linked.includes("/dashboard/bookings?record=" + record.referenceId),
  );

  assert.match(html, /role="timer".*QR còn hiệu lực/s);
  assert.match(linked, /role="timer".*QR expires in/s);
  assert.match(html, /download="DHABC12/);
  assert.match(html, /Sao chép thông tin chuyển khoản/);
  assert.match(html, /NGUYEN AN/);
  assert.match(html, /staff/);
  assert.match(
    html,
    /\/api\/backend\/payments\/b9368329-ce34-43ad-bfd9-7dfe8148ed97\/qr/,
  );
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      reader,
      record: { ...record, status: "SUCCEEDED" },
    }),
    /download=|Sao chép thông tin chuyển khoản/,
  );
  const { copyTransfer } =
    await import("../features/payments/components/payment-qr.tsx");
  let copied;

  await copyTransfer(record, {
    writeText: async (value) => {
      copied = value;
    },
  });
  assert.equal(copied, "VCB\n001234\nNGUYEN AN\n1250000 VND\nDHABC12");
});

test("direct payment and transaction links require both page and read permissions", () => {
  for (const kind of ["requests", "transactions"]) {
    const page =
      kind === "requests"
        ? "UI:dashboard/payments"
        : "UI:dashboard/transactions";

    for (const denied of [page, "payment.read"]) {
      const permissions = grants.filter((grant) => grant !== denied);
      const query = `record=b9368329-ce34-43ad-bfd9-7dfe8148ed97`;
      const html = render({ locale: "en", permissions, query, kind });

      assert.match(html, /Access denied/);
      assert.doesNotMatch(
        html,
        /<table|Payment requests|Incoming transactions|Select row|Export selected rows/,
      );
    }
  }
});

test("reconciliation access allows resolving bank issues and matching only unused transfers", async () => {
  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const record = {
    transactionId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
    method: "transfer",
    amount: 1250000,
    status: "RECONCILIATION_REQUIRED",
    occurredAt: "2026-01-01T21:00:00Z",
  };
  const props = {
    record,
    reader,
    permissions: [...grants, "payment.reconcile"],
  };

  assert.match(
    renderOverview(PaymentDetails, props),
    /Ghép giao dịch.*Đánh dấu đã xử lý/s,
  );
  assert.match(
    renderOverview(PaymentDetails, props, { locale: "en" }),
    /Match transaction.*Mark as resolved/s,
  );
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      ...props,
      permissions: [...grants, "payment.create", "payment.cancel"],
    }),
    /Ghép giao dịch|Đánh dấu đã xử lý/,
  );

  const linked = renderOverview(PaymentDetails, {
    ...props,
    record: { ...record, paymentId: "already-paid" },
  });

  assert.doesNotMatch(linked, /Ghép giao dịch/);
  assert.match(linked, /Đánh dấu đã xử lý/);

  for (const patch of [
    { method: "cash" },
    { status: "MATCHED" },
    { status: "RECONCILED" },
  ]) {
    assert.doesNotMatch(
      renderOverview(PaymentDetails, {
        ...props,
        record: { ...record, ...patch },
      }),
      /Ghép giao dịch|Đánh dấu đã xử lý/,
    );
  }
});

test("receipts show actual money and keep unidentified transfers separate", async () => {
  const receipt = {
    transactionId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
    amount: 1250000,
    status: "RECONCILIATION_REQUIRED",
    occurredAt: "2026-01-01T21:00:00Z",
    bankCode: "VCB",
    content: "No booking reference",
  };
  const data = { items: [receipt], total: 1 };
  const html = render({ kind: "transactions", data });

  assert.match(
    html,
    /Số tiền thực nhận.*b9368329.*1[.,]250[.,]000.*Cần đối soát/s,
  );
  assert.doesNotMatch(html, /DT-001|GD-406|DHABC12/);

  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const detail = renderOverview(
    PaymentDetails,
    { record: receipt, reader },
    { locale: "en" },
  );

  assert.match(detail, /1[.,]250[.,]000/);
  assert.match(detail, /No booking reference/);
  assert.doesNotMatch(detail, /DT-001|GD-406|DHABC12/);

  const record = {
    ...receipt,
    status: "MATCHED",
    bookingCode: "DT-001",
    referenceId: "31301399-817a-4c9f-9661-b51621499c1b",
    paymentId: "a1357df8-8734-4f28-b5cc-d2587805b995",
  };
  const permissions = [...grants, "UI:dashboard/bookings", "booking.get_all"];
  assert.doesNotMatch(
    renderOverview(PaymentDetails, {
      record,
      reader,
      permissions: ["UI:dashboard/transactions", "payment.read"],
    }),
    /dashboard\/payments/,
  );
  const linked = renderOverview(PaymentDetails, {
    record,
    reader,
    permissions,
  });

  assert.ok(
    linked.includes("/dashboard/bookings?record=" + record.referenceId),
  );
  assert.ok(linked.includes("/dashboard/payments?record=" + record.paymentId));
  const coded = { ...record, paymentCode: "DHABC12" };
  const overview = renderOverview(PaymentDetails, {
    record: coded,
    reader,
    permissions,
  });
  const codes = overview.match(/<dd\b[^>]*>(.*?)<\/dd>/s)?.[1] ?? "";

  assert.equal(codes.replace(/<[^>]*>/g, ""), "DHABC12 · DT-001");
  assert.match(
    codes,
    /<a [^>]*\/dashboard\/payments\?record=[^>]*>DHABC12<\/a>/,
  );
  assert.match(
    codes,
    /<a [^>]*\/dashboard\/bookings\?record=[^>]*>DT-001<\/a>/,
  );
  assert.doesNotMatch(
    overview.replace(/<[^>]*>/g, ""),
    /Xem đơn đặt tour|Xem yêu cầu thanh toán/,
  );
  const restricted = renderOverview(PaymentDetails, {
    record: coded,
    reader,
    permissions: ["UI:dashboard/transactions", "payment.read"],
  });

  assert.match(restricted, />DHABC12 · DT-001<\/dd>/);
  assert.doesNotMatch(restricted, /href="[^"]*dashboard\/(payments|bookings)/);
  assert.doesNotMatch(
    renderOverview(PaymentDetails, { record, reader, permissions: grants }),
    /dashboard\/bookings/,
  );
});

test("loading, empty and failed requests remain distinct and errors offer a retry", () => {
  assert.match(render(), /Đang tải/);
  assert.match(
    render({ data: { items: [], total: 0 } }),
    /Chưa có yêu cầu thanh toán/,
  );
  assert.match(render({ data: new Error() }), /Thử lại/);
});

test("the payment requests page displays each requested amount in both languages", () => {
  const data = {
    total: 1,
    items: [
      {
        paymentId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
        paymentCode: "DHABC12",
        referenceId: "DT-001",
        amount: 3000000,
        status: "PENDING",
        createdAt: "2026-01-01T21:00:00Z",
      },
    ],
  };

  for (const locale of ["vi", "en"]) {
    const html = render({ locale, data });

    assert.match(
      html,
      locale === "vi"
        ? /Yêu cầu thanh toán<\/h1>.*Chờ thanh toán/s
        : /Payment requests<\/h1>.*Pending/s,
    );
    assert.match(
      html,
      /DHABC12<.*DT-001<.*3[.,]000[.,]000.*04:00 02\/01\/2026/s,
    );
    assert.doesNotMatch(html, /Sample data|Dữ liệu mẫu|GD-406/);
  }
});

test("the request shows related transfers separately from its recorded history", async () => {
  const { PaymentActivity } =
    await import("../features/payments/components/payment-activity.tsx");
  const queryClient = new QueryClient();
  const paymentId = "b9368329-ce34-43ad-bfd9-7dfe8148ed97";
  const transactionId = "d37f572d-4ee2-44db-83ce-b3d485f5be62";
  const time = "2026-01-02T10:00:00Z";

  queryClient.setQueryData(["payment-activity", reader, paymentId], {
    transactions: [
      {
        transactionId,
        amount: 2500000,
        status: "RECONCILIATION_REQUIRED",
        reason: "UNDERPAID",
        occurredAt: time,
        referenceCode: "SB12345",
      },
    ],
    history: [
      {
        paymentCode: "DHABC12",
        action: "CREATED",
        performedAt: time,
        actorUserId: "staff",
      },
      {
        paymentCode: "DHABC12",
        action: "CANCELLED",
        performedAt: time,
        actorUserId: "manager",
        reason: "Customer changed plans",
      },
    ],
  });

  const receipts = renderOverview(
    PaymentActivity,
    { reader, paymentId, tab: "transactions" },
    { queryClient },
  );
  const history = renderOverview(
    PaymentActivity,
    { reader, paymentId, tab: "history" },
    { queryClient, locale: "en" },
  );

  assert.match(receipts, /2[.,]500[.,]000/);
  assert.match(receipts, /SB12345/);
  assert.match(receipts, /Cần đối soát/);
  assert.match(receipts, /Chuyển thiếu/);
  assert.ok(
    receipts.includes("/dashboard/transactions?record=" + transactionId),
  );
  assert.doesNotMatch(receipts, /Customer changed plans/);
  assert.match(history, /DHABC12.*staff.*manager.*Customer changed plans/s);
  assert.doesNotMatch(history, /SB12345/);
});

test("the booking payment tab keeps outstanding debt visible and limits creation to eligible bookings", async () => {
  const { BookingPayments } =
    await import("../features/bookings/components/booking-payments.tsx");
  const queryClient = new QueryClient();
  const booking = {
    id: "31301399-817a-4c9f-9661-b51621499c1b",
    totalVnd: 10000000,
    paidVnd: 3000000,
    refundedVnd: 0,
    retainedVnd: 3000000,
    remainingVnd: 7000000,
    refundableVnd: 0,
    refundStatus: "not_refunded",
    status: "confirmed",
    departureDate: "2030-01-12",
  };
  const permissions = [
    ...grants,
    "UI:dashboard/bookings",
    "booking.get_all",
    "payment.create",
  ];

  queryClient.setQueryData(["payments", reader, "booking", booking.id, 1], {
    payments: [
      {
        paymentId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
        paymentCode: "DHABC12",
        amount: 2000000,
        createdAt: "2026-01-02T10:00:00Z",
        status: "PENDING",
      },
    ],
    total: 1,
  });

  const props = { reader, permissions, booking };
  const deadline = new Date("2030-01-11T16:59:00.000Z");
  const renderTab = (extra = {}, now = deadline) =>
    renderOverview(
      BookingPayments,
      { ...props, ...extra },
      { queryClient, now },
    );
  const html = renderTab();

  assert.match(html, /10[.,]000[.,]000.*3[.,]000[.,]000.*7[.,]000[.,]000/s);
  assert.match(html, /Đã quá hạn thanh toán/);
  assert.match(html, /Tạo QR chuyển khoản/);
  assert.match(html, /DHABC12.*2[.,]000[.,]000.*Chờ thanh toán/s);
  assert.doesNotMatch(
    renderTab({}, new Date("2030-01-11T16:58:59.999Z")),
    /Đã quá hạn thanh toán/,
  );
  assert.doesNotMatch(
    renderTab({ permissions: permissions.slice(0, -1) }),
    /Tạo QR chuyển khoản/,
  );
  assert.doesNotMatch(
    renderTab({
      booking: {
        ...booking,
        remainingVnd: 0,
        paidVnd: 10_000_000,
        retainedVnd: 10_000_000,
      },
    }),
    /Đã quá hạn thanh toán|Tạo QR chuyển khoản/,
  );
  assert.doesNotMatch(
    renderTab({ booking: { ...booking, status: "cancelled" } }),
    /Tạo QR chuyển khoản/,
  );
  assert.doesNotMatch(
    renderTab({ permissions: ["UI:dashboard/payments", "payment.create"] }),
    /Đã quá hạn thanh toán|DHABC12|Tạo QR chuyển khoản/,
  );
});
test("transactions show the review count, independent filters and sortable receipt columns", () => {
  const data = {
    total: 3,
    items: ["MATCHED", "RECONCILIATION_REQUIRED", "RECONCILED"].map(
      (status, index) => ({
        transactionId: "receipt-" + index,
        method: index === 0 ? "cash" : "transfer",
        amount: 9000000,
        occurredAt: "2026-01-01T21:00:00Z",
        bankCode: "hidden-bank",
        referenceCode: "hidden-reference",
        collectedBy: "hidden-collector",
        status,
      }),
    ),
  };

  for (const locale of ["vi", "en"]) {
    const html = render({
      locale,
      kind: "transactions",
      data,
      permissions: [...grants, "payment.create", "payment.collect_cash"],
    });
    assert.doesNotMatch(
      html,
      /role="tab"|Tạo QR chuyển khoản|Ghi nhận tiền mặt|Create transfer QR|Record cash/,
    );
    const header = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";

    assert.match(
      html,
      locale === "vi"
        ? /Giao dịch nhận tiền.*17.*placeholder="[^"]*mã giao dịch[^"]*".*Phương thức.*Trạng thái đối soát.*Ngày giao dịch.*<table/s
        : /Incoming transactions.*17.*placeholder="[^"]*transaction ID[^"]*".*Method.*Reconciliation status.*Transaction date.*<table/s,
    );
    assert.deepEqual(
      Array.from(
        header.matchAll(
          /<button\b[^>]*aria-haspopup="menu"[^>]*><span>([^<]+)<\/span>/g,
        ),
        ([, label]) => label,
      ),
      locale === "vi"
        ? ["Số tiền thực nhận", "Thời gian nhận"]
        : ["Amount received", "Received at"],
    );
    assert.match(
      html,
      locale === "vi"
        ? /Chọn tất cả.*Chọn dòng · receipt-0/s
        : /Select all.*Select row · receipt-0/s,
    );
    assert.doesNotMatch(
      html,
      /hidden-bank|hidden-reference|hidden-collector|Ngày hết hạn|Expiry date/,
    );
    assert.match(
      html,
      locale === "vi"
        ? /Tiền mặt.*Đã khớp.*Cần đối soát.*Đã đối soát/s
        : /Cash.*Matched.*Needs reconciliation.*Reconciled/s,
    );
  }
});

test("a reconciled transaction keeps the original issue and the staff decision visible", async () => {
  const { PaymentDetails } =
    await import("../features/payments/components/payment-sheet.tsx");
  const record = {
    transactionId: "b9368329-ce34-43ad-bfd9-7dfe8148ed97",
    method: "transfer",
    amount: 9000000,
    status: "RECONCILED",
    occurredAt: "2026-01-01T21:00:00Z",
    reason: "UNDERPAID",
    content: "Payment details",
    reconciliation: {
      actorUserId: "staff",
      performedAt: "2026-01-02T21:00:00Z",
      action: "RESOLVED",
      reason: "Handled externally",
    },
  };
  const html = renderOverview(PaymentDetails, {
    record,
    reader,
    permissions: grants,
  });

  assert.match(
    html,
    /Payment details.*Chuyển thiếu.*Lịch sử.*Đánh dấu đã xử lý.*staff.*Handled externally/s,
  );
  assert.doesNotMatch(html, /dashboard\/(bookings|payments)\?record=/);
});
