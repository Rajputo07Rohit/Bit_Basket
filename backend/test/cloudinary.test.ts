import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, test } from "node:test";
import { parseCloudinaryUrl, signUpload } from "../src/cloudinary";
import { photoUrl } from "@bit/shared/images";

describe("Cloudinary", () => {
  test("reads CLOUDINARY_URL", () => {
    assert.deepEqual(parseCloudinaryUrl("cloudinary://123:abc@my-cloud"), { apiKey: "123", apiSecret: "abc", cloudName: "my-cloud" });
    assert.equal(parseCloudinaryUrl("nonsense"), undefined);
    assert.equal(parseCloudinaryUrl(undefined), undefined);
  });

  test("signs sorted params + secret with SHA-1, as Cloudinary expects", () => {
    const s = signUpload({ apiKey: "123", apiSecret: "abc", cloudName: "my-cloud" }, 1_700_000_000_000);
    const expected = createHash("sha1").update("folder=bitbasket/products&timestamp=1700000000&transformation=c_limit,w_2000,h_2000abc").digest("hex");
    assert.equal(s.signature, expected);
    assert.equal(s.apiKey, "123");
    assert.equal((s as Record<string, unknown>).apiSecret, undefined, "the secret is never sent");
  });

  test("shop asks for a resized copy of Cloudinary photos only", () => {
    assert.equal(photoUrl("https://res.cloudinary.com/x/image/upload/v1/bitbasket/products/a.jpg", 260),
      "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_260/v1/bitbasket/products/a.jpg");
    assert.equal(photoUrl("/img/pen.webp", 260), "/img/pen.webp");
  });
});
