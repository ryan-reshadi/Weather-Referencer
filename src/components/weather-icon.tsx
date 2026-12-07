import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
} from "lucide-react";
import type { WeatherIconKey } from "@/lib/weather/types";

const ICONS = {
  sun: Sun,
  "partly-cloudy": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  thunder: CloudLightning,
  sleet: CloudHail,
} satisfies Record<WeatherIconKey, typeof Sun>;

export function WeatherIcon({
  icon,
  className,
  label,
}: {
  icon: WeatherIconKey;
  className?: string;
  label?: string;
}) {
  const Icon = ICONS[icon];

  return (
    <Icon
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={className}
      strokeWidth={1.55}
    />
  );
}
