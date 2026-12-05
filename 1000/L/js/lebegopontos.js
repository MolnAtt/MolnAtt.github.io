'use strict';
// A bemenetet pontos racionális számként kezeljük, nem JavaScript Numberként.
function parseDecimal(raw) {
  const s = raw.trim().replace(/−/g,'-').replace(',','.');
  const m = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m || s.length > 250) throw new Error('Érvényes decimális számot adj meg!');
  const exponent = Number(m[5] || 0);
  if (!Number.isInteger(exponent) || Math.abs(exponent)>400) throw new Error('A tízes kitevő −400 és 400 között lehet.');
  const frac = m[3] ?? m[4] ?? '';
  let num = BigInt((m[2] || '0')+frac), den = 1n;
  const shift = exponent-frac.length;
  if(shift>=0) num*=10n**BigInt(shift); else den=10n**BigInt(-shift);
  return {num,den,sign:m[1]==='-'?'1':'0'};
}
function decimal(num,den=1n) {
  const sign=num<0n?'−':''; if(num<0n)num=-num;
  let text=String(num/den), r=num%den;
  if(r){text+=',';while(r){r*=10n;text+=String(r/den);r%=den;}}
  return sign+text;
}
function shiftRatio(n,d,e) { return e>=0?[n<<BigInt(e),d]:[n,d<<BigInt(-e)]; }
function binaryFraction(n,d,limit) {
  let r=n%d, bits='', rows=[];
  for(let i=0;i<limit && r!==0n;i++){
    const before=r; r*=2n;const bit=r/d;r%=d;bits+=bit;rows.push({before,bit:String(bit),after:r});
  }
  return {bits,more:r!==0n,rows};
}
function encode(raw) {
  const {num,den,sign}=parseDecimal(raw);
  const whole=(num/den).toString(2);
  let e=0, kind='zero', exponent=0, mantissa=0n, norm={bits:'',more:false,rows:[]}, frac={bits:'',more:false,rows:[]};
  if(num){
    e=num.toString(2).length-den.toString(2).length;
    const [a,b]=shiftRatio(num,den,-e);if(a<b)e--;
    const [n,d]=shiftRatio(num,den,-e);
    norm=binaryFraction(n-d,d,35);
    if(e>127){kind='overflow';exponent=254;mantissa=(1n<<23n)-1n;}
    else if(e>=-126){kind='normal';exponent=e+127;mantissa=((n-d)<<23n)/d;}
    else {kind='subnormal';mantissa=(num<<149n)/den;if(mantissa===0n)kind='underflow';frac=binaryFraction(...shiftRatio(num,den,126),35);}
  }
  const expBits=exponent.toString(2).padStart(8,'0'), mantBits=mantissa.toString(2).padStart(23,'0');
  const coef=exponent===0?mantissa:(1n<<23n)+mantissa;
  const power=(exponent===0?-126:exponent-127)-23;
  let [actualNum,actualDen]=shiftRatio(coef,1n,power);if(sign==='1')actualNum=-actualNum;
  const exact=actualNum*den===(sign==='1'?-num:num)*actualDen;
  return {num,den,sign,whole,e,kind,exponent,expBits,mantBits,norm,frac,actualNum,actualDen,exact,bits:sign+expBits+mantBits,
    ordinary:binaryFraction(num,den,Math.min(450,Math.max(35,35-e)))};
}
if(typeof module!=='undefined')module.exports={encode,decimal};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id), output=$('solution'), error=$('error'), input=$('number');
 function add(parent,tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;parent.append(node);return node;}
 function p(parent,text,cls){return add(parent,'p',text,cls);}
 function step(n,title){const s=add(output,'section',undefined,'panel');const h=add(s,'h2');add(h,'span',n+'.','stepnum');h.append(title);return s;}
 function pow(parent,e){parent.append('2');add(parent,'sup',String(e).replace('-','−'));}
 function bitrow(parent,sign='',ex='',fr='',expPad=0,fracPad=0){const line=add(parent,'div',undefined,'bitrow');for(const [v,len,cls,label,pad] of [[sign,1,'sign','Előjel',0],[ex,8,'exp','Karakterisztika',expPad],[fr,23,'frac','Mantissza',fracPad]]){const g=add(line,'div',undefined,'group'),d=add(g,'div',undefined,'digits');for(let i=0;i<len;i++){const padded=cls==='exp'?i<pad:cls==='frac'&&i>=len-pad;add(d,'span',v[i]??'·','bit '+cls+(v[i]===undefined?' empty':'')+(padded?' pad':''));}add(g,'small',label+' · '+len+' bit');}}
 function conversionTable(parent,headers,rows,caption){const details=add(parent,'details');add(details,'summary',caption);const t=add(add(details,'div',undefined,'scroll'),'table'),head=add(add(t,'thead'),'tr');headers.forEach(h=>add(head,'th',h));const body=add(t,'tbody');rows.forEach(row=>{const tr=add(body,'tr');row.forEach(v=>add(tr,'td',String(v)));});}
 function render(r){output.replaceChildren();output.hidden=false;
  const normal=r.kind==='normal';const ordinary=r.ordinary;
  let s=step(0,'Előjelbit');p(s,r.sign==='1'?'A szám előjele negatív, ezért az előjelbit 1.':'A szám előjele nem negatív, ezért az előjelbit 0.');if(r.num===0n)p(s,'A formátum a pozitív és a negatív nullát is megkülönbözteti.','hint');bitrow(s,r.sign);
  s=step(1,'Átváltjuk kettes számrendszerbe');p(s,'Az abszolút értéket váltjuk át. Az egész részt 2-vel osztjuk, a törtrészt 2-vel szorozzuk.');
  const b=add(s,'div',undefined,'formula');b.append(decimal(r.num,r.den)+' = '+r.whole+(ordinary.bits?','+ordinary.bits:'')+(ordinary.more?'…':''));add(b,'sub','2');
  if(ordinary.more)p(s,'A bináris tört további számjegyeit az … jelzi.','hint');
  let w=r.num/r.den,rows=[];do{rows.push([String(w),String(w/2n),String(w%2n)]);w/=2n;}while(w&&rows.length<80);
  conversionTable(s,['Osztandó','Hányados','Maradék (bit)'],rows,'Az egész rész osztásai'+(w?' (első 80 lépés)':''));
  if(ordinary.rows.length)conversionTable(s,['Törtrész','Kétszerese','Bit','Új törtrész'],ordinary.rows.slice(0,40).map(x=>[decimal(x.before,r.den),decimal(2n*x.before,r.den),x.bit,decimal(x.after,r.den)]),'A törtrész szorzásai'+(ordinary.rows.length>40?' (első 40 lépés)':''));
  s=step(2,'Normálalak');
  if(r.num){const f=add(s,'div',undefined,'formula');f.append('1'+(r.norm.bits?','+r.norm.bits:'')+(r.norm.more?'…':'')+' × ');pow(f,r.e);p(s,'A kettespont eltolásából kapott karakterisztika (kitevő): '+r.e+'.');}else p(s,'A nulla nem írható fel 1-gyel kezdődő normálalakban.');
  if(!normal){const msg={zero:'A nulla speciális kódolása: a karakterisztika és a mantissza mezője csupa 0.',subnormal:'A kitevő kisebb −126-nál. Szubnormális szám: a tárolt karakterisztika 0, a vezető bit 0, a tényleges kitevő −126.',underflow:'A szám túl kicsi: levágással előjeles nulla keletkezik.',overflow:'A kitevő nagyobb 127-nél. A nulla felé történő levágás túlcsorduláskor a legnagyobb véges, megfelelő előjelű értéket adja.'}[r.kind];p(s,msg,'notice');}
  s=step(3,'Rejtett bit elhagyása');
  if(normal){const f=add(s,'div',undefined,'formula');add(f,'span','1,','hiddenbit');f.append((r.norm.bits||'0')+(r.norm.more?'…':''));p(s,'A normálalak első 1-esét nem tároljuk, mert az mindig 1. Csak a kettespont utáni számjegyek kerülnek a mantisszába.');}else if(r.kind==='subnormal'||r.kind==='underflow'){const f=add(s,'div',undefined,'formula');f.append('0,'+(r.frac.bits||'0')+(r.frac.more?'…':'')+' × ');pow(f,-126);p(s,'Szubnormális alakban nincs rejtett 1-es; a vezető 0 nem kerül a mezőbe.');}else p(s,r.kind==='zero'?'Nullánál nincs rejtett 1-es.':'A túlcsordult szám helyett a legnagyobb véges érték mezőit használjuk.');
  s=step(4,'Karakterisztika + 127 beillesztése a 8 bitbe');const ex=r.exponent.toString(2);if(normal){p(s,`${r.e} + 127 = ${r.exponent}`,'formula');}else p(s,`Speciális eset: a tárolt karakterisztika ${r.exponent}.`);p(s,`${r.exponent} tízes számrendszerben = ${ex} kettes számrendszerben. Jobbra igazítjuk a 8 bites mezőben.`);bitrow(s,r.sign,ex.padStart(8,'0'),'',8-ex.length);
  s=step(5,'Mantissza beillesztése balra igazítva');const src=normal?r.norm:r.kind==='subnormal'||r.kind==='underflow'?r.frac:r.kind==='overflow'?{bits:'1'.repeat(23),more:false}:{bits:'',more:false};const kept=src.bits.slice(0,23),cut=src.bits.slice(23);const f=add(s,'div',undefined,'formula');f.append(kept||'(nincs tárolandó számjegy)');if(cut||src.more){f.append(' | ');add(f,'span',cut+(src.more?'…':''),'discard');p(s,'A 23. bit utáni számjegyeket levágjuk. A megtartott biteken nem változtatunk, nincs felfelé kerekítés.');}else p(s,'A mantissza számjegyei elférnek a 23 bites mezőben.');bitrow(s,r.sign,r.expBits,kept);
  s=step(6,'Az üres bitek feltöltése 0-kkal');const pad=23-kept.length;p(s,pad?`A mantissza jobb oldalán ${pad} üres hely maradt. Ezeket 0-kkal töltjük fel.`:'A mantissza mind a 23 helye betelt. Nincs szükség további 0-kra.');bitrow(s,r.sign,r.expBits,r.mantBits,0,pad);
  s=add(output,'section',undefined,'panel result-panel');add(s,'h2','Végeredmény és ellenőrzés');p(s,`${r.sign} | ${r.expBits} | ${r.mantBits}`,'mono result');const copy=add(s,'button','32 bit másolása','secondary');copy.type='button';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(r.bits);copy.textContent='Másolva';}catch{const t=add(s,'textarea',r.bits);t.value=r.bits;t.select();copy.textContent='A kijelölt bitek Ctrl+C-vel másolhatók';}});p(s,'A ténylegesen ábrázolt decimális érték:');p(s,r.actualNum===0n&&r.sign==='1'?'−0':decimal(r.actualNum,r.actualDen),'result');p(s,r.exact?'A szám pontosan ábrázolható.':'A szám nem pontosan ábrázolható ezzel a 32 bites formátummal és levágási szabállyal.','hint');
  if(r.exponent!==0||r.actualNum!==0n){const check=add(s,'div',undefined,'formula');check.append((r.sign==='1'?'−':'')+(r.exponent===0?'0,':'1,')+r.mantBits);add(check,'sub','2');check.append(' × ');pow(check,r.exponent===0?-126:r.exponent-127);}
 }
 $('form').addEventListener('submit',e=>{e.preventDefault();error.hidden=true;try{render(encode(input.value));}catch(err){output.hidden=true;error.textContent=err.message;error.hidden=false;}});
 input.addEventListener('input',()=>{output.hidden=true;error.hidden=true;});
 $('random').addEventListener('click',()=>{const a=1+Math.floor(Math.random()*1023),b=['125','25','5','0625','1','375','7','625'][Math.floor(Math.random()*8)];input.value=(Math.random()<.5?'-':'')+a+','+b;output.hidden=true;error.hidden=true;input.focus();});
}
