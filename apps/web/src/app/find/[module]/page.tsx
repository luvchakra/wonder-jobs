import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VisitorShell } from "@/components/find/VisitorShell";
import { modulePages } from "@/modules/pages";
import { MODULES, isLive, moduleById, type ModuleId } from "@/modules/registry";
import { brandMetadata } from "@/server/platform/brandMetadata";

export const dynamic = "force-static";
export const dynamicParams = false;

type Props = { params: Promise<{ module: string }> };
type Other = Exclude<ModuleId, "jobs">;

/** Every live module but Jobs, which is /find itself. */
export const generateStaticParams = () => MODULES.filter((m) => m.id !== "jobs" && isLive(m)).map((m) => ({ module: m.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module } = await params;
  const m = moduleById(module);
  return m ? brandMetadata({ title: `Find: ${m.label}`, description: `Search ${m.label} on WonderWorks, each listing with its source named. No account needed.`, alternates: { canonical: `/find/${m.id}` } }) : {};
}

/** A module's Find without an account (owner, 2026-12-29; open until 31 March 2027): the module's own page, in the public frame. */
export default async function PublicModuleFindPage({ params }: Props) {
  const { module } = await params;
  const id = moduleById(module)?.id;
  const Find = id && id !== "jobs" ? modulePages(id as Other).Find : undefined;
  if (!id || !Find) notFound();
  return (
    <VisitorShell module={id}>
      <Find />
    </VisitorShell>
  );
}
