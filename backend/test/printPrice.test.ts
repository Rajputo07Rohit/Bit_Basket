import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computePrintPrice } from "@bit/shared/print";

const price = (pages: number, color: "bw" | "color", sides: "single" | "double", copies = 1) =>
  computePrintPrice(pages, { color, sides, copies, binding: "none" }).printing;

describe("print prices", () => {
  test("single-sided: ₹2 B&W, ₹10 colour per page", () => {
    assert.equal(price(2, "bw", "single"), 400);
    assert.equal(price(2, "color", "single"), 2000);
  });
  test("double-sided: ₹3 B&W, ₹15 colour per sheet (2 pages); an odd last page is single-sided", () => {
    assert.equal(price(2, "bw", "double"), 300);
    assert.equal(price(10, "bw", "double"), 1500);
    assert.equal(price(3, "bw", "double"), 300 + 200);
    assert.equal(price(2, "color", "double"), 1500);
    assert.equal(price(5, "color", "double", 2), (2 * 1500 + 1000) * 2);
  });
});
