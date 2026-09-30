import DocPage from "@/components/DocPage";

export const dynamic = "force-dynamic";

export default async function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} area="help" />;
}
