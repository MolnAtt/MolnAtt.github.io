'use strict';

// A bináris32 mezőinek értelmezése, pontos egész aritmetikával.
function decodeFloat32(bits) {
  if (!/^[01]{32}$/.test(bits)) throw new Error('Pontosan 32 darab 0 vagy 1 szükséges.');
  const sign = Number(bits[0]);
  const exponentBits = bits.slice(1, 9);
  const fractionBits = bits.slice(9);
  const storedExponent = parseInt(exponentBits, 2);
  const fraction = BigInt('0b' + fractionBits);
  const base = {bits, sign, exponentBits, fractionBits, storedExponent, fraction};
  if (storedExponent === 255) return {...base, kind: fraction === 0n ? 'infinity' : 'nan'};
  const implicit = storedExponent === 0 ? 0 : 1;
  const exponent = storedExponent === 0 ? -126 : storedExponent - 127;
  const significand = (BigInt(implicit) << 23n) + fraction;
  const numerator = sign ? -significand : significand;
  const kind = storedExponent !== 0 ? 'normal' : fraction === 0n ? 'zero' : 'subnormal';
  return {...base, kind, implicit, exponent, significand, numerator, scaleExponent: exponent - 23};
}

// n * 2^e pontos tizedes alakja: nincs Number típusú törtszámítás.
function exactDyadic(n, e, negativeZero = false) {
  if (n === 0n) return negativeZero ? '−0' : '0';
  const negative = n < 0n;
  if (negative) n = -n;
  if (e >= 0) return (negative ? '−' : '') + (n << BigInt(e)).toString();
  const k = -e;
  const digits = (n * 5n ** BigInt(k)).toString().padStart(k + 1, '0');
  const fraction = digits.slice(-k).replace(/0+$/, '');
  return (negative ? '−' : '') + digits.slice(0, -k) + (fraction ? ',' + fraction : '');
}

// A kettedespont eltolása a normálalakban (szubnormálisnál 0 a kezdőbit).
function shiftedBinary(implicit, bits, exponent) {
  const all = String(implicit) + bits;
  const p = 1 + exponent;
  let whole, fraction;
  if (p <= 0) { whole = '0'; fraction = '0'.repeat(-p) + all; }
  else if (p >= all.length) { whole = all + '0'.repeat(p - all.length); fraction = ''; }
  else { whole = all.slice(0, p); fraction = all.slice(p); }
  return {whole: whole.replace(/^0+(?=\d)/, ''), fraction: fraction.replace(/0+$/, '')};
}

