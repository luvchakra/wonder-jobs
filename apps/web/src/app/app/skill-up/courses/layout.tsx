import { KeepCourses } from "@/components/skillup/Courses";

/** One list of courses for the course pages, kept while a member goes from one course to another. */
export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return <KeepCourses>{children}</KeepCourses>;
}
