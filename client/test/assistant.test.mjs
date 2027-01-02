import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";
register("./support/dashboard-overview-loader.mjs", import.meta.url);
const { guestChat } = await import("../features/assistant/guest-chat.ts");
test("guest chat is isolated to the current tab", () => {
  const tab = new Map();
  const store = {
    getItem: (key) => tab.get(key),
    setItem: (key, value) => tab.set(key, value),
    removeItem: (key) => tab.delete(key),
  };
  const conversation = {
    turns: [
      {
        message: "hello",
        reply: { text: "Where?", tours: [], sources: [], quotes: [] },
      },
    ],
    summary: JSON.stringify({
      notes: "a".repeat(1000),
      choices: [{ slug: "trip-2" }],
    }),
  };
  guestChat.save(store, conversation);
  assert.deepEqual(guestChat.read(store), conversation);
  tab.clear();
  assert.deepEqual(guestChat.read(store).turns, []);
});
test("both languages cover the public chat, pending and failure states", async () => {
  const { showAssistant } = await import("../features/assistant/guest-chat.ts");

  for (const path of [
    "/account",
    "/account/bookings/abc",
    "/retreats/abc/book",
    "/payment",
  ]) {
    assert.equal(showAssistant(path), false);
  }

  assert.equal(showAssistant("/retreats/abc"), true);

  for (const locale of ["en", "vi"]) {
    const {
      default: { Assistant },
    } = await import("../messages/" + locale + ".json");

    for (const key of ["title", "waiting", "error", "limit", "contact"]) {
      assert.ok(Assistant[key]);
    }
  }
});
test("chat welcomes guests and members with travel prompts and a localized tour link", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { AssistantWelcome } =
    await import("../features/assistant/components/assistant-welcome.tsx");

  for (const locale of ["vi", "en"]) {
    const {
      default: { Assistant },
    } = await import("../messages/" + locale + ".json");
    const guest = renderOverview(
      AssistantWelcome,
      { disabled: false },
      { locale },
    );
    const member = renderOverview(
      AssistantWelcome,
      { name: "Hào Trần", disabled: true },
      { locale },
    );

    assert.ok(guest.includes(Assistant.intro));
    assert.ok(member.includes("Hào Trần"));
    assert.ok(!member.includes(Assistant.intro));
    assert.ok(guest.includes("Sen"));
    assert.match(guest, /sen-directions\.webp/);
    assert.match(guest, /sen-reactions\.webp/);
    assert.match(guest, new RegExp('href="/' + locale + '/experiences"'));
    assert.equal(guest.match(/<button [^>]*data-slot="button"/g)?.length, 4);
    assert.equal(member.match(/<button [^>]*\sdisabled=""/g)?.length, 4);

    for (const question of Object.values(Assistant.questions)) {
      assert.ok(guest.includes(question));
    }
  }
});

test("a chat reply shows each departure once, between the introduction and the follow-up", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { AssistantMessage } =
    await import("../features/assistant/components/assistant-message.tsx");
  const reply = {
    text: "Các chuyến **gần nhất**:\n\n- **Phú Quốc – Những ngày bên biển:** 31/12/2026\n- **Đà Lạt – 2 ngày:** 01/01/2027\n\nBạn chọn chuyến nào?",
    tours: [
      {
        title: "Phú Quốc, những ngày bên biển",
        departureDate: "2026-12-31",
        path: "/retreats/phu-quoc",
      },
      {
        title: "Đà Lạt, 2 ngày",
        departureDate: "2027-01-01",
        path: "/retreats/da-lat",
      },
    ],
    sources: [],
    quotes: [],
    contact: true,
  };
  const html = renderOverview(AssistantMessage, { reply });

  assert.doesNotMatch(html, /\*\*|\/contacts/);
  assert.match(html, /<strong>gần nhất<\/strong>/);
  assert.equal(html.match(/Phú Quốc/g)?.length, 1);
  assert.equal(html.match(/Đà Lạt/g)?.length, 1);
  assert.match(html, /31\/12\/2026.*01\/01\/2027.*Bạn chọn chuyến nào/s);
});

