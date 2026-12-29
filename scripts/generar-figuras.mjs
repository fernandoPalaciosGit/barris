// Dibuja las figuras del mar como grabados: contorno, tinta y rayado de buril recortado a cada forma.
// Uso: node scripts/generar-figuras.mjs. Las clases (cerdo, aguja, aire…) son las partes que mueve mar.css.
import { writeFileSync } from 'node:fs'

const SALIDA = new URL('../src/leyendas/dibujos/', import.meta.url)
const T='#33241a',P='#f4e8cb',O='#dcbf86',R='#a5432e',N='#3d322c',V='#7f9a86'
let n=0,pre='x'
const f=x=>+x.toFixed(1)
// Rayado de buril: líneas algo curvas, recortadas a la figura y a su zona de sombra
const raya=(d,zona,{a=45,p=3.2,w=.9,c=T,o=.85,comba=0}={})=>{const i=`${pre}${n++}`,j=`${pre}${n++}`;let L='';for(let y=-240;y<=240;y+=p)L+=`M-240 ${f(y)}Q0 ${f(y+comba)} 240 ${f(y)}`
return `<clipPath id="${i}"><path d="${d}"/></clipPath><clipPath id="${j}"><path d="${zona||d}"/></clipPath><g clip-path="url(#${i})"><g clip-path="url(#${j})"><path transform="translate(120 100) rotate(${a})" d="${L}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/></g></g>`}
const forma=(d,fill,sombras=[],w=2)=>`<path d="${d}" fill="${fill}"/>${sombras.map(([z,o])=>raya(d,z,o)).join('')}<path d="${d}" fill="none" stroke="${T}" stroke-width="${f(w*.78)}" stroke-linejoin="round" stroke-linecap="round"/>`
const l=(d,w=1.1,c=T,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`
const agua=(x0,x1,y)=>{let s='';for(let k=0;k<3;k++){let d='';for(let x=x0+k*9;x<x1-k*9-14;x+=22+k*6)d+=`M${x} ${y+k*6}q5 -5 11 -1.500q4 2.500 8 .5`;s+=l(d,1.7-k*.35,P,`opacity="${.95-k*.25}"`)}return `<g class="agua">${s}</g>`}
const svg=(id,cuerpo,vb='0 0 240 200')=>{writeFileSync(new URL(`${id}.svg`, SALIDA),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${cuerpo}</svg>`)}
const rect=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h${-w}Z`

// 1. Vapor de ruedas, hacia 1838
pre='v';n=0
{const casco='M26 116C70 127 150 129 216 113L219 118C216 132 212 144 204 152H62C44 147 33 132 26 116Z'
const cerdo=(x,y,k)=>`<g class="cerdo c${k}">${forma(`M${x-8} ${y+16}C${x-11} ${y+4} ${x-7} ${y-4} ${x} ${y-4}S${x+11} ${y+4} ${x+8} ${y+16}Z`,'#e6b9a0',[[rect(x+2,y-6,10,24),{a:70,p:2.2,w:.7}]],1.3)}${forma(`M${x-6} ${y-2}q-6 -1 -7 5q5 1 7 -1ZM${x+6} ${y-2}q6 -1 7 5q-5 1 -7 -1Z`,'#d79c83',[],1.1)}${forma(`M${x-4} ${y+6}a4 3 0 1 0 8 0a4 3 0 1 0 -8 0Z`,'#f0cdb8',[],1)}${l(`M${x-1.500} ${y+5.500}v1M${x+1.500} ${y+5.500}v1M${x-4} ${y+1}h1M${x+3} ${y+1}h1`,1.3)}</g>`
const palo=(x,y)=>l(`M${x} 122L${x+2} ${y}`,2.2)
let s=`<g class="humo">${forma('M112 40C100 38 101 26 111 27C108 15 124 11 128 20C134 9 150 13 148 23C160 18 170 27 163 34C176 33 181 44 169 47C160 51 150 45 144 44C136 50 124 46 121 42C119 46 115 44 112 40Z',P,[['M100 34H190V60H100Z',{a:12,p:2.6,w:.8,comba:16,o:.7}]],1.5)}${l('M118 30q5 -6 9 0M136 25q6 -5 9 2M152 33q6 -4 9 2M130 37q5 -4 9 1',1)}</g>`
s+=palo(64,22)+palo(160,30)+palo(194,46)
// jarcias
s+=l('M65 24L24 114M65 24L4 101M65 24L46 119M65 24L56 121M65 24L84 123M161 32L128 122M161 32L148 123M161 32L176 121M195 48L180 120M195 48L210 116M65 24L161 34M161 34L195 50',.75)
let esc='';for(let y=50;y<116;y+=8)esc+=`M${f(65-(y-24)*.19)} ${y}L${f(65+(y-24)*.19)} ${y}`;for(let y=60;y<116;y+=8)esc+=`M${f(161-(y-32)*.15)} ${y}L${f(161+(y-32)*.16)} ${y}`;s+=l(esc,.6)
// vergas con vela recogida y vela al viento
s+=forma('M42 40C52 36 78 36 90 41C86 52 87 62 92 72C78 66 52 66 38 71C44 60 45 50 42 40Z',P,[['M70 30H100V80H70Z',{a:86,p:2.8,w:.8,comba:10}],['M36 60H96V76H36Z',{a:4,p:2.4,w:.7,comba:-6}]],1.5)+l('M38 39L94 40M34 72L96 73',2.2)
s+=forma('M163 44C176 50 186 62 189 78L190 104C180 100 170 100 163 103Z',P,[['M163 74H196V110H163Z',{a:60,p:2.8,w:.8}]],1.5)+forma('M197 58C208 66 216 78 219 98C210 95 203 96 197 98Z',P,[['M205 60H222V104H205Z',{a:60,p:2.8,w:.8}]],1.4)
// bauprés y foque
s+=l('M30 117L2 100',2.4)+forma('M60 34C46 58 28 84 8 101C28 98 46 100 58 106Z',P,[['M34 60L62 30V110H40Z',{a:112,p:3,w:.8}]],1.4)
// chimenea
s+=forma('M112 50h15l2 74h-18Z',N,[['M112 50h7v74h-9Z',{a:0,p:2.6,w:.8,c:P,o:.55}]],1.8)+forma('M110 47h19v7h-19ZM111 64h17v5h-17Z',R,[],1.4)
s+=[142,158,174,190].map((x,k)=>cerdo(x,104,k)).join('')
s+=forma(casco,O,[['M20 130H222V156H20Z',{a:2,p:2.5,w:.9,comba:-10}],['M150 110H222V156H150Z',{a:55,p:3,w:.8}],['M26 112L70 112L74 156H26Z',{a:-50,p:3.4,w:.8}]],2.2)
s+=l('M29 121C80 133 160 134 217 119',3,P)+l('M29 121C80 133 160 134 217 119',.8)+l('M34 128C84 139 160 140 214 126',1)
let v='';for(let x=48;x<92;x+=9)v+=`M${x} ${f(126+(x-48)*.05)}v3.500`;for(let x=156;x<210;x+=9)v+=`M${x} ${f(129-(x-156)*.1)}v3.500`;s+=l(v,2)
// tambor de la rueda
s+=forma('M92 152A29 29 0 0 1 150 152Z',P,[['M121 118H156V156H121Z',{a:50,p:2.8,w:.8}]],2.2);let rr='';for(let a=15;a<180;a+=15){const c=Math.cos(a*Math.PI/180),q=Math.sin(a*Math.PI/180);rr+=`M${f(121+10*c)} ${f(152-10*q)}L${f(121+25*c)} ${f(152-25*q)}`}
s+=l(rr,1.1)+l('M96 152A25 25 0 0 1 146 152M111 152A10 10 0 0 1 131 152',1.2)+forma('M116 152a5 5 0 0 1 10 0Z',R,[],1)
s+=`<g class="flama">${forma('M196 46C206 42 210 50 222 44C220 50 221 54 224 58C212 60 206 54 196 57Z',R,[],1.2)}</g>`
svg('vapor',s+agua(20,232,156))}

// 2. La capa de san Ramón
pre='c';n=0
{let s=l('M150 24L142 150',3.2,'#6b4a2c')+l('M150 24L142 150',.8)
const vela='M150 30C182 40 206 72 204 118C190 108 164 108 146 122C154 92 155 60 150 30Z'
s+=forma(vela,N,[[null,{a:64,p:4,w:.9,c:P,o:.5,comba:26}],['M150 80H210V126H150Z',{a:20,p:4,w:.8,c:P,o:.35}]],2.2)+l('M154 40C178 56 192 82 194 112M152 54C168 70 176 90 176 109',1,P,'opacity=".6"')
// hábito
s+=forma('M94 66C80 74 74 100 70 146C88 153 116 153 130 146C128 112 124 80 112 68Z',P,[['M106 60H134V156H106Z',{a:82,p:2.7,w:.8,comba:8}],['M66 118H90V156H66Z',{a:98,p:3,w:.7}]],2)
s+=l('M96 82C92 104 88 126 86 148M104 80C104 104 102 128 101 150M112 84C116 106 116 128 116 149',1.1)
s+=forma('M92 68C82 76 76 92 72 116C66 114 62 112 60 108C64 88 74 70 90 62Z',N,[[null,{a:70,p:3.4,w:.8,c:P,o:.45}]],1.8)
// brazo y mano al bastón
s+=forma('M108 74C122 74 134 78 146 82L145 92C130 94 116 96 106 94Z',P,[['M104 85H150V100H104Z',{a:8,p:2.2,w:.8}]],1.7)+forma('M143 81q8 0 8 6t-8 6q-5 -6 0 -12Z','#e3bd97',[],1.4)
// cabeza de perfil, con tonsura y nimbo
s+=`<circle cx="103" cy="46" r="21" fill="none" stroke="${O}" stroke-width="2.200"/><circle cx="103" cy="46" r="18" fill="none" stroke="${O}" stroke-width=".8"/>`
s+=forma('M93 60C90 50 92 36 103 34C113 34 116 41 115 46L119 52L115 54C116 60 112 63 107 62L108 70H94Z','#e3bd97',[['M90 32H101V72H90Z',{a:60,p:2.4,w:.7}]],1.7)+forma('M92 52C88 42 94 33 103 33C100 38 99 42 99 47C97 47 96 50 96 53Z','#5d4531',[],1.2)+l('M110 47h2.500M111 58h3',1.4)
s+=forma('M88 66C94 60 110 62 114 70C108 78 94 78 86 74Z',P,[['M86 68H116V80H86Z',{a:20,p:2.2,w:.7}]],1.6)
// la capa, tendida sobre el agua
s+=forma('M34 134C52 146 76 142 100 147C132 153 170 150 214 130C210 150 194 166 168 166C140 170 116 163 92 167C62 168 40 156 34 134Z',N,[['M30 150H216V172H30Z',{a:4,p:3,w:.9,c:P,o:.5,comba:-12}],['M30 130H90V172H30Z',{a:60,p:4,w:.8,c:P,o:.4}]],2.2)+l('M40 141C62 153 84 149 104 154C138 160 174 156 206 139',1.1,P,'opacity=".7"')
svg('capa',s+agua(24,226,168))}

// 3. Monoplano de 1916, en escorzo
pre='a';n=0
{let s=''
const ala=(d,cost,z)=>forma(d,P,z,1.9)+l(cost,.8)
const cost=(a,b,c,e,k)=>{let r='';for(let i=1;i<k;i++){const t=i/k;r+=`M${f(a[0]+(b[0]-a[0])*t)} ${f(a[1]+(b[1]-a[1])*t)}L${f(c[0]+(e[0]-c[0])*t)} ${f(c[1]+(e[1]-c[1])*t)}`}return r}
s+=ala('M146 84L176 80C190 62 204 42 210 30C202 24 190 24 182 27C170 46 156 66 146 84Z',cost([176,80],[208,29],[146,84],[183,27],8),[['M140 20H176L150 90H140Z',{a:30,p:3,w:.7}]])
// estabilizador lejano, fuselaje
s+=forma('M44 101L62 99L74 84L60 83Z',P,[],1.5)
s+=forma('M34 106C80 92 130 80 184 76C198 75 207 81 208 89C207 99 198 104 186 105C136 110 84 111 36 110Z',O,[['M30 98H212V114H30Z',{a:-3,p:2.3,w:.8,comba:6}],['M176 70H212V108H176Z',{a:80,p:3,w:.8}]],2.2)
let ce='';for(let x=60;x<134;x+=15)ce+=`M${x} ${f(106.500-(x-34)*.2)}L${x+13} 109M${x} 110L${x+13} ${f(104-(x-34)*.2)}M${x} ${f(106.500-(x-34)*.2)}V110`;s+=l(ce,.8)
// piloto
s+=forma('M140 84C139 72 144 65 151 65C158 65 161 72 159 82Z','#6b4a2c',[['M150 60H164V86H150Z',{a:70,p:2.2,w:.7}]],1.6)+forma('M154 68q8 0 7 7q-4 3 -8 1Z','#e3bd97',[],1.2)+`<g class="bufanda">${forma('M143 78C130 72 124 80 112 74C116 82 128 88 142 84Z',R,[],1.2)}</g>`
s+=forma('M130 86C142 80 160 78 170 79C162 86 146 90 132 91Z',O,[],1.4)
// ala cercana
s+=ala('M134 101L170 98C156 122 138 146 126 160C112 163 98 162 88 158C104 142 122 120 134 101Z',cost([170,98],[126,160],[134,101],[88,158],9),[['M84 130L134 101L112 166H84Z',{a:-35,p:2.8,w:.8}]])
s+=l('M150 60L150 82M150 60L200 34M150 60L176 44M150 60L118 140M150 60L104 158',.7)
// timón
s+=forma('M34 110C22 104 18 86 26 74C38 78 48 92 50 104Z',P,[['M16 88H52V112H16Z',{a:60,p:2.6,w:.8}]],1.8)+forma('M46 109L70 108L58 128L36 127Z',P,[['M34 116H72V130H34Z',{a:-20,p:2.6,w:.8}]],1.6)
// tren
s+=l('M168 104L160 134M186 104L186 136M168 104L186 136M186 104L160 134',1.8)
for(const [x,y] of [[160,136],[188,138]])s+=`<ellipse cx="${x}" cy="${y}" rx="8" ry="11" fill="${P}" stroke="${T}" stroke-width="2.200"/><ellipse cx="${x}" cy="${y}" rx="1.800" ry="2.500" fill="${T}"/>`+l(`M${x-7} ${y}h14M${x} ${y-10}v20M${x-5} ${y-7}l10 14M${x+5} ${y-7}l-10 14`,.6)
s+=`<g class="helice"><ellipse cx="211" cy="89" rx="5" ry="31" fill="${P}" opacity=".45"/>${l('M211 60C206 72 214 80 211 89C208 98 216 108 211 118',2.6,'#6b4a2c')}</g>`+`<circle cx="210" cy="89" r="3.500" fill="${R}" stroke="${T}" stroke-width="1.200"/>`
svg('avion',`<g class="aire">${s}</g>`)}

// 4. Serpiente de mar de sa Dragonera
pre='d';n=0
{const esc=(d,x0,y0,x1,y1,k=8)=>{const i=`${pre}${n++}`;let q='';for(let y=y0,j=0;y<y1;y+=k*.62,j++)for(let x=x0+(j%2?k/2:0);x<x1;x+=k)q+=`M${f(x)} ${f(y)}q${k/2} ${f(k*.7)} ${k} 0`;return `<clipPath id="${i}"><path d="${d}"/></clipPath><g clip-path="url(#${i})">${l(q,.75)}</g>`}
const lomo=(d,x,w,cresta,z)=>forma(cresta,R,[[null,{a:80,p:3,w:.7}]],1.4)+`<path d="${d}" fill="${V}"/>`+esc(d,x,70,x+w,160)+forma(d,'none',[z],2.2)
let s=''
// cola
s+=lomo('M196 154C198 134 206 122 216 112C214 104 220 98 230 96C226 104 228 112 222 118C216 128 214 142 214 154Z',190,44,'M214 114C206 104 212 92 222 86C222 94 232 90 238 90C234 98 236 106 224 112Z',['M206 110H232V156H206Z',{a:60,p:2.8,w:.8}])
s+=lomo('M146 154C146 122 156 106 170 106S194 122 194 154H180C180 134 178 124 170 124S160 134 160 154Z',142,56,'M150 124L144 112L156 113L156 100L167 106L173 95L180 107L191 104L188 118L197 122L190 132Z',['M172 100H196V156H172Z',{a:60,p:2.8,w:.8}])
s+=lomo('M84 154C82 112 96 88 114 88S146 112 142 154H126C128 126 124 110 114 110S100 126 102 154Z',80,66,'M88 116L78 104L92 104L89 90L103 94L107 80L117 91L129 83L130 97L143 97L137 110L148 116L140 126Z',['M118 84H146V156H118Z',{a:60,p:2.8,w:.8}])
// cuello y cabeza
const cu='M46 154C38 126 42 104 56 90C62 84 62 76 58 70L82 58C92 76 86 94 76 106C66 118 66 136 70 154Z'
s+=forma('M80 58L96 56L88 68L101 72L89 80L99 90L85 92L92 104L78 104L82 114L70 116Z',R,[[null,{a:20,p:3,w:.7}]],1.4)+`<path d="${cu}" fill="${V}"/>`+esc(cu,36,56,94,156)+forma(cu,'none',[['M66 50H96L80 156H60Z',{a:70,p:2.6,w:.8}]],2.2)
let vi='';for(let i=0;i<8;i++)vi+=`M${f(44+Math.abs(i-3)*1.2)} ${146-i*8}q8 3 ${12-i*.3} -1`;s+=l(vi,1.1,P)
const ca='M88 62C84 46 70 40 58 42C48 42 42 48 32 50C22 50 14 54 11 60C14 65 22 66 30 66C24 70 18 72 15 76C26 82 44 80 56 76C68 80 84 76 88 62Z'
s+=forma('M66 44C70 30 82 24 92 26C86 32 86 40 82 50ZM56 42C56 30 64 22 72 20C70 28 72 36 70 44Z',O,[[null,{a:40,p:2.6,w:.7}]],1.5)
s+=forma(ca,V,[['M54 58H92V84H40Z',{a:50,p:2.6,w:.8}],['M10 60H60V84H10Z',{a:4,p:2.4,w:.7}]],2)+forma('M30 66C38 66 46 66 52 63L50 71C40 74 28 76 18 75C22 72 26 70 30 66Z',R,[],1.2)+l('M34 66l1.500 4M40 66l1.500 3.500M46 65l1 3.500M26 74l2 -3.500M34 74l1.500 -3.500M42 73l1 -3',1.4,P)
s+=`<g class="ojo"><path d="M50 55C53 50 60 49 64 52C60 56 55 57 50 55Z" fill="${O}" stroke="${T}" stroke-width="1.300"/><ellipse cx="57" cy="53" rx="1.200" ry="2.600" fill="${T}"/></g>`+l('M47 52C52 46 61 45 67 50M17 58q2 -2 4 -.5',1.6)+`<g class="lengua">${l('M22 71C12 72 8 68 2 72M8 70.500L3 66',1.700,R)}</g>`
// y lo que era de verdad: una lagartija al sol
let g=forma('M58 150C62 128 84 118 112 122C140 112 182 116 200 134C212 142 212 152 206 156H62Z',O,[['M120 110H214V160H120Z',{a:52,p:2.8,w:.8}],['M50 142H214V160H50Z',{a:3,p:2.4,w:.7}]],2)
const cuerpo='M84 96C80 88 86 80 98 80C108 78 116 82 122 88C138 84 154 90 164 100C180 110 196 108 204 94C208 86 204 80 200 82C210 72 218 84 214 98C206 120 180 126 158 116C144 116 130 114 120 106C108 108 90 108 84 96Z'
for(const d of ['M122 104C116 112 118 118 110 124M110 124l-7 1M110 124l-4 5M110 124l1 6','M150 112C152 120 148 124 154 130M154 130l-5 4M154 130l1 6M154 130l6 3','M130 90C130 82 124 80 126 74M126 74l-5 -3M126 74l1 -6M126 74l5 -4','M156 96C162 90 160 86 166 82M166 82l-1 -6M166 82l5 -4M166 82l6 1'])g+=l(d,4.6)+l(d,2.4,V)
g+=`<path d="${cuerpo}" fill="${V}"/>`+esc(cuerpo,80,76,216,124,6)+forma(cuerpo,'none',[['M100 100H214V126H90Z',{a:40,p:2.6,w:.8}]],2)+`<circle cx="95" cy="88" r="2.200" fill="${T}"/>`+l('M84 97q7 3 14 1',1.2)
svg('dragon',`<g class="serpiente">${s}</g><g class="lagartija">${g}</g>${agua(30,240,156)}`)}

// 5. Barco de Metelo, forrado de pieles
pre='h';n=0
{let s=''
s+=l('M126 18V120',3.4,'#6b4a2c')+l('M126 18V120',.8)+l('M126 20L22 112M126 20L214 100M126 20L88 116M126 20L164 116',.8)
const ve='M74 32C104 27 150 27 180 32C172 52 174 74 184 92C150 84 104 84 68 92C80 74 82 52 74 32Z'
s+=forma(ve,P,[['M140 26H190V96H140Z',{a:86,p:2.9,w:.8,comba:-14}],['M64 76H190V96H64Z',{a:2,p:2.6,w:.7,comba:-8}]],2)
s+=`<g opacity=".9">${forma('M100 30C104 48 104 68 98 86L108 85C113 68 113 48 110 29ZM144 29C141 48 142 68 147 85L157 87C151 68 150 48 154 30Z',R,[[null,{a:86,p:3,w:.6}]],1)}</g>`+l('M70 31H184',3)+l('M74 46H180M76 60H178M74 74H182M90 30L86 88M126 28V84M166 30L172 89',.6)
// remos detrás de las pieles
let re='';for(let x=66;x<186;x+=13)re+=`M${x} 136L${x-16} 168`;s+=`<g class="remos">${l(re,2.6,'#6b4a2c')}${l(re,.7)}</g>`
const ca='M10 130C18 138 26 138 34 132C36 118 30 110 26 104C40 108 50 118 60 122H186C202 120 212 104 210 88C208 78 198 76 194 83C200 66 222 70 222 90C224 124 206 150 182 154H54C36 154 20 146 10 130Z'
s+=forma(ca,O,[['M10 138H224V158H10Z',{a:2,p:2.5,w:.9,comba:-8}],['M176 70H226V156H176Z',{a:55,p:3,w:.8}]],2.3)+l('M44 134C90 140 160 140 200 130M52 144C96 149 160 149 194 142',1.1)
// pieles tendidas sobre la borda
const pi=(x,w,h,c)=>{const y=106;return forma(`M${x} ${y+2}C${x+w*.3} ${y-4} ${x+w*.7} ${y-4} ${x+w} ${y+2}L${x+w-1} ${y+h*.6}L${x+w+3} ${y+h}L${x+w*.72} ${y+h-5}L${x+w*.5} ${y+h+3}L${x+w*.3} ${y+h-5}L${x-3} ${y+h}L${x+1} ${y+h*.6}Z`,c,[[rect(x+w*.55,y-6,w*.6,h+14),{a:78,p:2.4,w:.8}],[rect(x-4,y+h*.55,w+8,h),{a:-70,p:3,w:.7}]],1.6)+l(`M${x+w*.25} ${y+7}l2 5M${x+w*.45} ${y+12}l1.500 5M${x+w*.3} ${y+19}l2 4M${x+w*.6} ${y+8}l2 4`,.9)}
s+=pi(60,30,32,'#b98d5e')+pi(118,32,33,'#a87848')+pi(88,33,35,'#d8b98c')+pi(148,33,31,'#c9a06c')
s+=`<ellipse cx="33" cy="142" rx="5" ry="3.500" fill="${P}" stroke="${T}" stroke-width="1.300"/><circle cx="33" cy="142" r="1.600" fill="${T}"/>`+forma('M10 130L0 134L12 140Z','#8f6b3a',[],1.6)+l('M196 116L214 164',3.2,'#6b4a2c')+forma('M206 146L214 144L222 170L212 172Z',O,[],1.4)
svg('hondero',s+`<g class="piedra">${forma('M88 92a5 4.500 0 1 0 10 0a5 4.500 0 1 0 -10 0Z','#cfc6b4',[],1.3)}</g>`+agua(14,232,160))}

// 6. Rosa de los vientos
pre='r';n=0
{const g=(a,q)=>`<g transform="rotate(${a} 120 100)">${q}</g>`;let s=`<circle cx="120" cy="100" r="82" fill="${P}" fill-opacity=".1"/>`
for(const [r,w] of [[82,1.6],[78,.7],[58,.7]])s+=`<circle cx="120" cy="100" r="${r}" fill="none" stroke="${P}" stroke-width="${w}"/>`
let t='';for(let a=0;a<360;a+=5){const q=a*Math.PI/180,r=a%15?80:74;t+=`M${f(120+82*Math.cos(q))} ${f(100+82*Math.sin(q))}L${f(120+r*Math.cos(q))} ${f(100+r*Math.sin(q))}`}s+=l(t,.8,P)
const punta=(L,w,c1,c2)=>{const a=`M120 ${100-L}L${120+w} ${100-w}L120 100Z`,b=`M120 ${100-L}L${120-w} ${100-w}L120 100Z`;return forma(a,c1,[],1.1)+forma(b,c2,[[null,{a:62,p:2.4,w:.7,o:.6}]],1.1)}
let ag='';for(let a=22.5;a<360;a+=45)ag+=g(a,punta(56,6,P,V));for(let a=45;a<360;a+=90)ag+=g(a,punta(66,9,P,O));for(let a=0;a<360;a+=90)ag+=g(a,punta(76,12,P,R))
ag+=`<circle cx="120" cy="100" r="9" fill="${P}" stroke="${T}" stroke-width="1.400"/><circle cx="120" cy="100" r="5.500" fill="${O}" stroke="${T}" stroke-width=".8"/><circle cx="120" cy="100" r="1.600" fill="${T}"/>`
ag+=forma('M120 -8C127 0 126 7 122 13H118C114 7 113 0 120 -8ZM117 12C108 14 102 8 104 1C110 0 114 5 117 12ZM123 12C132 14 138 8 136 1C130 0 126 5 123 12ZM111 13h18v4h-18Z',P,[],1.2)+forma('M206 96h6v-6h5v6h6v5h-6v10h-5v-10h-6Z',R,[],1.1)
s+=`<g class="aguja">${ag}</g>`
svg('rosa',s,'10 -10 220 220')}

// 7. La isla que no está
pre='i';n=0
{const co='M26 132C22 122 34 116 44 118C48 108 60 108 68 112C78 100 96 104 104 108C118 98 136 100 146 108C158 102 174 106 180 114C196 110 214 118 212 130C218 142 200 150 186 148C174 158 152 154 142 152C126 162 104 160 92 152C76 158 58 154 52 148C38 150 26 144 26 132Z'
const m=(x,y,h,w)=>{const d=`M${x-w} ${y}C${x-w*.6} ${y-h*.4} ${x-w*.3} ${y-h} ${x} ${y-h}C${x+w*.25} ${y-h*.9} ${x+w*.6} ${y-h*.35} ${x+w} ${y}Z`;return forma(d,'#e2d3ab',[[`M${x} ${y-h-4}H${x+w+2}V${y+2}H${x-w*.1}Z`,{a:58,p:2.4,w:.85}]],1.7)}
let olas='';for(let k=1;k<4;k++)olas+=`<path d="${co}" transform="translate(120 131) scale(${1+k*.075} ${1+k*.14}) translate(-120 -131)" fill="none" stroke="${P}" stroke-width="1" opacity="${.7-k*.17}"/>`
let s=olas+`<g class="tierra">${forma(co,P,[['M20 138H220V162H20Z',{a:3,p:2.4,w:.8,comba:6}]],2)}${m(84,126,40,24)}${m(150,124,46,26)}${m(116,130,58,30)}${m(184,130,22,16)}${m(56,132,20,15)}`
for(const [x,y] of [[72,142],[86,146],[140,143],[164,140],[172,144],[104,146]])s+=forma(`M${x-4} ${y}C${x-6} ${y-7} ${x+6} ${y-7} ${x+4} ${y}Z`,V,[],1)+l(`M${x} ${y}v4`,1.3)
s+=forma('M126 146v-10h4v-4h5v4h4v10Z',R,[],1.2)+'</g>'
svg('invisible',s)}
