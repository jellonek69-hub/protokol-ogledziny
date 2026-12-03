/* Protokół oględzin pojazdu – Crash Automotive
   Aplikacja offline (PWA): formularz → raport PDF + Word (.docx) + plik danych JSON → kolejka wysyłki
   (Google Apps Script → Drive → Synology Cloud Sync  albo  bezpośrednio upload.php na Synology). */
'use strict';
(()=>{
const APP_VER='1.0.0';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const nowStr=()=>{const d=new Date();return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const plDate=v=>v&&/^\d{4}-\d\d-\d\d$/.test(v)?v.split('-').reverse().join('.'):v;
const num=v=>{const x=parseFloat(String(v??'').replace(',','.'));return isNaN(x)?null:x};
const fmtKm=v=>{const x=num(v);return x==null?'—':x.toLocaleString('pl-PL')};
const KEY='ca_protokol_v2',CFGKEY='ca_protokol_cfg';

/* ---------- ustawienia ---------- */
const DEF_CFG={mode:'gas',url:'',token:'',folder:'{rok}/{sygnatura}_{rej}',
 expert:'mgr inż. Marcin Paluch',firm:'CRASH AUTOMOTIVE',firm2:'Biuro Ekspertyz Sądowych',
 line1:'mgr inż. Marcin Paluch · rzeczoznawca samochodowy RS001756',addr:'ul. Rybitwy 22 lok. 227, 30-722 Kraków',
 contact:'tel. +48 731 226 885 · biuro@crashautomotive.pl',autoSend:true,formats:{pdf:true,docx:true,json:true}};
let CFG=structuredClone(DEF_CFG);
try{const c=JSON.parse(localStorage.getItem(CFGKEY)||'{}');Object.assign(CFG,c);CFG.formats={...DEF_CFG.formats,...(c.formats||{})}}catch(e){}
const saveCfg=()=>{try{localStorage.setItem(CFGKEY,JSON.stringify(CFG))}catch(e){}};

/* ---------- definicja protokołu ---------- */
const PAINT=['Maska','Błotnik przedni lewy','Błotnik przedni prawy','Drzwi przednie lewe','Drzwi tylne lewe','Drzwi przednie prawe','Drzwi tylne prawe','Dach','Błotnik tylny lewy','Błotnik tylny prawy','Klapa tylna','Próg lewy','Próg prawy'];
const TIRES=[['PL','Przednie lewe'],['PP','Przednie prawe'],['TL','Tylne lewe'],['TP','Tylne prawe']];
const DTYPES=['Zarysowanie','Wgniecenie','Pęknięcie / rozdarcie','Deformacja','Odprysk','Przetarcie / ślad tarcia','Korozja','Brak elementu','Inne'];
const DDEG=['Lekkie (naprawa)','Średnie (naprawa + lakier)','Poważne (wymiana)'];
const DDIR=['Nie określono','Z przodu','Z tyłu','Z lewej','Z prawej','Z przodu, skośnie z lewej','Z przodu, skośnie z prawej','Z tyłu, skośnie z lewej','Z tyłu, skośnie z prawej','Z góry','Od dołu'];
const CAR=[
 {k:'zp',n:'Zderzak przedni',r:[40,0,120,22,10],t:'zderzak'},
 {k:'rpl',n:'Reflektor przedni lewy',r:[22,4,16,16,4],t:''},
 {k:'rpp',n:'Reflektor przedni prawy',r:[162,4,16,16,4],t:''},
 {k:'ma',n:'Maska',r:[48,26,104,72,8],t:'maska'},
 {k:'bpl',n:'Błotnik przedni lewy',r:[20,26,26,72,6],t:'BPL'},
 {k:'bpp',n:'Błotnik przedni prawy',r:[154,26,26,72,6],t:'BPP'},
 {k:'sc',n:'Szyba czołowa',p:'54,102 146,102 138,134 62,134',c:[100,121],g:1,t:'szyba'},
 {k:'dpl',n:'Drzwi przednie lewe',r:[20,102,32,80,4],t:'DPL'},
 {k:'dpp',n:'Drzwi przednie prawe',r:[148,102,32,80,4],t:'DPP'},
 {k:'da',n:'Dach',r:[60,138,80,118,6],t:'dach'},
 {k:'dtl',n:'Drzwi tylne lewe',r:[20,184,32,78,4],t:'DTL'},
 {k:'dtp',n:'Drzwi tylne prawe',r:[148,184,32,78,4],t:'DTP'},
 {k:'prl',n:'Próg lewy',r:[10,122,8,140,3],t:''},
 {k:'prp',n:'Próg prawy',r:[182,122,8,140,3],t:''},
 {k:'st',n:'Szyba tylna',p:'62,260 138,260 146,290 54,290',c:[100,278],g:1,t:'szyba'},
 {k:'btl',n:'Błotnik tylny lewy',r:[20,266,30,82,6],t:'BTL'},
 {k:'btp',n:'Błotnik tylny prawy',r:[150,266,30,82,6],t:'BTP'},
 {k:'kt',n:'Klapa tylna',r:[54,294,92,56,6],t:'klapa'},
 {k:'zt',n:'Zderzak tylny',r:[40,354,120,22,10],t:'zderzak'},
 {k:'ltl',n:'Lampa tylna lewa',r:[22,356,16,16,4],t:''},
 {k:'ltp',n:'Lampa tylna prawa',r:[162,356,16,16,4],t:''},
 {k:'lul',n:'Lusterko lewe',r:[4,106,14,12,3],t:''},
 {k:'lup',n:'Lusterko prawe',r:[182,106,14,12,3],t:''},
 {k:'kpl',n:'Koło / felga przednia lewa'},{k:'kpp',n:'Koło / felga przednia prawa'},
 {k:'ktl',n:'Koło / felga tylna lewa'},{k:'ktp',n:'Koło / felga tylna prawa'},
 {k:'pas',n:'Pas przedni / chłodnice'},{k:'pod',n:'Podłużnica / elementy nośne'},
 {k:'zaw',n:'Zawieszenie / układ kierowniczy'},{k:'pdw',n:'Podwozie'},{k:'inne',n:'Inny element'}
];
const elName=k=>(CAR.find(c=>c.k===k)||{}).n||k;
const isOdo=()=>/drogomierz/i.test(S.f.rodzaj||'');

const STEPS=[
 {title:'Zlecenie',tip:['Sygnaturę i organ zlecający przepisz z postanowienia lub zlecenia.','Zapisz wszystkie osoby obecne (strony, pełnomocnicy, właściciel) – będą mogły podpisać protokół na końcu.','Pola oznaczone <span class="req">*</span> są obowiązkowe.'],
  cards:[{h:'Dane zlecenia',items:[
   {k:'organ',l:'Organ zlecający',t:'text',ph:'np. Sąd Rejonowy dla Krakowa-Śródmieścia, IV Wydział Gospodarczy'},
   {k:'sprawa',l:'Sygnatura / nr sprawy',t:'text',req:1,ph:'np. IV GC 1241/24/S'},
   {k:'rodzaj',l:'Rodzaj oględzin',t:'select',req:1,o:['Rekonstrukcja zdarzenia / szkoda komunikacyjna','Wycena wartości pojazdu','Drogomierz (stan licznika)','Inne']},
   {t:'row',items:[{k:'data',l:'Data oględzin',t:'date',req:1},{k:'godz',l:'Godzina rozpoczęcia',t:'time'}]},
   {k:'miejsce',l:'Miejsce oględzin',t:'place',req:1,ph:'adres / parking / warsztat'},
   {k:'wykonal',l:'Oględziny wykonał',t:'text',req:1},
   {k:'obecni',l:'Osoby obecne',t:'textarea',ph:'imię i nazwisko, rola (jedna osoba w linii)'},
   {k:'warunki',l:'Warunki oględzin',t:'checks',o:['Światło dzienne','Oświetlenie sztuczne','Hala / zadaszenie','Na zewnątrz','Opady','Pojazd zabrudzony','Pojazd po naprawie']}]}]},
 {title:'Pojazd',tip:['VIN odczytaj z nadwozia (nie tylko z dowodu) i porównaj – rozbieżność opisz w uwagach.','Zdjęcie licznika rób przy włączonym zapłonie, tak by przebieg był czytelny.','Tabliczka znamionowa jest zwykle na słupku B lub w komorze silnika.'],
  cards:[{h:'Identyfikacja',items:[
   {t:'row',items:[{k:'marka',l:'Marka',t:'text',req:1},{k:'model',l:'Model / wersja',t:'text',req:1}]},
   {k:'vin',l:'Numer VIN',t:'vin',req:1},
   {t:'row',items:[{k:'rej',l:'Nr rejestracyjny',t:'text',req:1},{k:'rok',l:'Rok produkcji',t:'number'}]},
   {t:'row',items:[{k:'przebieg',l:'Przebieg [km]',t:'number',req:1},{k:'paliwo',l:'Rodzaj paliwa',t:'select',o:['Benzyna','Diesel','Benzyna + LPG','Hybryda','Elektryczny']}]},
   {t:'row',items:[{k:'kolor',l:'Kolor nadwozia',t:'text'},{k:'kod_lak',l:'Kod lakieru',t:'text'}]},
   {k:'uwagi_id',l:'Uwagi do identyfikacji',t:'textarea',ph:'np. zgodność VIN z dowodem, stan tabliczki'}]},
  {h:'Zdjęcia identyfikacyjne',items:[
   {k:'p_tabliczka',l:'Tabliczka znamionowa',t:'photos',req:1},
   {k:'p_vin',l:'VIN wybity na nadwoziu',t:'photos',req:1},
   {k:'p_licznik',l:'Licznik przebiegu',t:'photos',req:1,h:'Zapłon włączony, cyfry ostre'}]}]},
 {title:'Stan ogólny',tip:['Narożniki fotografuj z ok. 3–4 m, pod kątem ok. 45°, cały pojazd w kadrze.','Unikaj zdjęć pod słońce; przy złym oświetleniu zaznacz to w warunkach oględzin.'],
  cards:[{h:'Zdjęcia narożnikowe',items:[
   {k:'p_pl',l:'Przód – lewy narożnik',t:'photos',req:1},
   {k:'p_pp',l:'Przód – prawy narożnik',t:'photos',req:1},
   {k:'p_tl',l:'Tył – lewy narożnik',t:'photos',req:1},
   {k:'p_tp',l:'Tył – prawy narożnik',t:'photos',req:1}]},
  {h:'Ocena',items:[
   {k:'stan',l:'Stan ogólny pojazdu',t:'select',req:1,o:['Bardzo dobry','Dobry','Średni','Zły']},
   {k:'kompl',l:'Kompletność / dokumenty',t:'checks',o:['Dowód rejestracyjny','Karta pojazdu','Kluczyki (2 szt.)','Książka serwisowa','Trójkąt / gaśnica','Koło zapasowe']},
   {k:'uwagi_og',l:'Uwagi',t:'textarea'}]}]},
 {title:'Powłoka lakiernicza',custom:'paint',tip:['Mierz na środku każdego elementu w kilku punktach – wpisz wartość najwyższą lub reprezentatywną.','Ocena kolorem pojawia się automatycznie (progi orientacyjne).'],
  cards:[{h:'Pomiar',items:[{k:'miernik',l:'Użyty miernik (model)',t:'text'},{k:'uwagi_lak',l:'Uwagi do powłoki',t:'textarea'}]}]},
 {title:'Uszkodzenia',custom:'damage',tip:['Dotknij element na schemacie – otworzy się karta uszkodzenia. Elementy spoza schematu (koła, podłużnice, zawieszenie) dodasz przyciskiem pod schematem.','Do każdego uszkodzenia: zdjęcie ogólne (z kontekstem) i zbliżenie, najlepiej z miarką.','Wysokość strefy uszkodzeń mierz od podłoża – to podstawa do korelacji z drugim pojazdem.']},
 {title:'Drogomierz',custom:'odo',when:isOdo,tip:['Przebieg z zegarów porównaj z odczytami z każdego sterownika, który go przechowuje.','Fotografuj ekran testera z widocznym numerem sterownika i wartością.','Zapisz model testera i wersję oprogramowania.'],
  cards:[{h:'Odczyt drogomierza',items:[
   {t:'row',items:[{k:'odo_zegar',l:'Przebieg na zegarach',t:'number',req:1},{k:'odo_jedn',l:'Jednostka',t:'select',o:['km','mile']}]},
   {k:'tester',l:'Tester diagnostyczny (model, wersja)',t:'text',ph:'np. AUTEL MaxiSys …'},
   {k:'p_odo_tester',l:'Zdjęcia ekranów testera',t:'photos',req:1},
   {k:'uwagi_odo',l:'Uwagi',t:'textarea'}]}]},
 {title:'Ogumienie',custom:'tires',tip:['Bieżnik mierz głębokościomierzem w głównym rowku, w najpłytszym miejscu.','DOT to 4 ostatnie cyfry na boku opony (tydzień i rok produkcji).','Minimalna dopuszczalna głębokość bieżnika w Polsce: 1,6 mm.'],
  cards:[{h:'Koła i zapas',items:[
   {t:'row',items:[{k:'felgi',l:'Felgi',t:'select',o:['Stalowe','Aluminiowe']},{k:'zapas',l:'Koło zapasowe',t:'select',o:['Pełnowymiarowe','Dojazdowe','Zestaw naprawczy','Brak']}]},
   {k:'p_opony',l:'Zdjęcia opon (bieżnik, DOT)',t:'photos'}]}]},
 {title:'Wnętrze',tip:['Deskę rozdzielczą fotografuj przy włączonym zapłonie – widać kontrolki.','Zwróć uwagę na wystrzelone poduszki, ślady zalania, zapach spalenizny.'],
  cards:[{h:'Ocena wnętrza',items:[
   {k:'stan_wn',l:'Stan wnętrza',t:'select',req:1,o:['Bardzo dobry','Dobry','Średni','Zły']},
   {k:'kontrolki',l:'Kontrolki aktywne po uruchomieniu',t:'checks',o:['Brak','Silnik (check engine)','ABS / ESP','Poduszki (SRS)','Ciśnienie opon','Inne']},
   {k:'uwagi_wn',l:'Uwagi',t:'textarea'}]},
  {h:'Zdjęcia wnętrza',items:[
   {k:'p_deska',l:'Deska rozdzielcza',t:'photos',req:1},
   {k:'p_fotele',l:'Fotele / tapicerka',t:'photos'},
   {k:'p_bagaznik',l:'Bagażnik',t:'photos'}]}]},
 {title:'Podsumowanie',custom:'sig',tip:['Przed podpisami przejrzyj protokół w podglądzie raportu (menu ⋮).','Osoby obecne mogą podpisać protokół palcem. Odmowę podpisu zaznacz – pojawi się w raporcie.','Po zakończeniu pliki trafią do kolejki i wyślą się, gdy będzie internet.'],
  cards:[{h:'Zakończenie',items:[
   {k:'uwagi_konc',l:'Uwagi końcowe',t:'textarea'},
   {k:'zastrz',l:'Zastrzeżenia / oświadczenia stron',t:'textarea'},
   {k:'godz_konca',l:'Godzina zakończenia',t:'time'}]}]}
];
const itemsOf=st=>(st.cards||[]).flatMap(c=>c.items).flatMap(i=>i.t==='row'?i.items:[i]);
const visSteps=()=>STEPS.map((s,i)=>i).filter(i=>!STEPS[i].when||STEPS[i].when());

/* ---------- IndexedDB: zdjęcia + kolejka ---------- */
const DB={db:null,mem:{},
 async open(){try{this.db=await new Promise((res,rej)=>{const r=indexedDB.open('ca_protokol',1);r.onupgradeneeded=()=>{r.result.createObjectStore('ph');r.result.createObjectStore('outbox',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  await new Promise(res=>{const rq=this.db.transaction('ph').objectStore('ph').openCursor();rq.onsuccess=()=>{const c=rq.result;if(c){this.mem[c.key]=c.value;c.continue()}else res()};rq.onerror=()=>res()})}catch(e){this.db=null}},
 tx(store,fn){if(!this.db)return Promise.resolve();return new Promise(res=>{try{const t=this.db.transaction(store,'readwrite');const r=fn(t.objectStore(store));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>res()}catch(e){res()}})},
 put(id,v){this.mem[id]=v;this.tx('ph',s=>s.put(v,id))},
 del(id){delete this.mem[id];this.tx('ph',s=>s.delete(id))},
 clear(){this.mem={};this.tx('ph',s=>s.clear())}};
const phData=id=>{const v=DB.mem[id];return v?(typeof v==='string'?{d:v,w:4,h:3}:v):null};
const OB={mem:[],
 async load(){if(!DB.db){this.mem=[];return}this.mem=await new Promise(res=>{const rq=DB.db.transaction('outbox').objectStore('outbox').getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>res([])});this.mem.sort((a,b)=>b.created-a.created)},
 async put(it){const i=this.mem.findIndex(x=>x.id===it.id);if(i<0)this.mem.unshift(it);else this.mem[i]=it;await DB.tx('outbox',s=>s.put(it))},
 async del(id){this.mem=this.mem.filter(x=>x.id!==id);await DB.tx('outbox',s=>s.delete(id))}};

/* ---------- stan ---------- */
let S=blank();
function blank(){return{id:uid(),f:{data:today(),wykonal:CFG.expert||'',odo_jedn:'km'},ph:{},paint:{},tires:{},dmg:[],odo:[],sig:'',sigs:[],step:0,vis:[0],ver:2}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));const d=new Date();$('#saved').textContent='Zapisano '+pad(d.getHours())+':'+pad(d.getMinutes())}catch(e){$('#saved').textContent='Brak zapisu lokalnego'}}
let tt;function toast(m,ms=2600){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),ms)}
const busy=(on,txt)=>{$('#busy').classList.toggle('show',on);if(txt)$('#busyTxt').textContent=txt};

/* ---------- zdjęcia ---------- */
function stamp(x,w,h){const t=nowStr();const fs=Math.max(14,Math.round(w/42));x.font=`600 ${fs}px Arial`;const tw=x.measureText(t).width;x.fillStyle='rgba(0,0,0,.55)';x.fillRect(w-tw-fs*1.3,h-fs*2,tw+fs*.9,fs*1.55);x.fillStyle='#ffd400';x.fillText(t,w-tw-fs*.85,h-fs*.82)}
function resizeFile(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file);const img=new Image();
 img.onload=()=>{const M=1600,s=Math.min(1,M/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);stamp(x,c.width,c.height);URL.revokeObjectURL(url);res({d:c.toDataURL('image/jpeg',.82),w:c.width,h:c.height})};
 img.onerror=()=>{URL.revokeObjectURL(url);rej()};img.src=url})}

