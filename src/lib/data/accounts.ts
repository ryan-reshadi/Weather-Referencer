import "server-only";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/**
 * The provider ids linked to the signed-in user. A failed lookup reads as "no
 * links", because the settings page can still offer a connection and must not
 * fail on a database hiccup.
 */
export async function getLinkedProviderIds(): Promise<string[]> {
  try {
    const accounts = await auth.api.listUserAccounts({
      headers: await headers(),
    });

    return accounts.map((account) => account.providerId);
  } catch {
    return [];
  }
}
