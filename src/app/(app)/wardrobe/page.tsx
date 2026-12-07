import type { Metadata } from "next";
import { WardrobeManager } from "@/components/wardrobe/wardrobe-manager";
import { getWardrobe } from "@/lib/data/wardrobe";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Wardrobe",
};

export default async function WardrobePage() {
  const session = await requireSession();
  const items = await getWardrobe(session.user.id);

  return <WardrobeManager items={items} />;
}