test("comparison uses verified numbers, names, missing values and contextual prompts in both languages", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { AssistantMessage } =
    await import("../features/assistant/components/assistant-message.tsx");
  const { ReplySchema } =
    await import("../features/assistant/assistant.schema.ts");
  const items = [
    {
      position: 2,
      title: "Huế",
      path: "/retreats/hue",
      highlight: "Đi thuyền",
      reviewCount: 3,
      averageRating: 4.5,
      remainingSeats: 3,
      priceVnd: 1000000,
      totalVnd: 2000000,
    },
    {
      position: 1,
      title: "Đà Nẵng",
      path: "/retreats/danang",
      reviewCount: 0,
      issue: "unavailableDeparture",
    },
    {
      position: 3,
      title: "Hội An",
      path: "/retreats/hoi-an",
      reviewCount: 0,
      remainingSeats: 1,
      issue: "notEnoughSeats",
    },
  ];

  for (const locale of ["vi", "en"]) {
    const {
      default: { Assistant },
    } = await import("../messages/" + locale + ".json");
    const reply = ReplySchema.parse({ text: "OK", comparison: { items } });
    const html = renderOverview(
      AssistantMessage,
      { reply, onFollowUp: () => {} },
      { locale },
    );
    assert.match(html, /<table.*Huế.*Đà Nẵng.*<\/table>/s);
    assert.match(html, /1[,.]000[,.]000/);
    assert.match(html, /2[,.]000[,.]000/);
    assert.match(html, /Đi thuyền/);
    assert.ok(html.includes(Assistant.comparison.noReviews));
    assert.ok(html.includes(Assistant.comparison.unavailable));
    const {
      default: { publicSite },
    } = await import("../messages/" + locale + ".json");
    assert.ok(html.includes(publicSite.booking.notEnoughSeats));
    assert.ok(html.includes(Assistant.next.changeDate));
    assert.equal(
      renderOverview(AssistantMessage, { reply }, { locale }).includes(
        Assistant.next.changeDate,
      ),
      false,
    );
  }
});

test("chat preserves extra advice and only links to verified tour and source paths", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { AssistantMessage } =
    await import("../features/assistant/components/assistant-message.tsx");
  const html = renderOverview(AssistantMessage, {
    reply: {
      text: "- **Đà Lạt:** 01/01/2027, nhớ mang áo ấm.\n\n[Chi tiết](https://example.org)\n\n<img src='https://example.org/photo' />",
      tours: [
        {
          title: "Đà Lạt",
          departureDate: "2027-01-01",
          path: "/retreats/da-lat",
        },
      ],
      sources: [{ title: "Hành lý", path: "/luggage" }],
      quotes: [],
    },
  });

  assert.match(html, /<ul[^>]*>.*<li>.*nhớ mang áo ấm/s);
  assert.match(html, /href="\/vi\/retreats\/da-lat"/);
  assert.match(html, /href="\/vi\/luggage"/);
  assert.doesNotMatch(html, /example\.org|<img/);
});