/* ---------- pola ---------- */
function fieldHTML(it){
 if(it.t==='row')return `<div class="row2">${it.items.map(fieldHTML).join('')}</div>`;
 if(it.t==='photos')return `<div class="f" data-f="${it.k}">${photoSlot(it.k,it.l,it.req,it.h)}</div>`;
 const v=S.f[it.k]??'',lab=`<label class="l" for="i_${it.k}">${esc(it.l)}${it.req?' <span class="req">*</span>':''}</label>`;
 let inner='';
 switch(it.t){
  case 'select':inner=`<select id="i_${it.k}" data-k="${it.k}"><option value="">— wybierz —</option>${it.o.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;break;
  case 'textarea':inner=`<textarea id="i_${it.k}" data-k="${it.k}" placeholder="${esc(it.ph||'')}">${esc(v)}</textarea>`;break;
  case 'checks':{const arr=S.f[it.k]||[];inner=`<div class="checks">${it.o.map(o=>`<label class="${arr.includes(o)?'on':''}"><input type="checkbox" data-ck="${it.k}" value="${esc(o)}" ${arr.includes(o)?'checked':''}>${esc(o)}</label>`).join('')}</div>`;break}
  case 'vin':inner=`<input type="text" id="i_${it.k}" class="vin" data-k="${it.k}" data-vin="1" maxlength="17" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(v)}" placeholder="17 znaków"><div class="hint" id="vinhint"></div>`;break;
  case 'place':inner=`<div class="inl"><input type="text" id="i_${it.k}" data-k="${it.k}" value="${esc(v)}" placeholder="${esc(it.ph||'')}"><button type="button" class="btn sec sm" id="gpsBtn" title="Pobierz współrzędne GPS">📍 GPS</button></div><div class="hint" id="gpshint">${S.f.gps?'GPS: '+esc(S.f.gps):''}</div>`;break;
  default:inner=`<input type="${it.t}" id="i_${it.k}" data-k="${it.k}" ${it.t==='number'?'inputmode="decimal"':''} value="${esc(v)}" placeholder="${esc(it.ph||'')}">`;
 }
 return `<div class="f" data-f="${it.k}">${lab}${inner}${it.h?`<div class="hint">${esc(it.h)}</div>`:''}</div>`}
function photoSlot(key,label,req,hint){return `<div class="phwrap" data-slot="${key}"><div class="phtitle"><span>${esc(label)}${req?' <span class="req">*</span>':''}</span><span class="phcount"></span></div>${hint?`<div class="hint" style="margin:-4px 0 8px">${esc(hint)}</div>`:''}<div class="thumbs"></div></div>`}
function renderSlot(w){const key=w.dataset.slot,ids=S.ph[key]||[];
 w.querySelector('.thumbs').innerHTML=ids.map(id=>`<div class="thumb"><img src="${(phData(id)||{}).d||''}" alt="zdjęcie"><button type="button" data-delph="${id}" data-slotk="${key}" aria-label="Usuń zdjęcie">✕</button></div>`).join('')+
 `<label class="addph"><b>＋</b>Aparat<input type="file" accept="image/*" capture="environment" class="phin" data-slotk="${key}"></label><label class="addph gal"><b>▤</b>Z galerii<input type="file" accept="image/*" multiple class="phin" data-slotk="${key}"></label>`;
 w.querySelector('.phcount').textContent=ids.length?ids.length+' zdj.':'brak zdjęć'}
const fillSlots=root=>root.querySelectorAll('[data-slot]').forEach(renderSlot);

