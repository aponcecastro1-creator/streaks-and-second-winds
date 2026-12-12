import { useId } from "react";
import type { Tier } from "@/lib/badges-engine";
import { cn } from "@/lib/utils";
import { BadgeFrame, badgeOutline } from "./BadgeFrame";

type Props = { symbol: string; tier: Tier | null; label: string; className?: string; locked?: boolean };

/** All artwork is native SVG; no downloaded assets, canvas or animation loop. */
export function BadgeMedallion({ symbol, tier, label, className, locked = false }: Props) {
  const id = useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${id}-${name})`;
  const visualTier = tier ?? "bronze";
  const isOnyxApex = !locked && visualTier === "onyx";

  if (locked || !tier) {
    return (
      <svg
        viewBox="0 0 160 180"
        role="img"
        aria-label={label}
        data-tier={visualTier}
        data-locked="true"
        className={cn("badge-medallion medal-locked", className)}
      >
        <path
          d={badgeOutline(symbol, visualTier)}
          fill="var(--medal-mystery)"
          stroke="var(--medal-mystery-edge)"
          strokeWidth="1.5"
        />
        <text
          x="80"
          y="96"
          textAnchor="middle"
          fill="var(--muted-foreground)"
          fontFamily="monospace"
          fontSize="20"
        >
          [ ? ]
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 160 180"
      role="img"
      aria-label={label}
      data-tier={visualTier}
      data-locked="false"
      className={cn("badge-medallion", `medal-${tier ?? "locked"}`, className)}
    >
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--medal-shine)" />
          <stop offset=".22" stopColor="var(--medal-metal)" />
          <stop offset=".45" stopColor="var(--medal-shade)" />
          <stop offset=".63" stopColor="var(--medal-shine)" />
          <stop offset="1" stopColor="var(--medal-shade)" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--medal-shine)" stopOpacity="0" />
          <stop offset=".5" stopColor="var(--medal-shine)" stopOpacity=".8" />
          <stop offset="1" stopColor="var(--medal-shine)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-core`} cx=".4" cy=".3" r=".8">
          <stop stopColor="var(--medal-core-light)" />
          <stop offset="1" stopColor="var(--medal-core)" />
        </radialGradient>
        {isOnyxApex && (
          <radialGradient id={`${id}-onyx-aura`} cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor="var(--medal-onyx-shine)" stopOpacity=".36" />
            <stop offset=".68" stopColor="var(--medal-code)" stopOpacity=".12" />
            <stop offset="1" stopColor="var(--medal-onyx-shine)" stopOpacity="0" />
          </radialGradient>
        )}
        <pattern id={`${id}-scan`} width="4" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 1H4" stroke="var(--medal-ink)" strokeOpacity=".1" strokeWidth=".6" />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <path d={badgeOutline(symbol, visualTier)} />
        </clipPath>
      </defs>

      {isOnyxApex && (
        <g pointerEvents="none">
          <circle className="medal-onyx-aura" cx="80" cy="89" r="80" fill={paint("onyx-aura")} />
          <circle
            className="medal-onyx-ring"
            cx="80"
            cy="89"
            r="75"
            fill="none"
            stroke="var(--medal-onyx-shine)"
            strokeWidth="1.2"
            strokeDasharray="10 8 2 8"
            opacity=".65"
          />
        </g>
      )}

      <BadgeFrame symbol={symbol} tier={visualTier} metal={paint("metal")} />

      <g clipPath={paint("clip")}>
        <g fill="none" stroke="var(--medal-energy)" strokeWidth=".7" opacity=".28">
          <path d="M42 37V62L50 70V126M118 37V63L110 71V130M33 95H46L55 104M127 91H116L107 100" />
          <circle cx="50" cy="70" r="2" />
          <circle cx="110" cy="71" r="2" />
        </g>
        <g className="medal-code" fill="var(--medal-energy)" fontFamily="monospace" fontSize="6" opacity=".22">
          <text x="39" y="55">01</text>
          <text x="113" y="76">10</text>
          <text x="40" y="112">110</text>
          <text x="96" y="130">01101</text>
          <text x="62" y="45">010011</text>
        </g>
        <circle cx="80" cy="87" r="37" fill="none" stroke="var(--medal-metal)" strokeOpacity=".2" strokeDasharray="1 4" />
        <g className="medal-symbol" stroke="var(--medal-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <BadgeSymbol symbol={symbol} metal={paint("metal")} />
        </g>
        <path d="M33 32H127V144H33Z" fill={paint("scan")} pointerEvents="none" />
        <g className="medal-shimmer" pointerEvents="none">
          <path d="M-55 0H-15L-65 180H-105Z" fill={paint("sheen")} opacity=".85" />
          <path d="M-40 0H-27L-77 180H-90Z" fill="#ffffff" opacity={isOnyxApex ? ".58" : ".48"} />
        </g>
      </g>

      {isOnyxApex && (
        <g className="medal-onyx-sparks" fill="#ffffff" pointerEvents="none">
          <path className="medal-onyx-spark" d="m25 28 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
          <path className="medal-onyx-spark delay-1" d="m137 32 1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8Z" />
          <path className="medal-onyx-spark delay-2" d="m133 142 2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2Z" />
          <path className="medal-onyx-spark delay-3" d="m27 140 1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5Z" />
        </g>
      )}
    </svg>
  );
}

