import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/session";
import { searchAddresses } from "@/lib/weather/address-search";
import { WeatherError } from "@/lib/weather/errors";
import { mergeLocations } from "@/lib/weather/location-merge";
import { searchLocations } from "@/lib/weather/open-meteo";

const querySchema = z.string().trim().min(2).max(80);

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  const parsed = querySchema.safeParse(query);

  if (!parsed.success) {
    return NextResponse.json({ results: [] });
  }

  try {
    const [places, addresses] = await Promise.allSettled([
      searchLocations(parsed.data),
      searchAddresses(parsed.data),
    ]);

    const results = mergeLocations(
      places.status === "fulfilled" ? places.value : [],
      addresses.status === "fulfilled" ? addresses.value : [],
    );

    if (!results.length) {
      const failure =
        places.status === "rejected"
          ? places.reason
          : addresses.status === "rejected"
            ? addresses.reason
            : null;

      if (failure) throw failure;
    }

    return NextResponse.json(
      { results },
      {
        headers: {
          "Cache-Control": "private, max-age=3600",
        },
      },
    );
  } catch (error) {
    if (error instanceof WeatherError) {
      return NextResponse.json(
        { error: "Location search is temporarily unavailable." },
        { status: 502 },
      );
    }

    console.error("Location search failed", error);
    return NextResponse.json(
      { error: "Location search is temporarily unavailable." },
      { status: 500 },
    );
  }
}
