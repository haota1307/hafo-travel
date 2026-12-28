import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { BookingPassengers } =
  await import("../features/bookings/components/booking-passengers.tsx");
const { BookingForm } =
  await import("../features/bookings/components/booking-form.tsx");
const booking = {
  id: "booking-1",
  name: "Organizer",
  phoneNumber: "0901234567",
  status: "confirmed",
  adultCount: 20,
  childCount: 0,
  infantCount: 0,
  guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
  departureDate: "2030-01-12",
  holdExpiresAt: "2029-12-31T12:00:00Z",
  passengers: Array.from({ length: 12 }, (_, index) => ({
    name: `Guest ${index + 1}`,
    ageGroup: "adult",
    attendanceStatus: "unmarked",
  })),
};
const props = {
  booking,
  reader: { actorId: "staff", roleId: "role" },
  locale: "vi",
  canUpdate: true,
  now: Date.parse("2030-01-01T11:00:00Z"),
};

test("Vietnamese and English dashboards show passenger progress and editing only when allowed", () => {
  for (const [locale, add, save] of [
    ["vi", "Thêm hành khách", "Lưu thay đổi"],
    ["en", "Add passenger", "Save changes"],
  ]) {
    const html = renderOverview(
      BookingPassengers,
      { ...props, locale },
      { locale },
    );

    assert.match(html, /12<\/span>\/20/);
    assert.match(html, /<form.*value="Guest 12"/s);
    assert.match(html, /<table.*<thead.*<tbody/s);
    assert.equal(
      html.match(/<tbody.*?<\/tbody>/s)[0].match(/<tr\b/g).length,
      12,
    );
    assert.doesNotMatch(html, /<textarea|role="dialog"/);
    assert.equal(html.match(/type="submit"/g).length, 1);
    assert.ok(html.includes(add));
    assert.ok(html.includes(`>${save}</button>`));
    assert.match(html, /data-slot="dashboard-sheet-footer"/);
    assert.match(
      html,
      locale === "vi" ? />Hủy<\/button>/ : />Cancel<\/button>/,
    );
    assert.match(html, locale === "vi" ? /Họ và tên/ : /Full name/);
    assert.match(html, locale === "vi" ? />Khác</ : />Other</);
    assert.doesNotMatch(html, /Chưa cung cấp|Not provided/);
    assert.equal(new Set(html.match(/id="passenger-\d+-name"/g)).size, 12);
    assert.equal(new Set(html.match(/id="passenger-\d+-note"/g)).size, 12);
    assert.match(html, locale === "vi" ? />Ghi chú<\/th>/ : />Notes<\/th>/);
    assert.doesNotMatch(html, /rounded-lg border p-4|passengersHelp/);
    assert.ok(!html.includes("passport"));

    for (const overrides of [
      { canUpdate: false },
      { booking: { ...booking, status: "cancelled" } },
      { now: Date.parse("2030-01-12T17:00:00Z") },
    ]) {
      const locked = renderOverview(
        BookingPassengers,
        { ...props, ...overrides, locale },
        { locale },
      );

      assert.match(locked, /12<\/span>\/20/);
      assert.match(locked, /Guest 12/);
      assert.match(locked, /<table.*<thead.*<tbody/s);
      const rows = locked
        .match(/<tbody.*?<\/tbody>/s)[0]
        .match(/<tr\b.*?<\/tr>/gs);
      const cells = rows[0].match(/<td\b.*?<\/td>/gs);

      assert.equal(rows.length, 12);
      assert.equal(cells.length, 8);
      assert.match(cells[1], />Guest 1<\/td>/);
      assert.match(cells[6], locale === "vi" ? /Chưa điểm danh/ : /Unmarked/);
      assert.doesNotMatch(locked, /<form|<input/);
      assert.ok(!locked.includes(add));
    }
  }
});

