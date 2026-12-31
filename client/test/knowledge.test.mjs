import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

test("editors can review imported Markdown and cannot import blank, unsupported or oversized files", async () => {
  const { readDocument } =
    await import("../features/knowledge/read-document.ts");
  const markdown = new File(["# Hành lý\r\n\r\nMang túi gọn."], "Hành lý.MD");
  assert.deepEqual(await readDocument(markdown), {
    title: "Hành lý",
    content: "# Hành lý\n\nMang túi gọn.",
  });
  await assert.rejects(readDocument(new File(["  "], "empty.md")), /empty/);
  await assert.rejects(
    readDocument(new File(["text"], "trip.doc")),
    /unsupported/,
  );
  await assert.rejects(
    readDocument(new File(["a".repeat(60001)], "long.md")),
    /tooLong/,
  );
  await assert.rejects(
    readDocument(new File([new Uint8Array(5242881)], "big.pdf")),
    /tooLarge/,
  );
});

test("DOCX import joins formatted runs and skips non-document files", async () => {
  const { readDocument } =
    await import("../features/knowledge/read-document.ts");
  const { zipSync, strToU8 } = await import("fflate");
  const data = zipSync({
    "word/document.xml": strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Đi </w:t></w:r><w:r><w:t>biển</w:t></w:r></w:p><w:p><w:r><w:t>Đà Nẵng</w:t></w:r></w:p></w:body></w:document>',
    ),
    "word/comments.xml": strToU8("private"),
  });
  const result = await readDocument(new File([data], "Trip.docx"));
  assert.equal(result.content, "Đi biển\nĐà Nẵng");
  await assert.rejects(readDocument(new File(["broken"], "bad.docx")));
});

