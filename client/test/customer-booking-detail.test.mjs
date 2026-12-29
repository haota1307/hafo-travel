import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { CustomerBookingDetailScreen } =
  await import("../features/customer-bookings/components/customer-booking-detail-screen.tsx");
const { customerBookingsQueryKeys } =
  await import("../features/customer-bookings/customer-bookings.queries.ts");
const { HttpError } = await import("../lib/http.ts");

test("a completed trip shows the outstanding amount after a refund and an agreed surcharge", () => {
  const html = render("en", {
    ...detail,
    tripPhase: "completed",
    totalVnd: 4_800_000,
    paidVnd: 5_000_000,
    refundedVnd: 500_000,
    refundStatus: "partially_refunded",
    remainingVnd: 300_000,
  });

  assert.match(html, /Completed/);
  assert.match(html, /4,800,000/);
  assert.match(html, /300,000/);
});

const detail = {
  id: "7ad83039-e010-48dd-bda5-317eb9d17f4c",
  code: "DT-010",
  tourTitle: "Mountain day trip",
  departureDate: "2030-01-12",
  endDate: "2030-01-12",
  status: "confirmed",
  paymentStatus: "partial",
  name: "Nguyễn An",
  email: "an@example.com",
  phoneNumber: "0901234567",
  adultCount: 2,
  childCount: 1,
  infantCount: 0,
  adultPriceVnd: 4_000_000,
  childPriceVnd: 2_000_000,
  totalVnd: 10_000_000,
  paidVnd: 3_000_000,
  refundedVnd: 0,
  refundStatus: "not_refunded",
  refunds: [],
  remainingVnd: 7_000_000,
  passengers: [{ name: "Nguyễn Minh", ageGroup: "adult" }],
  itinerary: [{ title: "Mountain walk", description: "Meet your guide" }],
  payments: [{ paymentType: "deposit", amountVnd: 3_000_000 }],
  history: [{ action: "created", createdAt: "2029-12-01T03:00:00.000Z" }],
};

function render(locale, result, payment, now) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryOnMount: false, staleTime: Infinity },
    },
  });
  const userId = "customer-a";
  const { id } = detail;
  const queryKey = customerBookingsQueryKeys.detail(userId, locale, id);

  if (result instanceof Error) {
    queryClient.getQueryCache().build(queryClient, { queryKey }).setState({
      status: "error",
      fetchStatus: "idle",
      error: result,
    });
  } else if (result) {
    queryClient.setQueryData(queryKey, result);
  }

  if (payment) {
    queryClient.setQueryData(
      ["customer-booking-payment-current", userId, locale, id],
      payment,
    );
  }

  return renderOverview(
    CustomerBookingDetailScreen,
    { userId, id },
    { locale, queryClient, now },
  );
}

test("eligible owners can choose one of five stars and see their review on reload", () => {
  const trip = { ...detail, tripPhase: "completed" };
  const form = render("vi", { ...trip, canReview: true });

  assert.ok(form.includes('id="review"'));
  assert.equal(form.match(/type="radio"/g)?.length, 5);
  assert.ok(form.includes("Gửi đánh giá"));
  assert.ok(form.includes("Nhận xét"));
  assert.match(form, /<input[^>]*type="file"[^>]*multiple/);
  assert.ok(form.includes("Thêm ảnh"));
  assert.ok(!render("vi", trip).includes("Gửi đánh giá"));

  const review = {
    rating: 4,
    images: [
      {
        mediaId: "b6f95948-b67d-453c-a43a-deec6308ecfa",
        url: "https://example.com/trip.png",
      },
    ],
    comment: "Beautiful views",
    status: "public",
    createdAt: "2030-01-15T09:00:00Z",
  };
  const published = render("en", { ...trip, review });
  assert.ok(published.includes("Beautiful views"));
  assert.ok(published.includes("4 stars"));
  assert.ok(published.includes("https://example.com/trip.png"));
  assert.ok(published.includes('aria-label="Show photo 1"'));
  assert.ok(published.includes("Public"));
  assert.ok(!published.includes("Submit review"));
});

