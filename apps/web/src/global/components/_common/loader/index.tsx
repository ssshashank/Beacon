import { createUniqueId, Show } from "solid-js";
import { _CN } from "../../../utils/cn";

export interface BeaconLoaderProps {
  size?: number;
  label?: string;
  fullHeight?: boolean;
  class?: string;
}

const BEACON_B_PATH =
  "M 16 34 V 14 H 25.5 C 29.8 14 32 16 32 19 C 32 22 29.8 23.8 25.5 23.8 H 16 H 26.5 C 31.2 23.8 33.5 26 33.5 29 C 33.5 32.1 31.2 34 26.5 34 H 16 Z";

export function BeaconLoader(props: BeaconLoaderProps) {
  const gradId = `beacon-loader-${createUniqueId()}`;
  const size = () => props.size ?? 36;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={props.label ?? "Loading"}
      class={_CN(
        "flex flex-col items-center justify-center gap-2 select-none",
        props.fullHeight ? "h-full min-h-[140px] w-full" : "py-3",
        props.class
      )}>
      <svg
        width={size()}
        height={size()}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="16" y1="14" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FFFFFF" />
            <stop offset="65%" stop-color="#EDEDED" />
            <stop offset="100%" stop-color="#D4D4D4" />
          </linearGradient>
        </defs>

        {/* Faint incomplete B guide */}
        <path
          d={BEACON_B_PATH}
          stroke="rgba(255,255,255,0.1)"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        {/* Minimal animated stroke that completes the B */}
        <path
          d={BEACON_B_PATH}
          pathLength="100"
          stroke={`url(#${gradId})`}
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="beacon-b-stroke"
        />
      </svg>

      <Show when={props.label}>
        <span class="text-[11px] text-neutral-500 tracking-wide">
          {props.label}
        </span>
      </Show>
    </div>
  );
}

export default BeaconLoader;