if (typeof module !== 'undefined') module.exports = {decodeFloat32, exactDyadic, shiftedBinary};

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const editor = $('bit-editor'), form = $('decode-form'), solution = $('decode-solution'), error = $('decode-error');
  const groups = [{start:0,end:1,cls:'sign',label:'Előjelbit (1)'},{start:1,end:9,cls:'exp',label:'Karakterisztika (8 bit)'},{start:9,end:32,cls:'frac',label:'Mantissza (23 bit)'}];
  let values = [...'01000001010110000000000000000000'];
  let inputs = [];
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el); return el;
  }
  function text(parent, value) { parent.append(document.createTextNode(value)); }
  function pow(parent, base, exponent) { text(parent, String(base)); add(parent, 'sup', String(exponent).replace('-', '−')); }
  function clearSolution() { solution.hidden = true; error.hidden = true; }
  function fail(message) { error.textContent = message; error.hidden = false; }
  function progress() { $('progress').textContent = `${values.filter(x => x !== '').length} / 32 kitöltött bit`; }
  function focusBit(i) { if (i < 0 || i > 31) return; inputs[i].focus(); inputs[i].select(); inputs[i].scrollIntoView({block:'nearest', inline:'nearest'}); }
  function setBit(i, bit, advance = false) {
    values[i] = bit; inputs[i].value = bit; clearSolution(); progress();
    if (advance) focusBit(Math.min(i+1, 31));
  }
  function load(bits, focus = false) { values = typeof bits === 'string' ? [...bits] : bits; inputs.forEach((input,i) => input.value = values[i]); clearSolution(); progress(); if (focus) focusBit(0); }
  function paste(i, e) {
    e.preventDefault(); const raw = e.clipboardData.getData('text').trim().replace(/[\s_,.]/g,'');
    if (!/^[01]{1,32}$/.test(raw)) { fail('Csak 0 és 1 biteket illessz be, legfeljebb 32 darabot.'); return; }
    const start = raw.length === 32 ? 0 : i;
    if (start + raw.length > 32) { fail('A bitsorozat nem fér el a hátralévő kockákban.'); return; }
    [...raw].forEach((b,j) => {values[start+j]=b; inputs[start+j].value=b;}); clearSolution(); progress(); focusBit(Math.min(start+raw.length,31));
  }
  function buildEditor() {
    groups.forEach(g => {
      const group = add(editor,'div',undefined,'group'); const digits = add(group,'div',undefined,'digits');
      for(let i=g.start;i<g.end;i++) {
        const input = add(digits,'input',undefined,'bit '+g.cls);
        input.type='text'; input.inputMode='numeric'; input.maxLength=1; input.autocomplete='off'; input.spellcheck=false; input.placeholder='·'; input.value=values[i];
        input.setAttribute('aria-label',`${i+1}. bit – ${g.label}`); inputs.push(input);
        input.addEventListener('focus',()=>input.select()); input.addEventListener('click',()=>input.select());
        input.addEventListener('keydown',e=>{
          if(e.ctrlKey||e.altKey||e.metaKey) return;
          if(e.key==='0'||e.key==='1') {e.preventDefault();setBit(i,e.key,true);}
          else if(e.key==='ArrowLeft'||e.key==='ArrowRight') {e.preventDefault();focusBit(i+(e.key==='ArrowLeft'?-1:1));}
          else if(e.key==='Home'||e.key==='End') {e.preventDefault();focusBit(e.key==='Home'?0:31);}
          else if(e.key==='Backspace') {e.preventDefault(); if(values[i]!=='')setBit(i,'');else if(i>0){setBit(i-1,'');focusBit(i-1);}}
          else if(e.key==='Delete') {e.preventDefault();setBit(i,'');}
          else if(e.key==='Enter') {e.preventDefault();form.requestSubmit();}
          else if(e.key.length===1)e.preventDefault();
        });
        input.addEventListener('input',()=>{if(/^[01]$/.test(input.value))setBit(i,input.value,true);else if(!input.value)setBit(i,'');else input.value=values[i];});
        input.addEventListener('paste',e=>paste(i,e));
      }
      add(group,'small',g.label);
    }); progress();
  }
  function step(number,title,cls='') {
    const sec=add(solution,'section',undefined,'panel '+cls); const h=add(sec,'h2'); add(h,'span',String(number),'stepnum'); text(h,title); return sec;
  }
  function formula(parent) { return add(parent,'div',undefined,'formula decode-formula'); }
  function visual(parent,r,active) {
    const row=add(parent,'div',undefined,'bitrow decode-bits');
    groups.forEach((g,j)=>{const group=add(row,'div',undefined,'group '+(active===undefined?'':active===j?'active-group':'dim-group'));const digits=add(group,'div',undefined,'digits');for(let i=g.start;i<g.end;i++)add(digits,'span',r.bits[i],'bit '+g.cls);add(group,'small',g.label);});
  }
  function sumPowers(parent,bits,firstExp) {
    const f=formula(parent); const exps=[...bits].map((b,i)=>b==='1'?firstExp-i:null).filter(e=>e!==null);
    if(!exps.length)text(f,'0'); else exps.forEach((e,i)=>{if(i)text(f,' + ');pow(f,2,e);});return f;
  }
  function table(parent,r) {
    const detail=add(parent,'details'); add(detail,'summary','A 23 mantisszabit részletes helyiértéktáblázata');
    const wrap=add(detail,'div',undefined,'scroll');const table=add(wrap,'table',undefined,'decode-table');const tr=add(add(table,'thead'),'tr');
    ['Bit','Érték','Helyiérték','Hozzájárulás'].forEach(x=>add(tr,'th',x));const body=add(table,'tbody');
    [...r.fractionBits].forEach((b,i)=>{const row=add(body,'tr',undefined,b==='1'?'one-bit':'zero-bit'); add(row,'td',String(i+1));add(row,'td',b);pow(add(row,'td'),2,-i-1);add(row,'td',b==='1'?exactDyadic(1n,-i-1):'0');});
  }
  function result(parent,r,value) { visual(parent,r); add(parent,'p',value,'result decode-result'); add(parent,'p',r.bits[0]+' '+r.exponentBits+' '+r.fractionBits,'mono'); }
  function render(r) {
    solution.replaceChildren();solution.hidden=false;
    const a=step(0,'Az előjelbit leolvasása');visual(a,r,0);add(a,'p',`Az előjelbit ${r.sign}. ${r.sign?'Negatív':'Pozitív'} előjel (NaN esetén nincs számszerű előjel).`);
    const b=step(1,'Az eltolt karakterisztika kiolvasása');visual(b,r,1);
    let f=sumPowers(b,r.exponentBits,7);text(f,` = ${r.storedExponent}`);add(b,'p',`${r.exponentBits}₂ = ${r.storedExponent}₁₀. A karakterisztika előjel nélküli, 8 bites egész szám.`);
    const c=step(2,'A valódi karakterisztika meghatározása');
    if(r.storedExponent===255) {
      add(c,'p','A 255-ös karakterisztika (11111111) speciális értéket jelöl, ezért nem vonunk ki belőle 127-et.','notice');
      const d=step(3,'A mantissza ellenőrzése');visual(d,r,2);
      add(d,'p',r.kind==='infinity'?'Mind a 23 mantisszabit nulla: végtelen.':'A mantissza nem nulla: NaN (Not a Number).');
      const out=step(4,'Végeredmény','result-panel');result(out,r,r.kind==='nan'?'NaN (nem szám)':r.sign?'−∞':'+∞');return;
    }
    if(r.storedExponent===0) add(c,'p','A nulla karakterisztika speciális: az effektív kitevő −126, nem −127. A rejtett bit 0.','notice');
    else {f=formula(c);text(f,`${r.storedExponent} − 127 = ${r.exponent}`);add(c,'p','Az eltolás visszavonásához 127-et vonunk ki.');}
    const d=step(3,'A rejtett bit visszaillesztése');visual(d,r,2);
    add(d,'p',r.implicit?'Normál szám: a mantissza elé visszaillesztjük az 1-es rejtett bitet.':'Nulla vagy szubnormális szám: a mantissza elé 0 kerül.');
    f=formula(d);add(f,'span',String(r.implicit),'implicit');text(f,','+r.fractionBits+'₂');
    const e=step(4,'A normálalak összeállítása');
    f=formula(e);text(f,(r.sign?'−':'')+r.implicit+','+r.fractionBits+'₂ · ');pow(f,2,r.exponent);
    if(r.kind==='zero')add(e,'p','Minden mantisszabit nulla, ezért az eredmény nulla. Az előjelbit megkülönbözteti a +0 és −0 alakot.');
    if(r.kind==='subnormal')add(e,'p','Ez szubnormális alak, nem 1-gyel kezdődő normálalak.');
    const g=step(5,'A kettedespont eltolása és a decimális érték kiszámítása');
    add(g,'p',r.exponent>0?`A kettedespontot ${r.exponent} hellyel jobbra toljuk.`:r.exponent<0?`A kettedespontot ${-r.exponent} hellyel balra toljuk.`:'A kettedespont helye nem változik.');
    const shifted=shiftedBinary(r.implicit,r.fractionBits,r.exponent);const bin=add(g,'div',undefined,'formula decode-shift');text(bin,(r.sign?'−':'')+shifted.whole);if(shifted.fraction){add(bin,'span',',','binary-point');text(bin,shifted.fraction);}text(bin,'₂');
    add(g,'p','A mantissza értéke a megfelelő kettőhatványok összege:');
    f=sumPowers(g,String(r.implicit)+r.fractionBits,0);text(f,' = '+exactDyadic(r.significand,-23));table(g,r);
    f=formula(g);text(f,(r.sign?'−':'')+'('+exactDyadic(r.significand,-23)+') · ');pow(f,2,r.exponent);text(f,' = '+exactDyadic(r.numerator,r.scaleExponent,r.kind==='zero'&&r.sign===1));
    const out=step(6,'Végeredmény','result-panel');result(out,r,exactDyadic(r.numerator,r.scaleExponent,r.kind==='zero'&&r.sign===1));add(out,'p','Ez a bitsorozat pontos decimális értéke. Dekódoláskor nincs kerekítés vagy levágás.','hint');
  }
  $('clear').addEventListener('click',()=>load(Array(32).fill(''),true));
  $('random').addEventListener('click',()=>{const sign=Math.random()<.5?'0':'1';const exponent=120+Math.floor(Math.random()*15);const length=2+Math.floor(Math.random()*9);const fraction=Array.from({length},()=>Math.random()<.5?'0':'1').join('').padEnd(23,'0');load(sign+exponent.toString(2).padStart(8,'0')+fraction);});
  document.querySelectorAll('[data-bits]').forEach(button=>button.addEventListener('click',()=>load(button.dataset.bits)));
  form.addEventListener('submit',e=>{e.preventDefault();clearSolution();const missing=values.indexOf('');if(missing!==-1){fail(`A(z) ${missing+1}. bit még üres.`);focusBit(missing);return;}try{render(decodeFloat32(values.join('')));}catch(err){fail(err.message);}});
  buildEditor();
}
