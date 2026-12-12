import { useId } from "react";
import { BOTECO_CHAIR_PAINT } from "@/lib/invitation-art-colors";

export function BotecoStrokes() {
  return <svg aria-hidden="true" className="cp-theme-strokes" viewBox="0 0 340 36" fill="none" strokeLinecap="round">
    <path d="M6 8 Q78 4 150 9 M190 29 Q258 25 334 29" stroke="#ce292b" strokeWidth="4"/>
    <path d="M18 18 Q82 15 144 18 M198 18 Q267 14 322 18" stroke="#f4bf23" strokeWidth="4"/>
    <path d="M6 29 Q79 25 150 29 M190 8 Q267 4 334 9" stroke="#124ba3" strokeWidth="4"/>
    <path d="M170 3L168 33 M155 18L185 17 M160 7L179 29 M180 6L159 29" stroke="#d49a09" strokeWidth="3"/>
  </svg>;
}

/** Retro Brazilian bar illustration. All artwork is vector and transparent;
 * event content, the countdown and the other themes are independent. */
export function BotecoArt() {
  const id = useId();
  const paint = (name: string) => "url(#"+id+"-"+name+")";
  function chair(blue: boolean) {
    const color=blue?"blue":"yellow";
    const {dark,light}=BOTECO_CHAIR_PAINT[color];
    return <g stroke="#211b18" strokeWidth="3.1" strokeLinejoin="round" strokeLinecap="round">
      {/* Rear and front legs, slightly splayed like a real moulded plastic chair. */}
      <path d="M51 169L44 231L53 233L73 178M119 170L132 230L141 228L136 158" fill={dark}/>
      <path d="M36 159L18 248L30 250L57 178L112 180L130 248L143 246L135 165Z" fill={paint(color)}/>
      <path d="M24 241L46 179M134 240L121 184" stroke={light} strokeWidth="2" opacity=".64" fill="none"/>
      {/* Curved backrest with real cut-out slots, rather than painted stripes. */}
      <path fill={paint(color)} fillRule="evenodd" d="M37 164C24 145 12 128 13 105C14 75 39 59 78 60C118 60 146 79 150 106C152 131 139 147 130 165L110 174L59 174ZM43 93C38 89 33 94 35 102L49 139Q52 146 57 143Q62 141 59 134L50 99Q48 94 43 93ZM66 86Q59 86 60 94L68 136Q69 143 75 142Q80 141 79 134L74 93Q73 86 66 86ZM90 85Q83 85 83 93L87 135Q88 142 94 142Q100 142 100 134L97 92Q96 85 90 85ZM113 90Q107 88 106 96L106 134Q106 142 112 141Q117 140 119 133L123 101Q124 93 113 90Z"/>
      <path d="M20 103C24 75 49 67 78 67C110 67 137 81 143 102" fill="none" stroke={light} strokeWidth="2.5" opacity=".85"/>
      {/* Seat and wraparound armrests. */}
      <path d="M34 149Q80 137 129 149L144 171Q135 185 84 188Q39 188 24 176Z" fill={dark}/>
      <path d="M33 148Q80 142 129 149L141 168Q117 177 81 177Q48 176 26 168Z" fill={paint(color)}/>
      <path d="M35 153Q73 147 113 152" stroke={light} strokeWidth="2.2" fill="none" opacity=".73"/>
      <path d="M18 110Q8 114 17 139L28 163Q31 169 40 166L46 162L35 151Q27 138 27 128L31 124Q30 117 18 110Z" fill={paint(color)}/>
      <path d="M144 108Q155 111 153 124L143 151L132 166Q126 170 119 165L116 161L133 143L139 125Q135 118 144 108Z" fill={paint(color)}/>
    </g>;
  }
  function bottle() {
    return <g stroke="#291a12" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M-13 57V27Q-13 19-7 13L-5 4V-12H5V4L7 13Q13 19 13 27V57Q0 61-13 57Z" fill={paint("amber")}/>
      <path d="M-8 50V27Q-8 20-4 16L-2 5V-7" stroke="#ffcf76" strokeWidth="2.4" opacity=".83" fill="none"/>
      <path d="M9 30V54" stroke="#5e2914" strokeWidth="2.1" opacity=".72"/>
      <path d="M-12 32Q0 28 12 32V47Q0 51-12 47Z" fill={paint("label")}/>
      <path d="M-11 35Q0 32 11 35V40Q0 43-11 40Z" fill="#d93129" stroke="none"/>
      <path d="M-5 2H5V8H-5Z" fill="#efb324" strokeWidth="1.1"/>
      <rect x="-7" y="-15" width="14" height="6" rx="2" fill="#efbd2f"/>
      <path d="M-4-14V-10M0-14V-10M4-14V-10" stroke="#91601b" strokeWidth=".9"/>
      <circle cx="6" cy="19" r="1.2" fill="#ffe1a0" stroke="none"/><circle cx="-4" cy="26" r=".9" fill="#ffe1a0" stroke="none"/>
    </g>;
  }
  return <svg aria-hidden="true" className="cp-theme-art cp-boteco-table-art" viewBox="0 0 400 278" fill="none">
    <defs>
      <linearGradient id={id+"-yellow"} x1="0" y1="0" x2="1" y2=".8"><stop stopColor="#fff07a"/><stop offset=".38" stopColor="#f7bf19"/><stop offset="1" stopColor="#c77d0b"/></linearGradient>
      <linearGradient id={id+"-blue"} x1="0" y1="0" x2="1" y2=".8"><stop stopColor="#72baff"/><stop offset=".35" stopColor="#1767c8"/><stop offset="1" stopColor="#0b337d"/></linearGradient>
      <linearGradient id={id+"-red"} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#ff7860"/><stop offset=".32" stopColor="#e73d31"/><stop offset="1" stopColor="#9e191f"/></linearGradient>
      <linearGradient id={id+"-table"} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff6b49"/><stop offset=".58" stopColor="#df3029"/><stop offset="1" stopColor="#b41c21"/></linearGradient>
      <linearGradient id={id+"-amber"} x1="0" x2="1" y1="0" y2=".1"><stop stopColor="#6e2d16"/><stop offset=".25" stopColor="#d97d25"/><stop offset=".52" stopColor="#f7ae4b"/><stop offset=".76" stopColor="#9e481b"/><stop offset="1" stopColor="#4e2115"/></linearGradient>
      <linearGradient id={id+"-label"}><stop stopColor="#d49c2a"/><stop offset=".45" stopColor="#ffe19a"/><stop offset="1" stopColor="#c68b1a"/></linearGradient>
      <linearGradient id={id+"-metal"} x1="0" x2="1" y1="0" y2=".15"><stop stopColor="#7d7166"/><stop offset=".16" stopColor="#d2c6b7"/><stop offset=".44" stopColor="#fff4de"/><stop offset=".74" stopColor="#9d9085"/><stop offset="1" stopColor="#6f6158"/></linearGradient>
      <linearGradient id={id+"-beer"} x1="0" x2="1" y1="0" y2="0"><stop stopColor="#c17a0e"/><stop offset=".38" stopColor="#ffda53"/><stop offset=".7" stopColor="#ffb718"/><stop offset="1" stopColor="#d58513"/></linearGradient>
      <linearGradient id={id+"-ice"} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fffdf2"/><stop offset=".4" stopColor="#d9f2fa"/><stop offset="1" stopColor="#6da8d5"/></linearGradient>
      <radialGradient id={id+"-shadow"}><stop stopColor="#725238" stopOpacity=".29"/><stop offset="1" stopColor="#725238" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="200" cy="249" rx="184" ry="24" fill={paint("shadow")}/>
    {/* Comic lettering stays in the existing Boteco typeface. */}
    <g transform="rotate(-4 200 38)">
      <path d="M112 19L141 23L154 7L176 16L200 3L220 17L245 8L256 24L287 20L276 36L299 48L274 54L281 72L252 65L237 82L215 72L194 84L176 70L149 78L144 61L116 63L126 48L102 36L127 32Z" fill="#211b18" stroke="#211b18" strokeWidth="2.5" strokeLinejoin="round"/>
      <g fill="#ffcb2e" className="cp-boteco-art-letter" fontWeight="800" textAnchor="middle"><text x="200" y="33" fontSize="22">BORA</text><text x="200" y="56" fontSize="24">BRINDAR!</text></g>
      <path d="M161 63Q203 60 239 62" stroke="#ffcb2e" strokeWidth="3" strokeLinecap="round"/>
    </g>
    <g stroke="#e7a816" strokeWidth="3.5" strokeLinecap="round"><path d="M87 24L74 13M80 39L62 37M87 52L74 61M312 24L325 13M319 39L337 37M312 52L325 61"/></g>
    {chair(false)}
    <g transform="translate(400 0) scale(-1 1)">{chair(true)}</g>
    {/* Table: rear supports, a rounded plastic top and dimensional legs. */}
    <g stroke="#241a17" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M111 172L101 233L112 235L133 183M268 181L286 234L298 233L288 171" fill="#94191c"/>
      <path d="M68 181L59 250Q64 256 77 254L103 203L177 220L190 265Q199 271 210 266L223 221L297 202L323 253Q334 258 342 251L332 181Z" fill={paint("red")}/>
      <path d="M71 192L65 248M193 224L200 262M329 202L337 248" stroke="#ff9375" strokeWidth="2.8" opacity=".8"/>
      <path d="M99 204L111 210L130 215M223 223L243 217L296 204" stroke="#8f181c" strokeWidth="4"/>
      <path d="M60 172Q59 164 75 159L146 137Q154 134 166 135L252 135Q265 134 276 139L326 158Q340 163 340 173V184Q339 190 327 194L212 224Q200 228 188 224L73 194Q60 190 60 181Z" fill={paint("red")}/>
      <path d="M65 170Q65 164 80 160L150 140Q159 137 170 138L250 138Q260 137 272 142L324 162Q339 167 333 173Q330 178 317 181L211 211Q200 214 189 211L79 181Q66 177 65 170Z" fill={paint("table")}/>
      <path d="M74 168Q80 165 91 162L154 144M80 177L191 207Q201 211 211 207L315 178Q325 175 328 171" stroke="#ffb39a" strokeWidth="2.2"/>
      <ellipse cx="183" cy="173" rx="54" ry="12" fill="#8d1a20" opacity=".48" stroke="none"/>
      <ellipse cx="277" cy="186" rx="28" ry="9" fill="#79201d" opacity=".34" stroke="none"/>
    </g>
    {/* Chilled longnecks set inside a metal bucket. */}
    <g stroke="#29211d" strokeWidth="2.3" strokeLinejoin="round">
      <ellipse cx="188" cy="130" rx="49" ry="13" fill="#5e5148"/>
      <g transform="translate(156 105) rotate(-17)">{bottle()}</g>
      <g transform="translate(187 90)">{bottle()}</g>
      <g transform="translate(218 105) rotate(18)">{bottle()}</g>
      <g fill={paint("ice")} stroke="#7599ae" strokeWidth="1.1">
        <path d="M143 128l10-10 13 4 2 11-15 6Z"/><path d="M160 135l6-15 13-1 8 13-9 9Z"/><path d="M181 133l7-11 14 2 6 12-14 5Z"/><path d="M202 134l9-15 14 2 6 10-13 8Z"/><path d="M218 133l11-5 8 6-5 7-14 2Z"/>
        <path d="M149 126l6 5 8-4M166 122l7 8 11-2M189 126l8 8 8-4M212 123l7 8 7-5" stroke="#fff" fill="none"/>
      </g>
      <path d="M139 130L147 167Q149 174 160 177Q188 185 215 177Q226 174 228 165L237 130Q188 146 139 130Z" fill={paint("metal")}/>
      <path d="M147 147Q187 158 230 147L227 165Q225 174 214 177Q186 183 160 176Q152 174 150 168Z" fill="#c72d29" strokeWidth="1.1"/>
      <path d="M152 152L172 178M170 155L188 181M188 156L204 179M205 154L220 174M163 155L151 170M183 157L165 178M203 156L185 180M222 151L205 178" stroke="#fff1d2" strokeWidth="5.6" opacity=".72"/>
      <ellipse cx="188" cy="163" rx="29" ry="12" fill="#fff0c4" stroke="#8d271e" strokeWidth="1.5"/>
      <text x="188" y="167" fill="#71311e" stroke="none" fontSize="12.5" fontWeight="800" textAnchor="middle" className="cp-boteco-art-letter">Boteco</text>
      <path d="M139 133Q125 136 131 150Q136 157 145 151M237 133Q250 136 243 150Q239 156 232 151" strokeWidth="3.5"/>
      <path d="M139 132Q188 147 237 132" stroke="#f5e8d7" strokeWidth="4.5" strokeLinecap="round"/>
      <path d="M139 132Q188 147 237 132" stroke="#65574e" strokeWidth="1.1" strokeLinecap="round"/>
      <path d="M147 140L150 148M226 140L224 147" stroke="#fff9ec" strokeWidth="2" opacity=".8"/>
    </g>
    {/* Foamy glass on a coaster, with glass reflections and bubbles. */}
    <g stroke="#302019" strokeWidth="2.2" strokeLinejoin="round">
      <ellipse cx="278" cy="185" rx="27" ry="9" fill="#f6c32c"/>
      <ellipse cx="278" cy="184" rx="20" ry="6" fill="#fff0c9" stroke="#b83227" strokeWidth="1.2"/>
      <path d="M259 131Q278 125 297 131L292 177Q290 183 278 183Q266 183 264 177Z" fill="#fff0cd"/>
      <path d="M263 142Q278 145 293 142L289 175Q278 179 267 175Z" fill={paint("beer")} strokeWidth="1"/>
      <path d="M260 132Q256 126 262 122Q264 116 272 119Q278 114 284 119Q293 117 296 124Q302 128 296 134Q289 141 280 137Q272 141 265 136Z" fill="#fff8df" strokeWidth="1.5"/>
      <path d="M265 128Q269 124 274 128M282 124Q288 122 291 127" stroke="#e2bd7f" strokeWidth="1.1" strokeLinecap="round"/>
      <path d="M267 144L271 172M291 145L288 170" stroke="#fff9de" strokeWidth="2.4" opacity=".76" strokeLinecap="round"/>
      <g fill="#fff1ac" stroke="none"><circle cx="281" cy="151" r="1.7"/><circle cx="276" cy="160" r="1.3"/><circle cx="284" cy="166" r="1.5"/><circle cx="279" cy="173" r="1"/></g>
    </g>
    <g stroke="#211b18" strokeWidth="2.4" strokeLinecap="round"><path d="M12 214l10 5M9 227l10-1M24 239l6-6M380 214l-10 5M391 227l-10-1M376 239l-6-6"/></g>
  </svg>;
}

