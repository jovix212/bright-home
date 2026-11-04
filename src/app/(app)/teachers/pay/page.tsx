import { TeacherEarningsScreen } from "@/components/operations/TeacherEarningsOverview";
import { earningsSearchParams } from "@/lib/teacher-earnings-query";

export default async function TeacherPayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <TeacherEarningsScreen params={earningsSearchParams(await searchParams)} />;
}
