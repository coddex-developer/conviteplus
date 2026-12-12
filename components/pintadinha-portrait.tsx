"use client";

import { useState } from "react";

/** The optional portrait and decorative frame are separate from the original hero. */
export function PintadinhaPortrait({ photo, title, bolo, position }: { photo: string; title: string; bolo: boolean; position: string }) {
  const [failedSource, setFailedSource] = useState("");
  if (failedSource === photo) return null;
  const petals = Array.from({length:8},(_,i)=>i*45);
  const flowers = [[36,39,1.1],[28,147,1],[164,148,1.13]];
  return <figure className="cp-pintadinha-portrait-frame" data-portrait-style={bolo ? "bolo" : "quintal"}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className="cp-pintadinha-portrait" src={photo} alt={`Foto de ${title}`} style={{objectPosition:position}} onError={()=>setFailedSource(photo)} />
    <svg className="cp-pintadinha-frame-art" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      {bolo ? <>
        <path d="M100 17 C118 -2 147 13 148 36 C174 27 190 49 181 70 C203 83 203 112 181 124 C189 150 166 171 146 162 C138 189 111 193 100 175 C82 193 57 186 52 162 C28 171 8 149 19 124 C-3 111 -3 83 19 70 C9 47 29 28 52 36 C55 12 83 -2 100 17 Z M100 29 C61 29 29 59 29 99 C29 138 61 169 100 169 C139 169 171 138 171 99 C171 59 139 29 100 29 Z" fill="#ffce29" fillRule="evenodd" stroke="#e6a014" strokeWidth="3" strokeLinejoin="round"/>
        <path d="M27 69 Q15 52 36 41 M60 28 Q75 12 93 23 M108 23 Q126 11 140 29 M160 42 Q181 43 174 65" fill="none" stroke="#fff9b5" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="100" cy="99" r="72" fill="none" stroke="#fff0a0" strokeWidth="3"/>
        <g transform="translate(100 171)" stroke="#a90d61" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M-7 4 L-27 29 L-10 26 L-5 34 L4 7 M7 4 L27 29 L10 26 L5 34 L-4 7" fill="#ec2585"/>
          <path d="M-6 -5 C-48 -36 -55 -15 -49 4 C-44 24 -21 12 -6 4 Z M6 -5 C48 -36 55 -15 49 4 C44 24 21 12 6 4 Z" fill="#f64aa0"/>
          {[-36,-22,22,36].map((x,i)=><circle key={x} cx={x} cy={i%2?-1:-9} r="3.5" fill="#fff8ed" stroke="none"/>)}
          <path d="M-7 -8 Q0 -13 7 -8 L10 4 Q0 12 -10 4 Z" fill="#ff88c3"/>
        </g>
      </> : <>
        <circle cx="100" cy="99" r="83" fill="none" stroke="#965019" strokeWidth="21"/>
        <circle cx="100" cy="99" r="83" fill="none" stroke="#e9aa50" strokeWidth="16"/>
        <circle cx="100" cy="99" r="90" fill="none" stroke="#ffda80" strokeWidth="2.5"/>
        <circle cx="100" cy="99" r="75" fill="none" stroke="#b96c25" strokeWidth="3"/>
        {[0,60,120,180,240,300].map(angle=><g key={angle} transform={`rotate(${angle} 100 99)`}>
          <path d="M93 18 Q100 23 108 17 M82 12 Q100 6 119 13" fill="none" stroke="#a65a24" strokeWidth="1.5" strokeLinecap="round"/>
          <circle cx="100" cy="16" r="2" fill="#fff0b3"/>
        </g>)}
        {flowers.map(([x,y,scale])=><g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <ellipse cx="-13" cy="8" rx="14" ry="5" fill="#429328" transform="rotate(-30)"/>
          <ellipse cx="12" cy="9" rx="14" ry="5" fill="#73b83c" transform="rotate(32)"/>
          {petals.map(angle=><ellipse key={angle} cx="0" cy="-10" rx="5.2" ry="8.5" fill="#fffdf3" stroke="#e1d6ae" strokeWidth=".6" transform={`rotate(${angle})`}/>)}
          <circle r="6" fill="#ffc32c" stroke="#dd8f19" strokeWidth="1"/>
        </g>)}
        <g transform="translate(155 31) rotate(18)" stroke="#782a91" strokeWidth="2" strokeLinejoin="round">
          <path d="M-4 1 C-35 -33 -44 -4 -24 8 C-40 25 -12 29 -3 10 M4 1 C35 -33 44 -4 24 8 C40 25 12 29 3 10" fill="#ed62bb"/>
          <ellipse cx="-19" cy="-6" rx="7" ry="9" fill="#ffb6e3" stroke="none"/><ellipse cx="19" cy="-6" rx="7" ry="9" fill="#ffb6e3" stroke="none"/>
          <ellipse cx="0" cy="5" rx="5" ry="12" fill="#a35adc"/>
          <circle cx="0" cy="-6" r="7" fill="#bd79ef"/>
          <path d="M-3 -12 Q-12 -26 -18 -19 M3 -12 Q12 -26 18 -19" fill="none" strokeLinecap="round"/>
          <circle cx="-2.5" cy="-7" r="1.3" fill="#fff" stroke="none"/><circle cx="2.5" cy="-7" r="1.3" fill="#fff" stroke="none"/>
        </g>
      </>}
    </svg>
  </figure>;
}
