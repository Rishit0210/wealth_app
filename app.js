const $=s=>document.querySelector(s);
let D,PW,view='All',tab='Overview',sort=['value',-1],HIST={},status='Showing saved NAVs. Tap "Update NAVs" for the latest.';
const keys=p=>{const k=CryptoJS.PBKDF2(p.pw,p.salt,{keySize:16,iterations:30000,hasher:CryptoJS.algo.SHA256});return [CryptoJS.lib.WordArray.create(k.words.slice(0,8),32),CryptoJS.lib.WordArray.create(k.words.slice(8),32)]};
function open_(v,u,p){const salt=CryptoJS.enc.Hex.parse(v.s),iv=CryptoJS.enc.Hex.parse(v.i);const[a,b]=keys({pw:u.trim().toLowerCase()+'\n'+p,salt});
 if(CryptoJS.HmacSHA256(v.i+v.c,b).toString()!==v.m)return null;return JSON.parse(CryptoJS.AES.decrypt(v.c,a,{iv}).toString(CryptoJS.enc.Utf8))}
function seal(obj,pw){const salt=CryptoJS.lib.WordArray.random(16),iv=CryptoJS.lib.WordArray.random(16);const[a,b]=keys({pw,salt});const c=CryptoJS.AES.encrypt(JSON.stringify(obj),a,{iv}).toString();const i=iv.toString();return{s:salt.toString(),i,c,m:CryptoJS.HmacSHA256(i+c,b).toString()}}
const STORE='fwt-data';
const getV=()=>{try{return localStorage.getItem(STORE)}catch(e){return null}};
const putV=v=>{try{localStorage.setItem(STORE,v);return true}catch(e){return false}};
const persist=()=>{if(D&&!putV(JSON.stringify(seal(D,PW))))status='⚠ This browser could not store your data. Download a backup.'};
const owners=()=>[...new Set(D.holdings.map(h=>h.owner))];
const inr=(n,d=0)=>n==null||isNaN(n)?'–':(n<0?'−':'')+'₹'+Math.abs(n).toLocaleString('en-IN',{maximumFractionDigits:d,minimumFractionDigits:d});
const short=n=>Math.abs(n)>=1e7?'₹'+(n/1e7).toFixed(2)+' Cr':Math.abs(n)>=1e5?'₹'+(n/1e5).toFixed(2)+' L':inr(n);
const pct=n=>n==null||!isFinite(n)?'–':(n>=0?'+':'−')+Math.abs(n).toFixed(2)+'%';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cls=n=>n==null?'':n>=0?'up':'down';
const day=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};
const today=()=>{const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())};
const fd=t=>new Date(t).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
const isoNow=()=>new Date(today()).toISOString().slice(0,10);
function sipDates(h){if(!h.sip||!h.first)return[];const s=new Date(day(h.first)),e=h.last?Math.min(day(h.last),today()):today(),o=[];
 for(let i=0;i<600;i++){const y=s.getUTCFullYear(),m=s.getUTCMonth()+i;const t=Date.UTC(y,m,Math.min(s.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()));if(t>e)break;o.push(t)}return o}
function flows(h){ // [time, amount] or null when dates and totals cannot support it
 if(h.withdrawn>0&&!h.wdate)return null;
 const L=h.lump>0?(h.lumpDate?[[day(h.lumpDate),h.lump]]:null):[];if(!L)return null;
 const S=sipDates(h),planned=(h.lump||0)+(h.sip||0)*S.length;
 const w=h.status==='Sold'?0:(h.withdrawn||0);
 if(!planned||Math.abs(h.invested+w-planned)/h.invested>0.08)return null;
 const k=(h.invested+w)/planned;
 return L.map(x=>[x[0],x[1]*k]).concat(S.map(t=>[t,h.sip*k]))}