export function HalloweenArt() {
  return <svg aria-hidden="true" className="cp-theme-art" viewBox="0 0 340 190">
    <circle cx="170" cy="94" r="83" fill="#e85317" stroke="#ffb27b" strokeWidth="2"/>
    <circle cx="170" cy="94" r="76" fill="none" stroke="#1a100d" strokeWidth="2" strokeDasharray="7 5"/>
    <g fill="#160c09"><path d="M90 155L90 90L104 90L104 73L117 59L130 73L130 94L143 94L143 79L170 51L197 79L197 94L211 94L211 73L224 58L237 73V90H250V155Z"/>
      <path d="M0 161Q87 144 170 159Q253 144 340 161V190H0Z"/>
      <path d="M30 46Q44 29 57 45Q64 28 88 35L69 53L58 48L48 56Z"/><path d="M251 37Q266 23 278 37Q289 19 312 30L295 48L279 42L269 50Z"/>
    </g>
    <g fill="#ffc27d"><path d="M160 151V122Q170 109 180 122V151Z"/><rect x="111" y="89" width="12" height="21" rx="6"/><rect x="217" y="89" width="12" height="21" rx="6"/><rect x="163" y="81" width="14" height="21" rx="7"/></g>
    <g stroke="#f3a66d" fill="none" opacity=".72" strokeWidth="1.3"><path d="M0 0L83 72M0 0L95 30M0 0L37 95M0 0L0 110M15 0Q14 18 0 17M32 0Q30 38 0 34M51 0Q48 57 0 53M69 0Q68 75 0 72M90 0Q90 96 0 91"/><path d="M340 0L280 84M340 0L248 37M340 0L340 107M322 0Q323 18 340 18M304 0Q306 38 340 37M285 0Q289 56 340 56M263 0Q268 80 340 78"/></g>
    <g transform="translate(284 144) scale(.52)"><PumpkinShape/></g><g transform="translate(55 149) scale(.43)"><PumpkinShape/></g>
  </svg>;
}

