import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MODULES } from "@/modules/registry";
import { FeatureList, KIND_POINTS } from "./Features";

const html = renderToStaticMarkup(createElement(FeatureList));

it.each(MODULES.filter((m) => m.status === "live").map((m) => m.id))("%s says what it does, where shared listings link to", (id) => {
  expect(KIND_POINTS[id]?.length).toBeGreaterThan(1);
  expect(html).toContain(`id="kind-${id}"`);
});