test("owners can manage a published review or remove a suspended one from the booking", () => {
  const review = {
    id: "bc3933e4-72b2-4d05-b720-a5931453b1fe",
    rating: 3,
    comment: "Beautiful views",
    status: "public",
    createdAt: "2030-01-15T09:00:00Z",
  };

  for (const [locale, edit, remove] of [
    ["vi", "Sửa đánh giá", "Xóa đánh giá"],
    ["en", "Edit review", "Delete review"],
  ]) {
    const published = render(locale, { ...detail, review });
    assert.ok(published.includes(edit));
    assert.ok(published.includes(remove));

    const moderationReason = "Remove personal details";
    const hidden = render(locale, {
      ...detail,
      review: { ...review, status: "hidden", moderationReason },
    });
    assert.ok(hidden.includes(moderationReason));
    assert.ok(hidden.includes(edit));
    assert.ok(hidden.includes(locale === "vi" ? "Đã ẩn" : "Hidden"));

    const pending = render(locale, {
      ...detail,
      review: { ...review, status: "pending_review", moderationReason },
    });
    assert.ok(pending.includes(moderationReason));
    assert.ok(
      pending.includes(
        locale === "vi" ? "Chờ duyệt lại" : "Awaiting reapproval",
      ),
    );

    const suspended = render(locale, {
      ...detail,
      review: { ...review, status: "suspended" },
    });
    assert.ok(!suspended.includes(edit));
    assert.ok(suspended.includes(remove));
    assert.ok(!render(locale, detail).includes(remove));
  }
});

test("cancelled departures keep the owner's options available after the original date", () => {
  const cancelled = {
    ...detail,
    remainingVnd: 0,
    departureCancellation: "Storm",
    canRequestCancellation: true,
    canRequestDepartureChange: true,
  };
  const now = new Date("2030-01-15T09:00:00Z");
  const paid = render("en", cancelled, undefined, now);
  assert.match(paid, /Storm/);
  assert.match(paid, /Request a full refund/);
  assert.match(paid, /Request a departure change/);
  const free = render("en", { ...cancelled, paidVnd: 0 }, undefined, now);
  assert.match(free, /Request cancellation/);
  const hold = render(
    "en",
    {
      ...cancelled,
      status: "cancelled",
      rebookRequired: true,
      canRequestCancellation: false,
      canRequestDepartureChange: false,
    },
    undefined,
    now,
  );
  assert.match(hold, /Please book another departure/);
  assert.doesNotMatch(hold, /Request a full refund/);
});

test("the balance is payable on either side of the deadline and the warning clears when paid", () => {
  const before = new Date("2030-01-11T16:58:59.999Z");
  const deadline = new Date("2030-01-11T16:59:00.000Z");
  const current = { booking: detail, canCreate: true };
  const settled = {
    ...detail,
    paymentStatus: "paid",
    paidVnd: 10_000_000,
    remainingVnd: 0,
  };

  for (const [locale, warning, action, zeroBalance] of [
    [
      "en",
      "Payment is overdue",
      "Pay the remaining balance",
      /Balance due<\/dt><dd>VND\s0<\/dd>/,
    ],
    [
      "vi",
      "Đã quá hạn thanh toán",
      "Thanh toán toàn bộ số dư",
      /Còn phải trả<\/dt><dd>0\sVND<\/dd>/,
    ],
  ]) {
    const beforeDeadline = render(locale, detail, current, before);
    const atDeadline = render(locale, detail, current, deadline);
    const afterPayment = render(locale, settled, current, deadline);

    assert.ok(beforeDeadline.includes(action));
    assert.ok(!beforeDeadline.includes(warning));
    assert.ok(atDeadline.includes(action));
    assert.ok(atDeadline.includes(warning));
    assert.match(atDeadline, /7[,.]000[,.]000/);
    assert.match(afterPayment, zeroBalance);
    assert.ok(!afterPayment.includes(warning));
    assert.ok(!afterPayment.includes(action));
  }
});

