import { useId } from "react";

export function BotecoStrokes() {
  return <svg aria-hidden="true" className="cp-theme-strokes" viewBox="0 0 340 36" fill="none" strokeLinecap="round">
    <path d="M6 8 Q78 4 150 9 M190 29 Q258 25 334 29" stroke="#ce292b" strokeWidth="4"/>
    <path d="M18 18 Q82 15 144 18 M198 18 Q267 14 322 18" stroke="#f4bf23" strokeWidth="4"/>
    <path d="M6 29 Q79 25 150 29 M190 8 Q267 4 334 9" stroke="#124ba3" strokeWidth="4"/>
    <path d="M170 3L168 33 M155 18L185 17 M160 7L179 29 M180 6L159 29" stroke="#d49a09" strokeWidth="3"/>
  </svg>;
}

export function BotecoArt() {
  return <svg aria-hidden="true" className="cp-theme-art" viewBox="0 0 340 210">
    <g stroke="#1d1a18" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <path d="M26 123Q7 95 20 69Q36 39 76 45Q117 48 133 80L124 112L119 163L104 200H92L92 156L54 151L35 201H23L31 151Z" fill="#f3c125"/>
      <path d="M37 68L53 112M57 61L70 111M77 61L84 112M96 67L99 110" fill="none" strokeWidth="6"/>
      <path d="M206 107L203 71Q225 34 278 30Q322 32 330 66Q336 92 310 113L310 147L329 199H315L291 153L252 158L239 201H225L232 150Z" fill="#124ba3"/>
      <path d="M238 61L248 104M258 49L265 100M280 45L281 100M300 51L294 99" stroke="#f5efdf" strokeWidth="7" fill="none"/>
      <path d="M99 137L93 203H109L129 143M223 144L236 203H252L247 135" fill="#c9282b"/>
      <path d="M91 119L177 95L252 122L164 149Z" fill="#dc302e"/>
      <path d="M91 119L164 149L252 122V137L164 165L91 136Z" fill="#b62224"/>
      <ellipse cx="173" cy="125" rx="43" ry="11" fill="#f3c125"/>
      <g fill="#25211d"><path d="M137 119V88L144 76V61H155V76L163 88V119Z"/><path d="M178 111V78L185 67V49H196V67L203 78V111Z"/></g>
      <path d="M139 99H161M180 91H201" stroke="#e83830" strokeWidth="9"/>
      <path d="M211 122L214 97H236L239 122Z" fill="#f4c328"/><path d="M214 97L212 89H238L236 97Z" fill="#fff8e9"/>
      <path d="M102 35L122 39L137 18L147 42L177 25L171 50L193 67L160 68L144 90L131 70L103 75L116 54Z" fill="#1d1a18"/>
    </g>
    <g fill="#f4c328" className="cp-boteco-art-letter" fontSize="13" textAnchor="middle" transform="rotate(-8 144 52)"><text x="145" y="48">BORA</text><text x="145" y="62">BRINDAR!</text></g>
    <g stroke="#1d1a18" strokeWidth="2" strokeLinecap="round"><path d="M15 17l22 25m-23-3l25-21m-13-8l0 40m-20-20l40 0"/><path d="M313 154l22 23m-25-1l26-22m-13-6l0 35m-18-19l35 0"/></g>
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
