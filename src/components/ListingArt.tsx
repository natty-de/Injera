import type { ArtKind } from "@/lib/types";

interface ListingArtProps {
  kind: ArtKind;
  className?: string;
}

/**
 * Simple flat cartoon illustrations drawn strictly with the Injera brand palette
 * (var(--background), var(--foreground), var(--accent), var(--surface)).
 */
export function ListingArt({ kind, className = "h-full w-full" }: ListingArtProps) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-accent-soft ${className}`}
      aria-hidden="true"
    >
      {/* Subtle decorative radial backdrop */}
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-accent/20" />
      <div className="pointer-events-none absolute -bottom-10 -left-8 h-24 w-24 rounded-full bg-foreground/6" />

      <svg
        viewBox="0 0 140 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative h-[78%] w-[78%] max-h-40 max-w-48"
      >
        {kind === "injera" && (
          <>
            {/* Stacked injera platter */}
            <ellipse cx="70" cy="70" rx="46" ry="20" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <ellipse cx="70" cy="60" rx="44" ry="19" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            <ellipse cx="70" cy="51" rx="40" ry="17" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            {/* Rolled injera pair */}
            <rect x="34" y="28" width="42" height="16" rx="8" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            <circle cx="72" cy="36" r="8" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <path d="M72 36a3.2 3.2 0 1 1 2.2-5.4" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="64" y="34" width="42" height="16" rx="8" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            <circle cx="102" cy="42" r="8" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <path d="M102 42a3.2 3.2 0 1 1 2.2-5.4" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
            {/* Signature spongy eyes */}
            <circle cx="48" cy="58" r="2.2" fill="var(--injera-eye)" />
            <circle cx="62" cy="63" r="2.5" fill="var(--injera-eye)" />
            <circle cx="79" cy="61" r="2" fill="var(--injera-eye)" />
            <circle cx="92" cy="57" r="2.3" fill="var(--injera-eye)" />
            <circle cx="52" cy="36" r="1.7" fill="var(--injera-eye)" />
            <circle cx="84" cy="42" r="1.8" fill="var(--injera-eye)" />
            <circle cx="44" cy="35" r="1.4" fill="var(--injera-eye)" />
            <circle cx="74" cy="42" r="1.5" fill="var(--injera-eye)" />
          </>
        )}

        {kind === "berbere" && (
          <>
            {/* Two sealed spice jars */}
            <rect x="33" y="38" width="32" height="50" rx="8" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="37" y="29" width="24" height="9" rx="3" fill="var(--foreground)" />
            <rect x="39" y="54" width="20" height="18" rx="3" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2" />
            <path d="M44 61h10M44 66h6" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" />

            <rect x="75" y="45" width="32" height="43" rx="8" fill="var(--foreground)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="79" y="36" width="24" height="9" rx="3" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" />
            <rect x="81" y="58" width="20" height="16" rx="3" fill="var(--background)" />
            <path d="M86 64h10M86 69h7" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" />
            {/* Little spice dots */}
            <circle cx="52" cy="20" r="2.2" fill="var(--foreground)" />
            <circle cx="64" cy="17" r="2.6" fill="var(--accent)" />
            <circle cx="73" cy="25" r="2" fill="var(--foreground)" />
            <circle cx="69" cy="87" r="2.2" fill="var(--foreground)" />
          </>
        )}

        {kind === "shiro" && (
          <>
            {/* Traditional ceramic bowl + butter jar */}
            <path d="M26 56h54c0 20-12 31-27 31S26 76 26 56Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            <ellipse cx="53" cy="56" rx="27" ry="8" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <ellipse cx="53" cy="56" rx="20" ry="5" fill="var(--accent)" />
            <path d="M42 42c-2-5 3-8 1-13M54 40c-2-5 3-9 1-14M66 42c-2-5 3-8 1-13" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
            {/* Small jar of niter kibbeh */}
            <rect x="86" y="48" width="28" height="39" rx="7" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="90" y="61" width="20" height="22" rx="3" fill="var(--accent)" />
            <rect x="88" y="40" width="24" height="8" rx="3" fill="var(--foreground)" />
          </>
        )}

        {kind === "coffee" && (
          <>
            {/* Kraft pouch of Yirgacheffe beans */}
            <path d="M40 24h46l6 62H34l6-62Z" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M40 24h46l-4 10H44l-4-10Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" strokeLinejoin="round" />
            <circle cx="63" cy="59" r="14" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" />
            <path d="M58 51c5 5 5 11 0 16" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M68 51c-5 5-5 11 0 16" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
            {/* Loose beans */}
            <ellipse cx="98" cy="76" rx="8" ry="6" transform="rotate(-25 98 76)" fill="var(--foreground)" />
            <ellipse cx="109" cy="64" rx="7" ry="5" transform="rotate(20 109 64)" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2" />
            <ellipse cx="26" cy="78" rx="7" ry="5" transform="rotate(22 26 78)" fill="var(--foreground)" />
          </>
        )}

        {kind === "kemis" && (
          <>
            {/* Stylized Habesha kemis with golden tibeb hem */}
            <path d="M54 18L44 26l-10 10 10 10 4-6v46h44V40l4 6 10-10-10-10-10-8c-4 6-12 10-16 10s-12-4-16-10Z" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            {/* Center vertical tibeb */}
            <rect x="65" y="28" width="10" height="58" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2" />
            <path d="M65 38l5 5 5-5M65 52l5 5 5-5M65 66l5 5 5-5" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {/* Bottom hem border */}
            <rect x="48" y="76" width="44" height="10" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.2" />
          </>
        )}

        {kind === "jebena" && (
          <>
            {/* Traditional clay jebena + woven madoja base + sini cup */}
            <ellipse cx="64" cy="86" rx="22" ry="6.5" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.6" />
            <circle cx="64" cy="66" r="21" fill="var(--foreground)" stroke="var(--foreground)" strokeWidth="2.8" />
            {/* Neck & rim */}
            <path d="M58 46L60 22h8l2 24" fill="var(--foreground)" stroke="var(--foreground)" strokeWidth="2.6" strokeLinejoin="round" />
            <ellipse cx="64" cy="22" rx="7" ry="3.5" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.2" />
            {/* Handle & spout */}
            <path d="M81 56c12-4 13 18-1 20" stroke="var(--foreground)" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M46 57L34 45" stroke="var(--foreground)" strokeWidth="4.5" strokeLinecap="round" />
            {/* Highlight & collar accent */}
            <rect x="57" y="42" width="14" height="4.5" rx="2" fill="var(--accent)" />
            <path d="M54 62a11 11 0 0 0 2 10" stroke="var(--background)" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
            {/* Tiny sini cup */}
            <path d="M98 73h18l-2.5 14h-13L98 73Z" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M99.5 79h15" stroke="var(--accent)" strokeWidth="3" />
          </>
        )}

        {kind === "mesob" && (
          <>
            {/* Woven mesob serving basket with conical lid */}
            <path d="M40 86h60l-6-20H46l-6 20Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M30 58h80l-8 14H38l-8-14Z" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            {/* Geometric woven trim */}
            <path d="M36 65h68" stroke="var(--accent)" strokeWidth="4" />
            <path d="M44 65l5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5" stroke="var(--foreground)" strokeWidth="2" strokeLinejoin="round" />
            {/* Conical lid */}
            <path d="M30 58L70 20l40 38H30Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M44 45h52" stroke="var(--background)" strokeWidth="4" />
            <path d="M56 34h28" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="70" cy="18" r="4.5" fill="var(--foreground)" />
          </>
        )}

        {kind === "netela" && (
          <>
            {/* Folded layered netela scarf with colorful border */}
            <rect x="26" y="34" width="88" height="32" rx="10" transform="rotate(-6 70 50)" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="30" y="48" width="84" height="30" rx="10" transform="rotate(4 72 63)" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            {/* Woven tibeb stripe */}
            <rect x="88" y="45" width="12" height="30" transform="rotate(4 94 60)" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.2" />
            <path d="M90 54l8 4-8 4 8 4" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {/* Soft fringe */}
            <path d="M114 55l8 1M113 62l9 1M112 69l8 1M111 75l7 1" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}

        {kind === "kolo" && (
          <>
            {/* Paper cone/pouch filled with roasted barley kolo */}
            <path d="M46 38h48l-6 50H52l-6-50Z" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="M47 46h46" stroke="var(--accent)" strokeWidth="5" />
            <circle cx="58" cy="34" r="7" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" />
            <circle cx="71" cy="29" r="8" fill="var(--foreground)" />
            <circle cx="83" cy="35" r="7" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" />
            <circle cx="66" cy="37" r="6" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.2" />
            <circle cx="76" cy="38" r="5.5" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.2" />
            {/* Label */}
            <rect x="56" y="59" width="28" height="16" rx="4" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2" />
            <path d="M62 67h16" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}

        {kind === "bundle" && (
          <>
            {/* Gift / care package box tied with golden ribbon */}
            <rect x="32" y="42" width="76" height="46" rx="8" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="28" y="32" width="84" height="14" rx="5" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.8" />
            <rect x="63" y="32" width="14" height="56" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.4" />
            {/* Bow */}
            <path d="M70 32C60 14 44 18 52 28c4 4 12 4 18 4Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M70 32c10-18 26-14 18-4-4 4-12 4-18 4Z" fill="var(--accent)" stroke="var(--foreground)" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="70" cy="31" r="4" fill="var(--foreground)" />
            {/* Tiny sparkle */}
            <path d="M108 20v8M104 24h8" stroke="var(--foreground)" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
}