test("an expired deposit can be reissued or switched to full payment from the booking details", () => {
  const pending = {
    ...detail,
    status: "pending",
    paidVnd: 0,
    remainingVnd: 10_000_000,
    holdExpiresAt: "2099-01-11T03:30:00.000Z",
  };
  const current = {
    booking: pending,
    payment: {
      id: "89b39a07-1f54-4db8-87f5-c1e0087a3c27",
      code: "PAY-012",
      status: "EXPIRED",
      amountVnd: 3_000_000,
      expiresAt: "2099-01-11T03:15:00.000Z",
    },
    canReissue: true,
    canSwitchToFull: true,
  };

  const html = render("en", pending, current);

  assert.ok(html.includes("Get a new QR code"));
  assert.ok(html.includes("Switch to full payment"));
  assert.doesNotMatch(html, /Download QR/);
  assert.doesNotMatch(
    render("en", { ...pending, status: "cancelled" }, current),
    /Get a new QR code|Switch to full payment/,
  );
});

test("the cancelled booking detail shows verification guidance for an identified transfer", () => {
  const cancelled = { ...detail, status: "cancelled" };

  assert.doesNotMatch(render("vi", cancelled), /Giao dịch cần kiểm tra/);

  const html = render("vi", { ...cancelled, transferNeedsReview: true });

  assert.match(html, /Giao dịch cần kiểm tra/);
  assert.match(html, /DT-010 khi liên hệ để xác minh trước khi chuyển lại/);
  assert.doesNotMatch(html, /Tải mã QR/);
});

test("details show trip, passengers and separate order and payment statuses in both languages", () => {
  for (const [locale, status, payment, progress, meeting, deposit] of [
    [
      "vi",
      "Đã xác nhận",
      "Thanh toán một phần",
      "1/3 hành khách",
      "Sẽ được thông báo trước ngày khởi hành",
      "Tiền cọc",
    ],
    [
      "en",
      "Confirmed",
      "Partially paid",
      "1/3 passengers",
      "To be announced before departure",
      "Deposit",
    ],
  ]) {
    const html = render(locale, detail);

    for (const value of [
      detail.code,
      detail.tourTitle,
      detail.name,
      detail.email,
      detail.phoneNumber,
      "Nguyễn Minh",
      "Mountain walk",
      "Meet your guide",
      status,
      payment,
      progress,
      meeting,
      deposit,
    ]) {
      assert.ok(html.includes(value), value);
    }

    assert.match(html, /3[,.]000[,.]000/);
    assert.match(html, /7[,.]000[,.]000/);
    assert.match(html, /10[,.]000[,.]000/);
    assert.ok(html.includes(`href="/${locale}/contacts"`));
    assert.ok(html.includes(`href="/${locale}/account#booked-tours"`));
  }
});

test("a directly opened detail page can load, report a missing order and retry a connection error", () => {
  for (const [locale, loading, missing, error, retry] of [
    [
      "vi",
      "Đang tải chi tiết đơn",
      "Không tìm thấy đơn đặt tour.",
      "Không tải được chi tiết đơn đặt tour.",
      "Thử lại",
    ],
    [
      "en",
      "Loading booking details",
      "Booking not found.",
      "Booking details could not be loaded.",
      "Try again",
    ],
  ]) {
    assert.ok(render(locale).includes(loading));
    assert.ok(render(locale, new HttpError(404, {})).includes(missing));
    const failed = render(locale, new Error("Network unavailable"));
    assert.ok(failed.includes(error));
    assert.ok(failed.includes(retry));
  }
});

