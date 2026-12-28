import { useId } from 'react'

/** In-house miniature: cloth binding, ivory stock and a lacquered mortarboard. */
export default function StudyStillLife() {
  const uid = useId()
  const paint = (k: string) => 'url(#' + uid + k + ')'
  const grad = (k: string, c: string[], x2 = '100%', y2 = '100%') => (
    <linearGradient id={uid + k} x1="0%" y1="0%" x2={x2} y2={y2}>
      {c.map((v, i) => <stop key={i} offset={i / (c.length - 1)} stopColor={v} />)}
    </linearGradient>
  )
  return <svg className="lgg-study-still-life" viewBox="0 0 300 160" aria-hidden="true" focusable="false"
    style={{ display: 'block', width: '100%', height: 'auto', maxWidth: '100%', pointerEvents: 'none' }}>
    <defs>
      <radialGradient id={uid+'shadow'}>
        <stop stopColor="#443D57" stopOpacity=".33"/><stop offset=".56" stopColor="#655663" stopOpacity=".13"/><stop offset="1" stopColor="#756770" stopOpacity="0"/>
      </radialGradient>
      {grad('cloth',['#6489D5','#3D61AD','#263F86'])}
      {grad('spine',['#324388','#5269AA','#293876'],'96%','28%')}
      {grad('paper',['#FCF2D8','#E8DABD','#C7B79B'],'95%','25%')}
      {grad('cream',['#FFF9E6','#F2E5C5','#D9C79F'])}
      {grad('linen',['#BDAA83','#E5D1A8','#FAEBC7'],'100%','20%')}
      {grad('lid',['#7297E9','#4E70C2','#263D8C'],'87%','100%')}
      {grad('silk',['#111D53','#4B61A5','#253474','#162358'],'100%','12%')}
      {grad('ribbon',['#FFD4BE','#E57D65','#C65B4F'],'85%','90%')}
    </defs>
    {/* Directional contact shadow; gradient only, no expensive blur filter. */}
    <ellipse cx="153" cy="135" rx="118" ry="17" fill={paint('shadow')} transform="rotate(-3 153 135)"/>
    <ellipse cx="158" cy="135" rx="78" ry="9" fill={paint('shadow')}/>
    {/* Lower book: protruding boards, sewn spine and exposed signatures. */}
    <path d="M56 113L135 83 239 110Q241 111 238 113L162 146Q160 147 157 146L55 118Q51 116 56 113Z" fill="#192B68"/>
    <path d="M57 110L135 81 239 108 160 142Z" fill="#5673B2"/>
    <path d="M160 130L236 99 236 111 160 144Z" fill={paint('paper')}/>
    <g fill="none" stroke="#B29F83" strokeWidth=".65" opacity=".8">
      <path d="M163 134.5l69-28.7m-68 31.7 58-24.1m-56 26.5 68-28.1"/>
    </g>
    <path d="M55 100L158 128Q162 129 162 133L161 143Q161 146 157 145L55 117Q51 116 52 112L52 104Q52 101 55 100Z" fill={paint('spine')}/>
    <path d="M54 101L134 69Q135 68.5 138 69L239 95Q243 96 239 98L162 131Q160 132 157 131L54 103Q51 102 54 101Z" fill={paint('cloth')}/>
    <path d="M55 103L159 131 239 97M55 116L158 144" stroke="#839BD0" strokeWidth=".85" fill="none"/>
    <path d="M65 107v8m3-7v8m76 12v8m3-7v8" stroke="#A8B5D3" strokeWidth=".9" opacity=".8"/>
    {/* A woven bookmark creases over the fore-edge and casts a narrow shadow. */}
    <path d="M185 123L196 119 197 133 193 131 187 137Z" fill="#2C3162" opacity=".28"/>
    <path d="M183 122L193 118 194 132 189 130 184 136Z" fill={paint('ribbon')}/>
    <path d="M185 122L186 131" stroke="#FFCAB3" strokeWidth=".8" fill="none"/>
    {/* A smaller warm linen volume, rotated slightly on the lower book. */}
    <path d="M68 97L139 73 228 98 155 127Z" fill="#17254F" opacity=".35"/>
    <path d="M66 94L137 68 229 94Q231 95 228 97L158 124Q156 125 153 124L66 98Q63 97 66 94Z" fill="#AF986F"/>
    <path d="M157 111L227 87 226 95 157 122Z" fill={paint('paper')}/>
    <path d="M160 115L222 92m-60 25 41-15" stroke="#AE9771" strokeWidth=".6" fill="none"/>
    <path d="M66 83L155 108Q159 109 159 112L158 121Q158 124 154 123L66 98Q63 97 63 94L63 87Q63 84 66 83Z" fill={paint('linen')}/>
    <path d="M65 83L135 57Q137 56 139 57L229 83Q232 84 229 86L158 112Q155 113 153 112L65 86Q62 85 65 83Z" fill={paint('cream')}/>
    <path d="M67 86L154 111 228 85M67 96l87 25" stroke="#FFFAE3" strokeWidth=".85" fill="none"/>
    <path d="M92 93.5l29 8.3m-28.8-6.2 17 4.8" stroke="#AD9570" strokeWidth="1.1" strokeLinecap="round"/>
    {/* Cap: broad facets reflect a single soft light from upper left. */}
    <ellipse cx="154" cy="82" rx="53" ry="11" fill={paint('shadow')}/>
    <path d="M116 55Q150 68 185 54L183 76Q176 82 166 82Q155 83 148 88Q137 78 121 77Z" fill={paint('silk')}/>
    <path d="M121 71Q138 73 148 82Q166 76 184 72L183 76Q162 80 148 88Q138 80 121 77Z" fill="#1C2A61"/>
    <path d="M122 72Q140 75 148 82.4Q165 75.6 182 73" fill="none" stroke="#7685B7" strokeWidth=".7"/>
    <path d="M87 49L149 22 219 45 219 49 155 77 87 53Z" fill="#22366C"/>
    <path d="M87 49L149 22Q150 21.6 152 22L219 45 155 73Z" fill={paint('lid')}/>
    <path d="M90 49L150 23.2 216 45.1M91 50.5L155 72.6" stroke="#AFC9F2" strokeWidth=".8" fill="none"/>
    <path d="M155 73L219 45 219 49 155 77Z" fill="#30427F"/>
    <path d="M153 48Q172 52 197 60Q203 62 203 71L202 78" stroke="#1D295B" strokeWidth="2.7" fill="none" opacity=".45"/>
    <path d="M153 46.5Q173 51.5 197 58.8Q201.5 60.2 201.5 68.5L201 78" stroke="#EE927C" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
    <ellipse cx="153.5" cy="47" rx="3.1" ry="1.7" fill="#27396F"/>
    <ellipse cx="153" cy="46" rx="3.1" ry="1.6" fill="#9DB6E6"/>
    <path d="M201 75.5c2.6.1 3.8 2.8 3.5 5.3l3.2 11Q204 95.7 197 95q2.2-6 2.6-13.6c-1.6-1.6-1.5-4.9 1.4-5.9Z" fill={paint('ribbon')}/>
    <path d="M199.7 81l4.7-.7m-2.7 3.2-1.2 9.2m3-9.3 1.2 8.7" fill="none" stroke="#FAC2A4" strokeWidth=".8"/>
  </svg>
}