test("a verified tour link in chat history gets a card without assuming a departure", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { AssistantMessage } =
    await import("../features/assistant/components/assistant-message.tsx");
  const queryClient = new QueryClient();
  const path = "/retreats/phu-quoc-nhung-ngay-ben-bien-6";
  const source = { title: "Phú Quốc", path };
  const reply = {
    text: "Đây là tour bạn hỏi.",
    tours: [],
    sources: [source],
    quotes: [],
  };
  const render = (changes = {}) =>
    renderOverview(
      AssistantMessage,
      { reply: { ...reply, ...changes }, onConsult: () => assert.fail() },
      { queryClient },
    );

  assert.match(render(), /Nguồn tham khảo/);
  queryClient.setQueryData(
    ["tours", "public", "vi"],
    [
      {
        slug: "island",
        publicPath: path,
        departureId: quote.departureId,
        image: {
          url: "https://example.org/beach.webp",
          width: 640,
          height: 480,
        },
      },
    ],
  );
  const html = render();
  assert.match(html, /<img [^>]*beach\.webp/);
  assert.match(html, /Tư vấn/);
  assert.match(html, /Chi tiết/);
  assert.ok(html.includes('href="/vi' + path + '"'));
  assert.doesNotMatch(html, /Nguồn tham khảo|departureId|Thêm vào giỏ/);

  const mixed = render({
    sources: [source, { title: "Hành lý", path: "/luggage" }],
  });
  assert.match(mixed, /Nguồn tham khảo/);
  assert.match(mixed, /href="\/vi\/luggage"/);
  assert.equal(mixed.match(/Phú Quốc/g)?.length, 1);
  assert.doesNotMatch(
    render({ tours: [{ ...source, slug: "island" }] }),
    /Nguồn tham khảo/,
  );
  assert.doesNotMatch(
    render({ quotes: [{ ...quote, publicPath: path }] }),
    /Nguồn tham khảo/,
  );
});

test("tour cards include the identified departure and only open public paths", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const { AssistantResponseSchema } =
    await import("../features/assistant/assistant.schema.ts");
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { Suggestions } =
    await import("../features/assistant/components/suggestions.tsx");
  const tour = {
    title: "Tour",
    path: "/retreats/trip-1",
    slug: "tour",
    fromPriceVnd: 1200000,
    departureDate: "2099-02-03",
    departureId: "fd5bfd26-b331-4b5b-a396-b969e3fd65da",
  };

  for (const locale of ["en", "vi"]) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ["tours", "public", locale],
      [
        {
          slug: tour.slug,
          image: {
            url: "https://example.org/cover.webp",
            width: 640,
            height: 480,
          },
        },
      ],
    );
    const html = renderOverview(
      Suggestions,
      {
        tours: [tour],
        sources: [],
        quotes: [],
        onConsult: () => assert.fail(),
      },
      { locale, queryClient },
    );
    assert.match(html, /<img [^>]*cover\.webp/);
    assert.match(html, /retreats\/trip-1\?departureId=fd5bfd26/);
    assert.match(html, locale === "vi" ? /Tư vấn/ : /Ask Sen/);
    assert.match(html, locale === "vi" ? /Chi tiết/ : /Details/);
    assert.match(html, /2099-02-03/);
    assert.match(html, /1[.,]200[.,]000/);
  }

  assert.equal(
    AssistantResponseSchema.safeParse({
      reply: { text: "", tours: [{ ...tour, path: "//external.org" }] },
    }).success,
    false,
  );
});
const quote = {
  slug: "trip",
  publicPath: "/retreats/tour-2",
  title: "Tour",
  departureCode: "KH-2",
  departureId: "fd5bfd26-b331-4b5b-a396-b969e3fd65da",
  departureDate: "2099-06-12",
  adultCount: 2,
  childCount: 0,
  infantCount: 1,
  priceVnd: 1500000,
  infantPriceVnd: 0,
  totalVnd: 3000000,
  remainingSeats: 3,
};
test("the quote names the selected trip, renders each paid and free group and total", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { QuoteCard } =
    await import("../features/assistant/components/quote-card.tsx");
  const html = renderOverview(QuoteCard, { quote });
  assert.match(html, /Tư vấn/);
  assert.match(html, /Chi tiết/);
  assert.match(html, /adultCount=2&amp;childCount=0&amp;infantCount=1/);
  assert.match(html, /KH-2/);
  assert.match(html, /Còn 3 chỗ/);
  assert.match(html, /departureId=fd5bfd26/);
  assert.match(html, /3[.,]000[.,]000/);
  assert.match(html, /1[.,]500[.,]000/);
  assert.match(html, /1 × 0/);
});
test("chat offers a single explicit cart action for a verified quote only", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { QuoteCard } =
    await import("../features/assistant/components/quote-card.tsx");
  const queryClient = new QueryClient();
  assert.match(
    renderOverview(QuoteCard, { quote }, { queryClient }),
    /Thêm vào giỏ/,
  );
  queryClient.setQueryData(["auth", "session"], { user: { userId: "a" } });
  queryClient.setQueryData(["cart", "a"], [quote]);
  assert.match(
    renderOverview(QuoteCard, { quote }, { queryClient }),
    /Cập nhật giỏ/,
  );
  assert.equal(
    renderOverview(
      QuoteCard,
      { quote: { ...quote, issue: "soldOut" } },
      { queryClient },
    ),
    "",
  );
  assert.deepEqual(queryClient.getQueryData(["cart", "a"]), [quote]);
});
test("the account sends only its conversation id, never tab history", async () => {
  const { messageRequest } =
    await import("../features/assistant/assistant.api.ts");
  const tab = {
    turns: [{ message: "guest", reply: { text: "secret" } }],
    summary: "guest context",
  };
  const request = messageRequest("vi", "continue", tab, undefined, {
    userId: "member",
    conversationId: "abc",
  });
  assert.equal(request.path, "/account/assistant/messages");
  assert.equal(request.body.conversationId, "abc");
  assert.doesNotMatch(JSON.stringify(request), /guest|secret/);
  assert.doesNotMatch(JSON.stringify(request.body), /userId|member/);
});