test("the payment summary shows the refunded total, receipt and actual time in both languages", () => {
  const refunded = {
    ...detail,
    status: "cancelled",
    remainingVnd: 0,
    refundedVnd: 1_000_000,
    refundStatus: "partially_refunded",
    refunds: [
      {
        code: "RF-17",
        amountVnd: 1_000_000,
        occurredAt: "2029-12-01T03:21:00.000Z",
        method: "transfer",
      },
    ],
  };

  for (const [locale, heading, status, method, cleared] of [
    [
      "vi",
      "Lịch sử hoàn tiền",
      "Đã hoàn một phần",
      "Chuyển khoản",
      "Chưa hoàn tiền",
    ],
    [
      "en",
      "Refund history",
      "Partially refunded",
      "Bank transfer",
      "Not refunded",
    ],
  ]) {
    const html = render(locale, refunded);

    assert.ok(html.includes(heading));
    assert.ok(html.includes(status));
    assert.ok(html.includes(method));
    assert.match(html, /RF-17/);
    assert.match(html, /1[,.]000[,.]000/);
    assert.match(html, /10:21/);
    assert.ok(render(locale, detail).includes(cleared));
    assert.doesNotMatch(render(locale, detail), /RF-17/);
  }
});

test("only an unpaid booking with a valid hold shows the direct cancellation action", () => {
  const pending = {
    ...detail,
    status: "pending",
    paymentStatus: "unpaid",
    paidVnd: 0,
    holdExpiresAt: "2030-01-10T03:00:00.000Z",
  };

  for (const [locale, action] of [
    ["vi", "Hủy đơn đặt tour"],
    ["en", "Cancel booking"],
  ]) {
    assert.ok(render(locale, pending).includes(action));
    assert.ok(
      render(locale, { ...pending, status: "cancelled" }).includes(
        `href="/${locale}/account?bookings=cancelled#booked-tours"`,
      ),
    );

    for (const booking of [
      detail,
      { ...pending, status: "cancelled" },
      { ...pending, paidVnd: 3_000_000 },
      { ...pending, holdExpiresAt: "2000-01-10T03:00:00.000Z" },
      { ...pending, departureDate: "2000-01-12" },
    ]) {
      assert.ok(!render(locale, booking).includes(action));
    }
  }
});

test("booking edit controls follow the server permission and offer support after the cutoff", () => {
  for (const [
    locale,
    contact,
    passengers,
    help,
    passengerHelp,
    cancel,
    change,
  ] of [
    [
      "vi",
      "Sửa thông tin liên hệ",
      "Sửa danh sách hành khách",
      "Liên hệ hỗ trợ để cập nhật thông tin.",
      "Liên hệ nhân viên nếu cần sửa danh sách hành khách, hủy đơn hoặc đổi chuyến.",
      "Gửi yêu cầu hủy",
      "Yêu cầu đổi chuyến",
    ],
    [
      "en",
      "Edit contact information",
      "Edit passenger list",
      "Contact support to update booking details.",
      "Contact staff to update passengers, cancel, or change your departure.",
      "Request cancellation",
      "Request a departure change",
    ],
  ]) {
    const now = new Date("2030-01-11T15:00:00Z");
    const editable = render(
      locale,
      {
        ...detail,
        canEditDetails: true,
        canEditPassengers: true,
        canRequestCancellation: true,
        canRequestDepartureChange: true,
      },
      undefined,
      now,
    );
    const gathering = render(
      locale,
      {
        ...detail,
        canEditDetails: true,
        canEditPassengers: false,
        canRequestCancellation: false,
        canRequestDepartureChange: false,
      },
      undefined,
      now,
    );
    const locked = render(
      locale,
      {
        ...detail,
        canEditDetails: false,
        canEditPassengers: false,
      },
      undefined,
      now,
    );

    assert.ok(editable.includes(contact));
    assert.ok(editable.includes(passengers));
    assert.ok(editable.includes(cancel));
    assert.ok(editable.includes(change));
    assert.ok(!editable.includes(help));
    assert.ok(gathering.includes(contact));
    assert.ok(gathering.includes(passengerHelp));
    assert.ok(!gathering.includes(passengers));
    assert.ok(!gathering.includes(cancel));
    assert.ok(!gathering.includes(change));
    assert.ok(!locked.includes(contact));
    assert.ok(!locked.includes(passengers));
    assert.ok(locked.includes(help));
  }
});

