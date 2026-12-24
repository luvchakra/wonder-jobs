import { describe, expect, it } from "vitest";
import { CHECKED, contactHref, contactLabel, countryOfZone, helpFor, HELPLINES, lineFacts } from "./helplines";

const first = (code: string) => helpFor(code)!.lines[0].contacts[0];

describe("helplines", () => {
  // A second copy on purpose: a slip in the data fails here instead of reaching someone in distress.
  it("keeps the numbers read from each official page", () => {
    const numbers = Object.fromEntries(HELPLINES.map((h) => [h.code, [h.lines.flatMap((l) => l.contacts.map(contactHref)).join(" "), h.emergency]]));
    expect(numbers).toEqual({
      AU: ["tel:131114 sms:0477131114", "000"],
      CA: ["tel:988 sms:988", "911"],
      FR: ["tel:3114", "15 or 112"],
      IN: ["tel:14416", "112"],
      IE: ["tel:116123 sms:50808", "112 or 999"],
      NZ: ["tel:1737 sms:1737", "111"],
      SG: ["tel:1767 tel:1771", "995"],
      AE: ["tel:800725462", "999 (police) or 998 (ambulance)"],
      GB: ["tel:116123 sms:85258", "999"],
      US: ["tel:988 sms:988", "911"],
    });
  });

  it("names the page each number came from, and when it was checked", () => {
    expect(CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const h of HELPLINES) for (const s of [h.emergencySource, ...h.lines.map((l) => l.source)]) expect(s, h.code).toMatch(/^https:\/\//);
  });

  it("knows the country from the device's time zone, old names included", () => {
    expect(["Asia/Kolkata", "Asia/Calcutta", "America/Indiana/Knox", "America/Toronto", "Australia/Perth", "Europe/London"].map(countryOfZone)).toEqual(["IN", "IN", "US", "CA", "AU", "GB"]);
  });

  it("never guesses a country it has no numbers for", () => {
    for (const z of [undefined, "", "UTC", "Asia/Kathmandu", "America/Mexico_City", "America/Sao_Paulo", "Europe/Berlin"]) expect(countryOfZone(z)).toBeUndefined();
  });

  it("says how to reach a line, and calls it free only when its source does", () => {
    expect(contactLabel(first("IN"))).toBe("Call 14416");
    expect(contactLabel(helpFor("GB")!.lines[1].contacts[0])).toBe("Text SHOUT to 85258");
    expect(lineFacts(helpFor("IN")!.lines[0])).toBe("Free, open 24 hours a day, in 20 languages");
    expect(lineFacts(helpFor("AU")!.lines[0])).toBe("Open 24 hours a day");
  });
});