function vinHint(v){const h=$('#vinhint');if(!h)return;if(!v){h.className='hint';h.textContent='0/17 znaków';return}
 if(/[IOQ]/.test(v)){h.className='hint bad';h.textContent='VIN nie zawiera liter I, O, Q – sprawdź odczyt';return}
 h.className='hint '+(v.length===17?'ok':'');h.textContent=v.length===17?'✓ 17 znaków – format poprawny':v.length+'/17 znaków'}
const paintB=v=>{v=num(v);if(v==null)return{t:'—',b:'na'};if(v<=160)return{t:'fabryczna',b:'ok'};if(v<=300)return{t:'lakierowany',b:'warn'};return{t:'szpachla?',b:'bad'}};
const treadB=v=>{v=num(v);if(v==null)return{t:'—',b:'na'};if(v<1.6)return{t:'poniżej 1,6 mm',b:'bad'};if(v<3)return{t:'do wymiany wkrótce',b:'warn'};return{t:'dobry',b:'ok'}};
const odoB=(v,ref)=>{v=num(v);ref=num(ref);if(v==null||ref==null)return{t:'—',b:'na'};const d=v-ref;if(Math.abs(d)<=50)return{t:'zgodny',b:'ok'};return{t:(d>0?'+':'')+d.toLocaleString('pl-PL'),b:d>0?'bad':'warn'}};
const badgeHTML=x=>`<span class="badge b-${x.b}">${esc(x.t)}</span>`;

/* ---------- schemat nadwozia (atrybuty inline – działa też w eksporcie PNG) ---------- */
function carSVG(size){const W=size?` width="${size}" height="${Math.round(size*414/200)}"`:'';
 let s=`<svg class="carsvg" viewBox="0 -18 200 414"${W} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Schemat nadwozia" font-family="Arial, sans-serif">`;
 if(size)s+=`<rect x="0" y="-18" width="200" height="414" fill="#ffffff"/>`;
 s+=`<text x="100" y="-6" font-size="10" font-weight="700" fill="#1f3a5f" text-anchor="middle">▲ PRZÓD</text>`;
 [[9,34],[180,34],[9,280],[180,280]].forEach(([x,y])=>s+=`<rect x="${x}" y="${y}" width="11" height="50" rx="3" fill="#39424d"/>`);
 let pills='';
 CAR.forEach(c=>{if(!c.r&&!c.p)return;const nums=S.dmg.map((d,i)=>d.el===c.k?i+1:0).filter(Boolean);
  const fill=nums.length?'#f5b5b5':(c.g?'#d3e6f5':'#eef2f6'),stroke=nums.length?'#d64545':'#7a8794';
  const at=`class="el" data-el="${c.k}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"`;
  let cx,cy;if(c.r){const[x,y,w,h,rx]=c.r;s+=`<rect ${at} x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"><title>${c.n}</title></rect>`;cx=x+w/2;cy=y+h/2}
  else{s+=`<polygon ${at} points="${c.p}"><title>${c.n}</title></polygon>`;[cx,cy]=c.c}
  if(c.t&&!nums.length)s+=`<text x="${cx}" y="${cy+3}" font-size="9" fill="#56626e" text-anchor="middle" pointer-events="none">${c.t}</text>`;
  if(nums.length){const t=nums.join(','),w=8+t.length*5.6;pills+=`<g pointer-events="none"><rect x="${cx-w/2}" y="${cy-7}" width="${w}" height="14" rx="7" fill="#d64545"/><text x="${cx}" y="${cy+3.3}" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">${t}</text></g>`}});
 return s+pills+`<text x="100" y="392" font-size="10" font-weight="700" fill="#1f3a5f" text-anchor="middle">TYŁ</text></svg>`}
function carPNG(){return new Promise(res=>{const svg=carSVG(400);const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=400;c.height=828;c.getContext('2d').drawImage(img,0,0,400,828);res({d:c.toDataURL('image/png'),w:400,h:828})};img.onerror=()=>res(null);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}

/* ---------- kroki niestandardowe ---------- */
function paintHTML(){return `<div class="card"><h3>Grubość powłoki [µm]</h3><table class="ptable">${PAINT.map(p=>`<tr><td>${p}</td><td style="width:92px"><input type="number" inputmode="decimal" data-paint="${p}" value="${esc(S.paint[p]??'')}" placeholder="µm" aria-label="${p}"></td><td style="width:96px;text-align:right">${badgeHTML(paintB(S.paint[p]))}</td></tr>`).join('')}</table>
 <div class="legend"><span>${badgeHTML(paintB(100))} ≤ 160</span><span>${badgeHTML(paintB(200))} 161–300</span><span>${badgeHTML(paintB(400))} &gt; 300</span></div></div>`}
const zone=d=>{const a=[];if(d.h_od||d.h_do)a.push(`wys. ${d.h_od||'?'}–${d.h_do||'?'} cm od podłoża`);if(d.szer)a.push(`szer. ${d.szer} cm`);if(d.gleb)a.push(`głęb. ${d.gleb} cm`);return a.join('; ')};
function damageHTML(){return `<div class="card"><h3>Schemat nadwozia</h3><div class="hint" style="margin:-6px 0 10px">Dotknij element, aby dodać uszkodzenie.</div><div class="carwrap">${carSVG()}</div>
 <div style="margin-top:10px;text-align:center"><button type="button" class="btn sec sm" id="addOther">＋ Element spoza schematu</button></div></div>
 <div class="card" data-f="brak_usz"><h3>Lista uszkodzeń (${S.dmg.length})</h3><div class="dlist">${S.dmg.length?S.dmg.map((d,i)=>`<div class="d"><div class="dnum">${i+1}</div><div class="info"><b>${esc(elName(d.el))}</b><br>${esc(d.type)}${d.deg?' – '+esc(d.deg):''}${zone(d)?`<br><small>${esc(zone(d))}</small>`:''}${d.kier&&d.kier!=='Nie określono'?`<br><small>Kierunek: ${esc(d.kier)}</small>`:''}${d.desc?`<br><small>${esc(d.desc)}</small>`:''}<br><small>${(S.ph['dmg_'+d.id]||[]).length} zdj.</small></div><button type="button" class="btn sec sm" data-editd="${d.id}">Edytuj</button></div>`).join(''):'<div class="hint" style="padding:4px 0 10px">Brak zaznaczonych uszkodzeń.</div>'}</div>
 ${S.dmg.length?'':`<div class="checks" style="margin-top:6px"><label class="${S.f.brak_usz?'on':''}"><input type="checkbox" data-single="brak_usz" ${S.f.brak_usz?'checked':''}> Nie stwierdzono uszkodzeń</label></div>`}</div>`}
function odoHTML(){const ref=S.f.odo_zegar;return `<div class="card"><h3>Odczyty ze sterowników</h3><div class="hint" style="margin:-6px 0 10px">Różnica liczona względem przebiegu na zegarach.</div>
 <table class="ptable">${S.odo.map(r=>`<tr><td><input type="text" class="tl" data-odo="${r.id}.ster" value="${esc(r.ster)}" placeholder="sterownik (np. ECU, ABS, BCM)"></td><td style="width:110px"><input type="number" inputmode="decimal" data-odo="${r.id}.km" value="${esc(r.km)}" placeholder="przebieg"></td><td style="width:92px;text-align:right" data-ob="${r.id}">${badgeHTML(odoB(r.km,ref))}</td><td style="width:40px"><button type="button" class="btn dan sm" data-delodo="${r.id}" aria-label="Usuń">✕</button></td></tr>`).join('')}</table>
 <div style="margin-top:10px"><button type="button" class="btn sec sm" id="addOdo">＋ Dodaj odczyt</button></div></div>`}
function tiresHTML(){return TIRES.map(([p,n])=>{const t=S.tires[p]||{};return `<div class="card tire" data-f="tire_${p}"><h3>${n} <span data-tb="${p}">${badgeHTML(treadB(t.bieznik))}</span></h3>
 <div class="row2"><div class="f"><label class="l">Producent / model</label><input type="text" data-tire="${p}.prod" value="${esc(t.prod)}"></div><div class="f"><label class="l">Rozmiar</label><input type="text" data-tire="${p}.rozm" value="${esc(t.rozm)}" placeholder="205/55 R16 91V"></div></div>
 <div class="row2"><div class="f"><label class="l">Bieżnik [mm] <span class="req">*</span></label><input type="number" step="0.1" inputmode="decimal" data-tire="${p}.bieznik" value="${esc(t.bieznik)}"></div><div class="f"><label class="l">DOT (tydz./rok)</label><input type="text" inputmode="numeric" maxlength="4" data-tire="${p}.dot" value="${esc(t.dot)}" placeholder="np. 2423"></div></div>
 ${p==='PL'?'<button type="button" class="btn sec sm" id="copyTire">Skopiuj producenta i rozmiar na pozostałe koła</button>':''}</div>`}).join('')}
function sigHTML(){return `<div class="card" data-f="sig"><h3>Podpis oglądającego <span class="req">*</span></h3><div class="hint" style="margin:-6px 0 8px">${esc(S.f.wykonal||'')}</div><div class="sigbox"><canvas data-sig="main"></canvas><div class="sigline"></div></div><div class="sigrow"><span class="hint">Podpisz palcem lub rysikiem</span><button type="button" class="btn sec sm" data-sigclr="main">Wyczyść</button></div></div>
 ${S.sigs.map((g,i)=>`<div class="card"><h3>Podpis osoby obecnej ${i+1}</h3>
  <div class="row2"><div class="f"><label class="l">Imię i nazwisko</label><input type="text" data-sg="${g.id}.name" value="${esc(g.name)}"></div><div class="f"><label class="l">Rola</label><input type="text" data-sg="${g.id}.role" value="${esc(g.role)}" placeholder="np. właściciel, pełnomocnik powoda"></div></div>
  ${g.refused?'<div class="warnbox" style="margin:0">Osoba odmówiła podpisu.</div>':`<div class="sigbox"><canvas data-sig="${g.id}"></canvas><div class="sigline"></div></div>`}
  <div class="sigrow"><div class="checks"><label class="${g.refused?'on':''}"><input type="checkbox" data-sgref="${g.id}" ${g.refused?'checked':''}> Odmowa podpisu</label></div><span style="display:flex;gap:8px">${g.refused?'':`<button type="button" class="btn sec sm" data-sigclr="${g.id}">Wyczyść</button>`}<button type="button" class="btn dan sm" data-sgdel="${g.id}">Usuń</button></span></div></div>`).join('')}
 <div style="margin-bottom:12px"><button type="button" class="btn sec sm" id="addSig">＋ Podpis osoby obecnej</button></div>`}
const CUSTOM={paint:paintHTML,damage:damageHTML,odo:odoHTML,tires:tiresHTML,sig:sigHTML};

/* ---------- render ---------- */
function render(){const vs=visSteps();if(!vs.includes(S.step))S.step=vs[0];const st=STEPS[S.step],pos=vs.indexOf(S.step);if(!S.vis.includes(S.step))S.vis.push(S.step);
 const cards=(st.cards||[]).map(c=>`<div class="card"><h3>${c.h}</h3>${c.items.map(fieldHTML).join('')}</div>`).join('');
 const cu=st.custom?CUSTOM[st.custom]():'';
 $('#main').innerHTML=`<h2>${pos+1}. ${st.title}</h2><details class="tip"${S.f._tips===false?'':' open'}><summary>Wskazówki dla oglądającego</summary><ul>${st.tip.map(x=>`<li>${x}</li>`).join('')}</ul></details>`+(st.custom==='sig'||st.custom==='odo'?cards+cu:cu+cards)+`<div class="hint" style="text-align:center;margin-top:18px">Protokół oględzin · wersja ${APP_VER}</div>`;
 fillSlots($('#main'));vinHint(S.f.vin||'');if(st.custom==='sig')initSigs();
 const last=pos===vs.length-1;
 $('#navin').innerHTML=(pos>0?'<button type="button" class="btn sec" id="bPrev">← Wstecz</button>':'')+(!last?`<button type="button" class="btn pri" id="bNext">Dalej: ${STEPS[vs[pos+1]].title} →</button>`:'<button type="button" class="btn pri" id="bRep">Zakończ i przygotuj raport</button>');
 updateChips();save()}
function updateChips(){const vs=visSteps();let done=0;$('#chips').innerHTML=vs.map((i,n)=>{const d=S.vis.includes(i)&&!missing(i).length;if(d)done++;return `<button type="button" class="chip ${i===S.step?'act':''} ${d?'done':''}" data-i="${i}">${n+1}. ${STEPS[i].title}</button>`}).join('');
 $('#progBar').style.width=(done/vs.length*100)+'%';const a=$('#chips .act');if(a)a.scrollIntoView({block:'nearest',inline:'center'});
 $('#htitle').textContent=S.f.rej?('Oględziny · '+S.f.rej):'Protokół oględzin pojazdu'}

function missing(i){const st=STEPS[i],out=[];
 for(const it of itemsOf(st)){if(!it.req)continue;const v=S.f[it.k];
  if(it.t==='photos'){if(!(S.ph[it.k]||[]).length)out.push(it)}
  else if(it.t==='vin'){if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(v||''))out.push(it)}
  else if(it.t==='checks'){if(!(v||[]).length)out.push(it)}
  else if(!String(v??'').trim())out.push(it)}
 if(st.custom==='damage'&&!S.dmg.length&&!S.f.brak_usz)out.push({k:'brak_usz',l:'uszkodzenia (zaznacz lub potwierdź brak)'});
 if(st.custom==='tires')TIRES.forEach(([p,n])=>{if(!String((S.tires[p]||{}).bieznik??'').trim())out.push({k:'tire_'+p,l:'bieżnik – '+n.toLowerCase()})});
 if(st.custom==='sig'&&!S.sig)out.push({k:'sig',l:'podpis oglądającego'});
 return out}
