import type { Tier } from "@/lib/badges-engine";

const STAGE: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2, onyx: 3 };

// Each family has its own outline, with four genuinely different architectures.
const FRAMES: Record<string, readonly string[]> = {
  spoon: [
    "M80 30C119 25 139 54 131 89C125 121 100 145 75 143C42 141 22 112 29 79C35 50 56 33 80 30Z",
    "M80 19C121 19 144 47 140 83L150 102 130 115C113 143 90 159 65 151L40 159 36 139C10 116 13 80 29 55L25 35 49 34C60 24 70 20 80 19Z",
    "M79 10 97 28C123 23 143 42 140 65L156 76 140 97C143 125 125 147 101 146L82 169 65 148C37 152 17 129 20 107L4 93 22 72C15 46 37 24 59 29Z",
    "M80 5 102 23 126 15 131 43 156 54 140 80 154 107 129 120 124 151 96 148 79 175 61 153 32 160 29 132 5 121 20 93 6 67 30 53 36 24 63 29Z",
  ],
  code: [
    "M36 35H115L130 50V135H29V48Z",
    "M32 29H121V42H140V74H131V108H143V140H22V114H12V80H24V44H32Z",
    "M21 44 56 29V18H109V32L145 42V132L112 144V158H50V145L14 133V49Z",
    "M41 16H112V29H135V49H151V81H137V105H153V132H129V155H108V171H38V152H14V122H25V96H7V61H26V36H41ZM140 18H153V31H140ZM6 145H18V160H6Z",
  ],
  chosen: [
    "M12 87Q80 8 148 87Q80 160 12 87Z",
    "M71 21H89V34Q122 39 137 72H151V95H137Q120 129 89 136V151H71V136Q38 129 23 95H9V72H23Q38 39 71 34Z",
    "M80 8 97 35 125 22 123 52 153 59 135 85 153 111 123 119 125 150 96 137 80 166 64 137 35 150 37 119 7 111 25 85 7 59 37 52 35 22 63 35Z",
    "M80 4 91 24 110 15 115 38 139 35 135 59 156 70 143 89 156 108 134 119 138 143 115 140 109 162 91 151 80 175 68 151 49 162 45 140 22 143 26 119 4 108 17 89 4 70 25 59 21 35 45 38 50 15 69 24Z",
  ],
  construct: [
    "M28 42Q80 8 132 42L124 99 98 122 106 145H54L62 122 36 99Z",
    "M20 35 67 23 80 38 93 23 140 35 133 100 105 127 115 154H45L55 127 27 100Z",
    "M18 24 48 36 69 20 80 6 91 20 112 36 142 24 153 47 134 104 108 128 124 159H36L52 128 26 104 7 47Z",
    "M80 4 98 31 124 16 139 37 156 39 146 64 155 84 132 107 112 133 130 158 96 160 80 175 64 160 30 158 48 133 28 107 5 84 14 64 4 39 21 37 36 16 62 31Z",
  ],
  download: [
    "M45 38H115V120H104V143H94V120H85V148H75V120H66V143H56V120H45Z",
    "M40 28H120V48H140V59H120V72H146V84H120V98H140V110H120V128H101V155H90V128H70V155H59V128H40V110H20V98H40V84H14V72H40V59H20V48H40Z",
    "M53 22H107V44L132 27 150 38 124 65 149 78 126 95 145 122 130 141 105 119V154H92V166H68V154H55V119L30 141 15 122 34 95 11 78 36 65 10 38 28 27 53 44Z",
    "M80 4 95 25 117 12 113 43 153 21 137 58 156 74 130 88 154 113 125 118 143 151 108 135 103 169 87 153 80 177 73 153 57 169 52 135 17 151 35 118 6 113 30 88 4 74 23 58 7 21 47 43 43 12 65 25Z",
  ],
  overclock: [
    "M42 28H118L134 52 108 88 134 124 118 148H42L26 124 52 88 26 52Z",
    "M36 22H124L142 46 118 88 142 130 124 154H36L18 130 42 88 18 46Z",
    "M80 10 124 22 148 48 122 88 148 128 124 154 80 166 36 154 12 128 38 88 12 48 36 22Z",
    "M80 4 102 22 134 14 152 44 126 88 152 132 134 162 102 154 80 174 58 154 26 162 8 132 34 88 8 44 26 14 58 22Z",
  ],
  operator: [
    "M32 34 80 20 128 34V128L80 152 32 128Z",
    "M24 38 56 20H104L136 38 148 76 136 124 80 158 24 124 12 76Z",
    "M80 12 118 24 146 52 136 88 150 120 116 148 80 164 44 148 10 120 24 88 14 52 42 24Z",
    "M80 6 104 24 132 16 144 46 156 76 138 104 148 138 112 152 80 174 48 152 12 138 22 104 4 76 16 46 28 16 56 24Z",
  ],
  uplink: [
    "M80 24 134 62 118 134 80 154 42 134 26 62Z",
    "M80 16 142 54 130 128 80 160 30 128 18 54Z",
    "M80 10 110 34 148 44 136 86 150 118 114 146 80 166 46 146 10 118 24 86 12 44 50 34Z",
    "M80 4 100 28 136 20 154 52 134 88 154 122 122 150 96 154 80 175 64 154 38 150 6 122 26 88 6 52 24 20 60 28Z",
  ],
  redpill: ["M80 17C109 17 130 41 130 68V109C130 140 109 161 80 161S30 140 30 109V68C30 41 51 17 80 17Z"],
  glitch: ["M31 28 59 49H103L132 25 128 68 144 83 129 103 139 124 116 142 98 135 81 163 58 142 25 147 31 118 15 99 30 75ZM8 71H23V82H8ZM137 141H152V154H137Z"],
  sync: ["M80 9 94 40 123 23 122 57 153 60 135 88 151 117 118 119 120 151 92 136 80 170 67 137 37 151 39 120 7 117 24 89 6 61 38 56 37 23 66 40Z"],
  architect: ["M80 10 131 40 146 74 132 107 152 143 111 150 80 170 49 150 8 143 28 107 14 74 29 40Z"],
  bullet: ["M9 60 91 16 147 25 137 54 155 67 136 88 147 111 109 133 98 160 18 153 32 119 6 105 29 83Z"],
  deepdive: ["M80 14C116 14 144 42 144 86C144 128 116 162 80 162C44 162 16 128 16 86C16 42 44 14 80 14Z"],
  zenith: ["M80 8 108 32 144 36 136 74 154 104 124 130 116 162 80 150 44 162 36 130 6 104 24 74 16 36 52 32Z"],
};

