/* POP – Protokół oględzin pojazdu · Crash Automotive
   Struktura kroków wg POP v0.7 (Marcin) + generowanie PDF/Word, kolejka wysyłki (Google Drive / Synology),
   podpisy osób obecnych, GPS, opcjonalnie strefa korelacji i krok „Drogomierz”. */
'use strict';
(()=>{
const APP_VER='1.2.3';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const nowStr=()=>{const d=new Date();return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`};
const plDate=v=>v&&/^\d{4}-\d\d-\d\d$/.test(v)?v.split('-').reverse().join('.'):v;
const num=v=>{const x=parseFloat(String(v??'').replace(',','.'));return isNaN(x)?null:x};
const fmtKm=v=>{const x=num(v);return x==null?'—':x.toLocaleString('pl-PL')};
const KEY='ca_pop_v11',CFGKEY='ca_protokol_cfg';

/* ---------- ustawienia ---------- */
const DEF_CFG={mode:'gas',url:'',token:'',folder:'{rok}/{sygnatura}_{rej}',
 expert:'',firm:'CRASH AUTOMOTIVE',firm2:'Biuro Ekspertyz Sądowych',
 line1:'mgr inż. Marcin Paluch · rzeczoznawca samochodowy RS001756',addr:'ul. Rybitwy 22 lok. 227, 30-722 Kraków',
 contact:'tel. +48 731 226 885 · biuro@crashautomotive.pl',formats:{pdf:true,docx:false,json:true},savePhotos:false,sendPhotos:true};
let CFG=structuredClone(DEF_CFG);
const isExpert=()=>CFG.mode==='nas';
try{const c=JSON.parse(localStorage.getItem(CFGKEY)||'{}');Object.assign(CFG,c);CFG.formats={...DEF_CFG.formats,...(c.formats||{})};if(c.sendPhotos===undefined){CFG.sendPhotos=true;CFG.savePhotos=false}}catch(e){}
const saveCfg=()=>{try{localStorage.setItem(CFGKEY,JSON.stringify(CFG))}catch(e){}};

/* ---------- definicja protokołu (wzorowana na oknach Info-Ekspert) ---------- */
const PAINT=['Maska','Błotnik przedni lewy','Błotnik przedni prawy','Słupek A lewy','Słupek A prawy','Drzwi przednie lewe','Drzwi tylne lewe','Drzwi przednie prawe','Drzwi tylne prawe','Próg lewy','Próg prawy','Dach','Błotnik tylny lewy','Błotnik tylny prawy','Klapa tylna'];
const TIRES=[['PL','Lewe przednie',1],['PP','Prawe przednie',1],['TP','Prawe tylne',1],['TL','Lewe tylne',1],['ZA','Zapasowe',0]];// kolejność = obejście auta dookoła
const TSEZON=['Letnia','Zimowa','Całoroczna'],TFELGA=['Aluminiowa','Stalowa','Stalowa z kołpakiem','Dojazdowe (wąskie)'];
const TCOPY=['rozmiar','rodzaj','producent','dot','felga'];
const DTYPES=['Zarysowanie','Wgniecenie','Pęknięcie / rozdarcie','Deformacja','Odprysk','Przetarcie / ślad tarcia','Korozja','Brak elementu','Inne'];
const DDEG=['Lekkie (naprawa)','Średnie (naprawa + lakier)','Poważne (wymiana)'];
const DCHAR=['Aktualne uszkodzenie (do naprawy)','Ślad wcześniejszej naprawy'];
const DDIR=['Nie określono','Z przodu','Z tyłu','Z lewej','Z prawej','Z przodu, skośnie z lewej','Z przodu, skośnie z prawej','Z tyłu, skośnie z lewej','Z tyłu, skośnie z prawej','Z góry','Od dołu'];
const RODZAJ=['Wycena wartości pojazdu','Rekonstrukcja zdarzenia / szkoda komunikacyjna','Drogomierz (stan licznika)','Opinia techniczna','Inne'];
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
 {k:'sal',n:'Słupek A lewy'},{k:'sap',n:'Słupek A prawy'},
 {k:'kpl',n:'Koło / felga przednia lewa'},{k:'kpp',n:'Koło / felga przednia prawa'},
 {k:'ktl',n:'Koło / felga tylna lewa'},{k:'ktp',n:'Koło / felga tylna prawa'},
 {k:'pas',n:'Pas przedni / chłodnice'},{k:'pod',n:'Podłużnica / elementy nośne'},
 {k:'zaw',n:'Zawieszenie / układ kierowniczy'},{k:'pdw',n:'Podwozie'},{k:'wn',n:'Wnętrze'},{k:'inne',n:'Inny element'}
];
const elName=k=>(CAR.find(c=>c.k===k)||{}).n||k;
const isOdo=()=>/drogomierz/i.test(S.f.rodzaj||'');
const isRek=()=>/rekonstrukcja/i.test(S.f.rodzaj||'');

const STEPS=[
 {title:'Start',ie:'D – Dane dotyczące wyceny',tip:['Data uzupełnia się sama, a imię oglądającego zapamiętuje się na kolejne protokoły.','W protokole wpisujesz mało – najważniejsze są zdjęcia według podpowiedzi przy każdym polu.','Pola oznaczone <span class="req">*</span> są obowiązkowe.'],
  cards:[{h:'Zlecenie',items:[
   {k:'sprawa',l:'Sygnatura akt lub nr opinii',t:'text',req:1,ph:'np. I C 1234/26 albo nr opinii'},
   {k:'rodzaj',l:'Rodzaj oględzin',t:'select',req:1,o:RODZAJ},
   {k:'organ',l:'Organ zlecający',t:'text',ph:'opcjonalnie, np. Sąd Rejonowy dla Krakowa-Śródmieścia, I Wydział Cywilny'},
   {t:'row',items:[{k:'data',l:'Data oględzin',t:'date',req:1},{k:'godz',l:'Godzina',t:'time'}]},
   {k:'miejsce',l:'Miejsce oględzin',t:'place',ph:'adres / parking / warsztat'},
   {k:'wykonal',l:'Oględziny wykonał',t:'text',req:1},
   {k:'obecni',l:'Osoby obecne',t:'text',ph:'opcjonalnie'}]}]},
 {title:'Dokumenty i numery',custom:'cep',ie:'I – Dane identyfikacyjne (+ dane z CEP)',tip:['Najszybciej: sfotografuj z bliska stronę dowodu z kwadratowym kodem (Aztec) – numer rejestracyjny, VIN, marka, model i data 1. rejestracji wpiszą się same.','Na stronie z danymi właściciela zasłoń imię, nazwisko i adres (palcem lub kartką).','Jeśli nie ma dowodu, wpisz ręcznie 3 pola w czerwonej ramce – bez nich nie da się pobrać danych z CEP.'],
  cards:[{h:'Zdjęcia dokumentów i numerów',items:[
   {k:'p_dowod',l:'Dowód rejestracyjny (z kodem Aztec)',ic:'dowod',t:'photos',h:'Najpierw z bliska kwadratowy kod – dane wpiszą się same; potem strony z danymi pojazdu, dane właściciela zasłonięte'},
   {k:'p_tabliczka',l:'Tabliczka znamionowa lub naklejka na słupku B',ic:'tabliczka',t:'photos',req:1,h:'Wszystkie napisy czytelne, bez odblasków'},
   {k:'p_vin',l:'Numer VIN – pole numerowe (nadwozie, podszybie lub komora silnika)',ic:'vin',t:'photos',req:1,h:'Stały element nadwozia; prostopadle, wszystkie 17 znaków w kadrze'},
   {k:'f_cep',l:'Raport z historiapojazdu.gov.pl (PDF lub zrzuty) – jeśli jest',ic:'dowod',t:'file'}]}]},
 {title:'Nadwozie',ie:'I / K – model, wersja, kolor, stan',tip:['Przekątne z 3–4 m, pod kątem ok. 45°, cały pojazd w kadrze – na ich podstawie zostanie rozpoznany model, wersja i kolor.','Aparat na wysokości ok. 1 m, bez obcinania zderzaków i kół.','Szary rysunek na kafelku pokazuje kadr. Dotknij kafelka (＋), aby zrobić zdjęcie; ▤ – wybór z galerii.'],
  cards:[{h:'Obchód (od narożnika LP, przeciwnie do ruchu wskazówek zegara)',items:[
   {k:'p_pl',l:'1. Narożnik przedni lewy (LP)',ic:'c_pl',t:'photos',req:1},
   {k:'p_bok_l',l:'2. Bok lewy',ic:'bok_l',t:'photos'},
   {k:'p_tl',l:'3. Narożnik tylny lewy (LT)',ic:'c_tl',t:'photos',req:1},
   {k:'p_tyl',l:'4. Tył na wprost z tablicą',ic:'c_t',t:'photos'},
   {k:'p_tp',l:'5. Narożnik tylny prawy (PT)',ic:'c_tp',t:'photos',req:1},
   {k:'p_bok_p',l:'6. Bok prawy',ic:'bok_p',t:'photos'},
   {k:'p_pp',l:'7. Narożnik przedni prawy (PP)',ic:'c_pp',t:'photos',req:1},
   {k:'p_przod',l:'8. Przód na wprost',ic:'c_p',t:'photos'}]}]},
 {title:'Wnętrze',ie:'W – Wyposażenie, I – przebieg',tip:['Rób zdjęcia tak, by czytelne były przyciski i napisy – na ich podstawie zostanie rozpoznane wyposażenie.','Licznik fotografuj przy pracującym silniku: widać wtedy przebieg i kontrolki.','Nietypowe wyposażenie (hak, dach szklany, TV, kamera) dodaj w polu „Inne wyposażenie”.'],
  cards:[{h:'Wnętrze (kolejno: strona kierowcy, tył lewy, tył prawy, strona pasażera)',items:[
   {k:'p_dl_skos',l:'1. Drzwi kierowcy otwarte – skos 45°',ic:'dl_skos',t:'photos'},
   {k:'p_kierowca',l:'2. Miejsce kierowcy przez otwarte drzwi',ic:'fotel',t:'photos',req:1,h:'Fotel, boczek drzwi, przyciski regulacji'},
   {k:'p_deska_l',l:'3. Deska rozdzielcza – skos od strony kierowcy',ic:'deska_l',t:'photos'},
   {k:'p_kierownica',l:'4. Kierownica z przyciskami',ic:'kierownica',t:'photos'},
   {k:'p_licznik',l:'5. Zegary / licznik przy pracującym silniku',ic:'licznik',t:'photos',req:1,h:'Przebieg i kontrolki czytelne'},
   {k:'p_konsola',l:'6. Konsola środkowa (radio, klimatyzacja)',ic:'konsola',t:'photos',req:1},
   {k:'p_dzwignia',l:'7. Dźwignia zmiany biegów',ic:'dzwignia',t:'photos'},
   {k:'p_dtl_skos',l:'8. Lewe tylne drzwi otwarte – skos',ic:'dtl_skos',t:'photos'},
   {k:'p_kan_l',l:'9. Tylna kanapa przez lewe tylne drzwi',ic:'kan_l',t:'photos'},
   {k:'p_oparcia',l:'10. Fotele przednie od tyłu (oparcia)',ic:'oparcia',t:'photos'},
   {k:'p_kokpit',l:'11. Kokpit z tylnej kanapy',ic:'kokpit',t:'photos',req:1,h:'Cała deska rozdzielcza z ekranem i kierownicą'},
   {k:'p_kan_przod',l:'12. Tylna kanapa od przodu',ic:'kan_przod',t:'photos'},
   {k:'p_bagaznik',l:'13. Bagażnik i koło zapasowe',ic:'bagaznik',t:'photos'},
   {k:'p_dtp_skos',l:'14. Prawe tylne drzwi otwarte – skos',ic:'dtp_skos',t:'photos'},
   {k:'p_kan_p',l:'15. Tylna kanapa przez prawe tylne drzwi',ic:'kan_p',t:'photos'},
   {k:'p_dp_skos',l:'16. Drzwi pasażera otwarte – skos 45°',ic:'dp_skos',t:'photos'},
   {k:'p_pasazer',l:'17. Miejsce pasażera przez otwarte drzwi',ic:'fotelp',t:'photos'},
   {k:'p_deska_p',l:'18. Deska rozdzielcza – skos od strony pasażera',ic:'deska_p',t:'photos'},
   {k:'p_dach',l:'19. Podsufitka / dach',ic:'dach',t:'photos'}]},
  {h:'Dodatkowe (opcjonalnie)',items:[
   {k:'p_silnik',l:'Komora silnika',ic:'silnik',t:'photos'},
   {k:'p_wyp',l:'Inne wyposażenie (hak, kamera, TV…)',ic:'wyposazenie',t:'photos'},
   {k:'p_serwis',l:'Książka serwisowa / faktury',ic:'serwis',t:'photos'}]}]},
 {title:'Lakier',custom:'paint',ie:'I – powłoka lakierowa',tip:['Wykonaj pomiar miernikiem NexPTG i dołącz raport PDF – zawiera grubość powłoki i dane opon.','Jeśli raport z aplikacji jest niedostępny, wystarczą zrzuty ekranu z telefonu.','Bez miernika NexPTG zaznacz pole niżej i wpisz pomiary ręcznie.'],
  cards:[{h:'Raport NexPTG',items:[
   {k:'f_nexptg',l:'Raport NexPTG (PDF lub zrzuty ekranu)',ic:'nexptg',t:'file'},
   {k:'brak_nex',l:'Brak raportu NexPTG – wpiszę pomiary ręcznie',t:'check'}]}]},
 {title:'Opony',custom:'tires',ie:'O – ogumienie',tip:['Sfotografuj każde koło: całe koło z felgą i zbliżenie na oznaczenie rozmiaru na boku opony.','Bieżnik mierz w najpłytszym miejscu głównego rowka.','Kolejność jak przy obejściu auta: lewe przednie → prawe przednie → prawe tylne → lewe tylne → zapas. Przy kolejnym kole przycisk „Kopiuj z poprzedniego” przepisze rozmiar, rodzaj, producenta, DOT i felgę.','Jeśli raport NexPTG zawiera pomiar opon, wpisanie bieżnika nie jest wymagane.'],
  cards:[{h:'Zdjęcia kół',items:[
   {k:'p_kolo_pl',l:'Koło przednie lewe',ic:'kolo_l',t:'photos',h:'Całe koło z felgą; czytelny rozmiar opony'},
   {k:'p_kolo_pp',l:'Koło przednie prawe',ic:'kolo_p',t:'photos'},
   {k:'p_kolo_tl',l:'Koło tylne lewe',ic:'kolo_l',t:'photos'},
   {k:'p_kolo_tp',l:'Koło tylne prawe',ic:'kolo_p',t:'photos'},
   {k:'p_kola',l:'Koła – zdjęcia zbiorcze (starsze protokoły)',ic:'opona',t:'photos',when:()=>ph('p_kola')}]},
   {h:'Uwagi do ogumienia',items:[
   {k:'opony_uwagi',l:'Uwagi ogólne (opcjonalnie)',t:'textarea',ph:'np. różne opony na osi, uszkodzone felgi, brak koła zapasowego'}]}]},
 {title:'Uszkodzenia',custom:'damage',ie:'N – Naprawy / K – wcześniejsze naprawy',tip:['Dotknij element na schemacie – otworzy się karta. Elementy spoza schematu (koła, podłużnice, zawieszenie) dodasz przyciskiem pod schematem.','Rozróżniaj aktualne uszkodzenia od śladów wcześniejszych napraw – to dwie różne korekty w wycenie.','Na zdjęciu wskaż uszkodzenie strzałką (naklejka Specmot): ujęcie ogólne i zbliżenie.']},
 {title:'Drogomierz',custom:'odo',when:isOdo,ie:'I – przebieg',tip:['Przebieg z zegarów porównaj z odczytami z każdego sterownika, który go przechowuje.','Fotografuj ekran testera z widocznym numerem sterownika i wartością.','Zapisz model testera i wersję oprogramowania.'],
  cards:[{h:'Odczyt drogomierza',items:[
   {t:'row',items:[{k:'odo_zegar',l:'Przebieg na zegarach',t:'number',req:1},{k:'odo_jedn',l:'Jednostka',t:'select',o:['km','mile']}]},
   {k:'tester',l:'Tester diagnostyczny (model, wersja)',t:'text',ph:'np. AUTEL MaxiSys …'},
   {k:'p_odo_tester',l:'Ekrany testera z odczytami',ic:'tester',t:'photos',req:1},
   {k:'uwagi_odo',l:'Uwagi',t:'textarea'}]}]},
 {title:'Korekty',custom:'kor',ie:'K – Korekty',tip:['Przy każdej korekcie wybierz, co stwierdzono – aplikacja podpowie wartość % w zakresie dopuszczalnym w Info-Ekspert.','Propozycję % możesz zmienić; pole puste = przyjęta podpowiedź. Ostateczna wartość zostanie ustalona przy opracowaniu opinii.','Korekty, których nie da się ocenić na miejscu, zostaw puste – zostaną uzupełnione w biurze (np. z CEP).'],cards:[]},
 {title:'Zakończenie',custom:'sig',ie:'—',tip:['Pytania są opcjonalne – odpowiedz, jeśli wiesz.','Osoby obecne mogą podpisać protokół palcem; odmowę podpisu zaznacz.','Po podpisie „Zatwierdź i wyślij” – pliki trafią do kolejki i wyślą się, gdy będzie internet.'],
  cards:[{h:'Krótkie pytania',items:[
   {k:'silnik',l:'Praca silnika',t:'select',o:['Pracuje równo','Pracuje nierówno','Nie uruchamia się','Nie sprawdzano']},
   {k:'w_inne',l:'Wyposażenie niewidoczne na zdjęciach',t:'text',ph:'np. podgrzewana szyba'},
   {k:'uwagi_konc',l:'Uwagi',t:'textarea',ph:'np. informacje od właściciela, rozbieżności VIN, wycieki'},
   {k:'zastrz',l:'Zastrzeżenia / oświadczenia stron',t:'textarea',ph:'opcjonalnie'},
   {k:'godz_konca',l:'Godzina zakończenia',t:'time'}]}]}
];
const KOR=[
 {id:'stan',f:'stan',n:'Stan utrzymania i dbałość o pojazd',r:[-5,5],o:[['Bardzo dobry',3],['Dobry',0],['Przeciętny',-2],['Zły',-5]]},
 {id:'napr',n:'Korekta z tytułu wcześniejszych napraw',r:[-15,5],o:[['Brak śladów napraw',0],['Naprawy drobne, wykonane prawidłowo',-5],['Naprawy poważne, wykonane prawidłowo',-10],['Naprawy wykonane nieprawidłowo',-15]]},
 {id:'wlasc',n:'Liczba właścicieli lub użytkowników',r:[-5,0],o:[['1',0],['2',-2],['3',-4],['4 i więcej',-5]]},
 {id:'serwis',n:'Serwisowanie pojazdu',r:[-5,5],o:[['Pełna dokumentacja serwisowa (ASO)',5],['Dokumentacja częściowa',0],['Brak dokumentacji',-3]]},
 {id:'eksp',f:'eksploatacja',n:'Szczególny charakter eksploatacji',r:[-10,0],o:[['Brak / nie wiadomo',0],['Taxi / przewóz osób',-10],['Nauka jazdy',-10],['Wypożyczalnia',-5],['Leasing / flota',-3],['Pojazd uprzywilejowany',-10]]},
 {id:'dealer',n:'Od dealera, potwierdzony stan techniczny / dodatkowa gwarancja',r:[0,10],o:[['Nie',0],['Tak – potwierdzony stan techniczny',5],['Tak – dodatkowa gwarancja',10]]},
 {id:'ue',n:'Indywidualny zakup za granicą (z UE)',r:[-4,0],o:[['Nie – pojazd z polskiej sieci',0],['Tak – import indywidualny z UE',-4]]},
 {id:'kier',n:'Kierownica z prawej strony',r:[-65,-25],o:[['Nie',0],['Tak',null]]},
 {id:'cechy',n:'Nieoryginalność cech identyfikacyjnych',r:[-20,0],o:[['Oryginalne',0],['Nieoryginalne / wtórnie nabite',null]]}];
const korObs=k=>k.f?S.f[k.f]||'':((S.kor||{})[k.id]||{}).obs||(k.id==='wlasc'?S.f.cep_wlasc||'':'');
const korHint=k=>{const o=k.o.find(x=>x[0]===korObs(k));return o?o[1]:null};
const korPct=k=>{const v=((S.kor||{})[k.id]||{}).pct;return v!==undefined&&v!==''?Number(v):korHint(k)};
const rng=r=>r[0]===-r[1]?'±'+r[1]+'%':r.map(x=>(x>0?'+':'')+x+'%').join(' … ');
function korHTML(){return KOR.map(k=>{const obs=korObs(k),h=korHint(k),c=(S.kor||{})[k.id]||{};
 return `<div class="card"><h3>${esc(k.n)}</h3><div class="hint" style="margin:-6px 0 10px">Zakres w Info-Ekspert: ${rng(k.r)}</div>
 <div class="f"><label class="l">Co stwierdzono</label><select data-kor="${k.id}.obs"><option value="">— nie oceniono —</option>${k.o.map(x=>`<option ${x[0]===obs?'selected':''}>${esc(x[0])}</option>`).join('')}</select></div>
 <div class="row2"><div class="f"><label class="l">Propozycja [%]</label><input type="number" step="1" inputmode="numeric" data-kor="${k.id}.pct" min="${k.r[0]}" max="${k.r[1]}" value="${esc(c.pct??'')}" placeholder="${h==null?'—':h}"><div class="hint" data-korh="${k.id}">${h==null?(obs?'wartość do ustalenia w biurze':'podpowiedź po wyborze'):'podpowiedź: '+(h>0?'+':'')+h+'%'}</div></div>
 <div class="f"><label class="l">Komentarz</label><input type="text" data-kor="${k.id}.kom" value="${esc(c.kom||'')}" placeholder="opcjonalnie"></div></div></div>`}).join('')}
const CEPITEMS=[{k:'rej',l:'Numer rejestracyjny',t:'text'},{k:'vin',l:'Numer VIN',t:'vin'},{k:'data_1rej',l:'Data pierwszej rejestracji',t:'date'}];
const itemsOf=st=>(st.cards||[]).flatMap(c=>c.items).flatMap(i=>i.t==='row'?i.items:[i]);
const ALLITEMS=[...STEPS.flatMap(itemsOf),...CEPITEMS];
const visSteps=()=>STEPS.map((s,i)=>i).filter(i=>!STEPS[i].when||STEPS[i].when());

/* ---------- grafiki-podpowiedzi kadru (z POP v0.7) ---------- */
const G='#8b97a4',A='#0e9f9a';
const carTop=`<rect x="46" y="16" width="28" height="48" rx="9" fill="#e4e8ec" stroke="${G}" stroke-width="1.6"/><path d="M50 30h20M50 52h20" stroke="${G}" stroke-width="1.4"/><path d="M56 10l4-5 4 5z" fill="${G}"/>`;
const ICONS={
 dowod:`<rect x="30" y="12" width="60" height="56" rx="4" fill="#eef1f4" stroke="${G}" stroke-width="1.6"/><rect x="36" y="18" width="18" height="10" rx="2" fill="${G}"/><path d="M60 22h24M36 36h48M36 44h48M36 52h30M36 60h40" stroke="${G}" stroke-width="2"/>`,
 tabliczka:`<rect x="22" y="22" width="76" height="36" rx="3" fill="#eef1f4" stroke="${G}" stroke-width="1.6"/><circle cx="27" cy="27" r="2" fill="${G}"/><circle cx="93" cy="27" r="2" fill="${G}"/><circle cx="27" cy="53" r="2" fill="${G}"/><circle cx="93" cy="53" r="2" fill="${G}"/><path d="M34 32h40M34 40h52M34 48h30" stroke="${G}" stroke-width="2"/>`,
 vin:`<path d="M10 62L28 18h64l18 44z" fill="#e8eef3" stroke="${G}" stroke-width="1.6"/><rect x="22" y="48" width="44" height="10" rx="2" fill="#fff" stroke="${A}" stroke-width="1.6"/><text x="44" y="56" font-size="7" text-anchor="middle" fill="${A}" font-family="monospace">VIN 17</text>`,
 bagaznik:`<path d="M14 66V44l14-14h64l14 14v22z" fill="#e4e8ec" stroke="${G}" stroke-width="1.6"/><path d="M28 30L36 6h48l8 24" fill="none" stroke="${G}" stroke-width="1.6" stroke-dasharray="4 3"/><rect x="30" y="44" width="60" height="16" rx="2" fill="#fff" stroke="${G}"/><circle cx="60" cy="52" r="6" fill="none" stroke="${G}" stroke-width="2"/>`,
 silnik:`<path d="M10 66V40l18-8h64l18 8v26z" fill="#e4e8ec" stroke="${G}" stroke-width="1.6"/><path d="M28 32L40 6h40l12 26" fill="none" stroke="${G}" stroke-width="1.6" stroke-dasharray="4 3"/><rect x="38" y="42" width="44" height="18" rx="3" fill="${G}"/><rect x="44" y="36" width="10" height="6" fill="${G}"/><rect x="66" y="36" width="10" height="6" fill="${G}"/>`,
 nexptg:`<rect x="20" y="8" width="50" height="64" rx="4" fill="#eef1f4" stroke="${G}" stroke-width="1.6"/><text x="45" y="24" font-size="9" text-anchor="middle" fill="${G}" font-family="Arial" font-weight="700">PDF</text><path d="M28 34h34M28 42h34M28 50h22" stroke="${G}" stroke-width="2"/><rect x="74" y="26" width="26" height="42" rx="6" fill="#3a434d"/><rect x="79" y="32" width="16" height="10" rx="2" fill="${A}"/><circle cx="87" cy="56" r="5" fill="#c9d1d9"/>`,
 wyposazenie:`<rect x="30" y="10" width="60" height="60" rx="10" fill="#eef1f4" stroke="${G}" stroke-width="1.6" stroke-dasharray="5 4"/><path d="M60 26v28M46 40h28" stroke="${G}" stroke-width="4"/>`,
 tester:`<rect x="16" y="10" width="70" height="52" rx="6" fill="#3a434d"/><rect x="22" y="16" width="58" height="40" rx="2" fill="#eef1f4"/><path d="M28 24h40M28 32h46M28 40h34M28 48h42" stroke="${G}" stroke-width="2"/><path d="M86 40q14 0 14 14v14" stroke="${G}" stroke-width="3" fill="none"/><rect x="92" y="66" width="16" height="8" rx="2" fill="${A}"/>`
};
ICONS.serwis=ICONS.dowod;
const SG='#7d8996',SF='#dde2e7',SW='#c7d6e3';
const car34=face=>`<path d="M8 62L12 50 40 43 58 29 112 25 134 39 152 44 154 63 148 71 40 77 10 73Z" fill="${SF}" stroke="${SG}" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 62L12 50 40 43 43 76 40 77 10 73Z" fill="#cfd5db" stroke="${SG}" stroke-width="1.6" stroke-linejoin="round"/><path d="M44 43L60 31 84 29 85 42Z" fill="${SW}" stroke="${SG}" stroke-width="1.4"/><path d="M89 29L111 27 127 40 90 41Z" fill="${SW}" stroke="${SG}" stroke-width="1.4"/>${face==='front'?`<path d="M14 53L30 49 30 54 15 58Z" fill="#fff" stroke="${SG}"/>`:`<path d="M13 53L29 49 29 55 14 58Z" fill="#b9a7a7" stroke="${SG}"/>`}<ellipse cx="34" cy="74" rx="8" ry="10" fill="#5d6772"/><ellipse cx="127" cy="68" rx="9" ry="10.5" fill="#5d6772"/>`;
const mir=s=>`<g transform="translate(160 0) scale(-1 1)">${s}</g>`;
const SIL={c_pl:car34('front'),c_pp:mir(car34('front')),c_tl:mir(car34('rear')),c_tp:car34('rear')};
const ART=()=>window.POP_ART||{};
const tileArt=k=>ART()[k]?`<img class="art" src="${ART()[k]}" alt="">`:SIL[k]?`<svg viewBox="0 0 160 100" aria-hidden="true">${SIL[k]}</svg>`:ICONS[k]?`<svg viewBox="-10 -6 140 92" aria-hidden="true">${ICONS[k]}</svg>`:'';

/* ---------- IndexedDB: zdjęcia + kolejka ---------- */
const DB={db:null,mem:{},
 async open(){try{this.db=await new Promise((res,rej)=>{const r=indexedDB.open('ca_protokol',1);r.onupgradeneeded=()=>{r.result.createObjectStore('ph');r.result.createObjectStore('outbox',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  await new Promise(res=>{const rq=this.db.transaction('ph').objectStore('ph').openCursor();rq.onsuccess=()=>{const c=rq.result;if(c){this.mem[c.key]=c.value;c.continue()}else res()};rq.onerror=()=>res()})}catch(e){this.db=null}},
 tx(store,fn){if(!this.db)return Promise.resolve();return new Promise(res=>{try{const t=this.db.transaction(store,'readwrite');fn(t.objectStore(store));t.oncomplete=()=>res();t.onerror=()=>res()}catch(e){res()}})},
 put(id,v){this.mem[id]=v;this.tx('ph',s=>s.put(v,id))},
 del(id){delete this.mem[id];this.tx('ph',s=>s.delete(id))},
 clear(){this.mem={};this.tx('ph',s=>s.clear())}};
/* zdjęcie: {d,w,h}; plik (PDF): 'data:application/pdf;base64,…' */
const phData=id=>{const v=DB.mem[id];if(!v)return null;if(typeof v==='string')return{d:v,w:4,h:3,img:v.startsWith('data:image')};return{...v,img:true}};
const OB={mem:[],
 async load(){if(!DB.db){this.mem=[];return}this.mem=await new Promise(res=>{const rq=DB.db.transaction('outbox').objectStore('outbox').getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>res([])});this.mem.sort((a,b)=>b.created-a.created)},
 async put(it){const i=this.mem.findIndex(x=>x.id===it.id);if(i<0)this.mem.unshift(it);else this.mem[i]=it;await DB.tx('outbox',s=>s.put(it))},
 async del(id){this.mem=this.mem.filter(x=>x.id!==id);await DB.tx('outbox',s=>s.delete(id))}};

/* ---------- stan ---------- */
let S=blank();
function blank(){return{id:uid(),f:{data:today(),wykonal:CFG.expert||'',odo_jedn:'km'},ph:{},fn:{},skip:{},kor:{},paint:{},tires:{},dmg:[],odo:[],cep:[],sig:'',sigs:[],step:0,vis:[0],nex:{},ver:3}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));const d=new Date();$('#saved').textContent='Zapisano '+pad(d.getHours())+':'+pad(d.getMinutes())}catch(e){$('#saved').textContent='Brak zapisu lokalnego'}}
let tt;function toast(m,ms=2600){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),ms)}
const busy=(on,txt)=>{$('#busy').classList.toggle('show',on);if(txt)$('#busyTxt').textContent=txt};
const isSyg=x=>/s[aą]d|prokurat|policj/i.test(S.f.organ||'')||/^\s*[IVXL]+\s+[A-ZĄĆĘŁŃÓŚŹŻ]{1,4}\b/i.test(x||'');const sygP=()=>isSyg(S.f.sprawa)?'sygn. ':'nr opinii ';
const hasDowod=()=>(S.ph.p_dowod||[]).length>0;
const DRPF=[['seria','Seria dowodu'],['data_dr','Data wydania dowodu'],['rodzaj','Rodzaj pojazdu'],['kat','Kategoria'],['typ','Typ / wariant / wersja'],['rok_prod','Rok produkcji'],['poj','Pojemność silnika [cm³]'],['moc','Moc silnika [kW]'],['paliwo_txt','Rodzaj paliwa'],['masa','Masa własna [kg]'],['dmc','Dopuszczalna masa całkowita [kg]'],['miejsca','Liczba miejsc siedzących'],['karta','Nr karty pojazdu']];
const drpISO=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x:'';
function applyDRP(r){const D={...r,typ:[r.typ,r.wariant,r.wersja].filter(x=>x&&x!=='---').join(' / ')};Object.keys(D).forEach(k=>{if(D[k]==='---')delete D[k]});S.drp=D;
 const set=(k,v)=>{if(!v)return;const cur=String(S.f[k]||'').trim();if(!cur||cur===S.f['_drp_'+k]||cur===S.f['_auto_'+k]||cur===S.f['_nex_'+k]){S.f[k]=v;S.f['_drp_'+k]=v}};
 set('rej',D.rej);set('vin',(D.vin||'').replace(/\s/g,'').toUpperCase());set('marka',D.marka);set('model',D.model);set('data_1rej',drpISO(D.data_1rej));save()}
async function readDRP(files){if(!window.DRP)return;for(const fl of files){if(!/^image\//.test(fl.type))continue;try{const r=await DRP.fromFile(fl);if(r){applyDRP(r);render();toast('Odczytano kod z dowodu: '+[r.rej,r.marka,r.model].filter(Boolean).join(' '),4000);return}}catch(e){console.warn('DRP',e)}}
 toast('Nie odczytano kodu Aztec – zrób zdjęcie z bliska, kod (kwadrat) ostry i w całości',4500)}
const hasNex=()=>(S.ph.f_nexptg||[]).length>0;
const nexData=()=>{if(!window.NEX)return null;const R=NEX.merge((S.ph.f_nexptg||[]).map(id=>(S.nex||{})[id]));return R.ext.length||R.int.length?R:null};
const ph=k=>(S.ph[k]||[]).length>0;
const gpsLL=()=>{const m=String(S.f.gps||'').match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);return m?[m[1],m[2]]:null};
async function gpsMap(){const ll=gpsLL();if(!ll||!navigator.onLine)return false;const lat=+ll[0],lon=+ll[1],z=17,n=2**z,r=lat*Math.PI/180;
 const px=(lon+180)/360*n*256,py=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n*256,W=640,H=400,x0=px-W/2,y0=py-H/2;
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#e8e8e8';x.fillRect(0,0,W,H);const T=[];
 for(let tx=Math.floor(x0/256);tx<=Math.floor((x0+W)/256);tx++)for(let ty=Math.floor(y0/256);ty<=Math.floor((y0+H)/256);ty++)T.push([tx,ty]);
 try{await Promise.all(T.map(([tx,ty])=>new Promise((res,rej)=>{const im=new Image();im.crossOrigin='anonymous';const tm=setTimeout(rej,12000);im.onload=()=>{clearTimeout(tm);x.drawImage(im,tx*256-x0,ty*256-y0);res()};im.onerror=()=>{clearTimeout(tm);rej()};im.src=`https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`})));
  const cx=W/2,cy=H/2;x.fillStyle='#d64545';x.strokeStyle='#fff';x.lineWidth=3;x.beginPath();x.arc(cx,cy-26,13,Math.PI*.85,Math.PI*.15);x.lineTo(cx,cy);x.closePath();x.fill();x.stroke();x.fillStyle='#fff';x.beginPath();x.arc(cx,cy-26,5,0,7);x.fill();
  const a='© OpenStreetMap contributors';x.font='12px Arial';const aw=x.measureText(a).width;x.fillStyle='rgba(255,255,255,.85)';x.fillRect(W-aw-10,H-18,aw+10,18);x.fillStyle='#333';x.fillText(a,W-aw-5,H-5);
  const d=c.toDataURL('image/jpeg',.85);if(S.f._map)DB.del(S.f._map);const id=uid();DB.put(id,{d,w:W,h:H});S.f._map=id;S.f._map_ll=ll.join(',');save();return true}catch(e){return false}}
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
function photoSpan(){const day=S.f.data||'';const a=[];Object.keys(S.ph).forEach(k=>(S.ph[k]||[]).forEach(id=>{const v=DB.mem[id];if(v&&typeof v==='object'&&v.t){const d=new Date(v.t),ds=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());if(!day||ds===day)a.push(v.t)}}));if(!a.length)return null;a.sort((x,y)=>x-y);return{od:hm(a[0]),do:hm(a[a.length-1]),n:a.length}}

/* ---------- zdjęcia ---------- */
function stamp(x,w,h){const t=nowStr();const fs=Math.max(14,Math.round(w/42));x.font=`600 ${fs}px Arial`;const tw=x.measureText(t).width;x.fillStyle='rgba(0,0,0,.55)';x.fillRect(w-tw-fs*1.3,h-fs*2,tw+fs*.9,fs*1.55);x.fillStyle='#ffd400';x.fillText(t,w-tw-fs*.85,h-fs*.82)}
function resizeFile(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file);const img=new Image();
 img.onload=()=>{const M=1600,s=Math.min(1,M/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);stamp(x,c.width,c.height);URL.revokeObjectURL(url);res({d:c.toDataURL('image/jpeg',.82),w:c.width,h:c.height,t:file.lastModified||Date.now()})};
 img.onerror=()=>{URL.revokeObjectURL(url);rej()};img.src=url})}