const clearErr=k=>document.querySelectorAll(`[data-f="${k}"]`).forEach(e=>e.classList.remove('err'));
function goStep(i){if(!visSteps().includes(i))return;S.step=i;render();window.scrollTo(0,0)}
function next(){const m=missing(S.step);if(m.length){m.forEach(it=>document.querySelectorAll(`[data-f="${it.k}"]`).forEach(e=>e.classList.add('err')));const f=document.querySelector('.err');if(f)f.scrollIntoView({behavior:'smooth',block:'center'});toast('Uzupełnij: '+m.map(x=>x.l).join(', '),3600);return false}
 const vs=visSteps(),p=vs.indexOf(S.step);if(p<vs.length-1)goStep(vs[p+1]);return true}

/* ---------- podpisy ---------- */
function initSigs(){document.querySelectorAll('canvas[data-sig]').forEach(c=>{const key=c.dataset.sig;
 const get=()=>key==='main'?S.sig:(S.sigs.find(g=>g.id===key)||{}).img;
 const set=v=>{if(key==='main')S.sig=v;else{const g=S.sigs.find(g=>g.id===key);if(g)g.img=v}save();if(key==='main'){clearErr('sig');updateChips()}};
 const r=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;c.width=r.width*dpr;c.height=r.height*dpr;const x=c.getContext('2d');x.scale(dpr,dpr);x.lineWidth=2.3;x.lineCap='round';x.lineJoin='round';x.strokeStyle=x.fillStyle='#14306b';
 const cur=get();if(cur){const im=new Image();im.onload=()=>x.drawImage(im,0,0,r.width,r.height);im.src=cur}
 let dr=false,last;const pos=e=>{const b=c.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};
 c.onpointerdown=e=>{dr=true;last=pos(e);try{c.setPointerCapture(e.pointerId)}catch(_){}x.beginPath();x.arc(last[0],last[1],1.1,0,7);x.fill()};
 c.onpointermove=e=>{if(!dr)return;const p=pos(e);x.beginPath();x.moveTo(last[0],last[1]);x.lineTo(p[0],p[1]);x.stroke();last=p};
 c.onpointerup=c.onpointercancel=()=>{if(!dr)return;dr=false;set(c.toDataURL('image/png'))};
 c._clear=()=>{x.clearRect(0,0,c.width,c.height);set('')}})}

/* ---------- karta uszkodzenia ---------- */
let dEdit=null,sheetMode='';
const ov=$('#ov'),sheet=$('#sheet');
function radios(name,opts,val){return `<div class="checks">${opts.map(o=>`<label class="${o===val?'on':''}"><input type="radio" name="${name}" value="${esc(o)}" ${o===val?'checked':''}>${esc(o)}</label>`).join('')}</div>`}
function openDamage(el,id){const ex=id?S.dmg.find(d=>d.id===id):null;dEdit={isNew:!ex,d:ex?{...ex}:{id:uid(),el,type:'',deg:'',desc:'',h_od:'',h_do:'',szer:'',gleb:'',kier:''}};const d=dEdit.d;sheetMode='dmg';
 sheet.innerHTML=`<h3>${ex?'Uszkodzenie nr '+(S.dmg.indexOf(ex)+1):'Nowe uszkodzenie'}</h3>
 <div class="f"><label class="l" for="d_el">Element</label><select id="d_el">${CAR.map(c=>`<option value="${c.k}" ${c.k===d.el?'selected':''}>${c.n}</option>`).join('')}</select></div>
 <div class="f" id="f_dtype"><label class="l">Rodzaj uszkodzenia <span class="req">*</span></label>${radios('dtype',DTYPES,d.type)}</div>
 <div class="f"><label class="l">Stopień</label>${radios('ddeg',DDEG,d.deg)}</div>
 <h4>Strefa uszkodzeń (do korelacji)</h4>
 <div class="row2"><div class="f"><label class="l" for="d_hod">Wysokość od podłoża – od [cm]</label><input type="number" inputmode="decimal" id="d_hod" value="${esc(d.h_od)}"></div><div class="f"><label class="l" for="d_hdo">– do [cm]</label><input type="number" inputmode="decimal" id="d_hdo" value="${esc(d.h_do)}"></div></div>
 <div class="row2"><div class="f"><label class="l" for="d_szer">Szerokość strefy [cm]</label><input type="number" inputmode="decimal" id="d_szer" value="${esc(d.szer)}"></div><div class="f"><label class="l" for="d_gleb">Głębokość deformacji [cm]</label><input type="number" inputmode="decimal" id="d_gleb" value="${esc(d.gleb)}"></div></div>
 <div class="f"><label class="l" for="d_kier">Kierunek działania siły</label><select id="d_kier">${DDIR.map(o=>`<option ${o===(d.kier||'Nie określono')?'selected':''}>${o}</option>`).join('')}</select></div>
 <div class="f"><label class="l" for="d_desc">Opis</label><textarea id="d_desc" placeholder="np. wgniecenie ok. 10×5 cm w dolnej części, ślady przeniesienia lakieru koloru czarnego">${esc(d.desc)}</textarea></div>
 <div class="f">${photoSlot('dmg_'+d.id,'Zdjęcia uszkodzenia',false,'Zdjęcie ogólne i zbliżenie, najlepiej z miarką')}</div>
 <div class="sbtns"><button type="button" class="btn pri" id="d_save">Zapisz</button>${ex?'<button type="button" class="btn dan" id="d_del">Usuń</button>':''}<button type="button" class="btn sec" id="d_cancel">Anuluj</button></div>`;
 fillSlots(sheet);ov.classList.add('show')}
function dropPhotos(key){(S.ph[key]||[]).forEach(id=>DB.del(id));delete S.ph[key]}
function closeSheet(){ov.classList.remove('show');sheetMode='';dEdit=null}
function cancelDamage(){if(dEdit&&dEdit.isNew)dropPhotos('dmg_'+dEdit.d.id);closeSheet();save()}
function saveDamage(){const d=dEdit.d,t=sheet.querySelector('input[name=dtype]:checked');if(!t){$('#f_dtype').classList.add('err');toast('Wybierz rodzaj uszkodzenia');return}
 d.el=$('#d_el').value;d.type=t.value;d.deg=(sheet.querySelector('input[name=ddeg]:checked')||{}).value||'';d.desc=$('#d_desc').value.trim();
 d.h_od=$('#d_hod').value;d.h_do=$('#d_hdo').value;d.szer=$('#d_szer').value;d.gleb=$('#d_gleb').value;d.kier=$('#d_kier').value;
 if(dEdit.isNew)S.dmg.push(d);else S.dmg[S.dmg.findIndex(x=>x.id===d.id)]=d;S.f.brak_usz=false;closeSheet();render();toast('Zapisano uszkodzenie')}
function confirmSheet(title,text,yesLabel,onYes){sheetMode='confirm';sheet.innerHTML=`<h3>${title}</h3><p style="margin:0 0 6px">${text}</p><div class="sbtns"><button type="button" class="btn dan" id="c_yes">${yesLabel}</button><button type="button" class="btn sec" id="c_no">Anuluj</button></div>`;ov.classList.add('show');$('#c_yes').onclick=()=>{closeSheet();onYes()};$('#c_no').onclick=closeSheet}

