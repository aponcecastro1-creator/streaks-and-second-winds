import { useId } from "react";
import type { Tier } from "@/lib/badges-engine";
import { cn } from "@/lib/utils";

type Props = { symbol: string; tier: Tier | null; label: string; className?: string };

/** All artwork is native SVG; no downloaded assets, canvas or animation loop. */
export function BadgeMedallion({ symbol, tier, label, className }: Props) {
  const id = useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <svg viewBox="0 0 160 180" role="img" aria-label={label}
      className={cn("badge-medallion", `medal-${tier ?? "locked"}`, className)}>
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--medal-shine)" />
          <stop offset=".22" stopColor="var(--medal-metal)" />
          <stop offset=".45" stopColor="var(--medal-shade)" />
          <stop offset=".63" stopColor="var(--medal-shine)" />
          <stop offset="1" stopColor="var(--medal-shade)" />
        </linearGradient>
        <radialGradient id={`${id}-core`} cx=".4" cy=".3" r=".8">
          <stop stopColor="var(--medal-core-light)" /><stop offset="1" stopColor="var(--medal-core)" />
        </radialGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--medal-shine)" stopOpacity=".24" />
          <stop offset="1" stopColor="var(--medal-shine)" stopOpacity="0" />
        </linearGradient>
        <pattern id={`${id}-scan`} width="4" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 1H4" stroke="var(--medal-ink)" strokeOpacity=".1" strokeWidth=".6" />
        </pattern>
        <clipPath id={`${id}-clip`}><path d="M80 29 127 56V112L80 143 33 112V56Z" /></clipPath>
      </defs>
      {/* A cut, machined outer silhouette, with separate bevel faces. */}
      <path d="M80 7 104 21 111 19 146 40 146 51 154 58V118L145 124V137L109 159 102 156 80 171 58 156 51 159 15 137V124L6 118V58L14 51V40L49 19 56 21Z"
        fill={paint("metal")} stroke="var(--medal-shade)" strokeWidth="3" />
      <path d="M80 16 139 49V128L80 163 21 128V49Z" fill="var(--medal-core)" stroke="var(--medal-shine)" strokeOpacity=".65" />
      <path d="M80 21 135 52V124L80 157 25 124V52Z" fill={paint("metal")} />
      <path d="M80 29 127 56V112L80 143 33 112V56Z" fill={paint("core")} stroke="var(--medal-shade)" strokeWidth="3" />
      <path d="M35 111V57L80 31 125 57" fill="none" stroke="var(--medal-shine)" strokeOpacity=".5" />
      <g clipPath={paint("clip")}>
        <g fill="none" stroke="var(--medal-energy)" strokeWidth=".7" opacity=".28">
          <path d="M42 37V62L50 70V126M118 37V63L110 71V130M33 95H46L55 104M127 91H116L107 100" />
          <circle cx="50" cy="70" r="2" /><circle cx="110" cy="71" r="2" />
        </g>
        <g className="medal-code" fill="var(--medal-energy)" fontFamily="monospace" fontSize="6" opacity=".22">
          <text x="39" y="55">01</text><text x="113" y="76">10</text>
          <text x="40" y="112">110</text><text x="96" y="130">01101</text>
          <text x="62" y="45">010011</text>
        </g>
        <circle cx="80" cy="87" r="37" fill="none" stroke="var(--medal-metal)" strokeOpacity=".2" strokeDasharray="1 4" />
        <g className="medal-symbol" stroke="var(--medal-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <BadgeSymbol symbol={symbol} metal={paint("metal")} />
        </g>
        <path d="M32 57 80 29 129 58V77Q80 59 32 89Z" fill={paint("glass")} pointerEvents="none" />
        <path d="M33 32H127V144H33Z" fill={paint("scan")} pointerEvents="none" />
        <path className="medal-shimmer" d="M-60 25H-43L38 148H21Z" fill="var(--medal-shine)" opacity=".32" pointerEvents="none" />
      </g>
      {/* Rivets, engraved edge grooves and a rank chevron. */}
      <g fill="var(--medal-shade)" stroke="var(--medal-shine)" strokeWidth=".7">
        <circle cx="80" cy="20" r="2.5" /><circle cx="24" cy="54" r="2.5" />
        <circle cx="136" cy="54" r="2.5" /><circle cx="24" cy="123" r="2.5" /><circle cx="136" cy="123" r="2.5" />
      </g>
      <path d="M17 74V106M23 78V103M143 74V106M137 78V103M57 145 80 159 103 145" fill="none" stroke="var(--medal-shine)" strokeOpacity=".5" />
      <path d="m66 140 14 8 14-8-14 18Z" fill={paint("metal")} stroke="var(--medal-shade)" />
      {tier === "onyx" && <path d="m80 16-4 10 8 8-6 11M139 91l-10-3-8 9M42 139l8-10-5-8" fill="none" stroke="var(--medal-energy)" strokeWidth="1.4" />}
      {!tier && <path d="M61 153H99" stroke="var(--medal-ink)" strokeDasharray="2 3" />}
    </svg>
  );
}