export function PumpkinShape() {
  return <g stroke="#21110b" strokeWidth="3.5" strokeLinejoin="round">
    <path d="M-7 -29Q-14 -45 5 -48L12 -39L6 -28" fill="#687839"/>
    <ellipse rx="43" ry="34" fill="#e85c12"/>
    <ellipse cx="-17" rx="24" ry="33" fill="#ff791a"/>
    <ellipse cx="17" rx="24" ry="33" fill="#e96b13"/>
    <ellipse rx="19" ry="33" fill="#ff8c26" stroke="#9c3a12" strokeWidth="2"/>
    <path d="M-30 -9L-13 -19L-9 -2ZM10 -2L13 -19L30 -9ZM0 -3L-5 5L5 5ZM-29 12L-16 17L-12 10L-5 19L5 19L12 10L16 17L29 12Q0 41 -29 12Z" fill="#25100a" stroke="none"/>
    <path d="M-29 -18Q-36 -5 -29 7" fill="none" stroke="#ffd083" strokeWidth="3" strokeLinecap="round"/>
  </g>;
}

export function SplitPumpkin({ x, y }: { x: number; y: number }) {
  const left = useId();
  const right = useId();
  return <g transform={"translate("+x+" "+y+")"} pointerEvents="none" aria-hidden="true">
    <defs><clipPath id={left}><rect x="-50" y="-52" width="50" height="100"/></clipPath><clipPath id={right}><rect x="0" y="-52" width="50" height="100"/></clipPath></defs>
    <g className="cp-pumpkin-split cp-pumpkin-split--left"><g clipPath={"url(#"+left+")"}><PumpkinShape/></g><path d="M0 -33L0 31" stroke="#ffe7a0" strokeWidth="4"/></g>
    <g className="cp-pumpkin-split cp-pumpkin-split--right"><g clipPath={"url(#"+right+")"}><PumpkinShape/></g><path d="M0 -33L0 31" stroke="#ffe7a0" strokeWidth="4"/></g>
    {Array.from({length:8},(_,i)=><circle key={i} className="cp-pumpkin-seed" cx={(i%4-1.5)*9} cy={i<4?-9:10} r="2.7" fill="#fff1b4" style={{"--seed-x":(i%4-1.5)*34+"px","--seed-y":(i<4?-1:1)*47+"px"} as React.CSSProperties}/>)}
  </g>;
}

