import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(
  new URL("../features/tours/tour-draft-session.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
});
const { TourDraftSession } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests = [];
  const session = new TourDraftSession(
    (input) =>
      new Promise((resolve, reject) =>
        requests.push({ input, resolve, reject }),
      ),
    (error) => error.status,
  );

  return { session, requests };
}

test("publishing waits for the in-flight save and sends the latest revision of the selected locale", async (t) => {
  const { session, requests } = setup(t);
  const original = { title: "Original" };
  const first = { title: "First change" };
  const latest = { title: "Latest change" };
  session.edit("vi", original, 4, first);
  t.mock.timers.tick(1000);
  session.edit("vi", first, 4, latest);
  const published = session.publish("vi", latest, 4);
  session.edit("en", original, 0, first);
  t.mock.timers.tick(1000);

  assert.deepEqual(
    requests.map(({ input }) => [input.locale, input.version, input.publish]),
    [
      ["vi", 4, false],
      ["en", 0, false],
    ],
  );
  requests[0].resolve({ version: 5 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(requests[2].input, {
    locale: "vi",
    version: 5,
    page: latest,
    publish: true,
  });
  requests[1].resolve({ version: 1 });
  requests[2].resolve({ version: 6 });
  assert.equal(await published, true);
  assert.equal(session.hasUnsaved, false);

  session.history("vi", "past");
  assert.equal(session.read("vi").page, first);
  session.history("vi", "future");
  assert.equal(session.read("vi").page, latest);
  assert.equal(session.read("en").page, first);
});

test("edits made during autosave survive and conflict pauses further writes", async (t) => {
  const { session, requests } = setup(t);
  const first = { title: "A" };
  const latest = { title: "B" };
  session.edit("vi", {}, 1, first);
  t.mock.timers.tick(1000);
  session.edit("vi", first, 1, latest);
  const completing = session.read("vi").request;
  requests[0].resolve({ version: 2 });
  await completing;
  assert.equal(session.read("vi").dirty, true);
  t.mock.timers.tick(1000);
  assert.deepEqual(requests[1].input, {
    locale: "vi",
    version: 2,
    page: latest,
    publish: false,
  });
  const conflicting = session.read("vi").request;
  requests[1].reject({ status: 409 });
  await conflicting;
  session.edit("vi", latest, 2, { title: "Keep my text" });
  t.mock.timers.tick(5000);
  assert.equal(requests.length, 2);
  assert.equal(session.read("vi").error, "conflict");
  assert.equal(session.read("vi").page.title, "Keep my text");
  session.reset("vi");
  assert.equal(session.hasUnsaved, false);
});

test("retry uses the most recent local content after a network failure", async (t) => {
  const { session, requests } = setup(t);
  session.edit("en", {}, 0, { title: "First" });
  t.mock.timers.tick(1000);
  const failed = session.read("en").request;
  requests[0].reject(new Error("Offline"));
  await failed;
  session.edit("en", {}, 0, { title: "Updated offline" });
  session.retry("en");
  assert.equal(requests[1].input.page.title, "Updated offline");
  assert.equal(requests[1].input.version, 0);
  const saved = session.read("en").request;
  requests[1].resolve({ version: 1 });
  await saved;
  assert.equal(session.hasUnsaved, false);
});

test("reducing an oversized draft resumes autosave with the last accepted version", async (t) => {
  const { session, requests } = setup(t);
  session.edit("vi", {}, 3, { title: "Oversized" });
  t.mock.timers.tick(1000);
  const failed = session.read("vi").request;
  requests[0].reject({ status: 413 });
  await failed;
  assert.equal(session.read("vi").error, "pageTooLarge");

  session.edit("vi", {}, 3, { title: "Reduced" });
  t.mock.timers.tick(1000);
  assert.equal(requests[1].input.version, 3);
  assert.equal(requests[1].input.page.title, "Reduced");
  const saved = session.read("vi").request;
  requests[1].resolve({ version: 4 });
  await saved;
  assert.equal(session.hasUnsaved, false);
});
