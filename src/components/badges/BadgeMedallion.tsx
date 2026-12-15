import { useId } from "react";
import type { Tier } from "@/lib/badges-engine";
import { cn } from "@/lib/utils";
import { BadgeFrame, badgeOutline } from "./BadgeFrame";

type Props = {
  symbol: string;
  tier: Tier | null;
  label: string;
  className?: string;
  locked?: boolean;
};

const ZENITH_HEAD_CX = 80;
const ZENITH_HEAD_CY = 57;
const ZENITH_HEAD_R = 8.5;
const ZENITH_BODY_PATH =
  "M80 68C89 68 94 74 96 84L106 94C113 99 113 109 102 110Q80 113 58 110C47 109 47 99 54 94L64 84C66 74 71 68 80 68Z";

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
            <stop offset="0" stopColor="var(--medal-onyx-shine)" stopOpacity=".5" />
            <stop offset=".62" stopColor="var(--medal-code)" stopOpacity=".18" />
            <stop offset="1" stopColor="var(--medal-onyx-shine)" stopOpacity="0" />
          </radialGradient>
        )}
        <pattern id={`${id}-scan`} width="4" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 1H4" stroke="var(--medal-ink)" strokeOpacity=".1" strokeWidth=".6" />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <path d={badgeOutline(symbol, visualTier)} />
        </clipPath>
        {symbol === "zenith" && (
          <clipPath id={`${id}-zenith-clip`}>
            <circle cx={ZENITH_HEAD_CX} cy={ZENITH_HEAD_CY} r={ZENITH_HEAD_R} />
            <path d={ZENITH_BODY_PATH} />
          </clipPath>
        )}
      </defs>

      {isOnyxApex && (
        <g pointerEvents="none">
          <circle cx="80" cy="89" r="80" fill={paint("onyx-aura")} />
          <circle
            className="medal-onyx-ring"
            cx="80"
            cy="89"
            r="75"
            fill="none"
            stroke="var(--medal-onyx-shine)"
            strokeWidth="1.2"
            strokeDasharray="10 8 2 8"
            opacity=".7"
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
        <g
          className="medal-code"
          fill="var(--medal-energy)"
          fontFamily="monospace"
          fontSize="6"
          opacity=".22"
        >
          <text x="39" y="55">
            01
          </text>
          <text x="113" y="76">
            10
          </text>
          <text x="40" y="112">
            110
          </text>
          <text x="96" y="130">
            01101
          </text>
          <text x="62" y="45">
            010011
          </text>
        </g>
        <circle
          cx="80"
          cy="87"
          r="37"
          fill="none"
          stroke="var(--medal-metal)"
          strokeOpacity=".2"
          strokeDasharray="1 4"
        />
        <g
          className="medal-symbol"
          stroke="var(--medal-ink)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <BadgeSymbol symbol={symbol} metal={paint("metal")} zenithClip={paint("zenith-clip")} />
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
          <path
            className="medal-onyx-spark delay-1"
            d="m137 32 1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8Z"
          />
          <path
            className="medal-onyx-spark delay-2"
            d="m133 142 2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2Z"
          />
          <path
            className="medal-onyx-spark delay-3"
            d="m27 140 1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5Z"
          />
        </g>
      )}
    </svg>
  );
}

