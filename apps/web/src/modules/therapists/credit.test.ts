import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SharedListingView } from "@/wonderworks/listing/SharedListingView";
import { DIRECTORIES } from "./directories";
import type { TherapistListing } from "./domain";
import { shareOf } from "./share";

const overture = DIRECTORIES.find((d) => d.key === "overture")!;
const LINKS = ["https://cdla.dev/permissive-2-0/", "https://www.apache.org/licenses/LICENSE-2.0", "https://opensource.foursquare.com/places-notice-txt/"];

it("a card's short credit names both Overture and Foursquare and fits its one line", () => {
  for (const name of ["Overture", "Foursquare"]) {
    expect(overture.credit).toContain(name);
    expect(overture.cardCredit).toContain(name);
  }
  for (const d of DIRECTORIES) if (d.cardCredit) expect(`via ${d.cardCredit}`.length).toBeLessThanOrEqual(24);
});

it("a shared practice's page carries the full credit with both licences and Foursquare's notice", () => {
  expect(overture.licences!.map((x) => x.href)).toEqual(LINKS);
  const l = { id: "x", title: "Sample Centre", company: "Sample Centre", location: "Pune, India", description: "A practice.", origin: "outside", listedOn: "Overture Maps", sourceId: overture.sourceId, sourceName: "Overture Maps", attribution: overture.credit, terms: {} } as unknown as TherapistListing;
  const html = renderToStaticMarkup(createElement(SharedListingView, { l: shareOf(l) }));
  expect(html).toContain(overture.credit);
  for (const href of LINKS) expect(html).toContain(`href="${href}"`);
});
