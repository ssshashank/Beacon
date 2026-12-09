import { omit } from "solid-js";
import type { IconProps } from "../../types";

/** Minimal Beacon panda mascot SVG for empty sidebar and resource states. */
export const EmptyMascotIcon = (props: IconProps) => {
  const rest = omit(props, "size", "color", "strokeWidth");
  const size = () => props.size ?? 76;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size()}
      height={size()}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      {...rest}>
      {/* Soft ambient halo */}
      <circle cx="40" cy="42" r="32" fill="rgba(255,255,255,0.03)" />

      {/* Panda body & shoulders */}
      <ellipse
        cx="40"
        cy="56.5"
        rx="17"
        ry="13"
        fill="#18181b"
        stroke="#2e3038"
        stroke-width="1.4"
      />
      <ellipse cx="40" cy="57.5" rx="10.5" ry="9" fill="#d4d4d8" />

      {/* Small Beacon orange collar tag */}
      <rect x="34" y="45.5" width="12" height="3.2" rx="1.6" fill="#FF5200" />

      {/* Panda paws */}
      <ellipse
        cx="27.5"
        cy="63"
        rx="5"
        ry="3.6"
        transform="rotate(-14 27.5 63)"
        fill="#18181b"
        stroke="#3f3f46"
        stroke-width="1.2"
      />
      <ellipse
        cx="52.5"
        cy="63"
        rx="5"
        ry="3.6"
        transform="rotate(14 52.5 63)"
        fill="#18181b"
        stroke="#3f3f46"
        stroke-width="1.2"
      />
      <circle cx="27.5" cy="63" r="1.4" fill="#52525b" />
      <circle cx="52.5" cy="63" r="1.4" fill="#52525b" />

      {/* Panda ears */}
      <circle
        cx="23.5"
        cy="20.5"
        r="6.8"
        fill="#18181b"
        stroke="#3f3f46"
        stroke-width="1.4"
      />
      <circle
        cx="56.5"
        cy="20.5"
        r="6.8"
        fill="#18181b"
        stroke="#3f3f46"
        stroke-width="1.4"
      />
      <circle cx="23.5" cy="20.5" r="3" fill="#27272a" />
      <circle cx="56.5" cy="20.5" r="3" fill="#27272a" />

      {/* Panda head */}
      <rect
        x="18.5"
        y="19.5"
        width="43"
        height="31"
        rx="15.5"
        fill="#e4e4e7"
        stroke="#52525b"
        stroke-width="1.4"
      />

      {/* Panda eye patches */}
      <ellipse
        cx="31"
        cy="34"
        rx="5.6"
        ry="6.6"
        transform="rotate(-16 31 34)"
        fill="#18181b"
      />
      <ellipse
        cx="49"
        cy="34"
        rx="5.6"
        ry="6.6"
        transform="rotate(16 49 34)"
        fill="#18181b"
      />

      {/* Calm expressive eyes */}
      <circle cx="31.5" cy="33.5" r="2.1" fill="#ffffff" />
      <circle cx="48.5" cy="33.5" r="2.1" fill="#ffffff" />
      <circle cx="32.2" cy="32.8" r="0.8" fill="#38bdf8" />
      <circle cx="49.2" cy="32.8" r="0.8" fill="#38bdf8" />

      {/* Subtle blush */}
      <ellipse cx="25.5" cy="40.5" rx="2.5" ry="1.4" fill="rgba(255, 82, 0, 0.25)" />
      <ellipse cx="54.5" cy="40.5" rx="2.5" ry="1.4" fill="rgba(255, 82, 0, 0.25)" />

      {/* Nose & gentle mouth */}
      <ellipse cx="40" cy="39.2" rx="2.6" ry="1.7" fill="#18181b" />
      <path
        d="M36.8 42.3C38.1 43.7 39.4 43.2 40 41.8C40.6 43.2 41.9 43.7 43.2 42.3"
        stroke="#27272a"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
};
