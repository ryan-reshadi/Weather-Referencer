"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  parseTemperatureUnit,
  TEMPERATURE_UNIT_COOKIE,
} from "@/lib/preferences";
import { requireSession } from "@/lib/session";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function setTemperatureUnit(formData: FormData) {
  await requireSession();

  const unit = parseTemperatureUnit(formData.get("unit"));

  (await cookies()).set(TEMPERATURE_UNIT_COOKIE, unit, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });

  revalidatePath("/settings");
  revalidatePath("/forecast");
}