test("PDF import extracts text for review", async () => {
  const { readDocument } =
    await import("../features/knowledge/read-document.ts");
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length 39 >>
stream
BT /F1 12 Tf 20 90 Td (Travel) Tj ET
endstream
endobj
trailer << /Size 6 /Root 1 0 R >>
%%EOF`;
  const result = await readDocument(new File([pdf], "policy.pdf"));
  assert.equal(result.content, "Travel");
});

const item = {
  id: "1",
  kind: "manual",
  locale: "vi",
  path: "",
  title: "Hoàn vé",
  status: "disabled",
  chunks: 0,
  updatedAt: "2026-12-31T09:45:00.000Z",
};

test("knowledge navigation lists three readable pages and keeps their paths after login", async () => {
  const { accessibleDestinations, navigationPath, visibleNavigation } =
    await import("../features/dashboard/sections.ts");
  const { signedInPath } = await import("../features/auth/route-access.ts");
  const read = ["UI:dashboard/knowledge", "knowledge.read"];
  const pages = ["documents", "sources", "preview"];

  assert.deepEqual(visibleNavigation(accessibleDestinations(read)), [
    { label: "administration", pages },
  ]);
  assert.deepEqual(accessibleDestinations([read[0]]), []);
  assert.deepEqual(accessibleDestinations([read[1]]), []);

  for (const page of pages) {
    const path = `/dashboard/knowledge/${page}`;
    assert.equal(navigationPath(page), path);
    assert.equal(signedInPath(read, "vi", "/vi" + path), path);
    assert.equal(signedInPath([], "en", "/en" + path), "/");
  }
});

test("knowledge access requires read and page permissions, and creation has a separate grant", async () => {
  const { KnowledgeScreen } =
    await import("../features/knowledge/components/knowledge-screen.tsx");
  const { QueryClient } = await import("@tanstack/react-query");
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    ["knowledge", "editor", "list"],
    [item, { ...item, id: "2", kind: "tour", title: "Đà Lạt" }],
  );
  const read = ["UI:dashboard/knowledge", "knowledge.read"];
  const show = (permissions, section = "documents", locale = "vi") =>
    renderOverview(
      KnowledgeScreen,
      { actorId: "editor", permissions, section },
      { queryClient, locale },
    );
  assert.doesNotMatch(show(["knowledge.read"]), /Hoàn vé|Thêm tài liệu/);
  assert.doesNotMatch(
    show(["UI:dashboard/knowledge"]),
    /Hoàn vé|Thêm tài liệu/,
  );
  const html = show(read);
  assert.match(html, /Hoàn vé/);
  assert.match(html, /Tài liệu/);
  assert.doesNotMatch(html, /Đà Lạt|Thêm tài liệu|tablist|knowledge-query/);
  const create = [...read, "knowledge.create"];
  assert.match(show(create), /Thêm tài liệu/);
  assert.match(show(create, "documents", "en"), /Add document/);

  const sources = show(create, "sources");
  assert.match(sources, /Nguồn tự động/);
  assert.match(sources, /Đà Lạt/);
  assert.doesNotMatch(sources, /Hoàn vé|Thêm tài liệu|tablist|knowledge-query/);

  const preview = show(create, "preview");
  assert.match(preview, /Kiểm tra truy xuất/);
  assert.match(preview, /knowledge-query/);
  assert.doesNotMatch(preview, /Hoàn vé|Đà Lạt|Thêm tài liệu|tablist/);
});

test("editors can select active and inactive documents together, but not automatic sources", async () => {
  const { KnowledgeScreen } =
    await import("../features/knowledge/components/knowledge-screen.tsx");
  const { QueryClient } = await import("@tanstack/react-query");
  const queryClient = new QueryClient();
  queryClient.setQueryData(
    ["knowledge", "editor", "list"],
    [
      item,
      { ...item, id: "2", title: "Điểm hẹn", status: "ready" },
      { ...item, id: "3", title: "Hành lý", status: "failed" },
      { ...item, id: "4", title: "Hạ Long", kind: "tour" },
    ],
  );
  const read = ["UI:dashboard/knowledge", "knowledge.read"];
  const edit = [...read, "knowledge.update"];
  const show = (permissions, section = "documents", locale = "vi") =>
    renderOverview(
      KnowledgeScreen,
      { actorId: "editor", permissions, section },
      { queryClient, locale },
    );
  assert.doesNotMatch(show(read), /role="checkbox"/);
  assert.doesNotMatch(show(edit, "sources"), /role="checkbox"/);

  const html = show(edit);
  const selection = (title) =>
    html.match(new RegExp(`<[^>]*aria-label="Chọn ${title}"[^>]*>`))?.[0];
  assert.match(html, /Chọn tất cả tài liệu trên trang này/);
  const disabled = /\s(?:data-|aria-)?disabled(?:="(?:true|)")?(?:\s|>)/;
  assert.doesNotMatch(selection("Hoàn vé"), disabled);
  assert.doesNotMatch(selection("Hành lý"), disabled);
  assert.doesNotMatch(selection("Điểm hẹn"), disabled);
  assert.match(
    show(edit, "documents", "en"),
    /Select all documents on this page/,
  );
});

test("writes validate document contents and never submit the source file or activate on save", async (t) => {
  const { knowledgeApi } =
    await import("../features/knowledge/knowledge.api.ts");
  const previous = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push([
      options.method,
      url,
      options.body && JSON.parse(options.body),
    ]);

    return Response.json({ ok: true });
  });
  const draft = { title: "Trip", locale: "vi", content: "Hello" };
  await assert.rejects(
    knowledgeApi.write({ action: "save", draft: { ...draft, content: " " } }),
  );
  await knowledgeApi.write({
    action: "save",
    draft: { ...draft, enabled: true, file: new File(["hello"], "file.md") },
  });
  await knowledgeApi.write({ action: "save", id: "1", draft });
  await knowledgeApi.write({ action: "enable", id: "1" });
  await knowledgeApi.write({ action: "disable", id: "1" });
  await knowledgeApi.write({ action: "sync", id: "2" });
  await knowledgeApi.write({ action: "delete", id: "1" });
  assert.deepEqual(requests, [
    ["POST", "/api/backend/knowledge", draft],
    ["PUT", "/api/backend/knowledge/1", draft],
    ["PUT", "/api/backend/knowledge/1/enabled", { enabled: true }],
    ["PUT", "/api/backend/knowledge/1/enabled", { enabled: false }],
    ["POST", "/api/backend/knowledge/2/sync", undefined],
    ["DELETE", "/api/backend/knowledge/1", undefined],
  ]);
});

test("each bulk status change sends one request with only unique document IDs and their reviewed timestamps", async (t) => {
  const { knowledgeApi } =
    await import("../features/knowledge/knowledge.api.ts");
  const previous = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    if (previous === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previous;
    }
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push([options.method, url, JSON.parse(options.body)]);

    return Response.json({ ok: true });
  });
  const enable = (items) =>
    knowledgeApi.write({ action: "bulkStatus", status: "enable", items });
  const other = { ...item, id: "2", status: "failed" };

  await assert.rejects(enable([]));
  await assert.rejects(enable([item, item]));
  await assert.rejects(
    enable(
      Array.from({ length: 51 }, (_, i) => ({ ...item, id: String(i + 1) })),
    ),
  );
  await enable([item, other]);
  await knowledgeApi.write({
    action: "bulkStatus",
    status: "disable",
    items: [{ ...item, status: "ready" }],
  });
  assert.deepEqual(requests, [
    [
      "POST",
      "/api/backend/knowledge/bulk-enable",
      {
        items: [
          { id: item.id, updatedAt: item.updatedAt },
          { id: "2", updatedAt: item.updatedAt },
        ],
      },
    ],
    [
      "POST",
      "/api/backend/knowledge/bulk-disable",
      { items: [{ id: item.id, updatedAt: item.updatedAt }] },
    ],
  ]);
});

test("manual records expose only granted actions and automatic sources only offer sync", async () => {
  const { KnowledgeDetails } =
    await import("../features/knowledge/components/knowledge-sheet.tsx");
  const show = (changes, canEdit, canDelete) =>
    renderOverview(KnowledgeDetails, {
      item: { ...item, ...changes },
      content: "Hủy vé trước 24h",
      canEdit,
      canDelete,
      onAction: () => assert.fail(),
      onClose: () => assert.fail(),
    });
  const read = show({}, false, false);
  assert.match(read, /Hủy vé trước 24h/);
  assert.doesNotMatch(read, /Chỉnh sửa|Bật tư vấn|Xóa tài liệu/);
  const write = show({}, true, true);
  assert.match(write, /Chỉnh sửa/);
  assert.match(write, /Bật tư vấn/);
  assert.match(write, /Xóa tài liệu/);
  assert.match(show({ status: "ready" }, true, false), /Tắt tư vấn/);
  const auto = show(
    { kind: "page", path: "/pages/policy", status: "failed" },
    true,
    true,
  );
  assert.match(auto, /Đồng bộ lại/);
  assert.match(auto, /\/vi\/pages\/policy/);
  assert.doesNotMatch(auto, /Chỉnh sửa|Bật tư vấn|Xóa tài liệu/);
});

test("the document editor displays draft text, accepted files and the disabled-on-save warning", async () => {
  const { KnowledgeForm } =
    await import("../features/knowledge/components/knowledge-form.tsx");
  const html = renderOverview(KnowledgeForm, {
    initial: { ...item, content: "Hủy vé trước 24h" },
    pending: false,
    onSubmit: () => assert.fail(),
    onCancel: () => assert.fail(),
  });
  assert.match(html, /Hủy vé trước 24h/);
  assert.match(html, /Kéo và thả tệp vào đây/);
  assert.match(html, /Chọn tệp/);
  assert.match(html, /accept="\.pdf,\.docx,\.md,\.markdown"/);
  assert.match(html, /Tài liệu sẽ được tắt khi lưu/);
  assert.doesNotMatch(html, /name="enabled"/);
});

test("retrieval shows per-chunk scores and public links but never links private document titles", async () => {
  const { KnowledgeResults } =
    await import("../features/knowledge/components/knowledge-preview.tsx");
  const items = [
    {
      title: "Policy",
      kind: "manual",
      path: "",
      excerpt: "Refund after seven days.",
      similarity: 0.815,
    },
    {
      title: "Beach",
      kind: "tour",
      path: "/retreats/beach-6",
      excerpt: "Sunset cruise",
      similarity: 0.71,
    },
  ];
  const html = renderOverview(
    KnowledgeResults,
    { items, locale: "en" },
    { locale: "en" },
  );
  assert.match(html, /81.5%/);
  assert.match(html, /Refund after seven days/);
  assert.match(html, /href="\/en\/retreats\/beach-6"/);
  assert.equal(html.match(/href=/g)?.length, 1);
});