const readDataURL=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});

/* ---------- pola ---------- */
function fieldHTML(it){
 if(it.t==='row')return `<div class="row2">${it.items.map(fieldHTML).join('')}</div>`;
 if(it.t==='photos'||it.t==='file')return `<div class="f" data-f="${it.k}">${photoSlot(it.k,it.l,it.req,it.h,it.t==='file')}</div>`;
 const v=S.f[it.k]??'';
 if(it.t==='check')return `<div class="f" data-f="${it.k}"><div class="checks"><label class="${v?'on':''}"><input type="checkbox" data-single="${it.k}" ${v?'checked':''}>${esc(it.l)}</label></div></div>`;
 const lab=`<label class="l" for="i_${it.k}">${esc(it.l)}${it.req?' <span class="req">*</span>':''}</label>`;
 let inner='';
 switch(it.t){
  case 'select':inner=`<select id="i_${it.k}" data-k="${it.k}"><option value="">— wybierz —</option>${it.o.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;break;
  case 'textarea':inner=`<textarea id="i_${it.k}" data-k="${it.k}" placeholder="${esc(it.ph||'')}">${esc(v)}</textarea>`;break;
  case 'vin':inner=`<input type="text" id="i_${it.k}" class="vin" data-k="${it.k}" data-vin="1" maxlength="17" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(v)}" placeholder="17 znaków"><div class="hint" id="vinhint"></div>`;break;
  case 'place':inner=`<div class="inl"><input type="text" id="i_${it.k}" data-k="${it.k}" value="${esc(v)}" placeholder="${esc(it.ph||'')}"><button type="button" class="btn sec sm" id="gpsBtn" title="Pobierz współrzędne GPS">📍 GPS</button></div><div class="hint" id="gpshint">${S.f.gps?'GPS: '+esc(S.f.gps):''}</div>${S.f._map&&phData(S.f._map)?`<img src="${phData(S.f._map).d}" alt="mapa" style="width:100%;border-radius:8px;margin-top:6px">`:''}`;break;
  default:inner=`<input type="${it.t}" id="i_${it.k}" data-k="${it.k}" ${it.t==='number'?'inputmode="decimal"':''} value="${esc(v)}" placeholder="${esc(it.ph||'')}">`;
 }
 return `<div class="f" data-f="${it.k}">${lab}${inner}${it.h?`<div class="hint">${esc(it.h)}</div>`:''}</div>`}
