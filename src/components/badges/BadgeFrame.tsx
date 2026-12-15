import type { Tier } from "@/lib/badges-engine";

const STAGE: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2, onyx: 3 };

// Each family has its own outline, with four genuinely different architectures.
const FRAMES: Record<string, readonly string[]> = {
  spoon: [
    "M80 24C116 24 134 52 134 89C134 126 116 154 80 154C44 154 26 126 26 89C26 52 44 24 80 24Z",
    "M80 18 118 32 142 64 136 89 142 114 118 146 80 160 42 146 18 114 24 89 18 64 42 32Z",
    "M80 10 100 28 128 24 136 52 154 72 140 89 154 106 136 126 128 154 100 150 80 168 60 150 32 154 24 126 6 106 20 89 6 72 24 52 32 24 60 28Z",
    "M80 4 98 22 124 14 130 40 154 52 142 74 156 89 142 104 154 126 130 138 124 164 98 156 80 174 62 156 36 164 30 138 6 126 18 104 4 89 18 74 6 52 30 40 36 14 62 22Z",
  ],
  code: [
    "M44 30H116L134 48V130L116 148H44L26 130V48Z",
    "M46 22H114V34H136V66H146V112H136V144H114V156H46V144H24V112H14V66H24V34H46Z",
    "M52 14H108V28H132L148 44V74H138V104H148V134L132 150H108V164H52V150H28L12 134V104H22V74H12V44L28 28H52Z",
    "M50 8H110V22H136V44H152V74H142V104H152V134H136V156H110V170H50V156H24V134H8V104H18V74H8V44H24V22H50ZM14 14H26V26H14ZM134 14H146V26H134ZM14 152H26V164H14ZM134 152H146V164H134Z",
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
  redpill: [
    "M80 17C109 17 130 41 130 68V109C130 140 109 161 80 161S30 140 30 109V68C30 41 51 17 80 17Z",
  ],
  glitch: [
    "M30 26 58 47H104L134 23 128 66 148 80 130 101 141 124 117 142 99 135 82 164 58 142 24 148 31 117 13 98 29 73ZM7 66H24V76H7ZM138 138H154V150H138ZM135 39H151V48H135Z",
  ],
  sync: [
    "M80 10 94 40 123 23 122 57 153 60 136 89 151 118 118 120 120 151 92 137 80 170 68 137 40 151 42 120 9 118 24 89 7 60 38 57 37 23 66 40Z",
  ],
  architect: [
    "M80 10 131 40 146 74 132 107 152 143 111 150 80 170 49 150 8 143 28 107 14 74 29 40Z",
  ],
  bullet: [
    "M80 10 106 28 138 24 134 56 154 88 134 120 138 150 106 146 80 168 54 146 22 150 26 120 6 88 26 56 22 24 54 28Z",
  ],
  deepdive: [
    "M80 14C116 14 144 42 144 86C144 128 116 162 80 162C44 162 16 128 16 86C16 42 44 14 80 14Z",
  ],
  zenith: [
    "M80 8 108 32 144 36 136 74 154 104 124 130 116 162 80 150 44 162 36 130 6 104 24 74 16 36 52 32Z",
  ],
};

export function badgeOutline(symbol: string, tier: Tier): string {
  const family = FRAMES[symbol] ?? FRAMES.download;
  return family?.[STAGE[tier]] ?? family?.[0] ?? "";
}

export function BadgeFrame({ symbol, tier, metal }: { symbol: string; tier: Tier; metal: string }) {
  const stage = STAGE[tier];
  const outline = badgeOutline(symbol, tier);
  return (
    <>
      <path d={outline} fill={metal} stroke="var(--medal-shade)" strokeWidth="2" />
      <path
        d={outline}
        transform="translate(80 89) scale(.9) translate(-80 -89)"
        fill="var(--medal-core)"
        stroke="var(--medal-shine)"
        strokeWidth="1.2"
      />
      <path
        d={outline}
        transform="translate(80 89) scale(.83) translate(-80 -89)"
        fill="none"
        stroke="var(--medal-metal)"
        strokeWidth="2"
      />
      <g fill="none" stroke="var(--medal-energy)" strokeWidth="1.1" opacity=".8">
        {symbol === "spoon" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <circle key={i} cx="80" cy="89" r={42 + i * 7} strokeDasharray="24 10 6 10" />
          ))}
        {symbol === "code" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <path
              key={i}
              d={`M${34 - i * 4} ${52 + i * 16}H${44 - i * 3}M${116 + i * 3} ${52 + i * 16}H${126 + i * 4}M${72 - i * 8} 135H${88 + i * 8}`}
            />
          ))}
        {symbol === "chosen" && (
          <>
            <ellipse cx="80" cy="87" rx={49 + stage * 3} ry={25 + stage * 9} />
            {stage > 0 && <circle cx="80" cy="87" r={42 + stage * 5} strokeDasharray="12 7" />}
          </>
        )}
        {symbol === "construct" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <path
              key={i}
              d={`M${30 - i * 5} ${62 - i * 9}Q80 ${14 - i * 4} ${130 + i * 5} ${62 - i * 9}M80 ${125 + i * 6}v7`}
            />
          ))}
        {symbol === "download" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <path key={i} d={`M52 ${55 + i * 18}H${35 - i * 4}l-9-9m82 9h${17 + i * 4}l9-9`} />
          ))}
        {symbol === "overclock" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <circle key={i} cx="80" cy="88" r={38 + i * 8} strokeDasharray="16 8 4 8" />
          ))}
        {symbol === "operator" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <path
              key={i}
              d={`M${28 - i * 4} ${72 - i * 8}V${106 + i * 8}M${132 + i * 4} ${72 - i * 8}V${106 + i * 8}`}
            />
          ))}
        {symbol === "uplink" &&
          Array.from({ length: stage + 1 }, (_, i) => (
            <path
              key={i}
              d={`M${40 - i * 5} 88H${22 - i * 3}M${120 + i * 5} 88H${138 + i * 3}M80 ${36 - i * 5}V24`}
            />
          ))}
        {symbol === "architect" && (
          <path d="M80 22 123 49 80 74 37 49ZM37 49V106L80 134 123 106V49M80 74V134M28 132H132M45 144H115" />
        )}
        {symbol === "bullet" && (
          <path
            d="M36 44Q20 88 36 132M124 44Q140 88 124 132M46 54Q34 88 46 122M114 54Q126 88 114 122"
            strokeDasharray="12 6"
          />
        )}
        {symbol === "glitch" && (
          <>
            <path d="M18 54H54M112 52H142M22 124H60M108 132H141" />
            <path d="M26 88H40M121 72H138" stroke="var(--medal-glitch)" />
          </>
        )}
        {symbol === "sync" && <circle cx="80" cy="89" r="53" strokeDasharray="18 8" />}
        {symbol === "redpill" && <path d="M43 64V109Q43 144 80 148M117 109V64Q117 32 80 30" />}
        {symbol === "deepdive" && (
          <>
            <circle cx="80" cy="87" r="46" strokeDasharray="10 6" />
            <circle cx="80" cy="87" r="55" strokeDasharray="4 10" />
          </>
        )}
        {symbol === "zenith" && (
          <path d="M80 22V34M80 140V152M22 87H34M126 87H138M38 45L47 54M113 120L122 129M122 45L113 54M47 120L38 129" />
        )}
      </g>
    </>
  );
}
