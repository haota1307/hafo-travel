import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";

test("the public tour carries its booking selection through sign-in", async (t) => {
  const departureId = "fd5bfd26-b331-4b5b-a396-b969e3fd65da";
  const paths = {
    en: "/retreats/mountain-tour-12",
    vi: "/retreats/tour-nui-12",
  };
  const scheduledDepartures = [
    {
      id: departureId,
      code: "KH-012",
      departureDate: "2099-01-12",
      priceVnd: 7200000,
      childPriceVnd: 5500000,
      infantPriceVnd: 0,
      remainingSeats: 7,
    },
  ];
  let departures = scheduledDepartures;
  const bff = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const locale = url.searchParams.get("locale");
    const reply = (statusCode, data) => {
      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message: "OK", data }));
    };

    switch (url.pathname) {
      case "/site-settings": {
        reply(200, null);
        break;
      }
      case "/public/tours": {
        const q = url.searchParams.get("q");

        if (q === "empty") {
          reply(200, { items: [], total: 0 });
          break;
        }

        if (q === "error") {
          reply(503, null);
          break;
        }

        const items =
          url.searchParams.get("page") === "2" &&
          (!q ||
            (q === "ha giang" &&
              url.searchParams.get("departureFrom") === "2099-01-01" &&
              url.searchParams.get("departureTo") === "2099-01-31" &&
              url.searchParams.get("minPrice") === "0" &&
              url.searchParams.get("maxPrice") === "7400000" &&
              url.searchParams.get("availableOnly") === "true" &&
              url.searchParams.get("minRating") === "4" &&
              url.searchParams.get("sort") === "price-asc" &&
              url.searchParams.get("durationDays") === "3" &&
              url.searchParams.get("destinationIds") ===
                "e791fcdb-ef03-41aa-8bda-f3c359080cb0"))
            ? [
                {
                  slug: "mountain-tour",
                  publicPath: paths[locale],
                  title: [locale === "vi" ? "Tour núi" : "Mountain tour"],
                  locationLabel: "Hà Giang",
                  durationDays: 3,
                  departureDate: "2099-01-12",
                  departureId,
                  fromPriceVnd: 7200000,
                  averageRating: q ? 4.5 : undefined,
                  reviewCount: q ? 2 : 0,
                },
              ]
            : [];

        reply(200, { items, total: 13 });
        break;
      }
      case "/public/tours/by-id/12": {
        reply(200, {
          slug: "mountain-tour",
          publicPath: paths[locale],
          publicPaths: paths,
          publishedLocales: ["en", "vi"],
          page: {
            title: locale === "vi" ? "Tour núi" : "Mountain tour",
            locationLabel: "Hà Giang",
            description: "",
            dates: "",
            guests: "",
          },
          departures,
        });
        break;
      }
      case "/user/me": {
        if (request.headers.authorization !== "Bearer test.access.token") {
          reply(401, null);
          break;
        }

        reply(200, {
          permissions: [],
          user: {
            userId: "customer",
            email: "customer@example.test",
            fullName: "Test Customer",
            roles: [{ id: "customer-role", name: "customer" }],
          },
        });
        break;
      }
      case "/auth/login": {
        request.resume();
        reply(200, {
          accessToken: "test.access.token",
          refreshToken: "test.refresh.token",
          accessExpiresIn: 300,
          refreshExpiresIn: 7200,
        });
        break;
      }
      default: {
        reply(404, null);
      }
    }
  });

  async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    return `http://127.0.0.1:${server.address().port}`;
  }

  process.env.API_URL = await listen(bff);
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
  async function open(path, cookie = "") {
    return fetch(new URL(path, origin), {
      headers: { Cookie: cookie },
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
  }

  for (const [locale, path] of Object.entries(paths)) {
    departures = scheduledDepartures;
    const tour = `/${locale}${path}`;
    const listing = await open(`/${locale}/retreats?page=2`);
    assert.equal(listing.status, 200);
    const cards = await listing.text();
    assert.ok(cards.includes(`href="${tour}`));
    assert.match(cards, /Hà Giang/);
    assert.match(cards, /12\/01\/2099/);
    assert.match(cards, /7[.,]200[.,]000/);
    assert.match(cards, locale === "vi" ? /3 ngày/ : /3 days/);
    assert.match(
      cards,
      locale === "vi" ? /Chưa có đánh giá/ : /No reviews yet/,
    );

    const filters =
      "q=ha+giang&destinationIds=e791fcdb-ef03-41aa-8bda-f3c359080cb0&durationDays=3&departureFrom=2099-01-01&departureTo=2099-01-31&minPrice=0&maxPrice=7400000&availableOnly=true&minRating=4&sort=price-asc";
    const filtered = await (
      await open(`/${locale}/retreats?${filters}&page=2`)
    ).text();
    assert.ok(filtered.includes(`href="${tour}`));
    assert.ok(
      filtered.includes(
        `href="/${locale}/retreats?${filters.replaceAll("&", "&amp;")}"`,
      ),
    );
    assert.match(filtered, /value="ha giang"/);
    assert.match(filtered, locale === "vi" ? /4,5/ : /4\.5/);
    assert.match(filtered, locale === "vi" ? /2 đánh giá/ : /2 reviews/);
    assert.match(filtered, locale === "vi" ? /Xóa tất cả/ : /Clear all/);

    for (const condition of [
      "departureFrom",
      "departureTo",
      "minPrice",
      "maxPrice",
      "availableOnly",
      "minRating",
    ]) {
      const remaining = new URLSearchParams(filters);
      remaining.delete(condition);
      assert.ok(
        filtered.includes(
          `href="/${locale}/retreats?${remaining.toString().replaceAll("&", "&amp;")}"`,
        ),
      );
    }

    const cardLink = filtered.match(
      /href="([^"]*\/retreats\/[^"]*\?departureId=[^"]+)"/,
    )?.[1];
    assert.ok(cardLink);
    departures = [
      {
        ...scheduledDepartures[0],
        id: "c590fc50-2a47-4c75-bbab-d44b60665dee",
        code: "KH-011",
        priceVnd: 8100000,
      },
      { ...scheduledDepartures[0], priceVnd: 7350000 },
    ];
    const chosen = await (await open(cardLink.replaceAll("&amp;", "&"))).text();
    assert.ok(chosen.includes(`href="${tour}/book?departureId=${departureId}`));
    assert.match(chosen, /7[.,]350[.,]000/);
    departures = scheduledDepartures;

    const noMatch = await (await open(`/${locale}/retreats?q=empty`)).text();
    assert.match(noMatch, locale === "vi" ? /bớt bộ lọc/ : /fewer filters/);
    const error = await (await open(`/${locale}/retreats?q=error`)).text();
    assert.match(error, /value="error"/);
    assert.match(error, locale === "vi" ? /Thử lại/ : /Try again/);

    const firstStep = await open(tour);
    assert.equal(firstStep.status, 200);
    const firstStepHtml = await firstStep.text();
    assert.ok(firstStepHtml.includes(`href="${tour}/book?`));
    assert.match(firstStepHtml, locale === "vi" ? /7 chỗ/ : /7 seats/);

    const selection = new URLSearchParams({
      departureId,
      adultCount: "2",
      childCount: "1",
      infantCount: "1",
    });
    const booking = `${tour}/book?${selection}`;
    const redirect = await open(booking);
    assert.equal(redirect.status, 307);
    const login = new URL(redirect.headers.get("location"), origin);
    assert.equal(login.pathname, `/${locale}/auth/login`);
    const savedBooking = new URL(login.searchParams.get("next"), origin);
    assert.equal(savedBooking.pathname, `${tour}/book`);
    assert.deepEqual(
      Object.fromEntries(savedBooking.searchParams),
      Object.fromEntries(selection),
    );
    await redirect.text();

    const signedInResponse = await fetch(`${origin}/api/auth/login`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "customer@example.test",
        password: "test-password",
      }),
    });
    assert.equal(signedInResponse.status, 200);
    const signedIn = signedInResponse.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    await signedInResponse.text();

    const afterLogin = await open(login, signedIn);
    assert.equal(afterLogin.status, 307);
    assert.equal(
      new URL(afterLogin.headers.get("location"), origin).href,
      savedBooking.href,
    );
    await afterLogin.text();

    const cartBooking = booking + "&cart=1";
    const cartRedirect = await open(cartBooking);
    assert.equal(cartRedirect.status, 307);
    const cartLogin = new URL(cartRedirect.headers.get("location"), origin);
    assert.equal(cartLogin.searchParams.get("next"), cartBooking);
    await cartRedirect.text();

    const cartReturn = await open(cartLogin, signedIn);
    assert.equal(cartReturn.status, 307);
    assert.equal(
      new URL(cartReturn.headers.get("location"), origin).href,
      origin + cartBooking,
    );
    await cartReturn.text();

    const stepTwo = await open(booking, signedIn);
    assert.equal(stepTwo.status, 200);
    const html = await stepTwo.text();
    assert.match(
      html,
      locale === "vi" ? /Thông tin đặt tour/ : /Booking details/,
    );
    assert.match(html, /12\/01\/2099/);
    assert.match(html, /19[.,]900[.,]000/);

    selection.set("infantCount", "8");
    const tooMany = await open(`${tour}/book?${selection}`, signedIn);
    assert.match(
      await tooMany.text(),
      locale === "vi"
        ? /Chọn chuyến và nhập số lượng/
        : /Choose a departure and enter/,
    );

    departures = [{ ...scheduledDepartures[0], remainingSeats: 0 }];
    const full = await open(tour);
    const fullHtml = await full.text();
    assert.ok(fullHtml.includes(`href="${tour}/book?`));
    assert.match(fullHtml, locale === "vi" ? /đã hết chỗ/ : /sold out/);
    assert.match(
      fullHtml,
      locale === "vi" ? /Kiểm tra đơn đã đặt/ : /Check for an existing booking/,
    );

    const departureDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    departures = [{ ...scheduledDepartures[0], departureDate }];
    const today = await open(tour);
    const todayHtml = await today.text();
    assert.ok(!todayHtml.includes(`href="${tour}/book?`));
    assert.match(
      todayHtml,
      locale === "vi" ? /khởi hành hôm nay/ : /departure for today/,
    );

    departures = [];
    const empty = await open(tour);
    const emptyHtml = await empty.text();
    assert.ok(!emptyHtml.includes(`href="${tour}/book?`));
    assert.match(
      emptyHtml,
      locale === "vi" ? /Chưa có lịch khởi hành/ : /no upcoming departures/,
    );
  }
});