function photoSlot(key,label,req,hint,isFile){return `<div class="phwrap" data-slot="${key}" ${isFile?'data-file="1"':''}><div class="phtitle"><span>${esc(label)}${req?' <span class="req">*</span>':''}</span><span class="phcount"></span></div>${hint?`<div class="hint" style="margin:-4px 0 8px">${esc(hint)}</div>`:''}<div class="thumbs"></div></div>`}
function renderSlot(w){const key=w.dataset.slot,ids=S.ph[key]||[],isFile=!!w.dataset.file;
 w.querySelector('.thumbs').innerHTML=ids.map(id=>{const p=phData(id)||{d:''};return `<div class="thumb">${p.img?`<img src="${p.d}" alt="zdjęcie">`:`<button type="button" class="pdft" data-dlid="${id}" title="Pobierz plik"><b>PDF</b>${esc(S.fn[id]||'plik')}<small>⬇ pobierz</small></button>`}<button type="button" data-delph="${id}" data-slotk="${key}" aria-label="Usuń">✕</button></div>`}).join('')+
 (isFile?`<label class="addph"><b>＋</b>Dodaj PDF lub zrzut<input type="file" accept="application/pdf,image/*" multiple class="phin" data-slotk="${key}"></label>`:
 `<label class="addph"><b>＋</b>Aparat<input type="file" accept="image/*" capture="environment" class="phin" data-slotk="${key}"></label><label class="addph gal"><b>▤</b>Z galerii<input type="file" accept="image/*" multiple class="phin" data-slotk="${key}"></label>`);
 w.querySelector('.phcount').textContent=ids.length?ids.length+(isFile?' plik(i)':' zdj.'):(isFile?'brak pliku':'brak zdjęć')}
const fillSlots=root=>root.querySelectorAll('[data-slot]').forEach(renderSlot);

/* ---------- kafelki zdjęć ---------- */
function tileHTML(it){const ids=S.ph[it.k]||[],n=ids.length,isFile=it.t==='file',last=n?phData(ids[n-1]):null;
 const art=last?(last.img?`<img src="${last.d}" alt="">`:`<div class="pdft"><b>PDF</b>${esc(S.fn[ids[n-1]]||'plik')}</div>`):tileArt(it.ic);
 return `<div class="tile f ${n?'has':''}" data-f="${it.k}" data-tile="${it.k}">
 <label class="tmain" title="${isFile?'Dodaj plik':'Zrób zdjęcie'}">${art}<span class="plus">＋</span><input type="file" class="phin" data-slotk="${it.k}" ${isFile?'accept="application/pdf,image/*" multiple':'accept="image/*" capture="environment"'}></label>
 ${n?`<button type="button" class="tcount" data-manage="${it.k}">${n} ${isFile?'plik':'zdj.'} ✎</button>`:''}
 ${isFile?'':`<label class="tgal" title="Z galerii">▤<input type="file" class="phin" data-slotk="${it.k}" accept="image/*" multiple></label>`}
 <div class="tlabel">${esc(it.l)}${it.req?' <span class="req">*</span>':''}${it.h?`<small>${esc(it.h)}</small>`:''}</div>
 ${isFile||n?'':(S.skip||{})[it.k]!=null?`<button type="button" class="tskip on" data-unskip="${it.k}">Nie wykonano${S.skip[it.k]?': '+esc(S.skip[it.k]):''} · cofnij</button>`:`<button type="button" class="tskip" data-skip="${it.k}">Nie da się wykonać</button>`}</div>`}
function itemsHTML(items){let out='',buf=[];const flush=()=>{if(buf.length)out+=`<div class="tiles">${buf.join('')}</div>`;buf=[]};
 items.filter(it=>!it.when||it.when()).forEach(it=>{if(it.t==='photos'||it.t==='file')buf.push(tileHTML(it));else{flush();out+=fieldHTML(it)}});flush();return out}
function refreshKey(key){document.querySelectorAll(`[data-slot="${key}"]`).forEach(renderSlot);
 const it=ALLITEMS.find(i=>i.k===key);if(it)document.querySelectorAll(`[data-tile="${key}"]`).forEach(t=>{t.outerHTML=tileHTML(it)});
 clearErr(key);save();if((key==='p_dowod'||key==='f_nexptg')&&sheetMode!=='manage')render();else updateChips()}
function openManage(key){const it=ALLITEMS.find(i=>i.k===key);if(!it)return;sheetMode='manage';
 sheet.innerHTML=`<h3>${esc(it.l)}</h3>${photoSlot(key,'Zdjęcia w tym kadrze',false,'Usuń zbędne (✕) albo dodaj kolejne.',it.t==='file')}<div class="sbtns"><button type="button" class="btn pri" id="m_close">Gotowe</button></div>`;
 fillSlots(sheet);ov.classList.add('show')}

function vinHint(v){const h=$('#vinhint');if(!h)return;if(!v){h.className='hint';h.textContent='0/17 znaków';return}
 if(/[IOQ]/.test(v)){h.className='hint bad';h.textContent='VIN nie zawiera liter I, O, Q – sprawdź odczyt';return}
 h.className='hint '+(v.length===17?'ok':'');h.textContent=v.length===17?'✓ 17 znaków – format poprawny':v.length+'/17 znaków';vinInfo(v)}
function vinInfo(v){const box=$('#vininfo');const d=window.VIN&&VIN.decode(v);
 if(!d){if(box)box.innerHTML='';return}
 const yr=d.year?d.year+(d.yearSure?'':' (orientacyjnie – u części marek europejskich znak 10 nie oznacza roku)'):'nie do odczytania';
 const ck=d.check==='ok'?'✓ cyfra kontrolna poprawna':d.check==='bad'?'⚠ cyfra kontrolna się nie zgadza – sprawdź odczyt VIN':'';
 if(box)box.innerHTML=`<b>Z numeru VIN:</b> ${esc(d.maker||'producent nieznany')}${d.country?' · '+esc(d.country):''} · rok modelowy: ${esc(yr)}${ck?'<br>'+ck:''}`;
 S.f.vin_kraj=d.country||'';
 const auto=(k,val)=>{if(!val)return;const cur=S.f[k]||'';if(!cur||cur===S.f['_auto_'+k]){S.f[k]=val;S.f['_auto_'+k]=val;const el=$('#i_'+k);if(el)el.value=val}};
 auto('marka',d.maker);auto('rok_mod',d.year?String(d.year):'');save()}
const pvals=v=>String(v??'').split(/[^0-9.]+/).map(x=>num(x)).filter(x=>x!=null&&x>0);
const paintCls=v=>{const a=pvals(v);return a.length&&window.NEX?NEX.cls(Math.max(...a),[70,166,301,501]):0};
const paintB=v=>{const i=paintCls(v);return i?{t:NEX.CLS[i].n,b:NEX.CLS[i].k}:{t:'—',b:'na'}};
function manualNex(){const ext=PAINT.map(p=>{const a=pvals(S.paint[p]);return a.length?{name:p,sub:'',vals:a,min:Math.min(...a),max:Math.max(...a),avg:Math.round(a.reduce((x,y)=>x+y,0)/a.length)}:null}).filter(Boolean);return ext.length?{veh:{},info:{},ext,int:[],thr:null,manual:1}:null}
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
 CAR.forEach(c=>{if(!c.r&&!c.p)return;const ds=S.dmg.map((d,i)=>d.el===c.k?{n:i+1,prev:d.ch===DCHAR[1]}:0).filter(Boolean);
  const onlyPrev=ds.length&&ds.every(x=>x.prev);
  const fill=ds.length?(onlyPrev?'#f8dca8':'#f5b5b5'):(c.g?'#d3e6f5':'#eef2f6'),stroke=ds.length?(onlyPrev?'#cf8500':'#d64545'):'#7a8794';
  const at=`class="el" data-el="${c.k}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"`;
  let cx,cy;if(c.r){const[x,y,w,h,rx]=c.r;s+=`<rect ${at} x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"><title>${c.n}</title></rect>`;cx=x+w/2;cy=y+h/2}
  else{s+=`<polygon ${at} points="${c.p}"><title>${c.n}</title></polygon>`;[cx,cy]=c.c}
  if(c.t&&!ds.length)s+=`<text x="${cx}" y="${cy+3}" font-size="9" fill="#56626e" text-anchor="middle" pointer-events="none">${c.t}</text>`;
  if(ds.length){const t=ds.map(x=>x.n).join(','),w=8+t.length*5.6;pills+=`<g pointer-events="none"><rect x="${cx-w/2}" y="${cy-7}" width="${w}" height="14" rx="7" fill="${onlyPrev?'#cf8500':'#d64545'}"/><text x="${cx}" y="${cy+3.3}" font-size="9.5" font-weight="700" fill="#ffffff" text-anchor="middle">${t}</text></g>`}});
 return s+pills+`<text x="100" y="392" font-size="10" font-weight="700" fill="#1f3a5f" text-anchor="middle">TYŁ</text></svg>`}
