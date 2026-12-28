import {useId} from 'react'

type Kind = 'strategy' | 'product' | 'media' | 'partners'

// Tiny enamel objects. Unique gradients allow several badges in the same document.
export default function CabinetGlyph({kind}:{kind:Kind}) {
 const id='lg'+useId().replace(/[^a-zA-Z0-9_-]/g,'')
 const paint=(name:string)=>'url(#'+id+name+')'
 const tones={
   strategy:['#83a3c6','#416799','#233d64'], product:['#90b8a8','#547c6e','#31594b'],
   media:['#eca790','#c8735f','#9a4f40'],partners:['#b8a9cd','#8a78a8','#60537c']
 }[kind]
 return <span className="lc-icon lc-relief" aria-hidden="true">
   <svg className="lc-glyph" viewBox="0 0 64 58" fill="none" focusable="false" aria-hidden="true">
     <defs>
       <linearGradient id={id+'body'} x2=".8" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={tones[0]}/><stop offset=".52" stopColor={tones[1]}/><stop offset="1" stopColor={tones[2]}/></linearGradient>
       <linearGradient id={id+'milk'} x2=".72" y2="1"><stop stopColor="#fffefa"/><stop offset=".65" stopColor="#f2e9d8"/><stop offset="1" stopColor="#d7c7aa"/></linearGradient>
       <linearGradient id={id+'rim'} x2=".5" y2="1"><stop stopColor="#f5dcad"/><stop offset=".48" stopColor="#d4ae75"/><stop offset="1" stopColor="#997957"/></linearGradient>
     </defs>
     <ellipse cx="33" cy="50.7" rx="20" ry="3" fill="#40372e" opacity=".11"/>
     {kind==='strategy'&&<>
       <g transform="rotate(-13 32 30)">
        <path d="M29 12v-2a3.1 3.1 0 016.2 0v2" stroke="#766446" strokeWidth="2.6"/>
        <ellipse cx="32" cy="31.2" rx="21.4" ry="19.6" fill={tones[2]}/>
        <ellipse cx="32" cy="28.4" rx="21.4" ry="19" fill={paint('body')} stroke={tones[2]} strokeWidth="1.1"/>
        <ellipse cx="32" cy="28.3" rx="16.9" ry="15" fill={paint('milk')} stroke={paint('rim')} strokeWidth="1.9"/>
        <path d="M32 15.3v2.3m0 22v2.3M17.3 28.4h2.5m24.5 0h2.5" stroke="#5d6875" strokeWidth="1.45" strokeLinecap="round"/>
        <path d="M39 18l-3.1 13.3-7.4-5.3z" fill="#c45245"/><path d="m25 39 3.5-13 7.4 5.3z" fill="#36587c"/>
        <circle cx="32.3" cy="28.6" r="2.4" fill="#fff3d3" stroke="#8f7759" strokeWidth=".95"/>
        <path d="M14.4 24.7c2.8-7.3 9-12.1 16-12.4" stroke="#fff9ee" strokeWidth="1.2" strokeLinecap="round" opacity=".77"/>
       </g>
     </>}
     {kind==='product'&&<>
       <path d="m5 17 20-6 10 5 19-1 6 25-22 8-7-2L10 48z" fill={tones[2]} stroke={tones[2]} strokeWidth="1.2" strokeLinejoin="round"/>
       <path d="m5 15 21-5 9 5 18-3.1L59 37l-21 8.2-7-2.7-21 3.8z" fill={paint('body')} stroke={tones[2]} strokeWidth="1.2" strokeLinejoin="round"/>
       <path d="M8.2 15.1c7-3.8 15.3-6.1 23.8-1.6l3.2 26c-7.3-4.1-15.5-1-22.8 1.4z" fill={paint('milk')} stroke="#baa98e" strokeWidth=".9"/>
       <path d="M32 13.5c4.2-4.2 9.8-6.7 18.5-7.1l5.8 25.8c-7.4.4-15.6 3.7-21.1 7.3z" fill={paint('milk')} stroke="#bcae93" strokeWidth=".9"/>
       <path d="M14 19c4.4-1.8 9.4-2.6 13-1.2m-11.9 6.1c4-1.5 8.2-2.6 11.6-1.6m-10.4 6.5c3-.9 6.3-1.9 9.5-1.8M37 18.1c2.7-1.9 6.1-3.2 10.1-3.9m-9.2 8.8c2.9-1.9 5.9-3.1 10.1-3.8" stroke="#ad9e84" strokeWidth="1.3" strokeLinecap="round" opacity=".8"/>
       <path d="M41.4 9.2l2.2 10.2 2-2.3 2.4.6-2-9.7" fill="#c56855"/>
     </>}
     {kind==='media'&&<>
       <g transform="rotate(-12 33 29)">
        <path d="m21 33 5.3 14.4c.5 1.3 1.6 1.9 3.1 1.5l4.3-1.4-5.9-14z" fill="#414b65" stroke="#34405c" strokeWidth="1.2" strokeLinejoin="round"/>
        <path d="M11 25h13v13H11c-2.2 0-3.6-2.7-3.6-6.6S8.8 25 11 25Z" fill={paint('rim')} stroke="#947957" strokeWidth="1.2"/>
        <path d="M18 22c11.1.1 19.2-2.7 28-10.1l5.6 30.7C40 36.3 30 34.8 18 36.5c-3.3-1.5-4-10.3 0-14.5Z" fill={paint('body')} stroke={tones[2]} strokeWidth="1.3"/>
        <ellipse cx="48.2" cy="27.2" rx="7.5" ry="16.8" fill={paint('milk')} stroke={tones[2]} strokeWidth="1.55"/>
        <ellipse cx="48.5" cy="27.2" rx="4.3" ry="12.8" fill={paint('body')}/><path d="M45 25.1c2 .3 3.6 1.6 4.5 3.3-1.4 1.6-2.4 1.8-4 2" fill="#744b44"/>
        <path d="M20 24.6c5.1.1 10.3-.9 15.5-2.8" stroke="#ffe0cc" strokeWidth="1.6" strokeLinecap="round"/>
       </g>
     </>}
     {kind==='partners'&&<>
       <g transform="rotate(-32 32 29)" strokeWidth="7.6">
        <rect x="7" y="21.1" width="31" height="14.8" rx="7.4" stroke="#65567b" transform="translate(0 2.5)"/>
        <rect x="7" y="21.1" width="31" height="14.8" rx="7.4" stroke={paint('body')}/>
        <rect x="28" y="21.1" width="29" height="14.8" rx="7.4" stroke="#8f7755" transform="translate(0 2.5)"/>
        <rect x="28" y="21.1" width="29" height="14.8" rx="7.4" stroke={paint('rim')}/>
        <path d="M21 21.1h9.5q7 0 7.4 6.4" stroke={tones[1]} strokeLinecap="round"/>
        <path d="M9.8 25.9c.7-2.5 2.5-4.3 5.6-4.8h14.8M40 21.1h8.5" stroke="#fff5ec" strokeOpacity=".78" strokeWidth="1.35" strokeLinecap="round"/>
       </g>
     </>}
   </svg>
 </span>
}