test("cancelling an account conversation read discards a late response", async (t) => {
  const { conversationApi } =
    await import("../features/assistant/assistant.api.ts");
  const controller = new AbortController();
  const previous = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });

  let requestSignal;
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    assert.equal(url, "/api/backend/account/assistant/conversations/abc");
    requestSignal = signal;
    controller.abort();

    return Response.json({ turns: [], summary: "Late reply" });
  });

  await assert.rejects(conversationApi.read("abc", controller.signal), {
    name: "AbortError",
  });
  assert.equal(requestSignal.aborted, true);
});

test("chat only replays a refused account message once for the same session owner", async (t) => {
  const { sendMessage } =
    await import("../features/assistant/assistant.api.ts");
  const previous = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });

  const account = { userId: "member", conversationId: "abc" };
  const send = (owner) =>
    sendMessage(
      "vi",
      "bé 2 tuổi",
      { turns: [], summary: "" },
      undefined,
      owner,
    );
  let active = false;
  let rotations = 0;
  let status = 401;
  let userId = account.userId;
  const bodies = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/auth/refresh") {
      rotations++;
      active = true;

      return Response.json({ message: "OK" });
    }
    if (url === "/api/backend/user/me") {
      return active
        ? Response.json({
            user: {
              userId,
              fullName: "Member",
              email: "",
              roles: [{ id: "1", name: "customer" }],
            },
            permissions: [],
          })
        : new Response(null, { status: 401 });
    }

    assert.match(
      url,
      /^\/api\/backend\/(account|public)\/assistant\/messages$/,
    );
    bodies.push(options.body);

    return active && bodies.length === 2
      ? Response.json({ reply: { text: "OK" } })
      : new Response(null, { status });
  });

  assert.equal((await send(account)).reply.text, "OK");
  assert.equal(rotations, 1);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);

  await assert.rejects(send(account), { status: 401 });
  assert.equal(bodies.length, 4);
  userId = "another";
  await assert.rejects(send(account), { status: 401 });
  assert.equal(bodies.length, 5);
  userId = account.userId;
  await assert.rejects(send(undefined), { status: 401 });
  assert.equal(bodies.length, 6);
  status = 502;
  await assert.rejects(send(account), { status: 502 });
  assert.equal(bodies.length, 7);
});

function mockFrames(t) {
  const previous = globalThis.window;
  let id = 0;
  let time = 0;
  const frames = new Map();
  globalThis.window = {
    requestAnimationFrame(callback) {
      frames.set(++id, callback);

      return id;
    },
    cancelAnimationFrame(handle) {
      frames.delete(handle);
    },
    matchMedia: () => ({ matches: false }),
  };
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });

  return () => {
    time += 17;
    const callbacks = [...frames.values()];
    frames.clear();

    for (const callback of callbacks) {
      callback(time);
    }
  };
}