const NEXG={sll:[52,184,8,22,2],slp:[140,184,8,22,2]};
function nexSVG(R,size){const cl=NEX.CLS,map={};R.ext.forEach(e=>{const k=NEX.key(e.name);if(k)map[k]=e});const W=size?` width="${size}" height="${Math.round(size*414/200)}"`:'';
 let s=`<svg class="carsvg" viewBox="0 -18 200 414"${W} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa grubości powłoki" font-family="Arial, sans-serif">`;
 if(size)s+=`<rect x="0" y="-18" width="200" height="414" fill="#ffffff"/>`;
 s+=`<text x="100" y="-6" font-size="10" font-weight="700" fill="#111" text-anchor="middle">▲ PRZÓD</text>`;
 [[9,34],[180,34],[9,280],[180,280]].forEach(([x,y])=>s+=`<rect x="${x}" y="${y}" width="11" height="50" rx="3" fill="#39424d"/>`);
 const els=CAR.filter(c=>c.r||c.p).map(c=>({k:c.k,r:c.r,p:c.p,c:c.c,g:c.g})).concat(Object.entries(NEXG).map(([k,r])=>({k,r})));
 let lab='';els.forEach(c=>{const e=map[c.k],ci=e?NEX.elCls(e,R):-1,col=ci>=0?cl[ci].c:(c.g?'#e4eef7':'#f2f4f6');
  const at=`fill="${col}" stroke="${e?'#3a434d':'#b5bdc6'}" stroke-width="${e?1.2:.8}"`;let cx,cy;
  if(c.r){const[x,y,w,h,rx]=c.r;s+=`<rect ${at} x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;cx=x+w/2;cy=y+h/2}else{s+=`<polygon ${at} points="${c.p}"/>`;[cx,cy]=c.c}
  if(e&&e.max!=null&&c.r&&c.r[2]>=20){const t=isFinite(e.max)?String(e.max):'∞';lab+=`<text x="${cx}" y="${cy+3.5}" font-size="10" font-weight="700" fill="${cl[ci].dark?'#111':'#fff'}" text-anchor="middle">${t}</text>`}});
 return s+lab+`<text x="100" y="392" font-size="10" font-weight="700" fill="#111" text-anchor="middle">TYŁ</text></svg>`}
function svgPNG(svg,w,h){return new Promise(res=>{const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);res({d:c.toDataURL('image/png'),w,h})};img.onerror=()=>res(null);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}
const BODY=()=>window.SYL?SYL.types:['sedan'];
function nexBody(R){return S.f.nadwozie||(window.SYL&&R?SYL.guess([R.veh.typ,R.veh.model,S.f.model].join(' ')):'')||'sedan'}
function nexSide(R,side,o={}){const cl=NEX.CLS,map={};R.ext.forEach(e=>{const k=NEX.key(e.name);if(k)map[k]=e});const cols={},lab={};
 ['bp','dp','dt','sl','bt','pr','lu'].forEach(k=>{const e=map[k+side];if(e){cols[k]=cl[NEX.elCls(e,R)].c;if(e.max!=null)lab[k]=isFinite(e.max)?e.max:'∞'}});
 ['ma','da','kt','zp','zt'].forEach(k=>{const e=map[k];if(e)cols[k]=cl[NEX.elCls(e,R)].c});
 return SYL.svg(nexBody(R),side,cols,lab,{title:side==='l'?'LEWA STRONA':'PRAWA STRONA',...o})}
function nexLegend(R,inner){const rg=NEX.ranges(R,inner);return NEX.CLS.slice(1).map((c,i)=>[{t:c.n,b:c.k},rg[i]+' µm'])}
function nexRows(R,list,inner){return list.map(e=>{const ci=NEX.elCls(e,R,inner);const f=v=>v==null?'—':isFinite(v)?String(v):'∞';
 return[e.name+(e.sec&&!inner?'\n'+e.sec.toLowerCase():''),e.sub||'—',f(e.min),f(e.max),f(e.avg),{t:NEX.CLS[ci].n,b:NEX.CLS[ci].k},e.vals.map(f).join(' · ')||'—']})}
function nexSummary(R){const g={};R.ext.forEach(e=>{const ci=NEX.elCls(e,R);(g[ci]=g[ci]||[]).push(e.name)});
 return [2,3,4,5,1].filter(i=>g[i]).map(i=>NEX.CLS[i].n+': '+(i===2&&g[i].length>3?g[i].length+' el.':g[i].join(', '))).join('\n')}
function nexCardHTML(){if(!hasNex())return '';const R=nexData();
 if(!R)return `<div class="card"><h3>Odczyt raportu NexPTG</h3><div class="hint">${S.nexBusy?'Odczytuję raport…':'Nie odczytano pomiarów z dołączonych plików (zrzut ekranu albo nietypowy PDF). Plik i tak zostanie dołączony do protokołu.'}</div></div>`;
 const vin=R.veh.vin,diff=vin&&S.f.vin&&vin.replace(/\s/g,'').toUpperCase()!==S.f.vin.replace(/\s/g,'').toUpperCase();
 return `<div class="card"><h3>Odczyt raportu NexPTG</h3>${diff?`<div class="warnbox" style="margin:0 0 10px"><b>Uwaga:</b> VIN w raporcie NexPTG (${esc(vin)}) różni się od wpisanego w protokole (${esc(S.f.vin)}).</div>`:''}
 <div class="hint" style="margin:-4px 0 8px">${esc([R.veh.marka,R.veh.model].filter(Boolean).join(' '))}${vin?' · VIN '+esc(vin):''}${R.info.data?' · pomiar '+esc(R.info.data):''} · ${R.ext.length} elem. zewn.${R.int.length?', '+R.int.length+' wewn.':''}</div>
 <div class="f"><label class="l" for="i_nadwozie">Typ nadwozia (sylwetka w raporcie)</label><select id="i_nadwozie" data-k="nadwozie"><option value="">automatycznie – ${esc(SYL.T[SYL.guess([R.veh.typ,R.veh.model,S.f.model].join(' '))||'sedan'].n)}</option>${BODY().map(k=>`<option value="${k}" ${S.f.nadwozie===k?'selected':''}>${esc(SYL.T[k].n)}</option>`).join('')}</select></div>
 <div class="sils">${nexSide(R,'l')}${nexSide(R,'p')}</div>
 <div class="flex nexf">${nexSVG(R)}<div><table class="ptable">${R.ext.map(e=>{const ci=NEX.elCls(e,R);return `<tr><td>${esc(e.name)}</td><td style="text-align:right;white-space:nowrap">${e.max??'—'} µm</td><td style="width:96px;text-align:right">${badgeHTML({t:NEX.CLS[ci].n,b:NEX.CLS[ci].k})}</td></tr>`}).join('')}</table></div></div>
 <div class="hint">Kolor elementu wg najwyższego pomiaru; progi z raportu NexPTG.</div></div>`}
function carPNG(){return new Promise(res=>{const svg=carSVG(400);const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=400;c.height=828;c.getContext('2d').drawImage(img,0,0,400,828);res({d:c.toDataURL('image/png'),w:400,h:828})};img.onerror=()=>res(null);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}

/* ---------- kroki niestandardowe ---------- */
const CEPSRC=['Badanie techniczne','Rejestracja','Kontrola drogowa','Inne'];
function cepTabHTML(){S.cep=S.cep||[];const F=(k,l,t,o)=>fieldHTML({k,l,t,o});
 return `<div class="card"><h3>Historia pojazdu z CEP – opcjonalnie</h3><div class="hint" style="margin:-6px 0 10px">Wypełnij, jeśli masz raport z historiapojazdu.gov.pl. W przeciwnym razie zostaw – dane zostaną uzupełnione w biurze.</div>
 ${fieldHTML({t:'row',items:[{k:'cep_wlasc',l:'Liczba właścicieli',t:'select',o:['1','2','3','4 i więcej']},{k:'cep_rej_pl',l:'Pierwsza rejestracja w Polsce',t:'date'}]})}
 ${F('cep_import','Pochodzenie','select',['Pojazd krajowy','Import z UE','Import spoza UE'])}
 <div class="l" style="margin:4px 0 6px;font-weight:600">Odczyty drogomierza z CEP</div>
 ${S.cep.map(r=>`<div style="display:grid;grid-template-columns:1.25fr 1fr auto;gap:6px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--line,#e3e7ec)"><input type="date" data-cep="${r.id}.d" value="${esc(r.d||'')}" aria-label="data"><input type="text" inputmode="numeric" data-cep="${r.id}.km" value="${esc(r.km||'')}" placeholder="przebieg km"><button type="button" class="btn dan sm" data-delcep="${r.id}" aria-label="Usuń">✕</button><select data-cep="${r.id}.src" aria-label="źródło" style="grid-column:1/3">${CEPSRC.map(o=>`<option ${o===r.src?'selected':''}>${o}</option>`).join('')}</select></div>`).join('')}
 <div style="margin-top:10px"><button type="button" class="btn sec sm" id="addCep">＋ Dodaj odczyt z CEP</button></div></div>`}
function cepRows(){return (S.cep||[]).filter(r=>r.d||r.km).slice().sort((a,b)=>String(a.d).localeCompare(String(b.d)))}
function drpHTML(){const D=S.drp;if(!D)return '';return `<div class="card cepok"><h3>Dane z kodu Aztec dowodu rejestracyjnego</h3><div class="hint" style="margin:-6px 0 8px">Wpisano automatycznie: nr rejestracyjny, VIN, marka, model, data 1. rejestracji. Dane właściciela nie są odczytywane.</div><table class="kv">${DRPF.filter(([k])=>D[k]).map(([k,l])=>`<tr><th style="text-align:left;font-weight:600;padding-right:10px">${esc(l)}</th><td>${esc(D[k])}</td></tr>`).join('')}</table></div>`}
function cepHTML(){const has=hasDowod();return drpHTML()+`<div class="card ${has?'cepok':'cep'}"><h3>${has?'Dane do CEP – opcjonalne (jest zdjęcie dowodu)':'Dane do CEP – WYMAGANE (brak zdjęcia dowodu)'}</h3><div class="hint" style="margin:-6px 0 12px">Numer rejestracyjny, VIN i data pierwszej rejestracji wystarczą, by pobrać z CEP markę, model, silnik, daty rejestracji, przebiegi, badania techniczne i liczbę właścicieli.</div>${CEPITEMS.map(i=>fieldHTML({...i,req:!has})).join('')}<div class="hint" id="vininfo" style="margin:-4px 0 12px"></div>${fieldHTML({t:'row',items:[{k:'marka',l:'Marka / producent',t:'text',ph:'uzupełnia się z VIN'},{k:'rok_mod',l:'Rok modelowy',t:'text',ph:'uzupełnia się z VIN'}]})}${fieldHTML({k:'model',l:'Model, wersja',t:'text',ph:'np. Golf VII 1.6 TDI – z dowodu lub tabliczki'})}</div>`+cepTabHTML()}
function paintHTML(){if(!S.f.brak_nex)return nexCardHTML();return `<div class="card"><h3>Grubość powłoki [µm]</h3><table class="ptable">${PAINT.map(p=>`<tr><td>${p}</td><td style="width:110px"><input type="text" inputmode="decimal" data-paint="${p}" value="${esc(S.paint[p]??'')}" placeholder="µm" aria-label="${p}"></td><td style="width:96px;text-align:right">${badgeHTML(paintB(S.paint[p]))}</td></tr>`).join('')}</table>
 <div class="legend">${window.NEX?nexLegend(null).map(([b,r])=>`<span>${badgeHTML(b)} ${esc(r)}</span>`).join(''):''}</div><div class="hint">Progi jak w NexPTG (powierzchnie zewnętrzne). Kilka pomiarów na element wpisz po przecinku lub spacji, np. 118, 124, 131 – ocena wg najwyższego. Puste pole = element nie mierzony. W raporcie powstaną sylwetki pokolorowane jak z NexPTG.</div><div class="f" style="margin-top:10px"><label class="l" for="i_miernik">Użyty miernik</label><input type="text" id="i_miernik" data-k="miernik" value="${esc(S.f.miernik||'')}"></div></div>`}
function tiresHTML(){const nx=hasNex();return TIRES.map(([p,n,req],i)=>{const t=S.tires[p]||{};const fld=(k,l,inner)=>`<div class="f"><label class="l">${l}</label>${inner}</div>`;
 const inp=(k,ph,ex='')=>`<input type="text" data-tire="${p}.${k}" value="${esc(t[k]??'')}" placeholder="${ph}" ${ex}>`;
 const sel=(k,o)=>`<select data-tire="${p}.${k}"><option value="">— wybierz —</option>${o.map(x=>`<option ${x===t[k]?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
 return `<div class="card" data-f="tire_${p}"><h3 style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>${i+1}. ${n}</span>${i?`<button type="button" class="btn sec sm" data-tcopy="${p}">⤓ Kopiuj z poprzedniego</button>`:''}</h3>
 <div class="row2">${fld('rozmiar','Rozmiar',inp('rozmiar','np. 205/55 R16 91V','autocapitalize="characters"'))}${fld('rodzaj','Rodzaj',sel('rodzaj',TSEZON))}</div>
 <div class="row2">${fld('producent','Producent, model',inp('producent','np. Michelin Primacy 4'))}${fld('dot','DOT (tydzień/rok)',inp('dot','np. 2321','inputmode="numeric" maxlength="4"'))}</div>
 <div class="row2">${fld('felga','Felga',sel('felga',TFELGA))}<div class="f"><label class="l">Bieżnik [mm]${req&&!nx?' <span class="req">*</span>':''}${nx?' – opcj.':''}</label><div style="display:flex;gap:8px;align-items:center"><input type="number" step="0.1" inputmode="decimal" data-tire="${p}.bieznik" value="${esc(t.bieznik??'')}" placeholder="mm" style="max-width:110px"><span data-tb="${p}">${badgeHTML(treadB(t.bieznik))}</span></div></div></div>
 <div class="f" style="margin-bottom:0"><label class="l">Uwagi do koła</label>${inp('uwagi','np. uszkodzony bok, felga porysowana')}</div></div>`}).join('')}
function copyTire(p){const i=TIRES.findIndex(x=>x[0]===p);if(i<1)return;const src=S.tires[TIRES[i-1][0]]||{};const t=S.tires[p]=S.tires[p]||{};
 if(!TCOPY.some(k=>src[k])){toast('Poprzednie koło jest puste');return}TCOPY.forEach(k=>{if(src[k])t[k]=src[k]});save();render();toast('Skopiowano dane z poprzedniego koła')}
const zone=d=>{const a=[];if(d.h_od||d.h_do)a.push(`wys. ${d.h_od||'?'}–${d.h_do||'?'} cm od podłoża`);if(d.szer)a.push(`szer. ${d.szer} cm`);if(d.gleb)a.push(`głęb. ${d.gleb} cm`);return a.join('; ')};
function damageHTML(){return `<div class="card"><h3>Schemat nadwozia</h3><div class="hint" style="margin:-6px 0 10px">Dotknij element, aby dodać uszkodzenie lub ślad naprawy. <span style="color:var(--bad)">■</span> aktualne · <span style="color:var(--warn)">■</span> wcześniejsza naprawa</div><div class="carwrap">${carSVG()}</div>
 <div style="margin-top:10px;text-align:center"><button type="button" class="btn sec sm" id="addOther">＋ Element spoza schematu</button></div></div>
 <div class="card" data-f="brak_usz"><h3>Lista (${S.dmg.length})</h3><div class="dlist">${S.dmg.length?S.dmg.map((d,i)=>`<div class="d"><div class="dnum" style="${d.ch===DCHAR[1]?'background:var(--warn)':''}">${i+1}</div><div class="info"><b>${esc(elName(d.el))}</b><br><small>${esc(d.ch||DCHAR[0])}</small><br>${esc(d.type)}${d.deg?' – '+esc(d.deg):''}${zone(d)?`<br><small>${esc(zone(d))}</small>`:''}${d.kier&&d.kier!=='Nie określono'?`<br><small>Kierunek: ${esc(d.kier)}</small>`:''}${d.desc?`<br><small>${esc(d.desc)}</small>`:''}<br><small>${(S.ph['dmg_'+d.id]||[]).length} zdj.</small></div><button type="button" class="btn sec sm" data-editd="${d.id}">Edytuj</button></div>`).join(''):'<div class="hint" style="padding:4px 0 10px">Brak zaznaczonych uszkodzeń.</div>'}</div>
 ${S.dmg.length?'':`<div class="checks" style="margin-top:6px"><label class="${S.f.brak_usz?'on':''}"><input type="checkbox" data-single="brak_usz" ${S.f.brak_usz?'checked':''}> Nie stwierdzono uszkodzeń ani śladów napraw</label></div>`}</div>`}
function odoHTML(){const ref=S.f.odo_zegar;return `<div class="card"><h3>Odczyty ze sterowników</h3><div class="hint" style="margin:-6px 0 10px">Różnica liczona względem przebiegu na zegarach.</div>
 <table class="ptable">${S.odo.map(r=>`<tr><td><input type="text" class="tl" data-odo="${r.id}.ster" value="${esc(r.ster)}" placeholder="sterownik (np. ECU, ABS, BCM)"></td><td style="width:110px"><input type="number" inputmode="decimal" data-odo="${r.id}.km" value="${esc(r.km)}" placeholder="przebieg"></td><td style="width:92px;text-align:right" data-ob="${r.id}">${badgeHTML(odoB(r.km,ref))}</td><td style="width:40px"><button type="button" class="btn dan sm" data-delodo="${r.id}" aria-label="Usuń">✕</button></td></tr>`).join('')}</table>
 <div style="margin-top:10px"><button type="button" class="btn sec sm" id="addOdo">＋ Dodaj odczyt</button></div></div>`}
function sigHTML(){return `<div class="card" data-f="sig"><h3>Podpis oglądającego <span class="req">*</span></h3><div class="hint" style="margin:-6px 0 8px">${esc(S.f.wykonal||'')}</div><div class="sigbox"><canvas data-sig="main"></canvas><div class="sigline"></div></div><div class="sigrow"><span class="hint">Podpisz palcem lub rysikiem</span><button type="button" class="btn sec sm" data-sigclr="main">Wyczyść</button></div></div>
 ${S.sigs.map((g,i)=>`<div class="card"><h3>Podpis osoby obecnej ${i+1}</h3>
  <div class="row2"><div class="f"><label class="l">Imię i nazwisko</label><input type="text" data-sg="${g.id}.name" value="${esc(g.name)}"></div><div class="f"><label class="l">Rola</label><input type="text" data-sg="${g.id}.role" value="${esc(g.role)}" placeholder="np. właściciel, pełnomocnik"></div></div>
  ${g.refused?'<div class="warnbox" style="margin:0">Osoba odmówiła podpisu.</div>':`<div class="sigbox"><canvas data-sig="${g.id}"></canvas><div class="sigline"></div></div>`}
  <div class="sigrow"><div class="checks"><label class="${g.refused?'on':''}"><input type="checkbox" data-sgref="${g.id}" ${g.refused?'checked':''}> Odmowa podpisu</label></div><span style="display:flex;gap:8px">${g.refused?'':`<button type="button" class="btn sec sm" data-sigclr="${g.id}">Wyczyść</button>`}<button type="button" class="btn dan sm" data-sgdel="${g.id}">Usuń</button></span></div></div>`).join('')}
 <div style="margin-bottom:12px"><button type="button" class="btn sec sm" id="addSig">＋ Podpis osoby obecnej</button></div>`}
const CUSTOM={kor:korHTML,cep:cepHTML,paint:paintHTML,tires:tiresHTML,damage:damageHTML,odo:odoHTML,sig:sigHTML};

/* ---------- render ---------- */
window.addEventListener('syl-ready',()=>{try{if(document.querySelector('.sils'))render()}catch(e){}});
function render(){if(S.locked&&$('#report').style.display!=='block'){showReport();return}const vs=visSteps();if(!vs.includes(S.step))S.step=vs[0];const st=STEPS[S.step],pos=vs.indexOf(S.step);if(!S.vis.includes(S.step))S.vis.push(S.step);
 const cards=(st.cards||[]).map(c=>`<div class="card"><h3>${c.h}</h3>${itemsHTML(c.items)}</div>`).join('');
 const cu=st.custom?CUSTOM[st.custom]():'';
 $('#main').innerHTML=`<h2>${pos+1}. ${st.title}</h2>${st.ie?`<div class="iebadge">Info-Ekspert: okno ${st.ie}</div>`:''}<details class="tip" open><summary>Wskazówki dla oglądającego</summary><ul>${st.tip.map(x=>`<li>${x}</li>`).join('')}</ul></details>`+(st.custom==='damage'?cu+cards:cards+cu)+`<div class="hint" style="text-align:center;margin-top:18px">POP · wersja ${APP_VER}</div>`;
 fillSlots($('#main'));vinHint(S.f.vin||'');if(st.custom==='sig')initSigs();
 const last=pos===vs.length-1;
 $('#navin').innerHTML=(pos>0?'<button type="button" class="btn sec" id="bPrev">← Wstecz</button>':'')+(!last?`<button type="button" class="btn pri" id="bNext">Dalej: ${STEPS[vs[pos+1]].title} →</button>`:'<button type="button" class="btn pri" id="bRep">Zakończ i przygotuj raport</button>');
 updateChips();save()}
function updateChips(){const vs=visSteps();let done=0;$('#chips').innerHTML=vs.map((i,n)=>{const d=S.vis.includes(i)&&!missing(i).length;if(d)done++;return `<button type="button" class="chip ${i===S.step?'act':''} ${d?'done':''}" data-i="${i}">${n+1}. ${STEPS[i].title}</button>`}).join('');
 $('#progBar').style.width=(done/vs.length*100)+'%';const a=$('#chips .act');if(a)a.scrollIntoView({block:'nearest',inline:'center'});
 $('#htitle').textContent=S.f.rej?('POP · '+S.f.rej):'POP · Protokół oględzin'}

function missing(i){const st=STEPS[i],out=[];
 const items=[...itemsOf(st),...(st.custom==='cep'&&!hasDowod()?CEPITEMS.map(x=>({...x,req:1})):[])];
 for(const it of items){if(!it.req)continue;const v=S.f[it.k];
  if(it.t==='photos'||it.t==='file'){if(!ph(it.k)&&(S.skip||{})[it.k]==null)out.push(it)}
  else if(it.t==='vin'){if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(v||''))out.push(it)}
  else if(!String(v??'').trim())out.push(it)}
 if(st.custom==='damage'&&!S.dmg.length&&!S.f.brak_usz)out.push({k:'brak_usz',l:'uszkodzenia (zaznacz lub potwierdź brak)'});
 if(st.custom==='paint'&&!S.f.brak_nex&&!hasNex())out.push({k:'f_nexptg',l:'raport NexPTG (lub zaznacz brak)'});
 if(st.custom==='tires'&&!hasNex())TIRES.forEach(([p,n,req])=>{if(req&&!String((S.tires[p]||{}).bieznik??'').trim())out.push({k:'tire_'+p,l:'bieżnik – '+n.toLowerCase()})});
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
function checks(name,opts,vals){return `<div class="checks">${opts.map(o=>{const on=vals.includes(o);return `<label class="${on?'on':''}"><input type="checkbox" name="${name}" value="${esc(o)}" ${on?'checked':''}>${esc(o)}</label>`}).join('')}</div>`}
function radios(name,opts,val){return `<div class="checks">${opts.map(o=>`<label class="${o===val?'on':''}"><input type="radio" name="${name}" value="${esc(o)}" ${o===val?'checked':''}>${esc(o)}</label>`).join('')}</div>`}
function openDamage(el,id){const ex=id?S.dmg.find(d=>d.id===id):null;dEdit={isNew:!ex,d:ex?{...ex}:{id:uid(),el,ch:DCHAR[0],type:'',deg:'',desc:'',h_od:'',h_do:'',szer:'',gleb:'',kier:''}};const d=dEdit.d;sheetMode='dmg';
 const zoneOpen=isRek()||zone(d)||(d.kier&&d.kier!=='Nie określono');
 sheet.innerHTML=`<h3>${ex?'Pozycja nr '+(S.dmg.indexOf(ex)+1):'Nowa pozycja'}</h3>
 <div class="f"><label class="l" for="d_el">Element</label><select id="d_el">${CAR.map(c=>`<option value="${c.k}" ${c.k===d.el?'selected':''}>${c.n}</option>`).join('')}</select></div>
 <div class="f"><label class="l">Charakter</label>${radios('dch',DCHAR,d.ch||DCHAR[0])}</div>
 <div class="f" id="f_dtype"><label class="l">Rodzaj <span class="req">*</span> <small style="font-weight:400">(można zaznaczyć kilka)</small></label>${checks('dtype',DTYPES,(d.type||'').split(', '))}</div>
 <div class="f"><label class="l">Stopień</label>${radios('ddeg',DDEG,d.deg)}</div>
 <div class="f"><label class="l" for="d_desc">Opis</label><textarea id="d_desc" placeholder="np. wgniecenie ok. 10×5 cm w dolnej części, lakier pęknięty">${esc(d.desc)}</textarea></div>
 <details class="f"${zoneOpen?' open':''}><summary style="font-weight:600;color:var(--navy);cursor:pointer;margin-bottom:8px">Strefa uszkodzeń – do korelacji${isRek()?'':' (opcjonalnie)'}</summary>
 <div class="row2"><div class="f"><label class="l" for="d_hod">Wysokość od podłoża – od [cm]</label><input type="number" inputmode="decimal" id="d_hod" value="${esc(d.h_od)}"></div><div class="f"><label class="l" for="d_hdo">– do [cm]</label><input type="number" inputmode="decimal" id="d_hdo" value="${esc(d.h_do)}"></div></div>
 <div class="row2"><div class="f"><label class="l" for="d_szer">Szerokość strefy [cm]</label><input type="number" inputmode="decimal" id="d_szer" value="${esc(d.szer)}"></div><div class="f"><label class="l" for="d_gleb">Głębokość deformacji [cm]</label><input type="number" inputmode="decimal" id="d_gleb" value="${esc(d.gleb)}"></div></div>
 <div class="f"><label class="l" for="d_kier">Kierunek działania siły</label><select id="d_kier">${DDIR.map(o=>`<option ${o===(d.kier||'Nie określono')?'selected':''}>${o}</option>`).join('')}</select></div></details>
 <div class="f">${photoSlot('dmg_'+d.id,'Zdjęcia',false,'Zdjęcie ogólne i zbliżenie, najlepiej z miarką')}</div>
 <div class="sbtns"><button type="button" class="btn pri" id="d_save">Zapisz</button>${ex?'<button type="button" class="btn dan" id="d_del">Usuń</button>':''}<button type="button" class="btn sec" id="d_cancel">Anuluj</button></div>`;
 fillSlots(sheet);ov.classList.add('show')}
function dropPhotos(key){(S.ph[key]||[]).forEach(id=>DB.del(id));delete S.ph[key]}
function closeSheet(){ov.classList.remove('show');sheetMode='';dEdit=null}
function cancelDamage(){if(dEdit&&dEdit.isNew)dropPhotos('dmg_'+dEdit.d.id);closeSheet();save()}
function saveDamage(){const d=dEdit.d,ts=[...sheet.querySelectorAll('input[name=dtype]:checked')].map(x=>x.value);if(!ts.length){$('#f_dtype').classList.add('err');toast('Wybierz rodzaj uszkodzenia');return}
 d.el=$('#d_el').value;d.type=ts.join(', ');d.ch=(sheet.querySelector('input[name=dch]:checked')||{}).value||DCHAR[0];d.deg=(sheet.querySelector('input[name=ddeg]:checked')||{}).value||'';d.desc=$('#d_desc').value.trim();
 d.h_od=$('#d_hod').value;d.h_do=$('#d_hdo').value;d.szer=$('#d_szer').value;d.gleb=$('#d_gleb').value;d.kier=$('#d_kier').value;
 if(dEdit.isNew)S.dmg.push(d);else S.dmg[S.dmg.findIndex(x=>x.id===d.id)]=d;S.f.brak_usz=false;closeSheet();render();toast('Zapisano')}
function confirmSheet(title,text,yesLabel,onYes){sheetMode='confirm';sheet.innerHTML=`<h3>${title}</h3><p style="margin:0 0 6px">${text}</p><div class="sbtns"><button type="button" class="btn dan" id="c_yes">${yesLabel}</button><button type="button" class="btn sec" id="c_no">Anuluj</button></div>`;ov.classList.add('show');$('#c_yes').onclick=()=>{closeSheet();onYes()};$('#c_no').onclick=closeSheet}

/* ---------- model raportu (wspólny dla podglądu, PDF i Worda) ----------
   komórka: tekst | {t,b} plakietka | {t,it:1} kursywa (źródło danej) */
function buildModel(){
 const v=k=>{const it=ALLITEMS.find(i=>i.k===k),x=S.f[k];if(it&&it.t==='check')return x?'tak':'nie';if(Array.isArray(x))return x.length?x.join(', '):'—';if(!String(x??'').trim())return '—';return it&&it.t==='date'?plDate(x):String(x)};
 const src=t=>({t,it:1});const val=(k,s)=>{const x=v(k);return x!=='—'?x:src(s)};
 const godz=[S.f.godz,S.f.godz_konca].filter(Boolean).join('–');const R0=(c,x)=>c?x:'';
 const nx=hasNex(),nexNames=(S.ph.f_nexptg||[]).map(id=>S.fn[id]||'plik');
 const secs=[];const PS=photoSpan(),MAP=S.f._map?phData(S.f._map):null;
 secs.push({h:'Dane oględzin',b:[{kv:[[isSyg(S.f.sprawa)?'Sygnatura akt':'Nr opinii',v('sprawa')],['Organ zlecający',v('organ')],['Rodzaj oględzin',v('rodzaj')],['Data i godzina',(plDate(S.f.data)||'—')+(godz?', godz. '+godz:'')],...(PS?[['Czas wykonania zdjęć',`${PS.od}–${PS.do} (${PS.n} zdj., wg zegara telefonu)`]]:[]),['Miejsce',v('miejsce')+(S.f.gps?'\nGPS: '+S.f.gps+(!(MAP&&MAP.img)&&gpsLL()?'\nhttps://www.openstreetmap.org/?mlat='+gpsLL()[0]+'&mlon='+gpsLL()[1]:''):'')],['Oględziny wykonał',v('wykonal')],['Osoby obecne',v('obecni')]]}].concat(MAP&&MAP.img?[{img:MAP,cap:'Miejsce oględzin wg GPS (mapa © OpenStreetMap contributors)'}]:[])});
 secs.push({h:'Dokumenty i numery',b:[{kv:[['Numer rejestracyjny',v('rej')],['Numer VIN',v('vin')],['Marka / producent',v('marka')+(S.f.marka&&S.f.marka===S.f._auto_marka?' (z VIN)':'')],['Kraj producenta (wg VIN)',v('vin_kraj')],['Rok modelowy',v('rok_mod')+(S.f.rok_mod&&S.f.rok_mod===S.f._auto_rok_mod?' (z VIN)':'')],['Model, wersja',v('model')],['Data pierwszej rejestracji',v('data_1rej')],['Zdjęcie dowodu rejestracyjnego',hasDowod()?'tak':'nie']].concat(S.drp?DRPF.filter(([k])=>S.drp[k]).map(([k,l])=>[l+' (kod z dowodu)',S.drp[k]]):[])}]});
 {const cr=cepRows(),cf=(S.ph.f_cep||[]).length,odo=num(S.f.odo_zegar);if(cr.length||S.f.cep_wlasc||S.f.cep_rej_pl||S.f.cep_import||cf){
  const mx=cr.reduce((m,r)=>Math.max(m,num(String(r.km).replace(/\s/g,''))||0),0);const b=[{kv:[['Liczba właścicieli',v('cep_wlasc')],['Pierwsza rejestracja w Polsce',S.f.cep_rej_pl?plDate(S.f.cep_rej_pl):'—'],['Pochodzenie',v('cep_import')],['Raport z historiapojazdu.gov.pl',cf?cf+' plik(i) w załączeniu':'—']]}];
  if(cr.length)b.push({tab:{head:['Data','Przebieg [km]','Źródło'],w:[1,1,1.6],rows:cr.map(r=>[plDate(r.d)||'—',r.km?fmtKm(String(r.km).replace(/\s/g,'')):'—',r.src||'—'])}});
  if(odo!=null&&mx>odo)b.push({p:`UWAGA: przebieg na zegarach (${fmtKm(odo)} km) jest niższy niż najwyższy odczyt w CEP (${fmtKm(mx)} km).`});
  secs.push({h:'Historia pojazdu (CEP)',b})}}
 const NX=nx&&!S.f.brak_nex?nexData():(S.f.brak_nex?manualNex():null);
 const mb=[{kv:[['Raport NexPTG',nx?nexNames.join(', ')+' – plik(i) przekazane razem z protokołem':(S.f.brak_nex?'brak – pomiary ręczne':'brak')]].concat(NX&&!NX.manual?[['Miernik / data pomiaru',[R0(NX.info.sn,'NexPTG '+NX.info.sn),NX.info.data].filter(Boolean).join(', ')||'—'],['Pojazd w raporcie NexPTG',[NX.veh.marka,NX.veh.model,NX.veh.vin?'VIN '+NX.veh.vin:''].filter(Boolean).join(' ')||'—']]:[])}];
 if(NX){if(NX.ext.length){mb.push({nex:NX},{inNex:1,tab:{head:['Ocena (kolor)','Zakres'],w:[1.4,1],rows:nexLegend(NX)}});
   mb.push({p:'Pomiary zewnętrzne [µm] – kolor elementu wg najwyższego pomiaru:',small:1},{tab:{head:['Element','Podłoże','Min','Maks','Śr.','Ocena','Pomiary'],w:[1.9,.8,.55,.6,.55,1.3,2.6],rows:nexRows(NX,NX.ext)}})}
  if(NX.int.length)mb.push({p:'Pomiary wewnętrzne [µm]:',small:1},{tab:{head:['Element','Podłoże','Min','Maks','Śr.','Ocena','Pomiary'],w:[1.9,.8,.55,.6,.55,1.3,2.6],rows:nexRows(NX,NX.int,1)}})}
 if(S.f.brak_nex){const pr=PAINT.filter(p=>String(S.paint[p]??'').trim()).map(p=>[p,S.paint[p]+' µm',paintB(S.paint[p])]);
  if(!pr.length)mb.push({p:'Nie mierzono grubości powłoki.'});
  if(S.f.miernik)mb.push({kv:[['Miernik',v('miernik')]]})}
 secs.push({h:'Powłoka lakiernicza',b:mb});
 const hasTread=TIRES.some(([p])=>String((S.tires[p]||{}).bieznik??'').trim());
 const tb=[];const tj=(...a)=>a.filter(Boolean).join('\n')||'—';
 tb.push({tab:{head:['Koło','Rozmiar, rodzaj','Producent, DOT','Felga, uwagi','Bieżnik','Ocena'],w:[1.5,1.9,1.9,1.9,1,1.3],rows:TIRES.map(([p,nm])=>{const t=S.tires[p]||{};
  return[nm,tj(t.rozmiar||(p!=='ZA'?S.f.opony_rozmiar:''),t.rodzaj),tj(t.producent,t.dot?'DOT '+t.dot:''),tj(t.felga,t.uwagi),t.bieznik?t.bieznik+' mm':(nx?'NexPTG':'—'),t.bieznik?treadB(t.bieznik):{t:'—',b:'na'}]})}});
 if(nx&&!hasTread)tb.push({p:'Pomiar bieżnika – w raporcie NexPTG.'});
 tb.push({kv:[['Uwagi do ogumienia',v('opony_uwagi')],['Zdjęcia kół',['p_kolo_pl','p_kolo_pp','p_kolo_tl','p_kolo_tp','p_kola'].filter(ph).length?'tak':'nie']]});
 secs.push({h:'Ogumienie',b:tb});
 if(S.dmg.length){const hasZ=S.dmg.some(d=>zone(d)||(d.kier&&d.kier!=='Nie określono'));
  const head=['Nr','Element','Charakter','Rodzaj / stopień'].concat(hasZ?['Strefa / kierunek']:[]).concat(['Opis']);
  const w=[.5,1.6,1.5,1.6].concat(hasZ?[1.9]:[]).concat([2.2]);
  secs.push({h:'Uszkodzenia i ślady napraw',b:[{car:true},{tab:{head,w,rows:S.dmg.map((d,i)=>[String(i+1),elName(d.el),d.ch===DCHAR[1]?'wcześniejsza naprawa':'aktualne',d.type+(d.deg?'\n'+d.deg:'')].concat(hasZ?[[zone(d),d.kier&&d.kier!=='Nie określono'?'kier.: '+d.kier:''].filter(Boolean).join('\n')||'—']:[]).concat([d.desc||'—']))}}]})}
 else secs.push({h:'Uszkodzenia i ślady napraw',b:[{p:S.f.brak_usz?'Nie stwierdzono uszkodzeń ani śladów napraw.':'—'}]});
 if(isOdo()){const ref=S.f.odo_zegar,j=S.f.odo_jedn||'km';
  secs.push({h:'Drogomierz',b:[{kv:[['Przebieg na zegarach',S.f.odo_zegar?fmtKm(S.f.odo_zegar)+' '+j:'—'],['Tester diagnostyczny',v('tester')]]},
   S.odo.length?{tab:{head:['Sterownik / źródło',`Przebieg [${j}]`,'Różnica do zegarów'],w:[2.4,1.4,1.6],rows:S.odo.map(r=>[r.ster||'—',fmtKm(r.km),odoB(r.km,ref)])}}:{p:'Brak odczytów ze sterowników.'},
   {kv:[['Uwagi',v('uwagi_odo')]]}]})}
 const W=S.locked?(S.warn||[]):warnings();
 secs.push({h:'Zakończenie',b:[{kv:[['Praca silnika',v('silnik')],['Wyposażenie niewidoczne na zdjęciach',v('w_inne')],['Uwagi',v('uwagi_konc')],['Zastrzeżenia / oświadczenia stron',v('zastrz')],['Status protokołu',S.locked?'zatwierdzony '+S.locked:'roboczy (niezatwierdzony)'],...((S.hist||[]).length?[['Historia zmian',S.hist.join('\n')]]:[])]}].concat(W.length?[{p:'Uwagi kontrolne: '+W.join(' '),small:1}]:[])});
 /* tabela Info-Ekspert */
 const prev=S.dmg.filter(d=>d.ch===DCHAR[1]),cur=S.dmg.filter(d=>d.ch!==DCHAR[1]),lak=S.f.brak_nex?PAINT.filter(p=>paintCls(S.paint[p])>=3):[];
 const dow=hasDowod()?'ze zdjęcia dowodu':'';const cep=s=>src([s,dow,'z CEP'].filter(Boolean).join(' / '));
 const paintTxt=PAINT.filter(p=>String(S.paint[p]??'').trim()).map(p=>`${p}: ${pvals(S.paint[p]).join(' / ')} µm – ${paintB(S.paint[p]).t}`).join('\n');
 const tires=nx&&!hasTread?src('z raportu NexPTG'):TIRES.map(([p,n])=>`${n}: ${(S.tires[p]||{}).bieznik?S.tires[p].bieznik+' mm':'—'}`).join('\n');
 const korRow=(id,fb,extra)=>{const k=KOR.find(x=>x.id===id),obs=korObs(k),pc=korPct(k),c=(S.kor||{})[id]||{};
  const t=[obs,pc!=null&&obs?'propozycja '+(pc>0?'+':'')+pc+'%':'',c.kom].filter(Boolean).join(' – ');
  const ex=extra?String(extra).replace(/^\n/,''):'';
  return ['K',k.n+' ('+rng(k.r)+')',t?(ex?t+'\n'+ex:t):ex?ex:src(fb)]};
 const ie=[
  ['D','Sygnatura akt',v('sprawa')],['D','Data oględzin',v('data')],
  ['I','Rodzaj, marka, model, wersja',(S.f.marka||S.f.model)?[S.f.marka,S.f.model].filter(Boolean).join(' ')+(S.f.marka===S.f._auto_marka&&!S.f.model?' (marka z VIN; model '+'z CEP / zdjęć)':''):cep('ze zdjęć pojazdu')],
  ['I','Nadwozie, silnik (cm³, kW), paliwo, skrzynia, napęd',S.drp&&(S.drp.poj||S.drp.moc)?[S.drp.poj&&S.drp.poj+' cm³',S.drp.moc&&S.drp.moc+' kW',S.drp.paliwo_txt].filter(Boolean).join(', ')+' (z kodu dowodu); nadwozie, skrzynia, napęd – '+'ze zdjęć / z tabliczki':cep('z tabliczki')],
  ['I','Rok produkcji',S.drp&&S.drp.rok_prod?S.drp.rok_prod+' (z kodu dowodu)'+(S.f.rok_mod?', rok modelowy '+S.f.rok_mod:''):S.f.rok_mod?'rok modelowy '+S.f.rok_mod+(S.f.rok_mod===S.f._auto_rok_mod?' (z VIN)':''):cep('z tabliczki')],
  ['I','Numer rejestracyjny',val('rej',ph('p_dowod')?'ze zdjęcia dowodu':ph('p_tyl')?'ze zdjęcia tablicy':'BRAK')],
  ['I','Nr VIN',val('vin',ph('p_vin')||ph('p_tabliczka')?'ze zdjęcia VIN / tabliczki':'BRAK')],
  ['I','Data pierwszej rejestracji',val('data_1rej',hasDowod()?'ze zdjęcia dowodu':'BRAK')],
  ['I','Rejestracja w Polsce / import z UE',src('z CEP')],
  ['I','Przebieg – wskazanie drogomierza',isOdo()&&S.f.odo_zegar?fmtKm(S.f.odo_zegar)+' '+(S.f.odo_jedn||'km'):src(ph('p_licznik')?'ze zdjęcia licznika':'BRAK')],
  ['I','Kolor i typ lakieru',src('ze zdjęć pojazdu')],
  ['I','Opis powłoki lakierowej',NX&&NX.ext.length?'NexPTG – '+nexSummary(NX):nx?src('z raportu NexPTG'):(paintTxt||src('nie mierzono'))],
  ['W','Wyposażenie',S.f.w_inne?'ze zdjęć wnętrza + '+S.f.w_inne:src('ze zdjęć wnętrza i wyposażenia')],
  korRow('stan','ze zdjęć'),
  korRow('napr','',(prev.length?prev.map(d=>elName(d.el)).join(', '):'brak śladów na schemacie')+(lak.length?'\nPodwyższona powłoka: '+lak.join(', '):NX&&NX.ext.some(e=>NEX.elCls(e,NX)>=3)?'\nNexPTG – powłoka nieoryginalna: '+NX.ext.filter(e=>NEX.elCls(e,NX)>=3).map(e=>e.name).join(', '):NX&&NX.ext.length?'\nNexPTG: powłoka w zakresie oryginalnej na wszystkich zmierzonych elementach':nx?'\n+ odczyt z raportu NexPTG':'')),
  korRow('wlasc',S.f.cep_wlasc?S.f.cep_wlasc+' (z CEP)':'z CEP'),
  korRow('serwis',ph('p_serwis')?'ze zdjęć książki serwisowej':'brak dokumentów na zdjęciach'),korRow('dealer','—'),korRow('ue','z CEP'),
  korRow('eksp','—'),
  korRow('kier','ze zdjęć wnętrza'),korRow('cechy','ze zdjęć VIN / tabliczki'),
  ['K / N','Konieczne naprawy',cur.length?cur.map(d=>`${S.dmg.indexOf(d)+1}. ${elName(d.el)} – ${d.type}${d.deg?' ('+d.deg+')':''}`).join('\n'):'brak'],
  ['O','Ogumienie – bieżnik',tires],['O','Ogumienie – marka, rozmiar, DOT, felgi',TIRES.some(([p])=>TCOPY.some(k=>(S.tires[p]||{})[k]))?TIRES.map(([p,n])=>{const t=S.tires[p]||{};const x=[t.rozmiar,t.rodzaj,t.producent,t.dot?'DOT '+t.dot:'',t.felga].filter(Boolean).join(', ');return x?n+': '+x:''}).filter(Boolean).join('\n'):(S.f.opony_rozmiar||S.f.opony_uwagi)?[S.f.opony_rozmiar,S.f.opony_uwagi].filter(Boolean).join('\n'):src([nx?'z raportu NexPTG':'',ph('p_kola')?'ze zdjęć kół':''].filter(Boolean).join(' / ')||'BRAK')]];
 secs.push({h:'Dane do wyceny w Info-Ekspert',b:[{p:'Kursywą – źródło, z którego dana zostanie pobrana (zdjęcia, dowód, CEP).',small:1},{tab:{head:['Okno','Pole','Wartość / źródło'],w:[.6,2.2,3],rows:ie}}]});
 let n=0;const photos=[];const add=(key,cap)=>(S.ph[key]||[]).forEach(id=>{const p=phData(id);if(p&&p.img)photos.push({...p,id,cap:`Fot. ${++n}. ${cap}`})});
 visSteps().forEach(i=>{itemsOf(STEPS[i]).filter(x=>x.t==='photos'||x.t==='file').forEach(x=>add(x.k,x.l))});
 S.dmg.forEach((d,i)=>add('dmg_'+d.id,`Poz. ${i+1} – ${elName(d.el)}`));
 const skipped=ALLITEMS.filter(x=>(S.skip||{})[x.k]!=null&&!ph(x.k)).map(x=>x.l.replace(/^\d+\.\s*/,'')+(S.skip[x.k]?' ('+S.skip[x.k]+')':''));
 secs.push({h:'Dokumentacja fotograficzna',b:[photos.length?{photos}:{p:'Brak zdjęć.'}].concat(skipped.length?[{p:'Kadry, których nie dało się wykonać: '+skipped.join('; ')+'.',small:1}]:[])});
 const shaRows=photos.filter(x=>(S.sha||{})[x.id]).map(x=>[x.cap.match(/^Fot\. \d+/)[0],S.sha[x.id]]);
 if(shaRows.length)secs.push({h:'Sumy kontrolne zdjęć (SHA-256)',b:[{p:'Suma SHA-256 każdego zdjęcia w postaci zapisanej w protokole. Oryginalny plik danych protokołu z tymi zdjęciami jest przechowywany w biurze; zgodność sum potwierdza, że zdjęcia nie zostały zmienione.',small:1},{tab:{head:['Zdjęcie','SHA-256'],w:[.7,5],rows:shaRows,fs:7}}]});
 const sigs=[{img:S.sig,label:(S.f.wykonal||'')+' – oglądający'}].concat(S.sigs.map(g=>({img:g.refused?'':g.img,refused:g.refused,label:[g.name,g.role].filter(Boolean).join(', ')||'osoba obecna'})));
 return{title:'PROTOKÓŁ OGLĘDZIN POJAZDU',sub:[S.f.rej,S.f.sprawa?sygP()+S.f.sprawa:'',plDate(S.f.data)].filter(Boolean).join(' · '),secs,sigs,gen:nowStr()}}

/* ---------- podgląd HTML ---------- */
function modelHTML(M){const cell=c=>c&&typeof c==='object'?(c.it?`<i style="color:var(--mut)">${esc(c.t).replace(/\n/g,'<br>')}</i>`:badgeHTML(c)):esc(c).replace(/\n/g,'<br>');
 const blk=b=>b.inNex?'':b.kv?`<table class="kv">${b.kv.map(([a,x])=>`<tr><th>${esc(a)}</th><td>${cell(x)}</td></tr>`).join('')}</table>`
  :b.tab?`<div class="tw"><table><tr>${b.tab.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${b.tab.rows.map(r=>`<tr>${r.map(c=>`<td>${cell(c)}</td>`).join('')}</tr>`).join('')}</table></div>`
  :b.nex?`<div class="sils">${nexSide(b.nex,'l')}${nexSide(b.nex,'p')}</div><div class="flex">${nexSVG(b.nex)}<div class="tw"><table><tr><th>Ocena (kolor)</th><th>Zakres</th></tr>${nexLegend(b.nex).map(r=>`<tr><td>${cell(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table></div></div>`:b.img?`<figure style="margin:4px 0 8px"><img src="${b.img.d}" alt="mapa" style="width:100%;max-width:520px;border:1px solid #cfd6de"><figcaption style="font-size:12px;color:var(--mut)">${esc(b.cap)}</figcaption></figure>`:b.p?`<p style="margin:0 0 6px${b.small?';font-size:12px;color:var(--mut)':''}">${esc(b.p)}</p>`:b.photos?`<div class="grid">${b.photos.map(p=>`<figure><img src="${p.d}" alt=""><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`:'';
 return `<div class="rep"><div class="lh"><img src="icons/baner.jpg" alt="${esc(CFG.firm)} – ${esc(CFG.firm2)}"></div><div class="lhc">${esc(CFG.line1)}<br>${esc(CFG.addr)} · ${esc(CFG.contact)}</div>
 <h1>${M.title}</h1><div class="sub">${esc(M.sub)}</div>
 ${M.secs.map((s,i)=>{const bs=s.b;if(bs[0]&&bs[0].car)return `<h4>${i+1}. ${esc(s.h)}</h4><div class="flex">${carSVG()}${blk(bs[1])}</div>${bs.slice(2).map(blk).join('')}`;return `<h4>${i+1}. ${esc(s.h)}</h4>${bs.map(blk).join('')}`}).join('')}
 <div class="sigs">${M.sigs.map(g=>`<div>${g.refused?'<div class="ref">odmowa podpisu</div>':g.img?`<img src="${g.img}" alt="podpis">`:'<div style="height:76px"></div>'}<span>${esc(g.label)}</span></div>`).join('')}</div>
 <div class="foot">Wygenerowano ${M.gen} · POP v${APP_VER}</div></div>`}
function warnings(){const w=[];const vs=visSteps();
 const skip=S.skip||{};const notTaken=vs.flatMap(i=>itemsOf(STEPS[i])).filter(x=>x.t==='photos'&&!x.req&&!x.when&&!ph(x.k)&&skip[x.k]==null&&!['p_silnik','p_wyp','p_serwis','p_dowod'].includes(x.k));
 if(notTaken.length)w.push('Brak zdjęć (nie oznaczono „Nie da się wykonać”): '+notTaken.map(x=>x.l.replace(/^\d+\.\s*/,'')).join(', '));
 if(!S.f.gps)w.push('Brak współrzędnych GPS miejsca oględzin.');
 if(!cepRows().length&&!S.f.cep_wlasc&&!(S.ph.f_cep||[]).length)w.push('Nie wpisano danych z CEP (historia pojazdu) – zostaną uzupełnione w biurze.');
 if(!hasDowod()&&!(S.f.rej&&S.f.vin&&S.f.data_1rej))w.push('Brak danych do CEP (nr rejestracyjny, VIN, data 1. rejestracji) – zostaną uzupełnione w biurze.');
 const kol=['p_kolo_pl','p_kolo_pp','p_kolo_tl','p_kolo_tp','p_kola'];if(!kol.some(ph)&&!kol.some(k=>skip[k]!=null))w.push('Brak zdjęć kół.');
 const kn=KOR.filter(k=>!korObs(k)).map(k=>k.n);if(kn.length)w.push('Korekty nieocenione na miejscu: '+kn.join(', ')+'.');
 return w}
function showReport(){const vs=visSteps();const miss=vs.map(i=>({s:STEPS[i],m:missing(i)})).filter(x=>x.m.length);
 const W=warnings();
 $('#report').innerHTML=`<div class="repbar">${S.locked?'<button type="button" class="btn sec" id="rUnlock">🔓 Odblokuj do poprawy</button>':'<button type="button" class="btn sec" id="rBack">← Wróć do edycji</button><button type="button" class="btn pri" id="rSend" '+(miss.length?'disabled':'')+'>Zatwierdź i wyślij</button>'}${isExpert()||S.locked?'<button type="button" class="btn sec" id="rPdf">Pobierz PDF</button><button type="button" class="btn sec" id="rShare">Udostępnij PDF…</button>':''}</div>
 ${miss.length?`<div class="warnbox"><b>Protokół niekompletny.</b> Brakuje: ${miss.map(x=>esc(x.s.title)+' ('+x.m.map(i=>esc(i.l)).join(', ')+')').join('; ')}</div>`:''}
 ${!S.locked&&W.length?`<div class="warnbox" style="background:#fff6d6;border-color:#e8c65a;color:#5b4300"><b>Sprawdź przed zatwierdzeniem:</b><ul style="margin:6px 0 0 18px;padding:0">${W.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>Możesz zatwierdzić mimo to – uwagi trafią do protokołu.</div>`:''}
 ${S.locked?`<div class="okbox">Protokół zatwierdzony ${esc(S.locked)} – edycja zablokowana. Pliki są w kolejce wysyłki.</div>`:S.done?`<div class="okbox">Ten protokół był już zatwierdzony ${esc(S.done)} i został odblokowany do poprawy. Ponowne zatwierdzenie wyśle nową wersję.</div>`:''}
 ${modelHTML(buildModel())}`;
 $('#main').style.display='none';$('#nav').style.display='none';$('#report').style.display='block';window.scrollTo(0,0)}
function hideReport(){$('#report').style.display='none';$('#main').style.display='';$('#nav').style.display='';render()}

/* ---------- PDF (pdfmake) ---------- */
const COL={ok:'#1f9d55',warn:'#cf8500',bad:'#d64545',na:'#c3cad3',n0:'#c3cad3',n1:'#e9df28',n2:'#55d37a',n3:'#deb50a',n4:'#ec4a08',n5:'#af0025'},DARKB=new Set(['n1','n2','n3']),NAVY='#111111',YEL='#ffed00';
let BANNER=null;
async function loadBanner(){try{const r=await fetch('icons/baner.jpg');if(!r.ok)return;const d=await readDataURL(await r.blob());BANNER={d,w:1600,h:178}}catch(e){}}
const gridL={hLineColor:()=>'#cfd6de',vLineColor:()=>'#cfd6de',hLineWidth:()=>.6,vLineWidth:()=>.6,paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>3,paddingBottom:()=>3};
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};
async function buildPDF(M){if(!window.pdfMake)throw new Error('Brak biblioteki PDF');
 const car=M.secs.some(s=>s.b[0]&&s.b[0].car)?await carPNG():null;
 const nexB=M.secs.flatMap(s=>s.b).find(b=>b.nex);const nexP=nexB?await svgPNG(nexSVG(nexB.nex,400),400,828):null;if(nexB&&window.SYL&&SYL.ready)await SYL.ready;const sideP=async s=>{const v=nexSide(nexB.nex,s,{w:800,bg:1}),m=v.match(/height="(\d+)"/);return svgPNG(v,800,m?+m[1]:308)};const nexL=nexB?await sideP('l'):null,nexR=nexB?await sideP('p'):null;
 const cell=c=>c&&typeof c==='object'?(c.it?{text:c.t,italics:true,color:'#647181'}:{text:c.t,color:DARKB.has(c.b)?'#111':'#fff',fillColor:COL[c.b],bold:true,fontSize:8,alignment:'center'}):{text:String(c??'')};
 const ww=w=>{const s=w.reduce((a,b)=>a+b,0);return w.map(x=>(x/s*100).toFixed(2)+'%')};
 const blk=b=>b.kv?{table:{widths:['36%','*'],body:b.kv.map(([a,x])=>[{text:a,bold:true,fillColor:'#f0f3f6'},cell(x)])},layout:gridL,margin:[0,0,0,6]}
  :b.tab?{table:{headerRows:1,widths:ww(b.tab.w),body:[b.tab.head.map(h=>({text:h,bold:true,fillColor:'#f0f3f6'}))].concat(b.tab.rows.map(r=>r.map(cell)))},layout:gridL,margin:[0,0,0,6],fontSize:b.tab.fs}
  :b.p?{text:b.p,margin:[0,0,0,6],fontSize:b.small?8:undefined,color:b.small?'#647181':undefined}
  :b.img?{stack:[{image:b.img.d,width:300},{text:b.cap,fontSize:8,color:'#647181',margin:[0,2,0,6]}],unbreakable:true}
  :b.nex?{text:''}:b.photos?{table:{widths:['50%','50%'],dontBreakRows:true,body:chunk(b.photos,2).map(r=>[0,1].map(i=>r[i]?{stack:[{image:r[i].d,fit:[248,186],alignment:'center'},{text:r[i].cap,fontSize:8,color:'#647181',margin:[0,2,0,8]}]}:{text:''}))},layout:'noBorders'}:{text:''};
 const content=[{text:M.title,fontSize:17,bold:true,alignment:'center',margin:[0,0,0,2]},{text:M.sub,alignment:'center',color:'#647181',margin:[0,0,0,10]}];
 M.secs.forEach((s,i)=>{content.push({table:{widths:['*'],body:[[{text:`${i+1}. ${s.h}`,color:YEL,bold:true,fillColor:NAVY}]]},layout:{hLineWidth:()=>0,vLineWidth:()=>0,paddingLeft:()=>6,paddingTop:()=>3,paddingBottom:()=>3},margin:[0,10,0,6],headlineLevel:1});
  const ni=s.b.findIndex(b=>b.nex);if(ni>=0&&nexP&&s.b[ni+1]&&s.b[ni+1].tab){s.b.slice(0,ni).forEach(b=>content.push(blk(b)));if(nexL&&nexR)content.push({columns:[{image:nexL.d,width:252},{image:nexR.d,width:252}],columnGap:11,margin:[0,4,0,6],unbreakable:true});content.push({columns:[{image:nexP.d,width:90},{width:'*',stack:[blk(s.b[ni+1])]}],columnGap:14,margin:[0,2,0,6],unbreakable:true});s.b.slice(ni+2).forEach(b=>content.push(blk(b)))}
  else if(s.b[0]&&s.b[0].car&&car){content.push({columns:[{image:car.d,width:110},{width:'*',stack:[blk(s.b[1])]}],columnGap:12});s.b.slice(2).forEach(b=>content.push(blk(b)))}
  else s.b.forEach(b=>{if(!b.car)content.push(blk(b))})});
 content.push({columns:M.sigs.map(g=>({width:'*',stack:[g.refused?{text:'odmowa podpisu',italics:true,color:COL.bad,alignment:'center',margin:[0,22,0,22]}:g.img?{image:g.img,fit:[160,60],alignment:'center'}:{text:' ',margin:[0,0,0,60]},{canvas:[{type:'line',x1:10,y1:2,x2:150,y2:2,lineWidth:.6,lineColor:'#777'}],alignment:'center'},{text:g.label,fontSize:8,color:'#647181',alignment:'center'}]})),columnGap:10,margin:[0,24,0,0],unbreakable:true});
 const dd={pageSize:'A4',pageMargins:[40,BANNER?104:72,40,46],defaultStyle:{fontSize:9.5,lineHeight:1.15},
  info:{title:'Protokół oględzin '+(S.f.rej||''),author:CFG.firm+' '+CFG.firm2},
  version:'1.7ext3',ownerPassword:[...crypto.getRandomValues(new Uint8Array(24))].map(x=>x.toString(36)).join(''),
  permissions:{printing:'highResolution',modifying:false,copying:true,annotating:false,fillingForms:false,contentAccessibility:true,documentAssembly:false},
  pageBreakBefore:(node,next)=>node.headlineLevel===1&&next.length===0,
  header:(cp)=>BANNER?({margin:[40,18,40,0],stack:[{image:BANNER.d,width:515}].concat(cp===1?[{stack:[CFG.line1,[CFG.addr,CFG.contact].join(' · ')].map(t=>({text:t,fontSize:7.5,color:'#3c4450',alignment:'right',lineHeight:1.05})),margin:[0,-19.5,6,0]}]:[])}):({margin:[40,22,40,0],stack:[{columns:[{width:'*',stack:[{text:CFG.firm,bold:true,color:NAVY,fontSize:12},{text:CFG.firm2,fontSize:8,color:'#647181'}]},{width:'auto',stack:[CFG.line1,CFG.addr,CFG.contact].map(t=>({text:t,fontSize:7.5,color:'#647181',alignment:'right'}))}]},{canvas:[{type:'line',x1:0,y1:5,x2:515,y2:5,lineWidth:1.5,lineColor:NAVY}]}]}),
  footer:(cp,pc)=>({margin:[40,12,40,0],columns:[{text:'Protokół oględzin'+(S.f.sprawa?' · '+sygP()+S.f.sprawa:'')+(S.f.rej?' · '+S.f.rej:''),fontSize:7.5,color:'#647181'},{text:`Strona ${cp} z ${pc}`,fontSize:7.5,color:'#647181',alignment:'right'}]}),
  content};
 return new Promise((res,rej)=>{try{pdfMake.createPdf(dd).getBlob(b=>res(b))}catch(e){rej(e)}})}

/* ---------- Word (docx) ---------- */
const b64=d=>{const s=atob(d.split(',')[1]);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
async function buildDOCX(M){if(!window.docx)throw new Error('Brak biblioteki Word');
 const D=window.docx,{Document,Packer,Paragraph,TextRun,Table,TableRow,TableCell,WidthType,ImageRun,AlignmentType,ShadingType,BorderStyle,Header,Footer,PageNumber}=D;
 const FONT='Arial',SZ=19;
 const run=(t,o={})=>String(t??'').split('\n').map((x,i)=>new TextRun({text:x,break:i?1:0,font:FONT,size:o.size||SZ,bold:o.bold,color:o.color,italics:o.italics}));
 const para=(t,o={})=>new Paragraph({children:run(t,o),alignment:o.align,spacing:{after:o.after??0,before:o.before??0}});
 const bord={style:BorderStyle.SINGLE,size:4,color:'CFD6DE'},borders={top:bord,bottom:bord,left:bord,right:bord,insideHorizontal:bord,insideVertical:bord};
 const nob={style:BorderStyle.NONE,size:0,color:'FFFFFF'},noBorders={top:nob,bottom:nob,left:nob,right:nob,insideHorizontal:nob,insideVertical:nob};
 const mar={top:50,bottom:50,left:90,right:90};
 const tcell=(c,o={})=>{const obj=c&&typeof c==='object',badge=obj&&!c.it;return new TableCell({children:[para(obj?c.t:c,{bold:o.bold||badge,italics:obj&&c.it,color:badge?'FFFFFF':obj&&c.it?'647181':undefined,size:badge?16:SZ,align:badge?AlignmentType.CENTER:undefined})],shading:badge?{type:ShadingType.CLEAR,fill:COL[c.b].slice(1),color:'auto'}:o.fill?{type:ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,width:o.w?{size:o.w,type:WidthType.PERCENTAGE}:undefined,margins:mar})};
 const pct=w=>{const s=w.reduce((a,b)=>a+b,0);return w.map(x=>Math.round(x/s*100))};
 const img=(p,w,type='jpg')=>{const h=Math.round(w*p.h/p.w);return new ImageRun({type,data:b64(p.d),transformation:{width:w,height:h}})};
 const blk=b=>{if(b.kv)return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders,rows:b.kv.map(([a,x])=>new TableRow({children:[tcell(a,{bold:true,fill:'F0F3F6',w:36}),tcell(x,{w:64})]}))}),para('',{after:80})];
  if(b.tab){const w=pct(b.tab.w);return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders,rows:[new TableRow({tableHeader:true,children:b.tab.head.map((h,i)=>tcell(h,{bold:true,fill:'F0F3F6',w:w[i]}))})].concat(b.tab.rows.map(r=>new TableRow({cantSplit:true,children:r.map((c,i)=>tcell(c,{w:w[i]}))})))}),para('',{after:80})]}
  if(b.p)return[para(b.p,{after:80,size:b.small?16:SZ,color:b.small?'647181':undefined})];
  if(b.photos){const rows=chunk(b.photos,2).map(r=>new TableRow({cantSplit:true,children:[0,1].map(i=>new TableCell({width:{size:50,type:WidthType.PERCENTAGE},margins:{top:60,bottom:60,left:60,right:60},children:r[i]?[new Paragraph({alignment:AlignmentType.CENTER,children:[img(r[i],r[i].w>=r[i].h?300:Math.max(60,Math.round(225*r[i].w/r[i].h)))]}),para(r[i].cap,{size:15,color:'647181',after:60})]:[para('')]}))}));
   return[new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noBorders,rows})]}
  return[]};
 const car=M.secs.some(s=>s.b[0]&&s.b[0].car)?await carPNG():null;
 const children=[para(M.title,{bold:true,size:30,align:AlignmentType.CENTER}),para(M.sub,{color:'647181',align:AlignmentType.CENTER,after:200})];
 M.secs.forEach((s,i)=>{children.push(new Paragraph({keepNext:true,spacing:{before:240,after:100},shading:{type:ShadingType.CLEAR,fill:'111111',color:'auto'},children:run(` ${i+1}. ${s.h}`,{bold:true,color:'FFED00',size:21})}));
  s.b.forEach(b=>{if(b.car){if(car)children.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{after:100},children:[new ImageRun({type:'png',data:b64(car.d),transformation:{width:150,height:310}})]}))}else children.push(...blk(b))})});
 const sigRow=new TableRow({cantSplit:true,children:M.sigs.map(g=>new TableCell({width:{size:Math.round(100/M.sigs.length),type:WidthType.PERCENTAGE},margins:mar,children:[
  g.refused?para('odmowa podpisu',{italics:true,color:'D64545',align:AlignmentType.CENTER,before:300,after:300}):g.img?new Paragraph({alignment:AlignmentType.CENTER,children:[new ImageRun({type:'png',data:b64(g.img),transformation:{width:180,height:68}})]}):para(' ',{after:900}),
  new Paragraph({alignment:AlignmentType.CENTER,border:{top:{style:BorderStyle.SINGLE,size:4,color:'777777',space:2}},children:run(g.label,{size:15,color:'647181'})})]}))});
 children.push(para('',{after:300}),new Table({width:{size:100,type:WidthType.PERCENTAGE},borders:noBorders,rows:[sigRow]}));
 const header=new Header({children:[BANNER?new Paragraph({children:[new ImageRun({type:'jpg',data:b64(BANNER.d),transformation:{width:660,height:Math.round(660*BANNER.h/BANNER.w)}})]}):new Paragraph({children:[...run(CFG.firm,{bold:true,color:'111111',size:24}),...run('  '+CFG.firm2,{size:16,color:'647181'})]}),
  new Paragraph({alignment:AlignmentType.RIGHT,spacing:{after:120},children:run([CFG.line1,CFG.addr,CFG.contact].join(' · '),{size:14,color:'647181'})})]});
 const footer=new Footer({children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({font:FONT,size:14,color:'647181',children:['Protokół oględzin'+(S.f.sprawa?' · '+sygP()+S.f.sprawa:'')+' · strona ',PageNumber.CURRENT,' z ',PageNumber.TOTAL_PAGES]})]})]});
 const doc=new Document({creator:CFG.firm,title:'Protokół oględzin '+(S.f.rej||''),styles:{default:{document:{run:{font:FONT,size:SZ}}}},
  sections:[{properties:{page:{margin:{top:1300,bottom:1000,left:1000,right:1000,header:500,footer:400}}},headers:{default:header},footers:{default:footer},children}]});
 return Packer.toBlob(doc)}

/* ---------- pliki, nazwy, katalog ---------- */
const safe=s=>String(s||'').trim().replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,'_').replace(/^\.+/,'').slice(0,80);
const baseName=()=>['Protokol_ogledzin',safe(S.f.sprawa),safe(S.f.rej),S.f.data||today()].filter(Boolean).join('_');
function folderPath(){const d=S.f.data||today();const m={rok:d.slice(0,4),miesiac:d.slice(5,7),data:d,sygnatura:safe(S.f.sprawa)||'bez_sygnatury',rej:safe(S.f.rej)||'bez_rej',vin:safe(S.f.vin)};
 return (CFG.folder||'{sygnatura}_{rej}').replace(/\{(\w+)\}/g,(_,k)=>m[k]??'').split('/').map(safe).filter(Boolean).join('/')}
function exportBlob(){const ids=new Set(Object.values(S.ph).flat()),photos={};ids.forEach(i=>{if(DB.mem[i])photos[i]=DB.mem[i]});
 return new Blob([JSON.stringify({format:'POP',wersja:APP_VER,utworzono:new Date().toISOString(),stan:S,zdjecia:photos})],{type:'application/json'})}
async function ensureSha(){if(!(window.crypto&&crypto.subtle))return 0;S.sha=S.sha||{};let n=0;
 for(const id of Object.values(S.ph).flat()){if(S.sha[id])continue;const p=phData(id);if(!p||!p.img)continue;const bl=dataBlob(p.d);if(!bl)continue;
  const h=await crypto.subtle.digest('SHA-256',await bl.arrayBuffer());S.sha[id]=[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');n++}
 if(n)save();return n}
const dataBlob=d=>{const m=String(d).match(/^data:([^;]+);base64,(.*)$/);if(!m)return null;return new Blob([b64(d)],{type:m[1]})};
function attachments(){return (S.ph.f_nexptg||[]).map((id,i)=>{const p=phData(id);if(!p||p.img)return null;const bl=dataBlob(p.d);if(!bl)return null;return{name:'NexPTG_'+safe(S.f.rej||'pojazd')+'_'+(i+1)+'_'+safe(S.fn[id]||'raport.pdf').replace(/\.pdf$/i,'')+'.pdf',blob:bl}}).filter(Boolean)}
async function makeFiles(which){busy(true,'Liczę sumy kontrolne zdjęć…');await ensureSha();const M=buildModel(),out=[],bn=baseName();
 if(which.pdf){busy(true,'Tworzę PDF…');out.push({name:bn+'.pdf',blob:await buildPDF(M)})}
 if(which.docx){busy(true,'Tworzę plik Word…');out.push({name:bn+'.docx',blob:await buildDOCX(M)})}
 if(which.json)out.push({name:bn+'.json',blob:exportBlob()});
 if(which.att)out.push(...attachments());
 return out}
function dl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000)}
async function download(which){try{const fs=await makeFiles(which);fs.forEach(f=>dl(f.blob,f.name));toast('Pobrano: '+fs.map(f=>f.name).join(', '),3600)}catch(e){toast('Błąd: '+e.message,4000)}finally{busy(false)}}
async function shareFiles(){try{const fs=await makeFiles({pdf:true,docx:false,att:isExpert()});busy(false);
 const files=fs.map(f=>new File([f.blob],f.name,{type:f.blob.type||'application/octet-stream'}));
 if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files,title:'Protokół oględzin '+(S.f.rej||'')})}else{fs.forEach(f=>dl(f.blob,f.name));toast('Udostępnianie niedostępne – pliki pobrano')}}
 catch(e){if(e.name!=='AbortError')toast('Błąd: '+e.message,4000)}finally{busy(false)}}
async function finishAndSend(){const vs=visSteps();if(vs.some(i=>missing(i).length)){toast('Protokół niekompletny');return}
 S.warn=warnings();const sp=photoSpan();if(!S.f.godz_konca){S.f.godz_konca=hm(Date.now());S.f._auto_godz_konca=S.f.godz_konca}
 if(S.f.gps&&(!S.f._map||S.f._map_ll!==(gpsLL()||[]).join(',')))await gpsMap();
 const wasLocked=S.locked;S.locked=nowStr();
 try{const fs=await makeFiles({...CFG.formats,json:CFG.formats.json||!isExpert(),att:true});
  const it={id:uid(),created:Date.now(),label:[S.f.sprawa,S.f.rej,plDate(S.f.data)].filter(Boolean).join(' · '),folder:folderPath(),files:fs.map(f=>({name:f.name,blob:f.blob,size:f.blob.size,sent:false})),status:'pending',err:''};
  await OB.put(it);S.done=S.locked;S.warn=warnings();save();busy(false);updateObBadge();
  if(!CFG.url){toast('Dodano do kolejki. Ustaw adres serwera w Ustawieniach, aby wysłać.',4500);showReport();return}
  toast('Dodano do kolejki – wysyłam…');showReport();processOutbox(true)}
 catch(e){S.locked=wasLocked;busy(false);toast('Błąd tworzenia plików: '+e.message,5000)}}

/* ---------- kolejka wysyłki ---------- */
const blobB64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
async function uploadFile(folder,f){
 if(CFG.mode==='gas'){const body=JSON.stringify({action:'upload',token:CFG.token,folder,name:f.name,mime:f.blob.type||'application/octet-stream',data:await blobB64(f.blob)});
  const r=await fetch(CFG.url,{method:'POST',body,headers:{'Content-Type':'text/plain;charset=utf-8'},redirect:'follow'});
  const j=await r.json().catch(()=>({ok:false,error:'Nieczytelna odpowiedź serwera (HTTP '+r.status+')'}));if(!j.ok)throw new Error(j.error||'Błąd serwera');return j}
 const fd=new FormData();fd.append('token',CFG.token);fd.append('folder',folder);fd.append('file',f.blob,f.name);
 const r=await fetch(CFG.url,{method:'POST',body:fd});const j=await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}));if(!r.ok||!j.ok)throw new Error(j.error||('HTTP '+r.status));return j}
async function queuePhotos(imgs){const it={id:uid(),kind:'photo',created:Date.now(),label:'Zdjęcia z aparatu · '+([S.f.sprawa,S.f.rej].filter(Boolean).join(' · ')||'bez sygnatury'),folder:(folderPath()+'/zdjecia_tel/'+today()).split('/').filter(Boolean).join('/'),files:imgs.map(x=>({name:x.name,blob:x.blob,size:x.blob.size,sent:false})),status:'pending',err:''};
 await OB.put(it);updateObBadge();processOutbox()}
let sending=false;
async function processOutbox(manual){if(sending||!CFG.url)return;if(!navigator.onLine){if(manual)toast('Brak internetu – wyślę, gdy wróci połączenie');return}
 sending=true;let okN=0,errN=0,phN=0;
 try{for(const it of OB.mem.filter(x=>x.status!=='sent')){try{for(const f of it.files){if(f.sent)continue;const j=await uploadFile(it.folder,f);f.sent=true;f.path=j.path||'';await OB.put(it)}
    it.status='sent';it.sentAt=Date.now();it.err='';it.files.forEach(f=>delete f.blob);if(it.kind==='photo'){await OB.del(it.id);phN+=it.files.length}else{await OB.put(it);okN++}}
   catch(e){it.status='error';it.err=e.message||String(e);it.tries=(it.tries||0)+1;await OB.put(it);errN++}}}
 finally{sending=false;updateObBadge();if(sheetMode==='outbox')openOutbox()}
 if(okN)toast(`Wysłano ${okN} protokół(y) na serwer`);else if(phN&&manual)toast(`Wysłano zdjęcia na serwer (${phN})`);else if(errN&&manual)toast('Nie udało się wysłać – szczegóły w kolejce',4000)}
/* ---------- ZIP (bez kompresji) – pobranie całej kolejki jednym plikiem ---------- */
const CRCT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u,c=0xFFFFFFFF){for(let i=0;i<u.length;i++)c=CRCT[(c^u[i])&255]^(c>>>8);return c}
async function makeZip(entries){const parts=[],cen=[];let off=0;const te=new TextEncoder(),d=new Date(),
 dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1)),dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate());
 for(const e of entries){const nm=te.encode(e.name),buf=new Uint8Array(await e.blob.arrayBuffer()),crc=(crc32(buf)^0xFFFFFFFF)>>>0,sz=buf.length;
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,dt,true);h.setUint16(12,dd,true);h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);h.setUint16(26,nm.length,true);h.setUint16(28,0,true);
  parts.push(h.buffer,nm,e.blob);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint16(12,dt,true);c.setUint16(14,dd,true);c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
  cen.push(c.buffer,nm);off+=30+nm.length+sz}
 let cl=0;cen.forEach(x=>cl+=x.byteLength);const E=new DataView(new ArrayBuffer(22));E.setUint32(0,0x06054b50,true);E.setUint16(8,entries.length,true);E.setUint16(10,entries.length,true);E.setUint32(12,cl,true);E.setUint32(16,off,true);
 return new Blob([...parts,...cen,E.buffer],{type:'application/zip'})}
async function downloadAllOB(){const L=OB.mem.filter(it=>it.status!=='sent'),seen=new Set(),E=[];
 L.forEach(it=>it.files.forEach(f=>{if(!f.blob)return;let n=(it.folder?it.folder.replace(/^\/+|\/+$/g,'')+'/':'')+f.name;while(seen.has(n))n=n.replace(/(\.[^.]*)?$/,'_1$1');seen.add(n);E.push({name:n,blob:f.blob})}));
 if(!E.length){toast('Brak plików do pobrania');return}
 busy(true,'Przygotowuję ZIP ('+E.length+' plików)…');try{const z=await makeZip(E);dl(z,'POP_kolejka_'+new Date().toISOString().slice(0,16).replace(/[-:T]/g,'')+'.zip');toast('Pobrano ZIP: '+E.length+' plików ('+kb(z.size)+')',4000)}catch(e){toast('Błąd ZIP: '+e.message,5000)}finally{busy(false)}}
function updateObBadge(){const p=OB.mem.filter(x=>x.status!=='sent'),c=$('#obCnt');c.hidden=!p.length;c.textContent=p.length;c.classList.toggle('err',p.some(x=>x.status==='error'))}
const kb=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.round(n/1024)+' kB';
function openOutbox(){sheetMode='outbox';const L=OB.mem;
 sheet.innerHTML=`<h3>Kolejka wysyłki</h3><p class="hint" style="margin:-6px 0 12px"><span class="netdot ${navigator.onLine?'':'off'}"></span>${navigator.onLine?'Online':'Offline'} · ${CFG.url?(CFG.mode==='gas'?'chmura pośrednia (Google Drive)':'bezpośrednio na Synology'):'<b style="color:var(--bad)">serwer nie ustawiony</b>'}</p>
 ${L.length?L.map(it=>`<div class="ob"><div><span class="st ${it.status}">${it.status==='sent'?'✓ Wysłano':it.status==='error'?'✕ Błąd':'⏳ Czeka'}</span> · ${esc(it.label||'protokół')}</div>
  <small>${new Date(it.created).toLocaleString('pl-PL')} · katalog: ${esc(it.folder)}</small>
  <small>${it.files.map(f=>`${f.sent?'✓':'•'} ${esc(f.name)}${f.size?' ('+kb(f.size)+')':''}`).join('<br>')}</small>
  ${it.err?`<small style="color:var(--bad)">${esc(it.err)}</small>`:''}
  <div class="sbtns" style="margin-top:8px">${it.status!=='sent'?`<button type="button" class="btn sec sm" data-obdl="${it.id}">Pobierz pliki</button>`:''}<button type="button" class="btn dan sm" data-obdel="${it.id}">Usuń z listy</button></div></div>`).join(''):'<p class="hint">Kolejka jest pusta.</p>'}
 ${L.some(x=>x.status!=='sent')?`<div class="sbtns"><button type="button" class="btn sec" id="obZip">Pobierz wszystko (ZIP)</button></div>`:''}<div class="sbtns"><button type="button" class="btn pri" id="obSend" ${CFG.url?'':'disabled'}>Wyślij teraz</button><button type="button" class="btn sec" id="obClose">Zamknij</button></div>`;
 ov.classList.add('show')}

/* ---------- ustawienia ---------- */
function openSettings(){sheetMode='settings';const c=CFG;
 sheet.innerHTML=`<h3>Ustawienia</h3>
 <h4>Wysyłka plików</h4>
 <div class="f"><label class="l">Tryb</label><select id="s_mode"><option value="gas" ${c.mode==='gas'?'selected':''}>Chmura pośrednia (Google Drive → Synology)</option><option value="nas" ${c.mode==='nas'?'selected':''}>Bezpośrednio na Synology (upload.php)</option></select></div>
 <div class="f"><label class="l">Adres serwera</label><input type="url" id="s_url" value="${esc(c.url)}" placeholder="https://script.google.com/macros/s/…/exec"><div class="hint">Adres otrzymasz od biura.</div></div>
 <div class="f"><label class="l">Kod dostępu (osobisty)</label><input type="password" id="s_token" value="${esc(c.token)}" autocomplete="off"></div>
 <div class="f"><label class="l">Wzór katalogu</label><input type="text" id="s_folder" value="${esc(c.folder)}"><div class="hint">Dostępne: {rok} {miesiac} {data} {sygnatura} {rej} {vin}</div></div>
 <div class="f"><label class="l">Pliki do wysłania</label><div class="checks">${[['pdf','PDF'],['json','Dane (.json)']].map(([k,n])=>`<label class="${c.formats[k]?'on':''}"><input type="checkbox" id="s_f_${k}" ${c.formats[k]?'checked':''}> ${n}</label>`).join('')}</div><div class="hint">Raport NexPTG wysyła się zawsze, jeśli został dołączony.</div></div>
 <div class="f"><div class="checks"><label class="${c.sendPhotos?'on':''}"><input type="checkbox" id="s_sendPhotos" ${c.sendPhotos?'checked':''}> Wysyłaj od razu każde zdjęcie z aparatu na serwer (katalog protokołu / zdjecia_tel / data)</label><label class="${c.savePhotos?'on':''}"><input type="checkbox" id="s_savePhotos" ${c.savePhotos?'checked':''}> Zapisuj też kopię zdjęć w telefonie (folder Pobrane / Download)</label></div></div>
 <div class="sbtns" style="margin-top:0"><button type="button" class="btn sec sm" id="s_test">Sprawdź połączenie</button><span class="hint" id="s_testres"></span></div>
 <h4>Oglądający i nagłówek raportu</h4>
 <div class="f"><label class="l">Domyślnie „Oględziny wykonał”</label><input type="text" id="s_expert" value="${esc(c.expert)}"></div>
 <div class="row2"><div class="f"><label class="l">Firma</label><input type="text" id="s_firm" value="${esc(c.firm)}"></div><div class="f"><label class="l">Podtytuł</label><input type="text" id="s_firm2" value="${esc(c.firm2)}"></div></div>
 <div class="f"><label class="l">Wiersz 1</label><input type="text" id="s_line1" value="${esc(c.line1)}"></div>
 <div class="f"><label class="l">Adres</label><input type="text" id="s_addr" value="${esc(c.addr)}"></div>
 <div class="f"><label class="l">Kontakt</label><input type="text" id="s_contact" value="${esc(c.contact)}"></div>
 <div class="sbtns"><button type="button" class="btn pri" id="s_save">Zapisz</button><button type="button" class="btn sec" id="s_close">Anuluj</button></div>
 <p class="hint">POP · wersja ${APP_VER}</p>`;
 sheet.querySelectorAll('.checks input').forEach(i=>i.addEventListener('change',()=>i.closest('label').classList.toggle('on',i.checked)));
 ov.classList.add('show')}
function readSettings(){const g=id=>$('#'+id).value.trim();CFG.mode=g('s_mode');CFG.url=g('s_url');CFG.token=$('#s_token').value.trim();CFG.folder=g('s_folder')||DEF_CFG.folder;
 ['expert','firm','firm2','line1','addr','contact'].forEach(k=>CFG[k]=g('s_'+k));CFG.formats={pdf:$('#s_f_pdf').checked,docx:false,json:$('#s_f_json').checked};CFG.savePhotos=$('#s_savePhotos').checked;CFG.sendPhotos=$('#s_sendPhotos').checked;saveCfg()}
async function testConn(){readSettings();const r=$('#s_testres');if(!CFG.url){r.textContent='Podaj adres serwera';return}r.textContent='Sprawdzam…';
 try{let j;if(CFG.mode==='gas'){const res=await fetch(CFG.url,{method:'POST',body:JSON.stringify({action:'ping',token:CFG.token}),headers:{'Content-Type':'text/plain;charset=utf-8'}});j=await res.json()}
  else{const fd=new FormData();fd.append('token',CFG.token);fd.append('action','ping');const res=await fetch(CFG.url,{method:'POST',body:fd});j=await res.json()}
  r.className='hint '+(j.ok?'ok':'bad');r.textContent=j.ok?`✓ Połączono${j.user?' jako: '+j.user:''}`:('✕ '+(j.error||'odmowa'))}
 catch(e){r.className='hint bad';r.textContent='✕ Brak połączenia ('+e.message+')'}}

/* ---------- dane przykładowe ---------- */
function demoPhoto(label,hue){const c=document.createElement('canvas');c.width=800;c.height=600;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,800,600);g.addColorStop(0,`hsl(${hue},30%,58%)`);g.addColorStop(1,`hsl(${hue+25},35%,28%)`);x.fillStyle=g;x.fillRect(0,0,800,600);
 x.fillStyle='rgba(255,255,255,.9)';x.textAlign='center';x.font='bold 38px Arial';x.fillText('ZDJĘCIE PRZYKŁADOWE',400,280);x.font='30px Arial';x.fillText(label,400,328);x.textAlign='left';stamp(x,800,600);return{d:c.toDataURL('image/jpeg',.8),w:800,h:600}}
function demo(){DB.clear();S=blank();
 S.f={...S.f,sprawa:'I C 1234/26',rodzaj:'Wycena wartości pojazdu',organ:'Sąd Rejonowy dla Krakowa-Śródmieścia w Krakowie, I Wydział Cywilny',godz:'10:00',godz_konca:'11:05',miejsce:'Kraków, parking przy ul. Przykładowej 1',wykonal:S.f.wykonal||'Jan Kowalski',obecni:'Właściciel pojazdu',
  rej:'KR 12345',vin:'WVWZZZAUZFW123456',data_1rej:'2015-04-20',stan:'Dobry',eksploatacja:'Brak / nie wiadomo',silnik:'Pracuje równo',uwagi_konc:'Właściciel: pojazd sprowadzony z Niemiec w 2019 r.',brak_nex:true,miernik:'Elcometer 456',opony_uwagi:'Felgi aluminiowe bez uszkodzeń'};
 let h=190;ALLITEMS.filter(i=>i.t==='photos'&&!['p_wyp','p_serwis','p_odo_tester'].includes(i.k)).forEach(i=>{const id=uid();DB.put(id,demoPhoto(i.l,h));h=(h+23)%360;S.ph[i.k]=[id]});
 PAINT.forEach((p,i)=>S.paint[p]=[118,124,345,121,119,131,127,236,129,122,120,112,121,126,119][i]);
 {const w={rozmiar:'205/55 R16 91V',rodzaj:'Letnia',producent:'Michelin Primacy 4',dot:'2321',felga:'Aluminiowa'};S.tires={PL:{...w,bieznik:'5.2'},PP:{...w,bieznik:'5.0'},TP:{...w,bieznik:'1.4',uwagi:'zużycie na zewnętrznej krawędzi'},TL:{...w,bieznik:'2.4'},ZA:{rozmiar:'T125/70 R17',rodzaj:'Letnia',felga:'Dojazdowe (wąskie)',bieznik:'7.5'}}}
 [['bpp',DCHAR[1],'Inne','','Ślady szpachli i ponownego lakierowania.'],['zp',DCHAR[0],'Pęknięcie / rozdarcie','Poważne (wymiana)','Rozdarcie w prawym narożniku.'],['dpp',DCHAR[0],'Zarysowanie','Lekkie (naprawa)','Rysa ok. 40 cm.']].forEach(([el,ch,type,deg,desc])=>{const d={id:uid(),el,ch,type,deg,desc,h_od:'',h_do:'',szer:'',gleb:'',kier:''};const id=uid();DB.put(id,demoPhoto(elName(el),10));S.ph['dmg_'+d.id]=[id];S.dmg.push(d)});
 S.sigs=[{id:uid(),name:'Jan Nowak',role:'właściciel pojazdu',img:''}];
 S.vis=STEPS.map((_,i)=>i);S.step=0;render();window.scrollTo(0,0);toast('Wczytano dane przykładowe (bez podpisu oglądającego)')}

/* ---------- zdarzenia ---------- */
document.addEventListener('input',e=>{const t=e.target;if(t.closest('#sheet')&&sheetMode!=='dmg')return;
 if(t.dataset.k){let v=t.value;if(t.dataset.vin){v=v.toUpperCase().replace(/[^A-Z0-9]/g,'');t.value=v;vinHint(v)}S.f[t.dataset.k]=v;clearErr(t.dataset.k);
  if(t.dataset.k==='wykonal'){CFG.expert=v;saveCfg()}
  if(t.dataset.k==='odo_zegar')S.odo.forEach(r=>{const c=document.querySelector(`[data-ob="${r.id}"]`);if(c)c.innerHTML=badgeHTML(odoB(r.km,v))});save();updateChips()}
 else if(t.dataset.paint){S.paint[t.dataset.paint]=t.value;t.closest('tr').lastElementChild.innerHTML=badgeHTML(paintB(t.value));save()}
 else if(t.dataset.tire){const[p,fl]=t.dataset.tire.split('.');(S.tires[p]=S.tires[p]||{})[fl]=fl==='rozmiar'?t.value.toUpperCase():t.value;if(fl==='bieznik'){const b=document.querySelector(`[data-tb="${p}"]`);if(b)b.innerHTML=badgeHTML(treadB(t.value));clearErr('tire_'+p)}save();updateChips()}
 else if(t.dataset.cep){const[id,fl]=t.dataset.cep.split('.');const r=(S.cep||[]).find(x=>x.id===id);if(r){r[fl]=t.value;save()}}
 else if(t.dataset.odo){const[id,fl]=t.dataset.odo.split('.');const r=S.odo.find(x=>x.id===id);if(r){r[fl]=t.value;if(fl==='km'){const c=document.querySelector(`[data-ob="${id}"]`);if(c)c.innerHTML=badgeHTML(odoB(t.value,S.f.odo_zegar))}}save()}
 else if(t.dataset.kor){const[id,fl]=t.dataset.kor.split('.');const k=KOR.find(x=>x.id===id);S.kor=S.kor||{};const c=S.kor[id]=S.kor[id]||{};if(fl==='obs'&&k.f)S.f[k.f]=t.value;else c[fl]=t.value;
  if(fl==='obs'){const h=korHint(k),hi=document.querySelector(`[data-korh="${id}"]`),pi=document.querySelector(`[data-kor="${id}.pct"]`);if(hi)hi.textContent=h==null?(t.value?'wartość do ustalenia w biurze':'podpowiedź po wyborze'):'podpowiedź: '+(h>0?'+':'')+h+'%';if(pi)pi.placeholder=h==null?'—':h}save()}
 else if(t.dataset.sg){const[id,fl]=t.dataset.sg.split('.');const g=S.sigs.find(x=>x.id===id);if(g){g[fl]=t.value;save()}}});
document.addEventListener('change',async e=>{const t=e.target;if(t.closest('#sheet')&&sheetMode==='settings')return;
 if(t.type==='checkbox'||t.type==='radio'){const g=t.closest('.checks');if(g)g.querySelectorAll('label').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked))}
 if(t.dataset.single){S.f[t.dataset.single]=t.checked;clearErr(t.dataset.single);save();if(t.dataset.single==='brak_nex')render();else updateChips()}
 if(t.dataset.k==='rodzaj'||t.dataset.k==='nadwozie'){render()}
 if(t.dataset.sgref){const g=S.sigs.find(x=>x.id===t.dataset.sgref);if(g){g.refused=t.checked;if(t.checked)g.img='';save();render()}}
 if(t.name==='dtype')$('#f_dtype').classList.remove('err');
 if(t.classList.contains('phin')){const key=t.dataset.slotk,files=[...t.files],cam=t.hasAttribute('capture');t.value='';if(!files.length)return;toast('Przetwarzanie…');
  if(cam){const ts=new Date().toTimeString().slice(0,8).replace(/:/g,''),imgs=files.filter(fl=>/^image\//.test(fl.type)).map((fl,n)=>({name:`POP_${safe(S.f.sprawa)||'bez_sygnatury'}_${safe(S.f.rej)||'bez_rej'}_${key.replace(/^f_/,'')}_${today()}_${ts}${n?'_'+n:''}.jpg`,blob:fl}));
   if(CFG.savePhotos&&isExpert())imgs.forEach(x=>dl(x.blob,x.name));
   if(CFG.sendPhotos&&imgs.length)queuePhotos(imgs)}
  const pdfs=[],cepPdfs=[];for(const fl of files){try{const id=uid();const d=fl.type==='application/pdf'?await readDataURL(fl):await resizeFile(fl);DB.put(id,d);S.fn[id]=fl.name;(S.ph[key]=S.ph[key]||[]).push(id);if(key==='f_nexptg'&&fl.type==='application/pdf')pdfs.push([id,d]);if(key==='f_cep'&&fl.type==='application/pdf')cepPdfs.push(d)}catch(err){toast('Nie udało się wczytać pliku')}}
  if(cam&&!S.f.godz){S.f.godz=hm(Date.now());S.f._auto_godz=S.f.godz;save()}
  refreshKey(key);toast('Dodano');if(pdfs.length)nexRead(pdfs);if(key==='p_dowod')readDRP(files);if(cepPdfs.length)cepRead(cepPdfs)}});
function cepParse(t){const L=t.split(/\n/).map(x=>x.trim()).filter(Boolean),rows=[];
 L.forEach((l,i)=>{const win=L.slice(i,i+3).join(' '),near=L.slice(i,i+2).join(' ');const d=l.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/),km=win.match(/(\d{1,3}(?:[ \u00a0]\d{3})+|\d{4,7})\s*km\b/);
  if(d&&km){const r={d:`${d[3]}-${d[2]}-${d[1]}`,km:km[1].replace(/\D/g,''),src:/badani/i.test(near)?'Badanie techniczne':/rejestr/i.test(near)?'Rejestracja':/kontrol/i.test(near)?'Kontrola drogowa':'Inne'};if(!rows.some(x=>x.d===r.d&&x.km===r.km))rows.push(r)}});
 const w=t.match(/(?:liczba|ilość)\s+właściciel\w*[^\d]{0,40}(\d+)/i);const imp=/sprowadzon|import|zarejestrowany za granic|rejestr\w* zagraniczn/i.test(t);
 return{rows,wl:w?+w[1]:null,imp:imp?(/Niem|Francj|Belgi|Holandi|Włoch|Austri|Szwecj|Dani|UE/.test(t)?'Import z UE':null):null}}
async function cepRead(list){if(!window.NEX)return;let n=0;try{const L=await NEX.loadLib();
 for(const d of list){const pdf=await L.getDocument({data:b64(d),isEvalSupported:false}).promise;let t='';
  for(let p=1;p<=pdf.numPages;p++){const pg=await pdf.getPage(p);const tc=await pg.getTextContent();let y=null;tc.items.forEach(it=>{const yy=Math.round(it.transform[5]);t+=(y!==null&&Math.abs(yy-y)>2?'\n':' ')+it.str;y=yy});t+='\n'}
  const R=cepParse(t);S.cep=S.cep||[];R.rows.forEach(r=>{if(!S.cep.some(x=>x.d===r.d&&String(x.km).replace(/\D/g,'')===r.km)){S.cep.push({id:uid(),...r});n++}});
  if(R.wl&&!S.f.cep_wlasc)S.f.cep_wlasc=R.wl<4?String(R.wl):'4 i więcej';if(R.imp&&!S.f.cep_import)S.f.cep_import=R.imp}
 save();render();toast(n?`Wczytano z raportu CEP ${n} odczyt(ów) przebiegu – sprawdź`:'Nie odczytano danych z PDF – plik zostanie dołączony, uzupełnij ręcznie',4000)}catch(e){console.warn('CEP',e);toast('Nie odczytano raportu CEP (brak internetu przy pierwszym użyciu?) – plik zostanie dołączony',4000)}}
async function nexRead(list){if(!window.NEX)return;S.nex=S.nex||{};S.nexBusy=1;render();let ok=0;
 for(const[id,d]of list){try{const R=await NEX.parse(d);if(R.ext.length||R.int.length){S.nex[id]=R;ok++}}catch(e){console.warn('NexPTG',e)}}
 S.nexBusy=0;const R=nexData();if(R){const V=R.veh;const fill=(k,x)=>{if(x&&!String(S.f[k]||'').trim()){S.f[k]=x;S.f['_nex_'+k]=x}};fill('vin',V.vin);fill('marka',V.marka);fill('model',V.model)}
 save();render();toast(ok?'Odczytano raport NexPTG':'Nie odczytano pomiarów z pliku – zostanie dołączony jako załącznik',3600)}
document.addEventListener('click',async e=>{const menu=$('#menu');
 const tc=e.target.closest('[data-tcopy]');if(tc){copyTire(tc.dataset.tcopy);return}
 if(menu.classList.contains('show')&&!e.target.closest('#menu')&&!e.target.closest('#menuBtn'))menu.classList.remove('show');
 const t=e.target.closest('button,[data-el]');if(!t)return;
 if(t.dataset.el){if(t.closest('#main'))openDamage(t.dataset.el);return}
 if(t.classList.contains('chip')){goStep(+t.dataset.i);return}
 if(t.dataset.delph){const k=t.dataset.slotk;S.ph[k]=(S.ph[k]||[]).filter(x=>x!==t.dataset.delph);DB.del(t.dataset.delph);refreshKey(k);return}
 if(t.dataset.manage){openManage(t.dataset.manage);return}
 if(t.dataset.skip){const r=prompt('Dlaczego nie da się wykonać tego zdjęcia? (opcjonalnie, np. brak dostępu, auto przy ścianie)','');if(r===null)return;S.skip=S.skip||{};S.skip[t.dataset.skip]=r.trim();clearErr(t.dataset.skip);render();return}
 if(t.dataset.unskip){delete (S.skip||{})[t.dataset.unskip];render();return}
 if(t.dataset.dlid){const p=phData(t.dataset.dlid);const bl=p&&dataBlob(p.d);if(bl)dl(bl,S.fn[t.dataset.dlid]||'zalacznik.pdf');return}
 if(t.dataset.editd){const d=S.dmg.find(x=>x.id===t.dataset.editd);if(d)openDamage(d.el,d.id);return}
 if(t.dataset.delodo){S.odo=S.odo.filter(x=>x.id!==t.dataset.delodo);render();return}
 if(t.dataset.delcep){S.cep=(S.cep||[]).filter(x=>x.id!==t.dataset.delcep);render();return}
 if(t.dataset.sigclr){const c=document.querySelector(`canvas[data-sig="${t.dataset.sigclr}"]`);if(c&&c._clear)c._clear();updateChips();return}
 if(t.dataset.sgdel){S.sigs=S.sigs.filter(x=>x.id!==t.dataset.sgdel);render();return}
 if(t.dataset.obdel){const it=OB.mem.find(x=>x.id===t.dataset.obdel);const go=async()=>{await OB.del(it.id);updateObBadge();openOutbox()};if(it&&it.status!=='sent')confirmSheet('Usunąć z kolejki?',it.kind==='photo'?'Te zdjęcia nie zostały jeszcze wysłane na serwer. Zostają w protokole w telefonie, ale nie trafią do katalogu zdjecia_tel.':'Pliki tego protokołu nie zostały jeszcze wysłane i zostaną usunięte z telefonu.','Usuń',go);else go();return}
 if(t.dataset.obdl){const it=OB.mem.find(x=>x.id===t.dataset.obdl);if(it)it.files.forEach(f=>f.blob&&dl(f.blob,f.name));return}
 if(t.dataset.a){menu.classList.remove('show');const a=t.dataset.a;
  if(a==='demo')confirmSheet('Dane przykładowe','Obecne dane protokołu zostaną zastąpione przykładowymi.','Wczytaj',demo);
  if(a==='report')showReport();if(a==='outbox')openOutbox();if(a==='settings')openSettings();
  if(a==='export'){if(!isExpert()){toast('Plik danych zapisuje się tylko na serwerze biura.',3600);return}dl(exportBlob(),baseName()+'.json')}if(a==='import')$('#importFile').click();
  if(a==='new')confirmSheet('Nowy protokół','Dane i zdjęcia bieżącego protokołu zostaną usunięte z tego urządzenia. Pliki w kolejce wysyłki pozostaną.','Wyczyść',()=>{DB.clear();S=blank();hideReport();toast('Rozpoczęto nowy protokół')});return}
 switch(t.id){
  case 'menuBtn':{const ex=menu.querySelector('[data-a="export"]');if(ex)ex.style.display=isExpert()?'':'none';menu.classList.toggle('show');break}
  case 'obBtn':openOutbox();break;
  case 'bPrev':{const vs=visSteps(),p=vs.indexOf(S.step);if(p>0)goStep(vs[p-1]);break}
  case 'bNext':next();break;
  case 'bRep':{if(!missing(S.step).length)showReport();else next();break}
  case 'gpsBtn':{if(!navigator.geolocation){toast('GPS niedostępny');break}toast('Pobieram lokalizację…');navigator.geolocation.getCurrentPosition(p=>{S.f.gps=`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)} (±${Math.round(p.coords.accuracy)} m)`;const h=$('#gpshint');if(h)h.textContent='GPS: '+S.f.gps;save();toast('Zapisano współrzędne');gpsMap().then(ok=>{if(ok)render()})},err=>toast('Brak lokalizacji: '+err.message,4000),{enableHighAccuracy:true,timeout:15000});break}
  case 'addOther':openDamage('inne');break;
  case 'addOdo':S.odo.push({id:uid(),ster:'',km:''});render();break;
  case 'addCep':(S.cep=S.cep||[]).push({id:uid(),d:'',km:'',src:CEPSRC[0]});render();break;
  case 'addSig':S.sigs.push({id:uid(),name:'',role:'',img:''});render();setTimeout(()=>window.scrollTo(0,document.body.scrollHeight),50);break;
  case 'd_save':saveDamage();break;case 'd_del':{const id=dEdit.d.id;dropPhotos('dmg_'+id);S.dmg=S.dmg.filter(x=>x.id!==id);closeSheet();render();toast('Usunięto');break}
  case 'd_cancel':cancelDamage();break;
  case 'm_close':closeSheet();render();break;
  case 'rBack':hideReport();break;
  case 'rUnlock':{if(!confirm('Odblokować zatwierdzony protokół do poprawy? Po ponownym zatwierdzeniu zostanie wysłana nowa wersja, a w protokole pozostanie informacja o korekcie.'))break;(S.hist=S.hist||[]).push('zatwierdzono '+S.locked+', odblokowano '+nowStr());S.locked=null;save();hideReport();break}
  case 'rSend':finishAndSend();break;
  case 'rPdf':download({pdf:true});break;case 'rDocx':download({docx:true});break;case 'rShare':shareFiles();break;
  case 'obSend':processOutbox(true);break;case 'obZip':downloadAllOB();break;case 'obClose':closeSheet();break;
  case 's_save':readSettings();closeSheet();toast('Zapisano ustawienia');if(!S.f.wykonal&&CFG.expert){S.f.wykonal=CFG.expert;render()}processOutbox();break;
  case 's_close':closeSheet();break;case 's_test':testConn();break}});
ov.addEventListener('click',e=>{if(e.target===ov){if(sheetMode==='dmg')cancelDamage();else if(sheetMode==='manage'){closeSheet();render()}else closeSheet()}});
$('#importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);DB.clear();Object.entries(j.zdjecia||{}).forEach(([k,v])=>DB.put(k,v));S={...blank(),...j.stan};S.fn=S.fn||{};S.sigs=S.sigs||[];S.odo=S.odo||[];hideReport();toast('Wczytano protokół')}catch(err){toast('Nieprawidłowy plik')}};r.readAsText(file)});
window.addEventListener('online',()=>processOutbox());

/* ---------- ekran startowy i powitalny ---------- */
const hasWork=()=>!!(S.f.sprawa||S.f.rej||S.f.vin||Object.keys(S.ph).length||S.dmg.length||S.vis.length>1);
async function showWelcome(){const sp=$('#splash'),w=$('#welcome');if(!sp||!w)return;$('#splashVer').textContent='wersja '+APP_VER;
 const d=new Date(),h=d.getHours(),hi=h<5||h>=18?'Dobry wieczór':'Dzień dobry',dt=d.toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const vs=visSteps(),pos=Math.max(0,vs.indexOf(S.step))+1,q=OB.mem.filter(x=>x.status!=='sent').length;let gps='GPS: sprawdzany';
 try{const p=await navigator.permissions.query({name:'geolocation'});gps=p.state==='granted'?'📍 GPS: włączony':p.state==='denied'?'📍 GPS: zablokowany':'📍 GPS: zapyta przy użyciu'}catch(e){gps='📍 GPS'}
 const name=[S.f.rej,S.f.sprawa].filter(Boolean).join(' · ')||'protokół bez nazwy';
 w.innerHTML=`<div class="top"><img src="icons/logo.jpg" alt="Crash Automotive"><h2>${hi}${CFG.expert?', '+esc(CFG.expert.split(' ')[0]):''}</h2><div>${esc(dt)}</div></div><div class="in">
  <img class="wcar" src="icons/start.jpg" alt="">
  ${hasWork()?`<button type="button" class="btn pri big" id="wCont">Kontynuuj: ${esc(name)} – ${S.locked?'zatwierdzony':'krok '+pos+' z '+vs.length}</button><button type="button" class="btn sec big" id="wNew">Rozpocznij nowe oględziny</button>`:`<button type="button" class="btn pri big" id="wNew">Rozpocznij nowe oględziny</button>`}
  <div class="st"><span>${navigator.onLine?'🟢 Internet: jest':'🔴 Internet: brak (praca offline)'}</span><span>${gps}</span><span>⇪ Do wysłania: ${q}</span></div>
  <div class="tipw"><b>Wskazówka:</b> zacznij od zdjęcia kwadratowego kodu z dowodu rejestracyjnego – numer rejestracyjny, VIN, marka, model i data 1. rejestracji wpiszą się same.</div>
  <div class="hint" style="text-align:center">POP – Protokół oględzin pojazdu · wersja ${APP_VER}</div></div>`;
 w.hidden=false;const close=()=>{w.classList.add('hide');setTimeout(()=>{w.hidden=true},400)};
 w.querySelector('#wCont')?.addEventListener('click',close);
 w.querySelector('#wNew').addEventListener('click',()=>{if(hasWork())confirmSheet('Nowe oględziny','Dane i zdjęcia bieżącego protokołu zostaną usunięte z tego urządzenia. Pliki w kolejce wysyłki pozostaną.','Rozpocznij',()=>{DB.clear();S=blank();save();hideReport();close();toast('Rozpoczęto nowe oględziny')});else close()});
 w.classList.remove('hide');const hs=()=>{sp.classList.add('hide');setTimeout(()=>sp.remove(),450)};sp.addEventListener('click',hs);setTimeout(hs,1600)}
/* ---------- start ---------- */
(async()=>{loadBanner();await DB.open();await OB.load();try{const j=localStorage.getItem(KEY);if(j)S={...blank(),...JSON.parse(j)}}catch(e){}
 render();updateObBadge();showWelcome();
 try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
 if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
 setTimeout(()=>processOutbox(),1500);setInterval(()=>{if(OB.mem.some(x=>x.status!=='sent'))processOutbox()},120000)})();
window.__CA={ensureSha,buildModel,buildPDF,buildDOCX,demo,get S(){return S}};
})();