test("a pending cancellation request replaces customer booking actions in both languages", () => {
  for (const [locale, action, withdraw, pending, expires, refund] of [
    [
      "en",
      "Request cancellation",
      "Withdraw request",
      "Awaiting review",
      "This request expires at the start of",
      "Contact support about your refund",
    ],
    [
      "vi",
      "Gửi yêu cầu hủy",
      "Rút yêu cầu",
      "Đang chờ xử lý",
      "Yêu cầu hết hạn lúc 00:00 ngày",
      "Liên hệ hỗ trợ về khoản hoàn tiền",
    ],
  ]) {
    const confirmed = {
      ...detail,
      canEditDetails: true,
      canRequestCancellation: true,
    };
    assert.ok(render(locale, confirmed).includes(action));

    const request = {
      id: "89b39a07-1f54-4db8-87f5-c1e0087a3c27",
      type: "cancellation",
      status: "pending",
      reason: "customer_requested",
      createdAt: "2029-12-01T03:00:00.000Z",
      expiresOn: detail.departureDate,
    };
    const waiting = render(
      locale,
      {
        ...confirmed,
        customerRequest: request,
      },
      { canCreate: true, booking: confirmed },
    );

    assert.ok(waiting.includes(withdraw));
    assert.ok(waiting.includes(pending));
    assert.ok(waiting.includes(expires));
    assert.ok(!waiting.includes(action));
    assert.doesNotMatch(
      waiting,
      /Edit contact information|Sửa thông tin liên hệ|Edit passenger list|Sửa danh sách hành khách|Get a new QR code/,
    );

    const approved = render(locale, {
      ...confirmed,
      status: "cancelled",
      canRequestCancellation: false,
      canEditDetails: false,
      customerRequest: { ...request, status: "approved" },
    });
    assert.ok(approved.includes(refund));
    assert.ok(!approved.includes(withdraw));
  }
});

test("the departure change action follows eligibility and a pending request shows the agreed quote", () => {
  for (const [locale, action, guidance, difference, support] of [
    [
      "en",
      "Request a departure change",
      "Cancel this booking and book another departure",
      "Estimated price difference",
      "Contact support about the overpayment",
    ],
    [
      "vi",
      "Yêu cầu đổi chuyến",
      "Hủy đơn này rồi đặt lịch khởi hành khác",
      "Chênh lệch giá dự kiến",
      "Liên hệ hỗ trợ về khoản thanh toán thừa",
    ],
  ]) {
    const confirmed = { ...detail, canRequestDepartureChange: true };
    const reference = {
      id: "89b39a07-1f54-4db8-87f5-c1e0087a3c27",
      type: "departure_change",
      status: "pending",
      expiresOn: "2030-01-12",
      proposedDepartureDate: "2030-01-13",
      proposedTotalVnd: 9_000_000,
      priceDifferenceVnd: -1_000_000,
    };
    const pending = render(locale, {
      ...confirmed,
      customerRequest: reference,
    });

    assert.ok(render(locale, confirmed).includes(action));
    assert.ok(
      render(locale, {
        ...detail,
        status: "pending",
        paidVnd: 0,
        holdExpiresAt: "2030-01-10T03:00:00.000Z",
      }).includes(guidance),
    );
    assert.ok(!pending.includes(`>${action}</button>`));
    const preserved = render(locale, {
      ...confirmed,
      customerRequest: { ...reference, preserved: true },
    });
    const deadline =
      locale === "vi" ? "Yêu cầu hết hạn" : "This request expires";

    assert.ok(pending.includes(deadline));
    assert.ok(!preserved.includes(deadline));
    assert.ok(pending.includes(difference));
    assert.match(pending, /9[,.]000[,.]000/);

    assert.ok(
      render(locale, {
        ...detail,
        departureDate: "2030-01-13",
        totalVnd: 9_000_000,
        paidVnd: 10_000_000,
        remainingVnd: 0,
        paymentStatus: "overpaid",
        customerRequest: { ...reference, status: "approved" },
      }).includes(support),
    );
  }
});
