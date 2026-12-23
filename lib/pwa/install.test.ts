import { expect, test } from "bun:test";

import { installPlatform } from "./install";

const iphoneSafari =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const iphoneChrome =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const ipadOS =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const androidChrome =
  "Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const androidTablet =
  "Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const facebookInApp =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.38.107]";
const androidWebView =
  "Mozilla/5.0 (Linux; Android 14; SM-A146P; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36";
const desktopChrome =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("iPhones and iPads get the Share → Add to Home Screen hint, in any browser", () => {
  expect(installPlatform(iphoneSafari)).toBe("ios");
  expect(installPlatform(iphoneChrome)).toBe("ios");
  expect(installPlatform(ipadOS, 5)).toBe("ios");
});

test("Android phones get the install button", () => {
  expect(installPlatform(androidChrome)).toBe("android");
});

test("desktops, Android tablets and in-app browsers get no hint", () => {
  expect(installPlatform(desktopChrome)).toBeNull();
  expect(installPlatform(ipadOS, 0)).toBeNull();
  expect(installPlatform(androidTablet)).toBeNull();
  expect(installPlatform(facebookInApp)).toBeNull();
  expect(installPlatform(androidWebView)).toBeNull();
});