/* ---------- model raportu (wspólny dla podglądu, PDF i Worda) ---------- */
function buildModel(){
 const v=k=>{const x=S.f[k];return Array.isArray(x)?(x.length?x.join(', '):'—'):(String(x??'').trim()||'—')};
 const godz=[S.f.godz,S.f.godz_konca].filter(Boolean).join('–');
 const secs=[];
 secs.push({h:'Dane oględzin',b:[{kv:[['Organ zlecający',v('organ')],['Sygnatura / nr sprawy',v('sprawa')],['Rodzaj oględzin',v('rodzaj')],['Data i godzina',(plDate(S.f.data)||'—')+(godz?', godz. '+godz:'')],['Miejsce',v('miejsce')+(S.f.gps?'\nGPS: '+S.f.gps:'')],['Warunki oględzin',v('warunki')],['Oględziny wykonał',v('wykonal')],['Osoby obecne',v('obecni')]]}]});
 secs.push({h:'Identyfikacja pojazdu',b:[{kv:[['Marka / model',v('marka')+' '+(S.f.model||'')],['Numer VIN',v('vin')],['Nr rejestracyjny',v('rej')],['Rok produkcji',v('rok')],['Przebieg',S.f.przebieg?fmtKm(S.f.przebieg)+' km':'—'],['Paliwo',v('paliwo')],['Kolor / kod lakieru',v('kolor')+(S.f.kod_lak?' / '+S.f.kod_lak:'')],['Uwagi',v('uwagi_id')]]}]});
 secs.push({h:'Stan ogólny',b:[{kv:[['Stan ogólny',v('stan')],['Kompletność / dokumenty',v('kompl')],['Uwagi',v('uwagi_og')]]}]});
 const pr=PAINT.filter(p=>String(S.paint[p]??'').trim()).map(p=>[p,S.paint[p]+' µm',paintB(S.paint[p])]);
 secs.push({h:'Powłoka lakiernicza',b:[pr.length?{tab:{head:['Element','Grubość','Ocena'],w:[3,1.2,1.4],rows:pr}}:{p:'Nie wykonano pomiarów.'},{kv:[['Miernik',v('miernik')],['Uwagi',v('uwagi_lak')]]}]});
 if(S.dmg.length)secs.push({h:'Uszkodzenia',b:[{car:true},{tab:{head:['Nr','Element','Rodzaj / stopień','Strefa uszkodzeń','Kierunek siły','Opis'],w:[.5,1.6,1.6,1.8,1.2,2.4],rows:S.dmg.map((d,i)=>[String(i+1),elName(d.el),d.type+(d.deg?'\n'+d.deg:''),zone(d)||'—',d.kier&&d.kier!=='Nie określono'?d.kier:'—',d.desc||'—'])}}]});
 else secs.push({h:'Uszkodzenia',b:[{p:S.f.brak_usz?'Nie stwierdzono uszkodzeń.':'—'}]});
 if(isOdo()){const ref=S.f.odo_zegar,j=S.f.odo_jedn||'km';
  secs.push({h:'Drogomierz',b:[{kv:[['Przebieg na zegarach',S.f.odo_zegar?fmtKm(S.f.odo_zegar)+' '+j:'—'],['Tester diagnostyczny',v('tester')]]},
   S.odo.length?{tab:{head:['Sterownik / źródło',`Przebieg [${j}]`,'Różnica do zegarów'],w:[2.4,1.4,1.6],rows:S.odo.map(r=>[r.ster||'—',fmtKm(r.km),odoB(r.km,ref)])}}:{p:'Brak odczytów ze sterowników.'},
   {kv:[['Uwagi',v('uwagi_odo')]]}]})}
 secs.push({h:'Ogumienie',b:[{tab:{head:['Koło','Producent','Rozmiar','Bieżnik','DOT','Ocena'],w:[1.3,1.8,1.6,.9,.8,1.5],rows:TIRES.map(([p,nm])=>{const t=S.tires[p]||{};return[nm,t.prod||'—',t.rozm||'—',t.bieznik?t.bieznik+' mm':'—',t.dot||'—',treadB(t.bieznik)]})}},{kv:[['Felgi',v('felgi')],['Koło zapasowe',v('zapas')]]}]});
 secs.push({h:'Wnętrze',b:[{kv:[['Stan wnętrza',v('stan_wn')],['Aktywne kontrolki',v('kontrolki')],['Uwagi',v('uwagi_wn')]]}]});
 secs.push({h:'Uwagi końcowe',b:[{kv:[['Uwagi końcowe',v('uwagi_konc')],['Zastrzeżenia / oświadczenia stron',v('zastrz')]]}]});
 let n=0;const photos=[];const add=(key,cap)=>(S.ph[key]||[]).forEach(id=>{const p=phData(id);if(p)photos.push({...p,cap:`Fot. ${++n}. ${cap}`})});
 visSteps().forEach(i=>itemsOf(STEPS[i]).filter(x=>x.t==='photos').forEach(x=>add(x.k,x.l)));
 S.dmg.forEach((d,i)=>add('dmg_'+d.id,`Uszkodzenie nr ${i+1} – ${elName(d.el)}`));
 secs.push({h:'Dokumentacja fotograficzna',b:[photos.length?{photos}:{p:'Brak zdjęć.'}]});
 const sigs=[{img:S.sig,label:(S.f.wykonal||'')+' – oglądający'}].concat(S.sigs.map(g=>({img:g.refused?'':g.img,refused:g.refused,label:[g.name,g.role].filter(Boolean).join(', ')||'osoba obecna'})));
 return{title:'PROTOKÓŁ OGLĘDZIN POJAZDU',sub:[S.f.marka,S.f.model].filter(Boolean).join(' ')+(S.f.rej?' · '+S.f.rej:'')+(S.f.sprawa?' · sygn. '+S.f.sprawa:''),secs,sigs,gen:nowStr()}}

