import { notFound } from "next/navigation";
import { SellerProfileClient } from "@/components/SellerProfileClient";
import { getSellerById, SELLERS } from "@/lib/data";

export function generateStaticParams() {
  return SELLERS.map((seller) => ({ id: seller.id }));
}

export default async function SellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const seller = getSellerById(id);
  if (!seller) notFound();

  return <SellerProfileClient seller={seller} />;
}