export function badgeOutline(symbol: string, tier: Tier): string {
  const family = FRAMES[symbol] ?? FRAMES.download;
  return family?.[STAGE[tier]] ?? family?.[0] ?? "";
}

export function BadgeFrame({ symbol, tier, metal }: { symbol: string; tier: Tier; metal: string }) {
  const stage = STAGE[tier];
  const outline = badgeOutline(symbol, tier);
  return <>
    <path d={outline} fill={metal} stroke="var(--medal-shade)" strokeWidth="2" />
    <path d={outline} transform="translate(80 89) scale(.9) translate(-80 -89)" fill="var(--medal-core)" stroke="var(--medal-shine)" strokeWidth="1.2" />
    <path d={outline} transform="translate(80 89) scale(.83) translate(-80 -89)" fill="none" stroke="var(--medal-metal)" strokeWidth="2" />
    <g fill="none" stroke="var(--medal-energy)" strokeWidth="1.1" opacity=".8">
      {symbol === "spoon" && Array.from({ length: stage + 1 }, (_, i) => <ellipse key={i} cx="80" cy="89" rx={42 + i * 7} ry={46 + i * 6} transform={`rotate(${i * 35 - 20} 80 89)`} strokeDasharray="38 12 9 18" />)}
      {symbol === "code" && Array.from({ length: stage + 1 }, (_, i) => <path key={i} d={`M${34 - i * 5} ${49 + i * 17}h13m66 0h${10 + i * 4}M${37 + i * 12} 129v12h8`} />)}
      {symbol === "chosen" && <><ellipse cx="80" cy="87" rx={49 + stage * 3} ry={25 + stage * 9} />{stage > 0 && <circle cx="80" cy="87" r={42 + stage * 5} strokeDasharray="12 7" />}</>}
      {symbol === "construct" && Array.from({ length: stage + 1 }, (_, i) => <path key={i} d={`M${30 - i * 5} ${62 - i * 9}Q80 ${14 - i * 4} ${130 + i * 5} ${62 - i * 9}M80 ${125 + i * 6}v7`} />)}
      {symbol === "download" && Array.from({ length: stage + 1 }, (_, i) => <path key={i} d={`M52 ${55 + i * 18}H${35 - i * 4}l-9-9m82 9h${17 + i * 4}l9-9`} />)}
      {symbol === "overclock" && Array.from({ length: stage + 1 }, (_, i) => <circle key={i} cx="80" cy="88" r={38 + i * 8} strokeDasharray="16 8 4 8" />)}
      {symbol === "operator" && Array.from({ length: stage + 1 }, (_, i) => <path key={i} d={`M${28 - i * 4} ${72 - i * 8}V${106 + i * 8}M${132 + i * 4} ${72 - i * 8}V${106 + i * 8}`} />)}
      {symbol === "uplink" && Array.from({ length: stage + 1 }, (_, i) => <path key={i} d={`M${40 - i * 5} 88H${22 - i * 3}M${120 + i * 5} 88H${138 + i * 3}M80 ${36 - i * 5}V24`} />)}
      {symbol === "architect" && <path d="M80 22 123 49 80 74 37 49ZM37 49V106L80 134 123 106V49M80 74V134M28 132H132M45 144H115" />}
      {symbol === "bullet" && <path d="M20 104Q71 24 135 42M30 136Q84 64 140 82" strokeDasharray="14 6" />}
      {symbol === "glitch" && <path d="M20 56H54M111 54H140M24 125H62M107 131H139" />}
      {symbol === "sync" && <circle cx="80" cy="89" r="53" strokeDasharray="21 9" />}
      {symbol === "redpill" && <path d="M43 64V109Q43 144 80 148M117 109V64Q117 32 80 30" />}
      {symbol === "deepdive" && <><circle cx="80" cy="87" r="46" strokeDasharray="10 6" /><circle cx="80" cy="87" r="55" strokeDasharray="4 10" /></>}
      {symbol === "zenith" && <path d="M80 22V34M80 140V152M22 87H34M126 87H138M38 45L47 54M113 120L122 129M122 45L113 54M47 120L38 129" />}
    </g>
  </>;
}