/* ---------- podgląd HTML ---------- */
function modelHTML(M){const cell=c=>c&&typeof c==='object'?badgeHTML(c):esc(c).replace(/\n/g,'<br>');
 const blk=b=>b.kv?`<table class="kv">${b.kv.map(([a,x])=>`<tr><th>${esc(a)}</th><td>${cell(x)}</td></tr>`).join('')}</table>`
  :b.tab?`<div class="tw"><table><tr>${b.tab.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${b.tab.rows.map(r=>`<tr>${r.map(c=>`<td>${cell(c)}</td>`).join('')}</tr>`).join('')}</table></div>`
  :b.p?`<p style="margin:0 0 6px">${esc(b.p)}</p>`:b.car?carSVG():b.photos?`<div class="grid">${b.photos.map(p=>`<figure><img src="${p.d}" alt=""><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`:'';
 return `<div class="rep"><div class="lh"><div><b>${esc(CFG.firm)}</b>${esc(CFG.firm2)}</div><div>${esc(CFG.line1)}<br>${esc(CFG.addr)}<br>${esc(CFG.contact)}</div></div>
 <h1>${M.title}</h1><div class="sub">${esc(M.sub)}</div>
 ${M.secs.map((s,i)=>{const bs=s.b;if(bs[0]&&bs[0].car)return `<h4>${i+1}. ${esc(s.h)}</h4><div class="flex">${carSVG()}${blk(bs[1])}</div>${bs.slice(2).map(blk).join('')}`;return `<h4>${i+1}. ${esc(s.h)}</h4>${bs.map(blk).join('')}`}).join('')}
 <div class="sigs">${M.sigs.map(g=>`<div>${g.refused?'<div class="ref">odmowa podpisu</div>':g.img?`<img src="${g.img}" alt="podpis">`:'<div style="height:76px"></div>'}<span>${esc(g.label)}</span></div>`).join('')}</div>
 <div class="foot">Wygenerowano ${M.gen} · Protokół oględzin v${APP_VER}</div></div>`}
function showReport(){const vs=visSteps();const miss=vs.map(i=>({s:STEPS[i],m:missing(i)})).filter(x=>x.m.length);
 const M=buildModel();
 $('#report').innerHTML=`<div class="repbar"><button type="button" class="btn sec" id="rBack">← Wróć do edycji</button><button type="button" class="btn pri" id="rSend" ${miss.length?'disabled':''}>Zakończ i wyślij</button><button type="button" class="btn sec" id="rPdf">Pobierz PDF</button><button type="button" class="btn sec" id="rDocx">Pobierz Word</button><button type="button" class="btn sec" id="rShare">Udostępnij…</button></div>
 ${miss.length?`<div class="warnbox"><b>Protokół niekompletny.</b> Brakuje: ${miss.map(x=>esc(x.s.title)+' ('+x.m.map(i=>esc(i.l)).join(', ')+')').join('; ')}</div>`:''}
 ${S.done?`<div class="okbox">Ten protokół został już zakończony ${esc(S.done)} i dodany do kolejki wysyłki. Ponowne „Zakończ i wyślij” doda nową wersję plików.</div>`:''}
 ${modelHTML(M)}`;
 $('#main').style.display='none';$('#nav').style.display='none';$('#report').style.display='block';window.scrollTo(0,0)}
function hideReport(){$('#report').style.display='none';$('#main').style.display='';$('#nav').style.display='';render()}

/* ---------- PDF (pdfmake) ---------- */
const COL={ok:'#1f9d55',warn:'#cf8500',bad:'#d64545',na:'#c3cad3'},NAVY='#1f3a5f';
const gridL={hLineColor:()=>'#cfd6de',vLineColor:()=>'#cfd6de',hLineWidth:()=>.6,vLineWidth:()=>.6,paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>3,paddingBottom:()=>3};
async function buildPDF(M){if(!window.pdfMake)throw new Error('Brak biblioteki PDF');
 const car=M.secs.some(s=>s.b[0]&&s.b[0].car)?await carPNG():null;
 const cell=c=>c&&typeof c==='object'?{text:c.t,color:'#fff',fillColor:COL[c.b],bold:true,fontSize:8,alignment:'center'}:{text:String(c??'')};
 const ww=w=>{const s=w.reduce((a,b)=>a+b,0);return w.map(x=>(x/s*100).toFixed(2)+'%')};
 const blk=b=>b.kv?{table:{widths:['36%','*'],body:b.kv.map(([a,x])=>[{text:a,bold:true,fillColor:'#f0f3f6'},cell(x)])},layout:gridL,margin:[0,0,0,6]}
  :b.tab?{table:{headerRows:1,widths:ww(b.tab.w),body:[b.tab.head.map(h=>({text:h,bold:true,fillColor:'#f0f3f6'}))].concat(b.tab.rows.map(r=>r.map(cell)))},layout:gridL,margin:[0,0,0,6]}
  :b.p?{text:b.p,margin:[0,0,0,6]}
  :b.photos?{table:{widths:['50%','50%'],dontBreakRows:true,body:chunk(b.photos,2).map(r=>[0,1].map(i=>r[i]?{stack:[{image:r[i].d,fit:[248,186],alignment:'center'},{text:r[i].cap,fontSize:8,color:'#647181',margin:[0,2,0,8]}]}:{text:''}))},layout:'noBorders'}:{text:''};
 const content=[{text:M.title,fontSize:17,bold:true,alignment:'center',margin:[0,0,0,2]},{text:M.sub,alignment:'center',color:'#647181',margin:[0,0,0,10]}];
 M.secs.forEach((s,i)=>{content.push({table:{widths:['*'],body:[[{text:`${i+1}. ${s.h}`,color:'#fff',bold:true,fillColor:NAVY}]]},layout:{hLineWidth:()=>0,vLineWidth:()=>0,paddingLeft:()=>6,paddingTop:()=>3,paddingBottom:()=>3},margin:[0,10,0,6],headlineLevel:1});
  if(s.b[0]&&s.b[0].car&&car){content.push({columns:[{image:car.d,width:120},{width:'*',stack:[blk(s.b[1])]}],columnGap:12});s.b.slice(2).forEach(b=>content.push(blk(b)))}
  else s.b.forEach(b=>content.push(blk(b)))});
 content.push({columns:M.sigs.map(g=>({width:'*',stack:[g.refused?{text:'odmowa podpisu',italics:true,color:COL.bad,alignment:'center',margin:[0,22,0,22]}:g.img?{image:g.img,fit:[160,60],alignment:'center'}:{text:' ',margin:[0,0,0,60]},{canvas:[{type:'line',x1:10,y1:2,x2:150,y2:2,lineWidth:.6,lineColor:'#777'}],alignment:'center'},{text:g.label,fontSize:8,color:'#647181',alignment:'center'}]})),columnGap:10,margin:[0,24,0,0],unbreakable:true});
 const dd={pageSize:'A4',pageMargins:[40,72,40,46],defaultStyle:{fontSize:9.5,lineHeight:1.15},
  info:{title:'Protokół oględzin '+(S.f.rej||''),author:CFG.firm+' '+CFG.firm2},
  pageBreakBefore:(node,next)=>node.headlineLevel===1&&next.length===0,
  header:()=>({margin:[40,22,40,0],stack:[{columns:[{width:'*',stack:[{text:CFG.firm,bold:true,color:NAVY,fontSize:12},{text:CFG.firm2,fontSize:8,color:'#647181'}]},{width:'auto',stack:[CFG.line1,CFG.addr,CFG.contact].map(t=>({text:t,fontSize:7.5,color:'#647181',alignment:'right'}))}]},{canvas:[{type:'line',x1:0,y1:5,x2:515,y2:5,lineWidth:1.5,lineColor:NAVY}]}]}),
  footer:(cp,pc)=>({margin:[40,12,40,0],columns:[{text:'Protokół oględzin'+(S.f.sprawa?' · sygn. '+S.f.sprawa:'')+(S.f.rej?' · '+S.f.rej:''),fontSize:7.5,color:'#647181'},{text:`Strona ${cp} z ${pc}`,fontSize:7.5,color:'#647181',alignment:'right'}]}),
  content};
 return new Promise((res,rej)=>{try{pdfMake.createPdf(dd).getBlob(b=>res(b))}catch(e){rej(e)}})}
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};

/* ---------- Word (docx) ---------- */
const b64=d=>{const s=atob(d.split(',')[1]);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
async function buildDOCX(M){if(!window.docx)throw new Error('Brak biblioteki Word');
 const D=window.docx,{Document,Packer,Paragraph,TextRun,Table,TableRow,TableCell,WidthType,ImageRun,AlignmentType,ShadingType,BorderStyle,Header,Footer,PageNumber,TableLayoutType}=D;
 const FONT='Arial',SZ=19;
 const run=(t,o={})=>String(t??'').split('\n').map((x,i)=>new TextRun({text:x,break:i?1:0,font:FONT,size:o.size||SZ,bold:o.bold,color:o.color,italics:o.italics}));
 const para=(t,o={})=>new Paragraph({children:run(t,o),alignment:o.align,spacing:{after:o.after??0,before:o.before??0}});
 const bord={style:BorderStyle.SINGLE,size:4,color:'CFD6DE'},borders={top:bord,bottom:bord,left:bord,right:bord,insideHorizontal:bord,insideVertical:bord};
 const nob={style:BorderStyle.NONE,size:0,color:'FFFFFF'},noBorders={top:nob,bottom:nob,left:nob,right:nob,insideHorizontal:nob,insideVertical:nob};
 const mar={top:50,bottom:50,left:90,right:90};
 const tcell=(c,o={})=>{const badge=c&&typeof c==='object';return new TableCell({children:[para(badge?c.t:c,{bold:o.bold||badge,color:badge?'FFFFFF':undefined,size:badge?16:SZ,align:badge?AlignmentType.CENTER:undefined})],shading:badge?{type:ShadingType.CLEAR,fill:COL[c.b].slice(1),color:'auto'}:o.fill?{type:ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,width:o.w?{size:o.w,type:WidthType.PERCENTAGE}:undefined,margins:mar})};
 const pct=w=>{const s=w.reduce((a,b)=>a+b,0);return w.map(x=>Math.round(x/s*100))};
 const img=(p,w,type='jpg')=>{const h=Math.round(w*p.h/p.w);return new ImageRun({type,data:b64(p.d),transformation:{width:w,height:h}})};
 const blk=b=>{if(b.kv)return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders,rows:b.kv.map(([a,x])=>new TableRow({children:[tcell(a,{bold:true,fill:'F0F3F6',w:36}),tcell(x,{w:64})]}))}),para('',{after:80})];
  if(b.tab){const w=pct(b.tab.w);return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders,rows:[new TableRow({tableHeader:true,children:b.tab.head.map((h,i)=>tcell(h,{bold:true,fill:'F0F3F6',w:w[i]}))})].concat(b.tab.rows.map(r=>new TableRow({cantSplit:true,children:r.map((c,i)=>tcell(c,{w:w[i]}))})))}),para('',{after:80})]}
  if(b.p)return[para(b.p,{after:80})];
  if(b.photos){const rows=chunk(b.photos,2).map(r=>new TableRow({cantSplit:true,children:[0,1].map(i=>new TableCell({width:{size:50,type:WidthType.PERCENTAGE},margins:{top:60,bottom:60,left:60,right:60},children:r[i]?[new Paragraph({alignment:AlignmentType.CENTER,children:[img(r[i],r[i].w>=r[i].h?300:Math.max(60,Math.round(225*r[i].w/r[i].h)))]}),para(r[i].cap,{size:15,color:'647181',after:60})]:[para('')]}))}));
   return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noBorders,rows})]}
  return[]};
 const car=M.secs.some(s=>s.b[0]&&s.b[0].car)?await carPNG():null;
 const children=[para(M.title,{bold:true,size:30,align:AlignmentType.CENTER}),para(M.sub,{color:'647181',align:AlignmentType.CENTER,after:200})];
 M.secs.forEach((s,i)=>{children.push(new Paragraph({keepNext:true,spacing:{before:240,after:100},shading:{type:ShadingType.CLEAR,fill:'1F3A5F',color:'auto'},children:run(` ${i+1}. ${s.h}`,{bold:true,color:'FFFFFF',size:21})}));
  s.b.forEach(b=>{if(b.car){if(car)children.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:100},children:[new ImageRun({type:'png',data:b64(car.d),transformation:{width:150,height:310}})]}))}else children.push(...blk(b))})});
 const sigRow=new TableRow({cantSplit:true,children:M.sigs.map(g=>new TableCell({width:{size:Math.round(100/M.sigs.length),type:WidthType.PERCENTAGE},margins:mar,children:[
  g.refused?para('odmowa podpisu',{italics:true,color:'D64545',align:AlignmentType.CENTER,before:300,after:300}):g.img?new Paragraph({alignment:AlignmentType.CENTER,children:[new ImageRun({type:'png',data:b64(g.img),transformation:{width:180,height:68}})]}):para(' ',{after:900}),
  new Paragraph({alignment:AlignmentType.CENTER,border:{top:{style:BorderStyle.SINGLE,size:4,color:'777777',space:2}},children:run(g.label,{size:15,color:'647181'})})]}))});
 children.push(para('',{after:300}),new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noBorders,rows:[sigRow]}));
 const header=new Header({children:[new Paragraph({children:[...run(CFG.firm,{bold:true,color:'1F3A5F',size:24}),...run('  '+CFG.firm2,{size:16,color:'647181'})]}),
  new Paragraph({border:{bottom:{style:BorderStyle.SINGLE,size:12,color:'1F3A5F',space:4}},spacing:{after:120},children:run([CFG.line1,CFG.addr,CFG.contact].join(' · '),{size:14,color:'647181'})})]});
 const footer=new Footer({children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({font:FONT,size:14,color:'647181',children:['Protokół oględzin'+(S.f.sprawa?' · sygn. '+S.f.sprawa:'')+' · strona ',PageNumber.CURRENT,' z ',PageNumber.TOTAL_PAGES]})]})]});
 const doc=new Document({creator:CFG.firm,title:'Protokół oględzin '+(S.f.rej||''),styles:{default:{document:{run:{font:FONT,size:SZ}}}},
  sections:[{properties:{page:{margin:{top:1300,bottom:1000,left:1000,right:1000,header:500,footer:400}}},headers:{default:header},footers:{default:footer},children}]});
 return Packer.toBlob(doc)}

/* ---------- pliki, nazwy, katalog ---------- */
const safe=s=>String(s||'').trim().replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,'_').replace(/^\.+/,'').slice(0,80);
const baseName=()=>['Protokol_ogledzin',safe(S.f.sprawa),safe(S.f.rej),S.f.data||today()].filter(Boolean).join('_');
function folderPath(){const d=S.f.data||today();const m={rok:d.slice(0,4),miesiac:d.slice(5,7),data:d,sygnatura:safe(S.f.sprawa)||'bez_sygnatury',rej:safe(S.f.rej)||'bez_rej',marka:safe(S.f.marka),vin:safe(S.f.vin)};
 return (CFG.folder||'{sygnatura}_{rej}').replace(/\{(\w+)\}/g,(_,k)=>m[k]??'').split('/').map(safe).filter(Boolean).join('/')}
function exportBlob(){const ids=new Set(Object.values(S.ph).flat()),photos={};ids.forEach(i=>{if(DB.mem[i])photos[i]=DB.mem[i]});
 return new Blob([JSON.stringify({wersja:2,aplikacja:APP_VER,utworzono:new Date().toISOString(),stan:S,zdjecia:photos})],{type:'application/json'})}
async function makeFiles(which){const M=buildModel(),out=[],bn=baseName();
 if(which.pdf){busy(true,'Tworzę PDF…');out.push({name:bn+'.pdf',blob:await buildPDF(M)})}
 if(which.docx){busy(true,'Tworzę plik Word…');out.push({name:bn+'.docx',blob:await buildDOCX(M)})}
 if(which.json){out.push({name:bn+'.json',blob:exportBlob()})}
 return out}
function dl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000)}
async function download(which){try{const fs=await makeFiles(which);fs.forEach(f=>dl(f.blob,f.name));toast('Pobrano: '+fs.map(f=>f.name).join(', '),3600)}catch(e){toast('Błąd: '+e.message,4000)}finally{busy(false)}}
async function shareFiles(){try{const fs=await makeFiles({pdf:true,docx:true});busy(false);
 const files=fs.map(f=>new File([f.blob],f.name,{type:f.blob.type||'application/octet-stream'}));
 if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files,title:'Protokół oględzin '+(S.f.rej||'')})}else{fs.forEach(f=>dl(f.blob,f.name));toast('Udostępnianie niedostępne – pliki pobrano')}}
 catch(e){if(e.name!=='AbortError')toast('Błąd: '+e.message,4000)}finally{busy(false)}}
async function finishAndSend(){const vs=visSteps();if(vs.some(i=>missing(i).length)){toast('Protokół niekompletny');return}
 try{const fs=await makeFiles(CFG.formats);
  const it={id:uid(),created:Date.now(),label:[S.f.sprawa,S.f.rej,plDate(S.f.data)].filter(Boolean).join(' · '),folder:folderPath(),files:fs.map(f=>({name:f.name,blob:f.blob,size:f.blob.size,sent:false})),status:'pending',err:''};
  await OB.put(it);S.done=nowStr();save();busy(false);updateObBadge();
  if(!CFG.url){toast('Dodano do kolejki. Ustaw adres serwera w Ustawieniach, aby wysłać.',4500);showReport();return}
  toast('Dodano do kolejki – wysyłam…');showReport();processOutbox(true)}
 catch(e){busy(false);toast('Błąd tworzenia plików: '+e.message,5000)}}

/* ---------- kolejka wysyłki ---------- */
const blobB64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
async function uploadFile(folder,f){
 if(CFG.mode==='gas'){const body=JSON.stringify({action:'upload',token:CFG.token,folder,name:f.name,mime:f.blob.type||'application/octet-stream',data:await blobB64(f.blob)});
  const r=await fetch(CFG.url,{method:'POST',body,headers:{'Content-Type':'text/plain;charset=utf-8'},redirect:'follow'});
  const j=await r.json().catch(()=>({ok:false,error:'Nieczytelna odpowiedź serwera (HTTP '+r.status+')'}));if(!j.ok)throw new Error(j.error||'Błąd serwera');return j}
 const fd=new FormData();fd.append('token',CFG.token);fd.append('folder',folder);fd.append('file',f.blob,f.name);
 const r=await fetch(CFG.url,{method:'POST',body:fd});const j=await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}));if(!r.ok||!j.ok)throw new Error(j.error||('HTTP '+r.status));return j}
let sending=false;
async function processOutbox(manual){if(sending||!CFG.url)return;if(!navigator.onLine){if(manual)toast('Brak internetu – wyślę, gdy wróci połączenie');return}
 sending=true;let okN=0,errN=0;
 try{for(const it of OB.mem.filter(x=>x.status!=='sent')){try{for(const f of it.files){if(f.sent)continue;const j=await uploadFile(it.folder,f);f.sent=true;f.path=j.path||'';await OB.put(it)}
    it.status='sent';it.sentAt=Date.now();it.err='';it.files.forEach(f=>delete f.blob);await OB.put(it);okN++}
   catch(e){it.status='error';it.err=e.message||String(e);it.tries=(it.tries||0)+1;await OB.put(it);errN++}}}
 finally{sending=false;updateObBadge();if(sheetMode==='outbox')openOutbox()}
 if(okN)toast(`Wysłano ${okN} protokół(y) na serwer`);else if(errN&&manual)toast('Nie udało się wysłać – szczegóły w kolejce',4000)}
function updateObBadge(){const p=OB.mem.filter(x=>x.status!=='sent'),c=$('#obCnt');c.hidden=!p.length;c.textContent=p.length;c.classList.toggle('err',p.some(x=>x.status==='error'))}
const kb=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.round(n/1024)+' kB';
function openOutbox(){sheetMode='outbox';const L=OB.mem;
 sheet.innerHTML=`<h3>Kolejka wysyłki</h3><p class="hint" style="margin:-6px 0 12px"><span class="netdot ${navigator.onLine?'':'off'}"></span>${navigator.onLine?'Online':'Offline'} · ${CFG.url?(CFG.mode==='gas'?'chmura pośrednia (Google Drive)':'bezpośrednio na Synology'):'<b style="color:var(--bad)">serwer nie ustawiony</b>'}</p>
 ${L.length?L.map(it=>`<div class="ob"><div><span class="st ${it.status}">${it.status==='sent'?'✓ Wysłano':it.status==='error'?'✕ Błąd':'⏳ Czeka'}</span> · ${esc(it.label||'protokół')}</div>
  <small>${new Date(it.created).toLocaleString('pl-PL')} · katalog: ${esc(it.folder)}</small>
  <small>${it.files.map(f=>`${f.sent?'✓':'•'} ${esc(f.name)}${f.size?' ('+kb(f.size)+')':''}`).join('<br>')}</small>
  ${it.err?`<small style="color:var(--bad)">${esc(it.err)}</small>`:''}
  <div class="sbtns" style="margin-top:8px">${it.status!=='sent'?`<button type="button" class="btn sec sm" data-obdl="${it.id}">Pobierz pliki</button>`:''}<button type="button" class="btn dan sm" data-obdel="${it.id}">Usuń z listy</button></div></div>`).join(''):'<p class="hint">Kolejka jest pusta.</p>'}
 <div class="sbtns"><button type="button" class="btn pri" id="obSend" ${CFG.url?'':'disabled'}>Wyślij teraz</button><button type="button" class="btn sec" id="obClose">Zamknij</button></div>`;
 ov.classList.add('show')}

/* ---------- ustawienia ---------- */
function openSettings(){sheetMode='settings';const c=CFG;
 sheet.innerHTML=`<h3>Ustawienia</h3>
 <h4>Wysyłka plików</h4>
 <div class="f"><label class="l">Tryb</label><select id="s_mode"><option value="gas" ${c.mode==='gas'?'selected':''}>Chmura pośrednia (Google Drive → Synology)</option><option value="nas" ${c.mode==='nas'?'selected':''}>Bezpośrednio na Synology (upload.php)</option></select></div>
 <div class="f"><label class="l">Adres serwera</label><input type="url" id="s_url" value="${esc(c.url)}" placeholder="https://script.google.com/macros/s/…/exec"><div class="hint">Adres otrzymasz od biura (instrukcja konfiguracji).</div></div>
 <div class="f"><label class="l">Kod dostępu (osobisty)</label><input type="password" id="s_token" value="${esc(c.token)}" autocomplete="off"></div>
 <div class="f"><label class="l">Wzór katalogu</label><input type="text" id="s_folder" value="${esc(c.folder)}"><div class="hint">Dostępne: {rok} {miesiac} {data} {sygnatura} {rej} {marka} {vin}</div></div>
 <div class="f"><label class="l">Pliki do wysłania</label><div class="checks">${[['pdf','PDF'],['docx','Word (.docx)'],['json','Dane (.json)']].map(([k,n])=>`<label class="${c.formats[k]?'on':''}"><input type="checkbox" id="s_f_${k}" ${c.formats[k]?'checked':''}> ${n}</label>`).join('')}</div></div>
 <div class="sbtns" style="margin-top:0"><button type="button" class="btn sec sm" id="s_test">Sprawdź połączenie</button><span class="hint" id="s_testres"></span></div>
 <h4>Oglądający i nagłówek raportu</h4>
 <div class="f"><label class="l">Domyślnie „Oględziny wykonał”</label><input type="text" id="s_expert" value="${esc(c.expert)}"></div>
 <div class="row2"><div class="f"><label class="l">Firma</label><input type="text" id="s_firm" value="${esc(c.firm)}"></div><div class="f"><label class="l">Podtytuł</label><input type="text" id="s_firm2" value="${esc(c.firm2)}"></div></div>
 <div class="f"><label class="l">Wiersz 1</label><input type="text" id="s_line1" value="${esc(c.line1)}"></div>
 <div class="f"><label class="l">Adres</label><input type="text" id="s_addr" value="${esc(c.addr)}"></div>
 <div class="f"><label class="l">Kontakt</label><input type="text" id="s_contact" value="${esc(c.contact)}"></div>
 <div class="sbtns"><button type="button" class="btn pri" id="s_save">Zapisz</button><button type="button" class="btn sec" id="s_close">Anuluj</button></div>
 <p class="hint">Wersja aplikacji ${APP_VER}</p>`;
 sheet.querySelectorAll('.checks input').forEach(i=>i.addEventListener('change',()=>i.closest('label').classList.toggle('on',i.checked)));
 ov.classList.add('show')}
function readSettings(){const g=id=>$('#'+id).value.trim();CFG.mode=g('s_mode');CFG.url=g('s_url');CFG.token=$('#s_token').value.trim();CFG.folder=g('s_folder')||DEF_CFG.folder;
 ['expert','firm','firm2','line1','addr','contact'].forEach(k=>CFG[k]=g('s_'+k));CFG.formats={pdf:$('#s_f_pdf').checked,docx:$('#s_f_docx').checked,json:$('#s_f_json').checked};saveCfg()}
async function testConn(){readSettings();const r=$('#s_testres');if(!CFG.url){r.textContent='Podaj adres serwera';return}r.textContent='Sprawdzam…';
 try{let j;if(CFG.mode==='gas'){const res=await fetch(CFG.url,{method:'POST',body:JSON.stringify({action:'ping',token:CFG.token}),headers:{'Content-Type':'text/plain;charset=utf-8'}});j=await res.json()}
  else{const fd=new FormData();fd.append('token',CFG.token);fd.append('action','ping');const res=await fetch(CFG.url,{method:'POST',body:fd});j=await res.json()}
  r.className='hint '+(j.ok?'ok':'bad');r.textContent=j.ok?`✓ Połączono${j.user?' jako: '+j.user:''}`:('✕ '+(j.error||'odmowa'))}
 catch(e){r.className='hint bad';r.textContent='✕ Brak połączenia ('+e.message+')'}}

/* ---------- dane przykładowe ---------- */
function demoPhoto(label,hue){const c=document.createElement('canvas');c.width=800;c.height=600;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,800,600);g.addColorStop(0,`hsl(${hue},30%,58%)`);g.addColorStop(1,`hsl(${hue+25},35%,28%)`);x.fillStyle=g;x.fillRect(0,0,800,600);
 x.fillStyle='rgba(255,255,255,.9)';x.textAlign='center';x.font='bold 38px Arial';x.fillText('ZDJĘCIE PRZYKŁADOWE',400,280);x.font='30px Arial';x.fillText(label,400,328);x.textAlign='left';stamp(x,800,600);return{d:c.toDataURL('image/jpeg',.8),w:800,h:600}}
function demo(){DB.clear();S=blank();
 S.f={...S.f,organ:'Sąd Rejonowy dla Krakowa-Śródmieścia w Krakowie, IV Wydział Gospodarczy',sprawa:'IV GC 1234/26/S',rodzaj:'Rekonstrukcja zdarzenia / szkoda komunikacyjna',godz:'10:00',godz_konca:'11:15',miejsce:'Kraków, parking przy ul. Przykładowej 1',obecni:'Jan Nowak – właściciel pojazdu\nAnna Kowalska – pełnomocnik pozwanego',warunki:['Światło dzienne','Na zewnątrz'],marka:'Volkswagen',model:'Golf VII 1.6 TDI',vin:'WVWZZZAUZFW123456',rej:'KR 12345',rok:'2015',przebieg:'187450',paliwo:'Diesel',kolor:'Srebrny metalik',kod_lak:'LA7W',stan:'Dobry',kompl:['Dowód rejestracyjny','Kluczyki (2 szt.)','Trójkąt / gaśnica'],uwagi_og:'Pojazd zabrudzony.',miernik:'Elcometer 456',uwagi_lak:'Podwyższone wartości na błotniku przednim prawym i drzwiach przednich prawych.',felgi:'Aluminiowe',zapas:'Dojazdowe',stan_wn:'Dobry',kontrolki:['Silnik (check engine)'],uwagi_wn:'Zużycie fotela kierowcy adekwatne do przebiegu.',uwagi_konc:'Oględziny przeprowadzono bez zastrzeżeń stron.',odo_zegar:'187450',tester:'AUTEL MaxiSys MS906'};
 let h=190;STEPS.forEach(st=>itemsOf(st).filter(i=>i.t==='photos').forEach(i=>{const id=uid();DB.put(id,demoPhoto(i.l,h));h=(h+23)%360;S.ph[i.k]=[id]}));
 PAINT.forEach((p,i)=>S.paint[p]=[118,124,345,131,127,236,129,112,121,126,119,122,120][i]);
 S.tires={PL:{prod:'Michelin Primacy 4',rozm:'205/55 R16 91V',bieznik:'5.2',dot:'2321'},PP:{prod:'Michelin Primacy 4',rozm:'205/55 R16 91V',bieznik:'5.0',dot:'2321'},TL:{prod:'Michelin Primacy 4',rozm:'205/55 R16 91V',bieznik:'2.4',dot:'1919'},TP:{prod:'Michelin Primacy 4',rozm:'205/55 R16 91V',bieznik:'1.4',dot:'1919'}};
 S.odo=[{id:uid(),ster:'Zestaw wskaźników (IC)',km:'187450'},{id:uid(),ster:'Sterownik silnika (ECU)',km:'187452'},{id:uid(),ster:'ABS / ESP',km:'243100'}];
 [['bpp','Wgniecenie','Średnie (naprawa + lakier)','Wgniecenie ok. 15×8 cm nad nadkolem, pęknięta powłoka lakiernicza.','45','72','38','4','Z prawej'],['zp','Pęknięcie / rozdarcie','Poważne (wymiana)','Rozdarcie zderzaka w prawym narożniku, urwane mocowanie, ślady czarnego lakieru.','30','55','42','6','Z przodu, skośnie z prawej'],['dpp','Zarysowanie','Lekkie (naprawa)','Rysa długości ok. 40 cm na wysokości klamki.','88','92','40','','Z prawej']].forEach(([el,type,deg,desc,h_od,h_do,szer,gleb,kier])=>{const d={id:uid(),el,type,deg,desc,h_od,h_do,szer,gleb,kier};const id=uid();DB.put(id,demoPhoto('Uszkodzenie – '+elName(el),10));S.ph['dmg_'+d.id]=[id];S.dmg.push(d)});
 S.sigs=[{id:uid(),name:'Jan Nowak',role:'właściciel pojazdu',img:''},{id:uid(),name:'Anna Kowalska',role:'pełnomocnik pozwanego',refused:true}];
 S.vis=STEPS.map((_,i)=>i);S.step=4;render();window.scrollTo(0,0);toast('Wczytano dane przykładowe (bez podpisu oglądającego)')}

/* ---------- zdarzenia ---------- */
document.addEventListener('input',e=>{const t=e.target;if(t.closest('#sheet')&&sheetMode!=='dmg')return;
 if(t.dataset.k){let v=t.value;if(t.dataset.vin){v=v.toUpperCase().replace(/[^A-Z0-9]/g,'');t.value=v;vinHint(v)}S.f[t.dataset.k]=v;clearErr(t.dataset.k);
  if(t.dataset.k==='odo_zegar')S.odo.forEach(r=>{const c=document.querySelector(`[data-ob="${r.id}"]`);if(c)c.innerHTML=badgeHTML(odoB(r.km,v))});save();updateChips()}
 else if(t.dataset.paint){S.paint[t.dataset.paint]=t.value;t.closest('tr').lastElementChild.innerHTML=badgeHTML(paintB(t.value));save()}
 else if(t.dataset.tire){const[p,fl]=t.dataset.tire.split('.');(S.tires[p]=S.tires[p]||{})[fl]=t.value;if(fl==='bieznik'){const b=document.querySelector(`[data-tb="${p}"]`);if(b)b.innerHTML=badgeHTML(treadB(t.value));clearErr('tire_'+p)}save();updateChips()}
 else if(t.dataset.odo){const[id,fl]=t.dataset.odo.split('.');const r=S.odo.find(x=>x.id===id);if(r){r[fl]=t.value;if(fl==='km'){const c=document.querySelector(`[data-ob="${id}"]`);if(c)c.innerHTML=badgeHTML(odoB(t.value,S.f.odo_zegar))}}save()}
 else if(t.dataset.sg){const[id,fl]=t.dataset.sg.split('.');const g=S.sigs.find(x=>x.id===id);if(g){g[fl]=t.value;save()}}});
document.addEventListener('change',async e=>{const t=e.target;if(t.closest('#sheet')&&sheetMode==='settings')return;
 if(t.type==='checkbox'||t.type==='radio'){const g=t.closest('.checks');if(g)g.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked))}
 if(t.dataset.ck){const k=t.dataset.ck;S.f[k]=[...document.querySelectorAll(`input[data-ck="${k}"]:checked`)].map(i=>i.value);clearErr(k);save();updateChips()}
 if(t.dataset.single){S.f[t.dataset.single]=t.checked;clearErr(t.dataset.single);save();updateChips()}
 if(t.dataset.k==='rodzaj'){updateChips();render()}
 if(t.dataset.sgref){const g=S.sigs.find(x=>x.id===t.dataset.sgref);if(g){g.refused=t.checked;if(t.checked)g.img='';save();render()}}
 if(t.name==='dtype')$('#f_dtype').classList.remove('err');
 if(t.classList.contains('phin')){const key=t.dataset.slotk,files=[...t.files];t.value='';if(!files.length)return;toast('Przetwarzanie zdjęć…');
  for(const fl of files){try{const d=await resizeFile(fl),id=uid();DB.put(id,d);(S.ph[key]=S.ph[key]||[]).push(id)}catch(err){toast('Nie udało się wczytać zdjęcia')}}
  document.querySelectorAll(`[data-slot="${key}"]`).forEach(renderSlot);clearErr(key);save();updateChips();toast('Dodano zdjęcie')}});
document.addEventListener('click',async e=>{const menu=$('#menu');
 if(menu.classList.contains('show')&&!e.target.closest('#menu')&&!e.target.closest('#menuBtn'))menu.classList.remove('show');
 const t=e.target.closest('button,[data-el]');if(!t)return;
 if(t.dataset.el){if(t.closest('#main'))openDamage(t.dataset.el);return}
 if(t.classList.contains('chip')){goStep(+t.dataset.i);return}
 if(t.dataset.delph){const k=t.dataset.slotk;S.ph[k]=(S.ph[k]||[]).filter(x=>x!==t.dataset.delph);DB.del(t.dataset.delph);document.querySelectorAll(`[data-slot="${k}"]`).forEach(renderSlot);save();updateChips();return}
 if(t.dataset.editd){const d=S.dmg.find(x=>x.id===t.dataset.editd);if(d)openDamage(d.el,d.id);return}
 if(t.dataset.delodo){S.odo=S.odo.filter(x=>x.id!==t.dataset.delodo);render();return}
 if(t.dataset.sigclr){const c=document.querySelector(`canvas[data-sig="${t.dataset.sigclr}"]`);if(c&&c._clear)c._clear();updateChips();return}
 if(t.dataset.sgdel){S.sigs=S.sigs.filter(x=>x.id!==t.dataset.sgdel);render();return}
 if(t.dataset.obdel){const it=OB.mem.find(x=>x.id===t.dataset.obdel);const go=async()=>{await OB.del(it.id);updateObBadge();openOutbox()};if(it&&it.status!=='sent')confirmSheet('Usunąć z kolejki?','Pliki tego protokołu nie zostały jeszcze wysłane i zostaną usunięte z telefonu.','Usuń',go);else go();return}
 if(t.dataset.obdl){const it=OB.mem.find(x=>x.id===t.dataset.obdl);if(it)it.files.forEach(f=>f.blob&&dl(f.blob,f.name));return}
 if(t.dataset.a){menu.classList.remove('show');const a=t.dataset.a;
  if(a==='demo')confirmSheet('Dane przykładowe','Obecne dane protokołu zostaną zastąpione przykładowymi.','Wczytaj',demo);
  if(a==='report')showReport();if(a==='outbox')openOutbox();if(a==='settings')openSettings();
  if(a==='export')dl(exportBlob(),baseName()+'.json');if(a==='import')$('#importFile').click();
  if(a==='new')confirmSheet('Nowy protokół','Dane i zdjęcia bieżącego protokołu zostaną usunięte z tego urządzenia. Pliki w kolejce wysyłki pozostaną.','Wyczyść',()=>{DB.clear();S=blank();hideReport();toast('Rozpoczęto nowy protokół')});return}
 switch(t.id){
  case 'menuBtn':menu.classList.toggle('show');break;
  case 'obBtn':openOutbox();break;
  case 'bPrev':{const vs=visSteps(),p=vs.indexOf(S.step);if(p>0)goStep(vs[p-1]);break}
  case 'bNext':next();break;
  case 'bRep':{if(!missing(S.step).length)showReport();else next();break}
  case 'gpsBtn':{if(!navigator.geolocation){toast('GPS niedostępny');break}toast('Pobieram lokalizację…');navigator.geolocation.getCurrentPosition(p=>{S.f.gps=`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)} (±${Math.round(p.coords.accuracy)} m)`;const h=$('#gpshint');if(h)h.textContent='GPS: '+S.f.gps;save();toast('Zapisano współrzędne')},err=>toast('Brak lokalizacji: '+err.message,4000),{enableHighAccuracy:true,timeout:15000});break}
  case 'addOther':openDamage('inne');break;
  case 'addOdo':S.odo.push({id:uid(),ster:'',km:''});render();break;
  case 'addSig':S.sigs.push({id:uid(),name:'',role:'',img:''});render();setTimeout(()=>window.scrollTo(0,document.body.scrollHeight),50);break;
  case 'copyTire':{const s=S.tires.PL||{};TIRES.slice(1).forEach(([p])=>{S.tires[p]={...(S.tires[p]||{}),prod:s.prod||'',rozm:s.rozm||''}});render();toast('Skopiowano na pozostałe koła');break}
  case 'd_save':saveDamage();break;case 'd_del':{const id=dEdit.d.id;dropPhotos('dmg_'+id);S.dmg=S.dmg.filter(x=>x.id!==id);closeSheet();render();toast('Usunięto uszkodzenie');break}
  case 'd_cancel':cancelDamage();break;
  case 'rBack':hideReport();break;
  case 'rSend':finishAndSend();break;
  case 'rPdf':download({pdf:true});break;case 'rDocx':download({docx:true});break;case 'rShare':shareFiles();break;
  case 'obSend':processOutbox(true);break;case 'obClose':closeSheet();break;
  case 's_save':readSettings();closeSheet();toast('Zapisano ustawienia');if(!S.f.wykonal&&CFG.expert){S.f.wykonal=CFG.expert;render()}processOutbox();break;
  case 's_close':closeSheet();break;case 's_test':testConn();break}});
ov.addEventListener('click',e=>{if(e.target===ov){if(sheetMode==='dmg')cancelDamage();else closeSheet()}});
$('#importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);DB.clear();Object.entries(j.zdjecia||{}).forEach(([k,v])=>DB.put(k,v));S={...blank(),...j.stan};hideReport();toast('Wczytano protokół')}catch(err){toast('Nieprawidłowy plik')}};r.readAsText(file)});
window.addEventListener('online',()=>processOutbox());

/* ---------- start ---------- */
(async()=>{await DB.open();await OB.load();try{const j=localStorage.getItem(KEY);if(j)S={...blank(),...JSON.parse(j)}}catch(e){}
 render();updateObBadge();
 try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
 if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
 setTimeout(()=>processOutbox(),1500);setInterval(()=>{if(OB.mem.some(x=>x.status!=='sent'))processOutbox()},120000)})();
window.__CA={buildModel,buildPDF,buildDOCX,demo,get S(){return S}};
})();