function BadgeSymbol({ symbol, metal }: { symbol: string; metal: string }) {
  switch (symbol) {
    case "spoon":
      return <>
        <g fill="none" stroke="var(--medal-energy)" opacity=".7">
          <ellipse cx="80" cy="86" rx="33" ry="12" transform="rotate(-18 80 86)" />
          <ellipse cx="80" cy="86" rx="28" ry="21" transform="rotate(-18 80 86)" strokeDasharray="3 6" />
        </g>
        <path d="M68 73C53 74 52 55 63 52 76 48 85 65 74 72L79 89Q81 94 91 90L105 83Q112 81 113 86L96 98Q80 108 73 94Z" fill={metal} />
        <path d="M62 57Q69 51 74 63M80 95Q88 99 101 88" fill="none" stroke="var(--medal-shine)" />
      </>;
    case "code":
      return <>
        <path d="M48 57H106V111H48Z" fill="var(--medal-core)" />
        <path d="M48 68H106M54 62H58M63 62H67" fill="none" />
        <path d="m68 78-10 9 10 9m17-18 10 9-10 9m-5-19-7 22" fill="none" stroke="var(--medal-energy)" strokeWidth="3" />
        <path d="M94 53H106V63H94ZM107 72H117V82H107ZM99 100H110V110H99Z" fill={metal} strokeWidth="1" />
        <path d="M54 104H70M75 104H86M112 91H121" stroke="var(--medal-energy)" />
      </>;
    case "chosen":
      return <>
        <path d="M45 86Q80 48 115 86Q80 121 45 86Z" fill={metal} />
        <circle cx="80" cy="86" r="19" fill="var(--medal-core)" />
        <circle cx="80" cy="86" r="12" fill="none" stroke="var(--medal-energy)" strokeWidth="3" />
        <path d="M80 59V69M80 103V114M53 86H63M97 86H108" stroke="var(--medal-energy)" />
        <path d="m80 78 5 8-5 8-5-8Z" fill="var(--medal-energy)" stroke="none" />
      </>;
    case "construct":
      return <>
        <path d="M53 57H108V92H53Z" fill="var(--medal-core)" />
        <path d="M53 92 44 109H118L108 92Z" fill={metal} />
        <path d="M62 68H98M62 76H78M83 76H97M62 84H89M59 101H66M72 101H80M86 101H94M100 101H107" stroke="var(--medal-energy)" strokeWidth="2" />
        <path d="M43 64Q35 74 43 84M119 63Q129 74 119 85" fill="none" stroke="var(--medal-energy)" />
      </>;
    case "download":
      return <>
        <path d="M60 64H100V106H60Z" fill={metal} />
        <path d="M67 71H93V99H67Z" fill="var(--medal-core)" />
        <path d="M67 55V63M80 53V63M93 55V63M67 107V115M80 107V118M93 107V115M50 72H60M48 85H60M50 98H60M100 72H111M100 85H113M100 98H111" />
        <path d="m83 73-10 15h8l-4 11 13-16h-9Z" fill="var(--medal-energy)" stroke="none" />
      </>;
    case "redpill":
      return <>
        <ellipse cx="80" cy="114" rx="26" ry="4" fill="var(--medal-shade)" stroke="none" opacity=".6" />
        <g transform="rotate(35 80 85)">
          <rect x="65" y="53" width="30" height="64" rx="15" fill="var(--medal-pill)" stroke="var(--medal-shine)" />
          <path d="M65 85H95V102Q95 117 80 117T65 102Z" fill={metal} />
          <path d="M72 75V68Q72 60 79 60" fill="none" stroke="var(--medal-shine)" strokeWidth="3" />
          <path d="M65 85H95" />
        </g>
        <path d="M45 83V94M115 60V73M54 112V118" stroke="var(--medal-energy)" />
      </>;
    case "glitch":
      return <>
        <path d="M65 104Q52 97 58 85L61 60 74 71 88 71 103 59 105 87Q111 101 97 108H65" fill="var(--medal-glitch)" stroke="none" opacity=".6" transform="translate(5 -2)" />
        <path d="M58 109Q45 100 50 87L54 60 69 73H86L101 60 99 90Q103 106 86 110Z" fill="var(--medal-core)" />
        <path d="m59 87 10 3m16 0 9-3m-21 12 5 3 5-3M51 94H39M99 96H116" stroke="var(--medal-energy)" />
        <path d="M43 78H65M83 78H116M53 105H90" stroke="var(--medal-glitch)" strokeWidth="3" />
      </>;
    case "sync":
      return <>
        <circle cx="80" cy="86" r="28" fill="none" strokeDasharray="32 7" strokeWidth="3" />
        <path d="m80 51 6 23 23-9-16 18 23 10-25 3-2 25-12-21-20 14 11-22-22-13 25 2Z" fill={metal} />
        <circle cx="80" cy="86" r="10" fill="var(--medal-energy)" stroke="var(--medal-core)" />
        <path d="M80 43V51M80 121V129M37 86H45M115 86H123" stroke="var(--medal-energy)" />
      </>;
    case "architect":
      return <>
        <path d="M44 94Q44 52 80 51T116 94M50 94H110L125 118H35Z" fill="none" />
        <path d="M52 66H67V79H52ZM73 57H88V70H73ZM94 66H109V79H94ZM43 85H59V98H43ZM102 85H118V98H102Z" fill={metal} strokeWidth="1.3" />
        <path d="M57 71H63M78 62H83M98 72H104M47 90H54M106 90H113M50 109H110M63 100 52 118M97 100 108 118M80 100V118" stroke="var(--medal-energy)" strokeWidth="1" />
        <path d="m80 77 11 9-11 12-11-12Z" fill={metal} />
      </>;
    case "bullet":
      return <>
        <g fill="none" stroke="var(--medal-energy)" opacity=".6">
          <ellipse cx="94" cy="75" rx="9" ry="20" transform="rotate(62 94 75)" />
          <ellipse cx="101" cy="102" rx="8" ry="19" transform="rotate(62 101 102)" />
          <path d="M37 92Q59 67 102 69M40 119Q62 91 112 97" strokeDasharray="4 5" />
        </g>
        <path d="m54 82 46-20q15-5 20 1l-8 12-50 18Z" fill={metal} />
        <path d="m63 111 44-19q15-5 20 1l-8 12-48 16Z" fill={metal} />
        <path d="m99 63 10 14m-3 16 9 14" stroke="var(--medal-shade)" />
        <path d="m49 87-10 5m19 24-10 5" stroke="var(--medal-shine)" />
      </>;
    default:
      return <path d="m80 58 9 18 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3Z" fill={metal} />;
  }
}