test("the passenger form places birth date first and locks the group only with a birth date", async () => {
  const { BookingPassengerFields } =
    await import("../features/bookings/components/booking-passenger-fields.tsx");

  for (const dateOfBirth of ["2018-01-12", ""]) {
    const html = renderOverview(BookingPassengerFields, {
      index: 0,
      booking,
      passenger: { name: "Guest", dateOfBirth, ageGroup: "adult" },
      adult: 1,
      child: 0,
      infant: 0,
      disabled: false,
      invalid: false,
    });

    assert.match(html, /Ngày sinh.*Nhóm tuổi/s);
    const group = html.split("Nhóm tuổi")[1].match(/<button[^>]*>/)[0];
    assert.equal(group.includes('disabled=""'), Boolean(dateOfBirth));
  }
});

test("a group at capacity is available only when editing its own passenger", async () => {
  const { remainingPassengerSlots, validPassengers } =
    await import("../features/bookings/bookings.schema.ts");
  const counts = { ...booking, adultCount: 2, childCount: 2 };
  const adults = booking.passengers.slice(0, 2);
  const child = { name: "Child", ageGroup: "child" };
  const list = [...adults, child];

  assert.deepEqual(remainingPassengerSlots(list, counts), {
    adult: 0,
    child: 1,
    infant: 0,
  });
  assert.deepEqual(remainingPassengerSlots(list.slice(1), counts), {
    adult: 1,
    child: 1,
    infant: 0,
  });
  assert.equal(
    validPassengers([...list, booking.passengers[2]], counts),
    false,
  );
  assert.equal(validPassengers([...list, child], counts), true);
});

test("age groups use the birthday on departure and the booking's saved cutoffs", async () => {
  const { passengerAgeGroup } =
    await import("../features/bookings/bookings.schema.ts");
  assert.equal(passengerAgeGroup("2018-01-12", booking), "adult");
  assert.equal(passengerAgeGroup("2018-01-13", booking), "child");
  assert.equal(passengerAgeGroup("2028-01-12", booking), "child");
  assert.equal(passengerAgeGroup("2028-01-13", booking), "infant");
  const custom = {
    ...booking,
    guestAgeRules: { childMinAge: 3, adultMinAge: 14 },
  };
  assert.equal(passengerAgeGroup("2018-01-12", custom), "child");
  assert.equal(passengerAgeGroup("2028-01-12", custom), "infant");
});

test("only the overbooked age group is flagged even when total seats remain", async () => {
  const { exceededPassengerGroup } =
    await import("../features/bookings/bookings.schema.ts");
  const child = { name: "Guest", ageGroup: "child" };
  assert.equal(exceededPassengerGroup([child], booking), "child");
  assert.equal(
    exceededPassengerGroup([child], { ...booking, childCount: 1 }),
    undefined,
  );
});

test("a full booking blocks both ways to add passengers but allows removing the organizer", () => {
  const guests = booking.passengers.slice(0, 3);
  const organizer = {
    name: booking.name,
    phoneNumber: booking.phoneNumber,
    ageGroup: "adult",
  };

  for (const passengers of [
    guests,
    [...guests, { name: "", ageGroup: "child" }],
    [...guests, organizer],
  ]) {
    const html = renderOverview(BookingPassengers, {
      ...props,
      booking: { ...booking, adultCount: 3, childCount: 1, passengers },
    });
    const add = html.match(
      /<button[^>]*>(?:(?!<\/button>).)*Thêm hành khách<\/button>/s,
    )[0];
    const checkbox = html.match(
      /<input[^>]*id="copy-booking-contact"[^>]*>/,
    )[0];

    assert.equal(add.includes('disabled=""'), passengers.length === 4);
    assert.equal(
      checkbox.includes('disabled=""'),
      passengers.length === 4 && !passengers.includes(organizer),
    );
  }
});

test("booking creation omits passenger controls in both locales", () => {
  for (const locale of ["vi", "en"]) {
    const html = renderOverview(
      BookingForm,
      {
        departures: [],
        canConfirm: false,
        pending: false,
        onSave() {},
        onClose() {},
      },
      { locale },
    );

    assert.doesNotMatch(
      html,
      /Người đặt cũng là hành khách|Thêm hành khách|The organizer is also a passenger|Add passenger/,
    );
  }
});
