import type { Metadata } from "next";
import DocPage from "@/components/DocPage";
import { getContentList } from "@/lib/content";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: (await getContentList()).find((d) => d.slug === slug)?.title };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} area="products" />;
}
