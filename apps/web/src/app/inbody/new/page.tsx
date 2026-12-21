import { InBodyEditor } from "@/components/inbody/InBodyEditor";

export default async function NewInBodyPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return <InBodyEditor date={typeof date === "string" ? date : undefined} />;
}
