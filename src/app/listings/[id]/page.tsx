import { notFound } from "next/navigation";
import { ListingDetailClient } from "@/components/ListingDetailClient";
import { getListingById, SAMPLE_LISTINGS } from "@/lib/data";

export function generateStaticParams() {
  return SAMPLE_LISTINGS.map((item) => ({ id: item.id }));
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const listing = getListingById(id);
  if (!listing) notFound();

  return <ListingDetailClient listing={listing} />;
}
