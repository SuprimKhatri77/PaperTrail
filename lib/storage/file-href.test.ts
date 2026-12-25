import { expect, test } from "bun:test";

import { fileHref, storedFileUrl, uploadThingAppId } from "./file-href";

test("a stored UploadThing URL becomes this site's /files link, and back", () => {
  const url = "https://7jlabc123.ufs.sh/f/Nbvte9AHVyf3X9J2TKjQd2TnlYfE8u";
  expect(fileHref(url)).toBe("/files/7jlabc123/Nbvte9AHVyf3X9J2TKjQd2TnlYfE8u");
  expect(storedFileUrl("7jlabc123", "Nbvte9AHVyf3X9J2TKjQd2TnlYfE8u")).toBe(url);
});

test("a file on R2 becomes this site's /stored link", () => {
  expect(fileHref("https://files.hernehoraa.com/pu/bca/numerical-method/papers/2024-fall-da1e32.pdf")).toBe(
    "/stored/pu/bca/numerical-method/papers/2024-fall-da1e32.pdf",
  );
  expect(fileHref("https://files-dev.hernehoraa.com/incoming/0b6c2f3e.pdf")).toBe("/stored/incoming/0b6c2f3e.pdf");
});

test("any other URL is left alone", () => {
  for (const url of [
    "https://example.com/f/abc",
    "http://app.ufs.sh/f/abc",
    "https://app.ufs.sh/f/abc?download=1",
    "https://app.ufs.sh/f/abc/../x",
    "https://evil.com#.ufs.sh/f/abc",
    "/files/app/key",
    "https://files.hernehoraa.com/a/../b.pdf",
    "https://files.hernehoraa.com/a.pdf?x=1",
    "https://files.hernehoraa.com.evil.com/a.pdf",
    "https://www.hernehoraa.com/a.pdf",
    "https://files.hernehoraa.com/",
  ]) {
    expect(fileHref(url)).toBe(url);
  }
});

test("reads the app id from an UploadThing token, and nothing from anything else", () => {
  const token = btoa(JSON.stringify({ apiKey: "sk_live_x", appId: "7jlabc123", regions: ["sea1"] }));
  expect(uploadThingAppId(token)).toBe("7jlabc123");
  expect(uploadThingAppId(undefined)).toBeNull();
  expect(uploadThingAppId("e2e-uploads-are-faked")).toBeNull();
  expect(uploadThingAppId(btoa(JSON.stringify({ appId: "evil.com/x" })))).toBeNull();
});