test("chat paces a burst of text, preserves Vietnamese and emoji, and discards queued text when stopped", async (t) => {
  const { createReplyStream } =
    await import("../features/assistant/reply-stream.ts");
  const frame = mockFrames(t);
  const stream = createReplyStream();
  const updates = [];
  const unsubscribe = stream.subscribe(() =>
    updates.push(stream.snapshot().text),
  );
  const text = "Biển 👨‍👩‍👧‍👦 ở Đà Nẵng đẹp lắm, bạn muốn đi vào tháng nào?";

  for (const delta of text) {
    stream.push({ delta });
  }

  frame();
  assert.equal(updates.length, 1);
  assert.ok(updates[0].length > 0 && updates[0].length < text.length);

  for (let i = 0; i < 30; i++) {
    frame();
  }

  assert.equal(updates.at(-1), text);
  assert.ok(
    updates.every(
      (value) =>
        text.startsWith(value) &&
        (!value.includes("👨") || value.includes("👨‍👩‍👧‍👦")),
    ),
  );
  assert.ok(updates.length < 15);
  stream.push({ delta: "Đoạn cũ chưa hiện" });
  stream.push({ stage: "quote_departure" });
  frame();
  assert.deepEqual(stream.snapshot(), { text: "", stage: "quote_departure" });
  stream.push({ delta: "Không hiển thị khi dừng" });
  stream.stop();
  frame();
  assert.equal(stream.snapshot().text, "");
  unsubscribe();
});

test("a final result delivered with the text burst gives the preview time to paint and never waits on a background tab", async (t) => {
  const { createReplyStream } =
    await import("../features/assistant/reply-stream.ts");
  const frame = mockFrames(t);
  const stream = createReplyStream();
  const text = "Hạ Long có nhiều tour cho cả gia đình. ".repeat(8);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  stream.push({ delta: text });
  const finished = stream.finish(text);
  frame();
  const first = stream.snapshot().text;
  assert.ok(first.length > 0 && first.length < text.length);

  for (let i = 0; i < 8; i++) {
    frame();
  }

  await finished;
  assert.equal(stream.snapshot().text, text);
  stream.reset();
  stream.push({ delta: text });
  const paused = stream.finish(text);
  t.mock.timers.tick(180);
  await paused;
  frame();
  assert.equal(stream.snapshot().text, "");
});

test("chat follows new lines, pauses when reading older messages and resumes at the bottom", async (t) => {
  const { followChat } = await import("../features/assistant/chat-scroll.ts");
  const frame = mockFrames(t);
  let resize;
  window.ResizeObserver = class {
    constructor(callback) {
      resize = callback;
    }

    observe() {}

    disconnect() {}
  };
  const log = Object.assign(new EventTarget(), {
    firstElementChild: {},
    scrollTop: 0,
    scrollHeight: 500,
    clientHeight: 200,
  });
  const cleanup = followChat(log);
  assert.equal(log.scrollTop, 300);
  log.scrollHeight += 24;
  resize();
  frame();
  assert.ok(log.scrollTop > 300 && log.scrollTop < 324);
  log.scrollTop = 240;
  log.dispatchEvent(new Event("scroll"));
  log.scrollHeight += 100;
  resize();
  frame();
  assert.equal(log.scrollTop, 240);
  log.scrollTop = 424;
  log.dispatchEvent(new Event("scroll"));
  log.scrollHeight += 32;
  resize();

  for (let i = 0; i < 24; i++) {
    frame();
  }

  assert.equal(log.scrollTop, 456);
  log.scrollHeight += 48;
  resize();
  cleanup();
  frame();
  assert.equal(log.scrollTop, 456);
});