function navAt(code,t){const a=HIST[code];if(!a||t<a[0][0]-864e5*10)return null;let l=0,r=a.length-1;while(l<r){const m=(l+r+1)>>1;a[m][0]<=t?l=m:r=m-1}return a[l][1]}
function latest(h){const s=D.navs[h.code];const a=HIST[h.code];if(a){const x=a[a.length-1];if(!s||x[0]>=day(s[1]))return{nav:x[1],t:x[0]}}return s?{nav:s[0],t:day(s[1])}:null}
function unitsFrom(h,f){let u=0;for(const[t,a]of f){const n=navAt(h.code,t);if(!n)return null;u+=a/n}return u}
function accrue(h){ // add SIP instalments that fall after the date the data was entered
 let{units,invested}=h;const hs=HIST[h.code];
 if((h.status==='Active'||(h.status==='Stopped'&&h.last))&&h.sip&&h.asof&&units&&hs)for(const t of sipDates(h)){if(t<=day(h.asof))continue;const p=hs.find(x=>x[0]>=t);if(p){units+=h.sip*.99995/p[1];invested+=h.sip}}
 return{...h,units,invested}}
function calc(raw){const h=accrue(raw),n=latest(h),f=flows(h);let units=h.units||null,value=null,basis='',profit=null;
 if(h.status==='Sold'){units=0;basis='Sold';if(h.withdrawn>0){value=0;profit=h.withdrawn-h.invested}}
 else{if(units&&n){value=units*n.nav;basis=h.derived?"Units worked out from Dad's value":'Units × NAV'}
  else if(f&&n&&HIST[h.code]&&!(h.withdrawn>0)){units=unitsFrom(h,f);if(units){value=units*n.nav;basis='Estimated from dates'}}
  if(value==null&&h.ref!=null){value=h.ref;basis="Dad's sheet"}
  if(value!=null)profit=value-h.invested}
 let cf=null;if(f&&value!=null){cf=f.map(x=>[x[0],-x[1]]);if(h.withdrawn>0&&h.wdate)cf.push([day(h.wdate),h.withdrawn]);if(value>0)cf.push([today(),value])}
 return{...h,units,value,basis,nav:n&&n.nav,navT:n&&n.t,profit,ret:profit==null?null:profit/h.invested*100,cf,f,xirr:cf?xirr(cf):null}}
function xirr(c){if(!c||c.length<2)return null;const t0=Math.min(...c.map(x=>x[0]));if(today()-t0<864e5*30)return null;const npv=r=>c.reduce((s,[t,a])=>s+a/Math.pow(1+r,(t-t0)/31536e6),0);
 let l=-.99,h=10;if(npv(l)*npv(h)>0)return null;for(let i=0;i<100;i++){const m=(l+h)/2;npv(l)*npv(m)<=0?h=m:l=m}return (l+h)/2*100}
const rows=v=>D.holdings.map(calc).filter(h=>v==='All'||h.owner===v);
function totals(r){const ok=r.filter(h=>h.value!=null),inv=ok.reduce((s,h)=>s+h.invested,0),val=ok.reduce((s,h)=>s+h.value,0),pr=ok.reduce((s,h)=>s+h.profit,0),c=ok.filter(h=>h.cf);
 return{inv,val,profit:pr,ret:inv?pr/inv*100:null,xirr:xirr(c.flatMap(h=>h.cf)),cov:c.length,n:new Set(r.map(h=>h.code||h.name)).size,all:r.length,missing:r.length-ok.length}}
const COL=['#4c6ef5','#12b886','#f59f00','#e64980','#7950f2','#15aabf','#fa5252','#82c91e','#fd7e14','#868e96','#228be6','#be4bdb','#0ca678','#d6336c','#5c940d','#1864ab','#a61e4d','#e8590c','#495057'];
function donut(title,items){items=items.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);const tot=items.reduce((s,x)=>s+x[1],0);let a=25,seg='';
 items.forEach(([n,v],i)=>{const p=v/tot*100;seg+=`<circle r="15.915" cx="21" cy="21" fill="none" stroke="${COL[i%COL.length]}" stroke-width="7" stroke-dasharray="${p} ${100-p}" stroke-dashoffset="${a}" data-tip="${esc(n)}|${inr(v)} · ${p.toFixed(1)}%"/>`;a-=p});
 return `<section class="card"><h3>${title}</h3><div class="donut"><svg viewBox="0 0 42 42">${seg}<text x="21" y="22.3" text-anchor="middle">${short(tot)}</text></svg><ul>${items.map(([n,v],i)=>`<li><i style="background:${COL[i%COL.length]}"></i><span>${esc(n)}</span><b>${(v/tot*100).toFixed(1)}%</b><small>${inr(v)}</small></li>`).join('')}</ul></div></section>`}
