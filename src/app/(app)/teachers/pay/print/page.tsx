import { notFound, redirect } from "next/navigation";
import { TeacherEarningsPrint } from "@/components/operations/TeacherEarningsOverview";
import { PrintButton } from "@/components/operations/PrintButton";
import { earningsSearchParams, loadTeacherEarnings } from "@/lib/teacher-earnings-query";
import { EarningsReadError } from "@/lib/teacher-earnings-access";
import { getOrgSettingsWithoutLogo } from "@/lib/org";

export default async function TeacherPayPrint({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let read;
  try { read = await loadTeacherEarnings(earningsSearchParams(await searchParams), "export"); }
  catch (error) { if (!(error instanceof EarningsReadError)) throw error; if (error.status === 401) redirect("/login"); notFound(); }
  const org = await getOrgSettingsWithoutLogo();
  return <div className="ops-page pt-8"><div className="bh-no-print mb-5"><PrintButton /><p className="ops-note mt-2">Choose Save as PDF. All matching teachers are included; year views print a readable month list for each teacher.</p></div><TeacherEarningsPrint read={read} organization={org.name} /></div>;
}
