import { describe, expect, test } from "bun:test";

import { reportHtml } from "./html";
import { coverLogoId, logoSourceOf, universityLogos } from "./logos";
import { imageIdsOf } from "./model";
import { carryDetails, defaultDetails, newDoc } from "./outlines";

describe("cover logo", () => {
  test("a report starts on Pokhara University's emblem; a proposal on the college's own logo", () => {
    expect(defaultDetails("report").logoSource).toBe("pu");
    expect(defaultDetails("proposal").logoSource).toBe("own");
    const report = newDoc("report");
    expect(coverLogoId(report.details)).toBe("university-pu");
    const images = new Map([["university-pu", universityLogos.pu]]);
    expect(reportHtml(report, images)).toContain(`src="${universityLogos.pu.url}"`);
  });

  test("drafts from before the choice: their own image if they have one, else none", () => {
    expect(logoSourceOf({ logoId: "logo-1" })).toBe("own");
    expect(logoSourceOf({ logoId: null })).toBe("none");
    expect(coverLogoId({ logoId: "logo-1" })).toBe("logo-1");
    expect(coverLogoId({ logoId: null })).toBeNull();
  });

  test("a picked university keeps the college's image aside, and 'none' prints nothing", () => {
    expect(coverLogoId({ logoSource: "tu", logoId: "logo-1" })).toBe("university-tu");
    expect(coverLogoId({ logoSource: "own", logoId: "logo-1" })).toBe("logo-1");
    expect(coverLogoId({ logoSource: "none", logoId: "logo-1" })).toBeNull();
  });

  test("a report from a proposal starts on Pokhara's emblem unless one was picked; the built-in ones never go in a draft file", () => {
    const proposal = { ...defaultDetails("proposal"), logoId: "logo-1" };
    expect(carryDetails(proposal, "report").logoSource).toBe("pu");
    expect(carryDetails({ ...proposal, logoSource: "ku" }, "report").logoSource).toBe("ku");
    expect(carryDetails({ ...defaultDetails("report"), logoSource: "tu" }, "proposal").logoSource).toBe("own");
    const report = newDoc("report", "guidelines", carryDetails(proposal, "report"));
    expect(imageIdsOf(report)).toEqual(["logo-1"]);
  });
});
