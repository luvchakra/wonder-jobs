import { redirect } from "next/navigation";

/** The courses are Skill Up's own page since 2026-12-23. */
export default function CoursesPage() {
  redirect("/app/skill-up");
}
