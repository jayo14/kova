import { test } from "node:test";
import assert from "node:assert/strict";
import { safeRedirect } from "../safe-redirect";

test("keeps a path on this site", () => {
  assert.equal(safeRedirect("/projects/1?tab=runs"), "/projects/1?tab=runs");
});

test("never leaves the site", () => {
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)", "", null]) {
    assert.equal(safeRedirect(bad), "/apps", JSON.stringify(bad));
  }
});
