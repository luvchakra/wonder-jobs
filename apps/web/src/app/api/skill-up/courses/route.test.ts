import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("@/server/auth", () => ({ requireSession: async () => ({ userId: "u", tenantId: "t" }) }));
vi.mock("@/server/skillup/catalogue", () => ({ coursesListedFor: m.open }));
import { COURSES } from "@/server/skillup/courses";
import { lessonsOf } from "@/domain/skills/courses";
import { GET } from "./route";

const ask = async (q = "") => (await (await GET(new Request(`http://x/api/skill-up/courses${q}`))).json()).courses;
beforeEach(() => m.open.mockResolvedValue([COURSES[0], { ...COURSES[1], note: "Hidden, only admins see this" }]));

it("gives every course open to the caller, lessons included", async () => {
  expect((await ask()).map((c: { slug: string }) => c.slug)).toEqual([COURSES[0].slug, COURSES[1].slug]);
  expect(m.open).toHaveBeenCalledWith({ userId: "u", tenantId: "t" });
});

it("brief: no lessons, and none that only an admin sees", async () => {
  const [one, ...rest] = await ask("?brief=1");
  expect(rest).toEqual([]);
  expect(one).toMatchObject({ slug: COURSES[0].slug, lessons: lessonsOf(COURSES[0]).length });
  expect(one).not.toHaveProperty("modules");
});