test("chat decodes split Vietnamese text and only accepts a completed stream", async (t) => {
  const { sendMessage } =
    await import("../features/assistant/assistant.api.ts");
  const previous = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });
  const events = [
    { stage: "compare_tours" },
    { delta: "Biển" },
    { result: { reply: { text: "Biển đẹp" } } },
  ];
  const updates = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.get("accept"), "text/event-stream");
    const bytes = new TextEncoder().encode(
      events.map((event) => "data: " + JSON.stringify(event) + "\n\n").join(""),
    );

    return new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) {
            controller.enqueue(Uint8Array.of(byte));
          }

          controller.close();
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    );
  });
  const run = () =>
    sendMessage(
      "vi",
      "So sánh",
      { turns: [], summary: "" },
      undefined,
      undefined,
      {
        signal: new AbortController().signal,
        onProgress: (event) => updates.push(event),
      },
    );
  assert.equal((await run()).reply.text, "Biển đẹp");
  assert.deepEqual(updates, [{ stage: "compare_tours" }, { delta: "Biển" }]);
  events.pop();
  await assert.rejects(run());
});

test("a preference requires a separate confirmation action in account chat", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { PreferenceAction } =
    await import("../features/assistant/components/preferences.tsx");
  const preference = { id: quote.departureId, text: "Thích đi biển" };
  const html = renderOverview(PreferenceAction, {
    preference,
    saved: [],
    confirm: () => assert.fail(),
  });
  assert.match(html, /Lưu sở thích/);
  assert.match(html, /Thích đi biển/);
  assert.equal(
    renderOverview(PreferenceAction, { preference, saved: [preference] }),
    "",
  );
});
test("long conversations keep four recent pairs and the summary for the guest request", async () => {
  const { messageRequest } =
    await import("../features/assistant/assistant.api.ts");
  const turns = Array.from({ length: 20 }, (_, i) => ({
    message: String(i),
    reply: { text: "answer" },
  }));
  const selection = {
    slug: "trip",
    departureId: quote.departureId,
    adultCount: 2,
    childCount: 0,
    infantCount: 1,
  };
  const { body } = messageRequest(
    "vi",
    "chuyến này",
    { turns, summary: "Hạ Long" },
    selection,
  );
  assert.equal(body.history.length, 8);
  assert.equal(body.history[0].text, "16");
  assert.equal(body.summary, "Hạ Long");
  assert.deepEqual(body.selection, selection);
  assert.equal(turns.length, 20);
});

test("chat status renders pending, retry and rate limit messages in both languages", async () => {
  const { renderOverview } =
    await import("./support/dashboard-overview-render.mjs");
  const { ChatStatus } =
    await import("../features/assistant/components/chat-status.tsx");

  for (const locale of ["vi", "en"]) {
    const {
      default: { Assistant },
    } = await import("../messages/" + locale + ".json");

    for (const [stage, label] of Object.entries(Assistant.stage)) {
      assert.ok(
        renderOverview(
          ChatStatus,
          { state: "waiting", stage },
          { locale },
        ).includes(label),
      );
    }

    const retryAt = Date.UTC(2027, 0, 2, 5, 10, 0);
    const retry = (now) =>
      renderOverview(
        ChatStatus,
        { state: "error", status: 429, retryAt },
        { locale, now: new Date(now) },
      );
    const guest = renderOverview(
      ChatStatus,
      { state: "error", status: 429, retryAt, guest: true },
      { locale, now: new Date(retryAt - 12000) },
    );
    assert.match(guest, /12/);
    assert.ok(guest.includes(`href="/${locale}/auth/login"`));
    assert.doesNotMatch(retry(retryAt - 12000), /auth\/login/);
    assert.match(retry(retryAt - 12000), /12/);
    assert.ok(retry(retryAt).includes(Assistant.retryReady));

    for (const [key, status] of [
      ["waiting"],
      ["error", 502],
      ["limit", 429],
      ["session", 401],
    ]) {
      const state = key === "waiting" ? "waiting" : "error";
      const html = renderOverview(ChatStatus, { state, status }, { locale });
      assert.ok(html.includes(Assistant[key]));

      if (key === "session" || key === "limit") {
        assert.doesNotMatch(html, /contacts/);
      } else if (state !== "waiting") {
        assert.match(html, /contacts/);
      }
    }
  }
});