export function BotecoCan({ title, opened }: { title: string; opened: boolean }) {
  const shortTitle = title.length > 28 ? title.slice(0,25)+"…" : title;
  return <svg aria-hidden="true" viewBox="0 0 340 345" className="cp-theme-can" data-opened={opened}>
    <ellipse cx="170" cy="322" rx="88" ry="10" fill="#191919" opacity=".13"/>
    <g fill="none" stroke="#191919" strokeWidth="2.5" strokeLinecap="round"><path d="M35 70l22 25m-25 0l29-24m-15-8v40m-20-20h40"/><path d="M282 231l22 27m-25-3l27-24m-14-8v40m-20-20h40"/></g>
    <path d="M88 100Q90 78 170 78Q250 78 252 100V298Q248 319 170 320Q90 318 88 298Z" fill="#cd2529" stroke="#191919" strokeWidth="6"/>
    <path d="M90 151Q169 170 250 151V258Q170 277 90 258Z" fill="#f4c328" stroke="#191919" strokeWidth="5"/>
    <ellipse cx="170" cy="99" rx="81" ry="21" fill="#bab8ac" stroke="#191919" strokeWidth="6"/>
    <ellipse cx="170" cy="96" rx="68" ry="12" fill="#e4dfd2" stroke="#827b70" strokeWidth="2"/>
    <ellipse className="cp-can-hole" cx="187" cy="98" rx="22" ry="7.5" fill="#1d1916"/>
    <g className="cp-can-tab"><rect x="135" y="86" width="53" height="18" rx="8" fill="#f7f0e4" stroke="#191919" strokeWidth="3"/><ellipse cx="147" cy="95" rx="7" ry="4" fill="#777367"/><circle cx="179" cy="95" r="3" fill="#191919"/></g>
    <path d="M107 130V287" stroke="#fff" opacity=".27" strokeWidth="9" strokeLinecap="round"/>
    <text x="170" y="139" fill="#fff9ed" textAnchor="middle" fontWeight="800" fontSize="10" letterSpacing="2">EDIÇÃO ESPECIAL</text>
    <text className="cp-boteco-art-letter" x="170" y="205" textAnchor="middle" fill="#c82428" stroke="#191919" strokeWidth="1.2" fontSize="34">BOTECO</text>
    <text x="170" y="234" textAnchor="middle" fill="#124ba3" fontWeight="900" fontSize={shortTitle.length>20?10:shortTitle.length>14?13:17}>{shortTitle}</text>
    <text className="cp-boteco-art-letter" x="170" y="299" textAnchor="middle" fill="#fff8e9" fontSize="22">VAMOS BRINDAR!</text>
    <path d="M270 31Q233 29 205 76M205 76l20-10m-20 10l6-24" stroke="#124ba3" fill="none" strokeWidth="4" strokeLinecap="round"/>
    <g className="cp-can-pop"><path d="M170 4L191 27L231 12L225 41L269 54L234 72L244 95L207 88L170 112L144 88L105 98L117 72L76 56L115 39L104 12L146 29Z" fill="#f4c328" stroke="#191919" strokeWidth="4"/><text className="cp-boteco-art-letter" x="170" y="65" textAnchor="middle" fill="#c82428" stroke="#191919" strokeWidth=".6" fontSize="27">PSSSHH!</text></g>
    {Array.from({length:12},(_,i)=><circle key={i} className="cp-can-bubble" cx={111+i*11} cy={85+(i%3)*5} r={3+i%4} fill="#fff8e9" stroke="#191919" strokeWidth="1.5" style={{"--bubble-x":(i-5.5)*9+"px","--bubble-y":(-49-(i%4)*17)+"px","--bubble-delay":i%3*30+"ms"} as React.CSSProperties}/>)}
  </svg>;
}