const group=(r,k)=>Object.entries(r.reduce((o,h)=>(h.value>0&&(o[h[k]]=(o[h[k]]||0)+h.value),o),{}));
function bars(r){const l=r.filter(h=>h.profit!=null).sort((a,b)=>b.profit-a.profit),m=Math.max(1,...l.map(h=>Math.abs(h.profit)));
 return `<section class="card"><h3>Profit by fund</h3>${l.map(h=>`<div class="bar"><span>${esc(h.name)} <em>${h.owner}</em></span><div><i class="${cls(h.profit)}bg" style="width:${Math.abs(h.profit)/m*100}%"></i></div><b class="${cls(h.profit)}">${inr(h.profit)}</b></div>`).join('')}</section>`}
function history(){const set=rows('All').filter(h=>h.f&&h.value>0&&HIST[h.code]&&!(h.withdrawn>0));
 if(!set.length)return `<section class="card"><h3>Value over time</h3><p class="mute">Tap "Update NAVs" (needs internet) to draw the history.</p></section>`;
 const data=set.map(h=>{const full=unitsFrom(h,h.f);return full?{h,k:h.units/full}:null}).filter(Boolean);if(!data.length)return'';
 const start=Math.min(...data.flatMap(d=>d.h.f.map(x=>x[0]))),pts=[];for(let t=start;t<today();t+=864e5*14)pts.push(t);pts.push(today());
 const who=view==='All'?['All',...owners()]:[view];
 const series=who.map(w=>pts.map(t=>data.filter(d=>w==='All'||d.h.owner===w).reduce((s,d)=>{let u=0;for(const[ft,a]of d.h.f)if(ft<=t)u+=a/navAt(d.h.code,ft);return s+(u?u*d.k*navAt(d.h.code,t):0)},0)));
 const max=Math.max(...series.flat())*1.05,X=t=>(t-start)/(today()-start||1)*600,Y=v=>200-v/max*190;const colr=Object.fromEntries(['All',...owners()].map((w,i)=>[w,COL[i%COL.length]]));
 window.HP={pts,who,series,start};
 return `<section class="card"><h3>Value over time <em>estimated · ${data.length} of ${rows('All').length} holdings</em></h3><div class="legend">${who.map(w=>`<span><i style="background:${colr[w]}"></i>${w==='All'?'Combined':w}</span>`).join('')}</div><svg id="line" viewBox="0 0 600 205" preserveAspectRatio="none">${[.25,.5,.75,1].map(f=>`<line x1="0" x2="600" y1="${Y(max*f/1.05)}" y2="${Y(max*f/1.05)}" class="grid"/>`).join('')}${series.map((s,i)=>`<polyline fill="none" stroke="${colr[who[i]]}" stroke-width="2" vector-effect="non-scaling-stroke" points="${s.map((v,j)=>X(pts[j])+','+Y(v)).join(' ')}"/>`).join('')}</svg><div class="axis"><span>${fd(start)}</span><span>peak ${short(max/1.05)}</span><span>today</span></div><p id="read" class="mute">Touch the graph to read values.</p></section>`}
function checks(){const out=[];for(const h of D.holdings){const n=sipDates(h).length,plan=(h.lump||0)+(h.sip||0)*n,diff=h.invested-plan,id=`<b>${esc(h.name)}</b> (${h.owner})`;
 if(h.withdrawn>0&&!h.wdate)out.push(`${id}: ${inr(h.withdrawn)} shown as withdrawn with no date.`);
 if(plan&&Math.abs(diff)>Math.max(100,.001*h.invested))out.push(`${id}: entries add up to ${inr(plan)}, total invested is ${inr(h.invested)} (${diff>0?'+':''}${inr(diff)}).`);
 const c=calc(h);if(h.units&&h.ref&&c.value&&Math.abs(c.value/h.ref-1)>.03)out.push(`${id}: units × NAV = ${inr(c.value)}, Dad's sheet = ${inr(h.ref)}.`)}
 return `<section class="card"><h3>Things to confirm</h3><ul class="chk">${out.map(x=>`<li>${x}</li>`).join('')}</ul></section><section class="card"><h3>Dad's sheet, as received</h3><ul class="chk">${D.sheetNotes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`}
