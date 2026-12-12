import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { mediaApiRequest, MediaConfirmationError } =
  await import("../features/media/media.api.ts");

test("after confirmation fails, retrying the same image sends only the confirmation request", async (t) => {
  const mediaId = "a4a3832b-b348-477e-b54e-46e45a665442";
  const apiUrl = "https://api.example.test";
  const uploadUrl = "https://api.cloudinary.com/v1_1/example/image/upload";
  const confirmUrl = `${apiUrl}/media/uploads/${mediaId}/confirm`;
  const image = {
    mediaId,
    url: "https://res.cloudinary.com/example/image/upload/confirmed.png",
    format: "png",
    bytes: 3,
    width: 80,
    height: 60,
  };
  const previousApiUrl = process.env.API_URL;
  process.env.API_URL = apiUrl;
  t.after(() => {
    if (previousApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = previousApiUrl;
    }
  });

  let confirmationAvailable = false;
  const fetchImage = t.mock.method(
    globalThis,
    "fetch",
    async (url, options) => {
      assert.equal(options.method, "POST");

      if (url === `${apiUrl}/media/uploads`) {
        return Response.json(
          { mediaId, uploadUrl, fields: {} },
          { status: 201 },
        );
      }
      if (url === uploadUrl) {
        assert.equal(options.body.get("file").name, "photo.png");

        return Response.json({});
      }

      assert.equal(url, confirmUrl);

      return confirmationAvailable
        ? Response.json(image)
        : new Response(null, { status: 503 });
    },
  );

  const file = new File(["png"], "photo.png", { type: "image/png" });
  let pendingId;

  await assert.rejects(mediaApiRequest.upload(file), (error) => {
    assert.ok(error instanceof MediaConfirmationError);
    assert.equal(error.mediaId, mediaId);
    pendingId = error.mediaId;

    return true;
  });

  confirmationAvailable = true;

  assert.deepEqual(await mediaApiRequest.confirmUpload(pendingId), image);
  assert.deepEqual(
    fetchImage.mock.calls.map(({ arguments: [url] }) => url),
    [`${apiUrl}/media/uploads`, uploadUrl, confirmUrl, confirmUrl],
  );
});
