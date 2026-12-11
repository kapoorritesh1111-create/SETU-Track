import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { trackMarketingLanguage } from "../src/lib/trackMarketingLanguage.ts";
test("Georgia defaults to Georgian; explicit and saved choices win", () => {
  assert.equal(trackMarketingLanguage({country:"GE",acceptLanguage:"en-US"}), "ka");
  assert.equal(trackMarketingLanguage({country:"GE",saved:"en"}), "en");
  assert.equal(trackMarketingLanguage({country:"GE",saved:"en",selected:"ka"}), "ka");
  assert.equal(trackMarketingLanguage({country:"US",saved:"ka"}), "ka");
  assert.equal(trackMarketingLanguage({country:"US",selected:"fr"}), "en");
});
test("supports weighted Georgian browser language when no saved choice", () => {
  assert.equal(trackMarketingLanguage({acceptLanguage:"ka-GE,en;q=.8"}), "ka");
  assert.equal(trackMarketingLanguage({acceptLanguage:"ka;q=.2,en-US;q=.9"}), "en");
  assert.equal(trackMarketingLanguage({acceptLanguage:"ka;q=0"}), "en");
});
test("interceptor only matches the public marketing homepage", () => {
  assert.match(readFileSync("src/middleware.ts","utf8"), /matcher: \["\/"\]/);
});