function BadgeSymbol({
  symbol,
  metal,
  zenithClip,
}: {
  symbol: string;
  metal: string;
  zenithClip: string;
}) {
  switch (symbol) {
    case "spoon":
      return (
        <>
          <g fill="none" stroke="var(--medal-energy)" opacity=".7">
            <ellipse cx="80" cy="86" rx="33" ry="12" transform="rotate(-18 80 86)" />
            <ellipse
              cx="80"
              cy="86"
              rx="28"
              ry="21"
              transform="rotate(-18 80 86)"
              strokeDasharray="3 6"
            />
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
          <rect
            x="48"
            y="58"
            width="64"
            height="56"
            rx="6"
            fill="var(--medal-core)"
            stroke="var(--medal-shine)"
          />
          <path d="M48 70H112" fill="none" stroke="var(--medal-shine)" />
          <circle cx="56" cy="64" r="1.8" fill="var(--medal-energy)" stroke="none" />
          <circle cx="104" cy="64" r="1.8" fill="var(--medal-energy)" stroke="none" />
          <path d="M68 64H92" stroke="var(--medal-energy)" />
          <path
            d="M64 81 56 89 64 97M96 81 104 89 96 97"
            fill="none"
            stroke="var(--medal-energy)"
            strokeWidth="2.8"
          />
          <path
            d="M80 78V100M75 84 80 78 85 84M75 94 80 100 85 94"
            fill="none"
            stroke="var(--medal-shine)"
            strokeWidth="2.4"
          />
          <path
            d="M58 106H72M88 106H102M42 78H48M112 78H118M42 94H48M112 94H118"
            stroke="var(--medal-energy)"
          />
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
          <path
            d="M62 68H98M62 76H78M83 76H97M62 84H89M59 101H66M72 101H80M86 101H94M100 101H107"
            stroke="var(--medal-energy)"
            strokeWidth="2"
          />
          <path
            d="M43 64Q35 74 43 84M119 63Q129 74 119 85"
            fill="none"
            stroke="var(--medal-energy)"
          />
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
          <path
            d="M50 54H110M50 118H110M44 74Q37 86 44 98M116 74Q123 86 116 98"
            fill="none"
            stroke="var(--medal-energy)"
          />
        </>
      );
    case "operator":
      return (
        <>
          <rect x="52" y="58" width="56" height="44" rx="5" fill="var(--medal-core)" />
          <path d="M44 106H116L108 117H52Z" fill={metal} />
          <path
            d="M60 80H68L73 70 79 92 85 74 90 80H100"
            fill="none"
            stroke="var(--medal-energy)"
            strokeWidth="2.5"
          />
          <circle cx="80" cy="49" r="4" fill="var(--medal-energy)" />
          <path d="M66 49H74M86 49H94" stroke="var(--medal-energy)" />
        </>
      );
    case "uplink":
      return (
        <>
          <path d="M80 53V114M56 67H104" stroke="var(--medal-metal)" strokeWidth="3" />
          <path
            d="M48 84 56 67 64 84Q56 93 48 84ZM96 84 104 67 112 84Q104 93 96 84Z"
            fill="var(--medal-metal)"
            stroke="var(--medal-shine)"
          />
          <circle
            cx="80"
            cy="86"
            r="10"
            fill="var(--medal-core)"
            stroke="var(--medal-energy)"
            strokeWidth="2"
          />
          <path d="M65 116H95M77 86H83M80 81V86" stroke="var(--medal-energy)" />
        </>
      );
    case "redpill":
      return (
        <>
          <ellipse
            cx="80"
            cy="114"
            rx="26"
            ry="4"
            fill="var(--medal-shade)"
            stroke="none"
            opacity=".6"
          />
          <g transform="rotate(35 80 85)">
            <rect
              x="65"
              y="53"
              width="30"
              height="64"
              rx="15"
              fill="var(--medal-pill)"
              stroke="var(--medal-shine)"
            />
            <path d="M65 85H95V102Q95 117 80 117T65 102Z" fill={metal} />
            <path
              d="M72 75V68Q72 60 79 60"
              fill="none"
              stroke="var(--medal-shine)"
              strokeWidth="3"
            />
            <path d="M65 85H95" />
          </g>
          <path d="M45 83V94M115 60V73M54 112V118" stroke="var(--medal-energy)" />
        </>
      );
    case "glitch":
      return (
        <>
          <path
            d="M56 76 54 54 69 65H89L104 54 102 76Q107 92 100 108H55Q49 92 56 76ZM98 104Q117 103 115 86Q114 78 108 81"
            fill="var(--medal-glitch)"
            stroke="none"
            opacity=".52"
            transform="translate(5 -3)"
          />
          <path
            d="M56 76 54 54 69 65H89L104 54 102 76Q107 92 100 108H55Q49 92 56 76Z"
            fill="var(--medal-pill)"
            stroke="none"
            opacity=".38"
            transform="translate(-4 2)"
          />
          <path
            d="M56 76 54 54 69 65H89L104 54 102 76Q107 92 100 108H55Q49 92 56 76Z"
            fill="var(--medal-core)"
          />
          <path
            d="M98 104Q117 103 115 86Q114 78 108 81"
            fill="none"
            stroke={metal}
            strokeWidth="3"
          />
          <path d="m63 75 8 3-4 4Zm32 0-8 3 4 4Z" fill="var(--medal-energy)" stroke="none" />
          <path d="m77 83 2 3 2-3Z" fill={metal} stroke="none" />
          <path
            d="M43 81H59M41 87H57M101 82H116M104 88H113"
            stroke="var(--medal-energy)"
            strokeWidth="1.5"
          />
          <path
            d="M39 71H63M86 69H118M47 97H92M98 94H121"
            stroke="var(--medal-glitch)"
            strokeWidth="2.6"
          />
        </>
      );
    case "sync":
      return (
        <>
          <g fill="none" stroke="var(--medal-energy)" strokeWidth="2.4">
            <path d="M58 64A31 31 0 0 1 102 64M102 108A31 31 0 0 1 58 108M52 72A31 31 0 0 0 52 100M108 72A31 31 0 0 1 108 100" />
            <path d="M80 48V67M74 61 80 68 86 61M80 124V105M74 111 80 104 86 111M42 86H61M55 80 62 86 55 92M118 86H99M105 80 98 86 105 92" />
          </g>
          <path d="m80 69 8 9 9 8-9 8-8 9-8-9-9-8 9-8Z" fill={metal} />
          <circle cx="80" cy="86" r="5" fill="var(--medal-energy)" stroke="var(--medal-core)" />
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
          <path d="M29 65H40M50 86H71M29 107H40" stroke="var(--medal-energy)" strokeWidth="1.8" />
          <path d="M44 59H68Q84 65 68 71H44Z" fill={metal} />
          <path d="M52 59V71" stroke="var(--medal-shade)" strokeWidth="1.4" />
          <path d="M76 80H102Q118 86 102 92H76Z" fill={metal} />
          <path d="M84 80V92" stroke="var(--medal-shade)" strokeWidth="1.4" />
          <path d="M44 101H68Q84 107 68 113H44Z" fill={metal} />
          <path d="M52 101V113" stroke="var(--medal-shade)" strokeWidth="1.4" />
        </>
      );
    case "deepdive":
      return (
        <>
          <circle cx="80" cy="86" r="30" fill="var(--medal-core)" />
          <circle cx="80" cy="86" r="22" fill="none" stroke={metal} strokeWidth="3" />
          <circle
            cx="80"
            cy="86"
            r="14"
            fill="none"
            stroke="var(--medal-energy)"
            strokeDasharray="6 4"
          />
          <path d="M80 68V86L93 95" fill="none" stroke="var(--medal-energy)" strokeWidth="2.5" />
          <circle cx="80" cy="86" r="4" fill={metal} />
        </>
      );
    case "zenith":
      return (
        <>
          <circle
            cx={ZENITH_HEAD_CX}
            cy={ZENITH_HEAD_CY}
            r={ZENITH_HEAD_R}
            fill="var(--medal-core)"
            stroke="var(--medal-shine)"
          />
          <path d={ZENITH_BODY_PATH} fill="var(--medal-core)" stroke="var(--medal-shine)" />
          <g
            clipPath={zenithClip}
            fill="var(--medal-energy)"
            stroke="none"
            fontFamily="monospace"
            fontSize="6.5"
            fontWeight="700"
            textAnchor="middle"
          >
            <text x="80" y="55">
              101
            </text>
            <text x="80" y="62">
              0110
            </text>
            <text x="80" y="75">
              10101
            </text>
            <text x="80" y="83">
              011001
            </text>
            <text x="80" y="91">
              1101010
            </text>
            <text x="80" y="99">
              010110110
            </text>
            <text x="80" y="107">
              10110010110
            </text>
          </g>
        </>
      );
    default:
      return <path d="m80 58 9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3Z" fill={metal} />;
  }
}