function table(r){const c=[['name','Fund'],['owner','Owner'],['cat','Category'],['amc','AMC'],['code','Code'],['status','SIP status'],['units','Units'],['invested','Invested'],['nav','NAV'],['navT','NAV date'],['value','Value'],['profit','Profit'],['ret','Return'],['xirr','XIRR']];
 const[k,d]=sort;r=[...r].sort((a,b)=>((a[k]??-1e15)>(b[k]??-1e15)?1:(a[k]??-1e15)<(b[k]??-1e15)?-1:0)*d);
 return `<section class="card"><div class="scroll"><table><thead><tr>${c.map(([key,l])=>`<th data-sort="${key}">${l}${k===key?(d>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead><tbody>${r.map(h=>`<tr><td>${esc(h.name)}<small>${h.plan} · ${h.option} · ${h.basis}</small></td><td>${h.owner}</td><td>${h.cat||'–'}</td><td>${esc(h.amc)}</td><td>${h.code}</td><td>${h.status}</td><td>${h.units?h.units.toFixed(3):'–'}</td><td>${inr(h.invested)}</td><td>${h.nav?h.nav.toFixed(2):'–'}</td><td class="${h.navT&&today()-h.navT>864e5*5?'down':''}">${h.navT?fd(h.navT):'–'}</td><td>${inr(h.value)}</td><td class="${cls(h.profit)}">${inr(h.profit)}</td><td class="${cls(h.ret)}">${pct(h.ret)}</td><td class="${cls(h.xirr)}">${pct(h.xirr)}</td></tr>`).join('')}</tbody></table></div></section>`}
const F=[['owner','Owner',[]],['name','Fund name'],['code','Scheme code'],['amc','AMC'],['cat','Category',['Equity','Debt','Hybrid','Gold']],['status','Status',['Active','Stopped','Sold']],['invested','Total invested','number'],['lump','Lump sum','number'],['lumpDate','Lump sum date','date'],['sip','Monthly SIP','number'],['first','First SIP date','date'],['last','Last SIP date','date'],['units','Units held','number'],['withdrawn','Amount withdrawn','number'],['wdate','Withdrawal date','date']];
function dataTab(){return `<section class="card"><h3>Add or edit a fund</h3><select id="pick"><option value="-1">+ New fund</option>${D.holdings.map((h,i)=>`<option value="${i}">${h.owner} – ${esc(h.name)} (${inr(h.invested)})</option>`).join('')}</select>
 <p class="mute">New fund: search its name, tap the right result, fill in your amounts, then Apply.</p><input id="q" placeholder="Fund name, e.g. HSBC Value"> <button type="button" id="find">Search</button><div id="hits"></div><form id="form">${F.map(([k,l,t])=>`<label>${l}${Array.isArray(t)?`<select name="${k}">${(k==='owner'?owners():t).map(o=>`<option>${o}</option>`).join('')}</select>`:`<input name="${k}" type="${t||'text'}" step="any">`}</label>`).join('')}<div><button>Apply</button> <button type="button" id="del">Delete fund</button></div></form></section>
 <section class="card"><h3>Excel link</h3><p class="mute">In your sheet: File → Download → CSV (Investments tab), then import it here. Export gives the same columns back.</p><input type="file" id="imp" accept=".csv"> <button id="exp">Export CSV</button></section>
 <section class="card"><h3>Password and backup</h3><p class="mute">Changes are stored on this device automatically. Download a backup to move them to another phone or laptop.</p><input id="np" type="password" placeholder="New password (optional)"> <button id="save">Save password / download backup</button> <button id="wipe">Remove data from this device</button></section>`}
function render(){const r=rows(view),t=totals(r);const known=r.filter(h=>h.ret!=null).sort((a,b)=>b.ret-a.ret);
 const kpi=(l,v,c='',s='')=>`<div class="kpi"><span>${l}</span><b class="${c}">${v}</b><small>${s}</small></div>`;
 let body='';
 if(tab==='Overview')body=`<div class="kpis">${kpi('Current value',short(t.val),'',inr(t.val))}${kpi('Invested',short(t.inv),'',inr(t.inv))}${kpi('Profit / loss',short(t.profit),cls(t.profit),inr(t.profit))}${kpi('Return',pct(t.ret),cls(t.ret))}${kpi('XIRR (approx.)',pct(t.xirr),cls(t.xirr),`${t.cov} of ${t.all} holdings`)}${kpi('Schemes',t.n,'',t.missing?t.missing+' without value':'')}${known.length?kpi('Best fund',pct(known[0].ret),cls(known[0].ret),esc(known[0].name))+kpi('Weakest fund',pct(known.at(-1).ret),cls(known.at(-1).ret),esc(known.at(-1).name)):''}</div>
 <p class="note">${r.filter(h=>h.basis==="Dad's sheet").length} holdings still use the value typed in Dad's sheet (no units). Add units in Data for live values.</p>${history()}${donut('Allocation by fund',group(r,'name'))}`;
 if(tab==='Funds')body=table(r);
 if(tab==='Analysis')body=bars(r)+donut('By category',group(r,'cat'))+donut('By fund house',group(r,'amc'));
 if(tab==='Checks')body=checks();if(tab==='Data')body=dataTab();
 $('#app').innerHTML=`<header><div><h1>Family Wealth Tracker</h1><p>Mutual Fund Portfolio Dashboard</p></div><div><button id="upd">Update NAVs</button> <button id="theme">◐</button> <button id="lock">Lock</button></div></header><p class="status">${status}</p>
 <nav>${['All',...owners()].map(v=>`<button data-v="${v}" class="${v===view?'on':''}">${v==='All'?'Family':v}</button>`).join('')}</nav><nav class="sub">${['Overview','Funds','Analysis','Checks','Data'].map(v=>`<button data-t="${v}" class="${v===tab?'on':''}">${v}</button>`).join('')}</nav>${body}<div id="tip"></div>`}
async function update(){status='Fetching NAVs…';render();const codes=[...new Set(D.holdings.map(h=>h.code).filter(Boolean))],bad=[];
 const get=async c=>{if(!/^\d+$/.test(c))return false;for(let n=0;n<3;n++){try{const r=await fetch('https://api.mfapi.in/mf/'+c,{referrerPolicy:'no-referrer'});if(!r.ok)throw 0;const j=await r.json();
  const h=j.data.map(x=>{const[d,m,y]=x.date.split('-').map(Number);return[Date.UTC(y,m-1,d),+x.nav]}).filter(x=>x[1]>0).sort((a,b)=>a[0]-b[0]);if(!h.length)throw 0;HIST[c]=h;return true}catch(e){await new Promise(s=>setTimeout(s,1500*(n+1)))}}return false};
 const queue=[...codes];await Promise.all([0,1].map(async()=>{while(queue.length){const c=queue.shift();if(!await get(c))bad.push(c)}}));
 for(const h of D.holdings)if(!h.units&&h.ref!=null&&h.status!=='Sold'&&HIST[h.code]){const n=navAt(h.code,day('2026-12-10'));if(n){h.units=+(h.ref/n).toFixed(3);h.derived=true}}
 for(const h of D.holdings)if(!h.units&&h.ref==null&&h.status!=='Sold'&&HIST[h.code]){const f=flows(h),u=f&&unitsFrom(h,f);if(u){h.units=+u.toFixed(3);h.derived=true;h.asof=isoNow()}}
 persist();status=bad.length===codes.length?'⚠ NAV service unavailable. Showing saved NAVs with their dates.':`NAVs refreshed ${new Date().toLocaleString('en-IN')}.`+(bad.length?` ⚠ No new price for ${esc(D.holdings.filter(h=>bad.includes(h.code)).map(h=>h.name).filter((v,i,l)=>l.indexOf(v)===i).join(', '))}. Tap Update NAVs to try again.`:'')+' Dates in red are over 5 days old.';render()}
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()}
const HEAD=['Owner','Fund name (exactly as in statement/app)','Plan','Option','Scheme code (leave blank)','Status','Total invested till now (₹)','Starting lump sum (₹)','Lump sum date','Monthly SIP (₹)','First SIP date','Last SIP date (if stopped)','Units held today (if known)','Amount withdrawn (₹)','Withdrawal date'];
const K=['owner','name','plan','option','code','status','invested','lump','lumpDate','sip','first','last','units','withdrawn','wdate'];
function parseCSV(s){const R=[[]];let c='',q=false;for(let i=0;i<s.length;i++){const x=s[i];if(q){if(x==='"'){if(s[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"')q=true;else if(x===','){R.at(-1).push(c);c=''}else if(x==='\n'){R.at(-1).push(c.replace(/\r$/,''));c='';R.push([])}else c+=x}R.at(-1).push(c);return R}
const MON='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function iso(s){if(/^\d{4}-\d\d-\d\d$/.test(s))return s;const m=s.match(/^(\d{1,2})[-\/ ]([A-Za-z]{3}|\d{1,2})[-\/ ](\d{4})$/);if(!m)return'';const mo=isNaN(m[2])?MON.indexOf(m[2].toLowerCase())+1:+m[2];return`${m[3]}-${String(mo).padStart(2,'0')}-${m[1].padStart(2,'0')}`}
function importCSV(text){const R=parseCSV(text.replace(/^﻿/,'')),hi=R.findIndex(r=>r[0]==='Owner');if(hi<0){alert('This is not the Investments sheet.');return}
 const H=R[hi],old=[...D.holdings],next=[],skip=[];
 for(const r of R.slice(hi+1)){const o={};K.forEach((k,i)=>o[k]=(r[H.indexOf(HEAD[i])]||'').trim());if(!o.name)continue;
  for(const k of['invested','lump','sip','units','withdrawn'])o[k]=Number(o[k].replace(/[₹,\s]/g,''))||0;for(const k of['lumpDate','first','last','wdate'])o[k]=iso(o[k]);
  const norm=x=>x.replace(/\s+/g,' ').trim().toLowerCase(),m=old.filter(h=>h.owner===o.owner&&norm(h.name)===norm(o.name));const p=m.find(h=>h.invested===o.invested)||m[0];
  if(p){old.splice(old.indexOf(p),1);o.code=o.code||p.code;const same=p.invested===o.invested;o.asof=same?p.asof:isoNow();if(!o.units&&same){o.units=p.units;o.derived=p.derived}o.amc=p.amc;o.cat=p.cat;o.ref=p.invested===o.invested?p.ref:null}else{o.amc=o.name.split(' ')[0];o.cat='Equity';o.ref=null;o.asof=isoNow();if(!o.code)skip.push(o.name)}
  next.push(o)}
 if(!next.length)return;D.holdings=next;persist();status='Imported '+next.length+' rows.'+(skip.length?' Add scheme codes for: '+esc(skip.join(', ')):'');render();update()}
document.addEventListener('click',e=>{const t=e.target,d=t.dataset||{};
 if(d.v){view=d.v;render()}else if(d.t){tab=d.t;render()}else if(d.sort){sort=[d.sort,sort[0]===d.sort?-sort[1]:-1];render()}
 else if(t.id==='upd')update();else if(t.id==='lock')location.reload();else if(t.id==='theme')document.body.classList.toggle('dark');
 else if(t.id==='exp')dl('family-mf.csv','﻿'+[HEAD,...D.holdings.map(h=>K.map(k=>h[k]??''))].map(r=>r.map(v=>{v=String(v);if(/^[=+@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'}).join(',')).join('\n'),'text/csv');
 else if(t.id==='del'){const i=+$('#pick').value;if(i>=0&&confirm('Delete this fund?')){D.holdings.splice(i,1);persist();render()}}
 else if(t.id==='save'){const np=$('#np').value;if(np&&np.length<8)return alert('Use at least 8 characters.');if(np)PW='family\n'+np;persist();dl('family-data.ftdata',JSON.stringify(seal(D,PW)),'application/octet-stream')}
 else if(t.id==='wipe'){if(confirm('Remove the data from this device? Keep a backup first.')){try{localStorage.removeItem(STORE)}catch(e){}location.reload()}}
 else if(t.id==='find')find();else if(d.pick)choose(HITS[+d.pick]);
 const tip=$('#tip');if(tip){if(d.tip){const[a,b]=d.tip.split('|');tip.textContent=a+': '+b;tip.style.display='block'}else tip.style.display='none'}});
document.addEventListener('pointermove',e=>{const s=e.target.closest&&e.target.closest('#line');if(!s||!window.HP)return;const b=s.getBoundingClientRect(),{pts,who,series,start}=HP,t=start+(e.clientX-b.left)/b.width*(today()-start);let i=pts.findIndex(p=>p>=t);if(i<0)i=pts.length-1;$('#read').textContent=fd(pts[i])+' — '+who.map((w,j)=>(w==='All'?'Combined':w)+' '+inr(series[j][i])).join(' · ')});
document.addEventListener('change',e=>{if(e.target.id==='imp'){const f=e.target.files[0];f&&f.text().then(importCSV)}
 if(e.target.id==='pick'){const h=D.holdings[+e.target.value]||{};for(const[k]of F)$('#form')[k].value!==undefined&&($('#form').elements[k].value=h[k]||($('#form').elements[k].tagName==='SELECT'?$('#form').elements[k].options[0].value:''))}});
document.addEventListener('submit',e=>{e.preventDefault();
 if(e.target.id==='login'){const u=$('#u').value,p=$('#p').value;$('#err').textContent='Checking…';setTimeout(()=>{const d=open_(JSON.parse(getV()),u,p);if(!d){$('#err').textContent='Wrong username or password.';return}D=d;PW=u.trim().toLowerCase()+'\n'+p;persist();render();update()},30);return}
 const i=+$('#pick').value,o=i>=0?{...D.holdings[i]}:{plan:e.target.dataset.plan||'Direct',option:'Growth',ref:null};const before=o.invested;
 for(const[k,,t]of F){const v=e.target.elements[k].value.trim();o[k]=t==='number'?Number(v)||0:v}
 if(!(o.invested>0))o.invested=(o.lump||0)+(o.sip||0)*sipDates(o).length;
 if(!o.name||!o.code||!(o.invested>0))return alert('Fund, scheme code and either total invested or amounts with dates are needed.');
 if(i<0)o.asof=isoNow();if(before!==o.invested){o.ref=null;o.asof=isoNow();if(i>=0&&o.units===D.holdings[i].units&&o.derived){o.units=0;o.derived=false}}
 if(i>=0&&o.units!==D.holdings[i].units)o.derived=false;
 i>=0?D.holdings[i]=o:D.holdings.push(o);status='Saved.';persist();render();update()});

let HITS=[];
async function find(){const q=$('#q').value.trim();if(q.length<3)return;const box=$('#hits');box.textContent='Searching…';
 try{const l=await(await fetch('https://api.mfapi.in/mf/search?q='+encodeURIComponent(q),{referrerPolicy:'no-referrer'})).json();
  HITS=l.filter(x=>!/idcw|dividend|bonus/i.test(x.schemeName)).sort((x,y)=>/direct/i.test(y.schemeName)-/direct/i.test(x.schemeName)).slice(0,15);
  box.innerHTML=HITS.map((x,i)=>`<button type="button" class="hit" data-pick="${i}">${esc(x.schemeName)}</button>`).join('')||'No match. Try fewer words.'}catch(e){box.textContent='Search unavailable. Check the internet.'}}
function choose(x){$('#pick').value='-1';const f=$('#form').elements;f.name.value=x.schemeName.split(' - ')[0];f.code.value=x.schemeCode;f.amc.value=x.schemeName.split(' ')[0];
 $('#form').dataset.plan=/direct/i.test(x.schemeName)?'Direct':'Regular';$('#hits').innerHTML='Selected: <b>'+esc(x.schemeName)+'</b>'}
function start(){const has=getV();$('#app').innerHTML=`<form id="login"><h2>Family Wealth Tracker</h2>${has?'':'<p class="mute">First time on this device: choose your family-data.ftdata file.</p><input id="file" type="file">'}<input id="u" placeholder="Username" autocomplete="username" autocapitalize="none"><input id="p" type="password" placeholder="Password" autocomplete="current-password"><button>Sign in</button><span id="err" class="mute"></span></form>`}
document.addEventListener('change',async e=>{if(e.target.id!=='file'||!e.target.files[0])return;const t=await e.target.files[0].text();try{const v=JSON.parse(t);if(!v.c||!v.m)throw 0;putV(t)?$('#err').textContent='File loaded. Now sign in.':$('#err').textContent='This browser blocks storage.'}catch(x){$('#err').textContent='That is not the data file.'}});
start();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