function BadgeSymbol({ symbol, metal }: { symbol: string; metal: string }) {
  switch (symbol) {
    case "spoon":
      return (
        <>
          <g fill="none" stroke="var(--medal-energy)" opacity=".7">
            <ellipse cx="80" cy="86" rx="33" ry="12" transform="rotate(-18 80 86)" />
            <ellipse cx="80" cy="86" rx="28" ry="21" transform="rotate(-18 80 86)" strokeDasharray="3 6" />
          </g>
          <path
            d="M68 73C53 74 52 55 63 52 76 48 85 65 74 72L79 89Q81 94 91 90L105 83Q112 81 113 86L96 98Q80 108 73 94Z"
            fill={metal}
          />
          <path d="M62 57Q69 51 74 63M80 95Q88 99 101 88" fill="none" stroke="var(--medal-shine)" />
        </>
      );
    case "code":
      return (
        <>
          <path d="M48 57H106V111H48Z" fill="var(--medal-core)" />
          <path d="M48 68H106M54 62H58M63 62H67" fill="none" />
          <path d="m68 78-10 9 10 9m17-18 10 9-10 9m-5-19-7 22" fill="none" stroke="var(--medal-energy)" strokeWidth="3" />
          <path d="M94 53H106V63H94ZM107 72H117V82H107ZM99 100H110V110H99Z" fill={metal} strokeWidth="1" />
          <path d="M54 104H70M75 104H86M112 91H121" stroke="var(--medal-energy)" />
        </>
      );
    case "chosen":
      return (
        <>
          <path d="M45 86Q80 48 115 86Q80 121 45 86Z" fill={metal} />
          <circle cx="80" cy="86" r="19" fill="var(--medal-core)" />
          <circle cx="80" cy="86" r="12" fill="none" stroke="var(--medal-energy)" strokeWidth="3" />
          <path d="M80 59V69M80 103V114M53 86H63M97 86H108" stroke="var(--medal-energy)" />
          <path d="m80 78 5 8-5 8-5-8Z" fill="var(--medal-energy)" stroke="none" />
        </>
      );
    case "construct":
      return (
        <>
          <path d="M53 57H108V92H53Z" fill="var(--medal-core)" />
          <path d="M53 92 44 109H118L108 92Z" fill={metal} />
          <path d="M62 68H98M62 76H78M83 76H97M62 84H89M59 101H66M72 101H80M86 101H94M100 101H107" stroke="var(--medal-energy)" strokeWidth="2" />
          <path d="M43 64Q35 74 43 84M119 63Q129 74 119 85" fill="none" stroke="var(--medal-energy)" />
        </>
      );
    case "download":
      return (
        <>
          <path d="M60 64H100V106H60Z" fill={metal} />
          <path d="M67 71H93V99H67Z" fill="var(--medal-core)" />
          <path d="M67 55V63M80 53V63M93 55V63M67 107V115M80 107V118M93 107V115M50 72H60M48 85H60M50 98H60M100 72H111M100 85H113M100 98H111" />
          <path d="m83 73-10 15h8l-4 11 13-16h-9Z" fill="var(--medal-energy)" stroke="none" />
        </>
      );
    case "overclock":
      return (
        <>
          <path d="M57 54H103L84 86 103 118H57L76 86Z" fill={metal} />
          <path d="M65 62H95L80 84Z" fill="var(--medal-core)" />
          <path d="M65 112H95L80 92Z" fill="var(--medal-energy)" stroke="none" />
          <path d="M50 54H110M50 118H110M44 74Q37 86 44 98M116 74Q123 86 116 98" fill="none" stroke="var(--medal-energy)" />
        </>
      );
    case "operator":
      return (
        <>
          <rect x="52" y="58" width="56" height="44" rx="5" fill="var(--medal-core)" />
          <path d="M44 106H116L108 117H52Z" fill={metal} />
          <path d="M60 80H68L73 70 79 92 85 74 90 80H100" fill="none" stroke="var(--medal-energy)" strokeWidth="2.5" />
          <circle cx="80" cy="49" r="4" fill="var(--medal-energy)" />
          <path d="M66 49H74M86 49H94" stroke="var(--medal-energy)" />
        </>
      );
    case "uplink":
      return (
        <>
          <path d="M80 53V114M56 67H104" stroke={metal} strokeWidth="3" />
          <path d="M48 84 56 67 64 84Q56 93 48 84ZM96 84 104 67 112 84Q104 93 96 84Z" fill={metal} />
          <circle cx="80" cy="86" r="10" fill="var(--medal-core)" stroke="var(--medal-energy)" strokeWidth="2" />
          <path d="M65 116H95M77 86H83M80 81V86" stroke="var(--medal-energy)" />
        </>
      );
    case "redpill":
      return (
        <>
          <ellipse cx="80" cy="114" rx="26" ry="4" fill="var(--medal-shade)" stroke="none" opacity=".6" />
          <g transform="rotate(35 80 85)">
            <rect x="65" y="53" width="30" height="64" rx="15" fill="var(--medal-pill)" stroke="var(--medal-shine)" />
            <path d="M65 85H95V102Q95 117 80 117T65 102Z" fill={metal} />
            <path d="M72 75V68Q72 60 79 60" fill="none" stroke="var(--medal-shine)" strokeWidth="3" />
            <path d="M65 85H95" />
          </g>
          <path d="M45 83V94M115 60V73M54 112V118" stroke="var(--medal-energy)" />
        </>
      );
    case "glitch":
      return (
        <>
          <path
            d="M65 104Q52 97 58 85L61 60 74 71 88 71 103 59 105 87Q111 101 97 108H65"
            fill="var(--medal-glitch)"
            stroke="none"
            opacity=".6"
            transform="translate(5 -2)"
          />
          <path d="M58 109Q45 100 50 87L54 60 69 73H86L101 60 99 90Q103 106 86 110Z" fill="var(--medal-core)" />
          <path d="m59 87 10 3m16 0 9-3m-21 12 5 3 5-3M51 94H39M99 96H116" stroke="var(--medal-energy)" />
          <path d="M43 78H65M83 78H116M53 105H90" stroke="var(--medal-glitch)" strokeWidth="3" />
        </>
      );
    case "sync":
      return (
        <>
          <circle cx="80" cy="86" r="28" fill="none" strokeDasharray="32 7" strokeWidth="3" />
          <path d="m80 51 6 23 23-9-16 18 23 10-25 3-2 25-12-21-20 14 11-22-22-13 25 2Z" fill={metal} />
          <circle cx="80" cy="86" r="10" fill="var(--medal-energy)" stroke="var(--medal-core)" />
          <path d="M80 43V51M80 121V129M37 86H45M115 86H123" stroke="var(--medal-energy)" />
        </>
      );
    case "architect":
      return (
        <>
          <path d="M44 94Q44 52 80 51T116 94M50 94H110L125 118H35Z" fill="none" />
          <path
            d="M52 66H67V79H52ZM73 57H88V70H73ZM94 66H109V79H94ZM43 85H59V98H43ZM102 85H118V98H102Z"
            fill={metal}
            strokeWidth="1.3"
          />
          <path
            d="M57 71H63M78 62H83M98 72H104M47 90H54M106 90H113M50 109H110M63 100 52 118M97 100 108 118M80 100V118"
            stroke="var(--medal-energy)"
            strokeWidth="1"
          />
          <path d="m80 77 11 9-11 12-11-12Z" fill={metal} />
        </>
      );
    case "bullet":
      return (
        <>
          <g fill="none" stroke="var(--medal-energy)" opacity=".6">
            <ellipse cx="94" cy="75" rx="9" ry="20" transform="rotate(62 94 75)" />
            <ellipse cx="101" cy="102" rx="8" ry="19" transform="rotate(62 101 102)" />
            <path d="M37 92Q59 67 102 69M40 119Q62 91 112 97" strokeDasharray="4 5" />
          </g>
          <path d="m54 82 46-20q15-5 20 1l-8 12-50 18Z" fill={metal} />
          <path d="m63 111 44-19q15-5 20 1l-8 12-48 16Z" fill={metal} />
          <path d="m99 63 10 14m-3 16 9 14" stroke="var(--medal-shade)" />
          <path d="m49 87-10 5m19 24-10 5" stroke="var(--medal-shine)" />
        </>
      );
    case "deepdive":
      return (
        <>
          <circle cx="80" cy="86" r="30" fill="var(--medal-core)" />
          <circle cx="80" cy="86" r="22" fill="none" stroke={metal} strokeWidth="3" />
          <circle cx="80" cy="86" r="14" fill="none" stroke="var(--medal-energy)" strokeDasharray="6 4" />
          <path d="M80 68V86L93 95" fill="none" stroke="var(--medal-energy)" strokeWidth="2.5" />
          <circle cx="80" cy="86" r="4" fill={metal} />
        </>
      );
    case "zenith":
      return (
        <>
          <path d="M46 86Q80 55 114 86Q80 117 46 86Z" fill={metal} />
          <circle cx="80" cy="86" r="15" fill="var(--medal-core)" />
          <path d="M80 73V86L89 91" fill="none" stroke="var(--medal-energy)" strokeWidth="2.5" />
          <path d="M80 48V59M80 113V124M41 86H52M108 86H119" stroke="var(--medal-energy)" />
        </>
      );
    default:
      return <path d="m80 58 9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3Z" fill={metal} />;
  }
}