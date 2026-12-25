// Samsung Internet w ciemnym trybie rozjaśnia jednolite tła; gradienty przyciemnia mocniej.
if(/SamsungBrowser/.test(navigator.userAgent)){
  const fix=rules=>{for(const r of rules){
    if(r.cssRules&&r.cssRules.length&&!r.selectorText){fix(r.cssRules);continue}
    if(!r.style||/^(:root|html|body)\b/.test(r.selectorText))continue;
    const v=(r.style.getPropertyValue('background')||r.style.getPropertyValue('background-color')).trim();
    if(/^(var\(--[\w-]+\)|#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))$/.test(v))
      r.style.setProperty('background','linear-gradient('+v+','+v+')',r.style.getPropertyPriority('background'));
  }};
  for(const sh of document.styleSheets){try{fix(sh.cssRules)}catch(e){}}
}
const $=id=>document.getElementById(id);
const BASE=['Śniadanie','Obiad','Kolacja','Kuchnia azjatycka','Fast food','Zupy','Sałatki','Przekąski','Ciasta i desery','Drinki','Inne'];
// przepisy i linki zapisane pod dawną nazwą kategorii trafiają do nowej
const RENAMED={Ciasta:'Ciasta i desery',Zachcianki:'Przekąski',Napoje:'Drinki'};
const START=Date.UTC(2026,11,23)/864e5;
// jeden formater na całą stronę: tworzenie go przy każdym porównaniu spowalniało pisanie w wyszukiwarce
const WARSAW=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Warsaw'}),dayOf=ms=>Date.parse(WARSAW.format(ms))/864e5;
const today=()=>dayOf(Date.now());
const hash=(t,h=2166136261)=>{for(const c of t)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
// Losuje przepis dnia tak, żeby się nie powtarzał przez tydzień. Historia liczy się od START, więc wynik jest zapamiętany.
let inspKey='',inspBest;
function inspiration(list,day){
 const key=day+'|'+list.map(r=>r.id).join('|');if(key==inspKey)return list.find(r=>r.id==inspBest);
 const all=list.map(r=>({id:r.id,born:/^r\d{12,}$/.test(r.id)?dayOf(+r.id.slice(1))+1:0,last:-1e9}));let best;
 for(let d=Math.min(START,day);d<=day;d++){
  let a=all.filter(r=>r.born<=d);if(!a.length)a=all;
  const seed=hash(String(d));let low=Infinity,old=Infinity,free=null,oldest=null;
  for(const r of a){if(d-r.last>=7){const h=hash(r.id,seed);if(h<low){low=h;free=r}}if(r.last<old){old=r.last;oldest=r}}
  best=free||oldest;best.last=d}
 inspKey=key;inspBest=best.id;return list.find(r=>r.id==inspBest)}
function hero(r){const b=el('button',null,{className:'hero',onclick:()=>open(r)}),d=el('div');d.append(el('span','Inspiracja dnia'),el('h2',r.name),el('p',r.cat+(r.time?', '+r.time+' min':'')));const i=pic(r);i.loading='eager';i.fetchPriority='high';b.append(i,d);return b}
let db,assets,all=[],cat='Wszystkie',cur=null;
// „Inne” to np. domowe kostki rosołowe, a nie danie: nie trafiają do Inspiracji dnia ani do losowania
const dishes=()=>{const a=all.filter(r=>r.cat!='Inne');return a.length?a:all};
function el(t,text,props){const e=document.createElement(t);if(text!=null)e.textContent=text;return Object.assign(e,props)}
const FIELDS=['name','cat','time','serv','unit','ing','steps','img'];
// niepełny wpis w bazie nie może wyłączyć strony
function clean(d,id){const r={id};for(const k of FIELDS)r[k]=d&&d[k]!=null?String(d[k]):'';r.name=r.name||'Bez nazwy';r.cat=RENAMED[r.cat]||r.cat||'Obiad';return r}
// gdy pliku zdjęcia nie da się wczytać, zostaje garnek, tak jak przy przepisie bez zdjęcia
function pic(r){const pot=()=>el('div','🍲',{className:'ph'});if(!r.img)return pot();
 const i=el('img',null,{alt:r.name,loading:'lazy'});i.onerror=()=>i.replaceWith(pot());i.src=window.photoUrl(r.img);return i}
const fold=t=>t.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function shown(){return search(all.filter(r=>cat=='Wszystkie'||r.cat==cat),$('q').value)}
// Wyszukiwarka: muszą pasować wszystkie wpisane słowa, w dowolnej kolejności i odmianie („masło” znajduje „300g masła”).
const SMALL=new Set(['z','ze','i','w','na','do','oraz','lub','albo']),tokens=t=>fold(t).split(/[^a-z0-9]+/).filter(Boolean),searchMemo=new WeakMap();
function searchable(r){let x=searchMemo.get(r);if(!x){const t=[r.name,r.cat,...lines(r.ing)];x={text:fold(t.join(' ')),raw:new Set(t.flatMap(tokens)),stems:new Set(t.map(words).flatMap(w=>[...w,...meat(w),...MEAT.flatMap(m=>w.includes(m+'in')?['mieso',m]:[])]))};searchMemo.set(r,x)}return x}
let fullWords=null;
function search(list,text,strict){const q=fold(text.trim());if(!q)return list;
 let t=tokens(q);const main=t.filter(x=>!SMALL.has(x));if(main.length)t=main;
 // całe znane słowo („mąka”) nie może pasować do początku innego („makaron”); niedokończone albo odmienione („liść” i „liście”) może
 fullWords=fullWords||new Set(PRODUCTS.flatMap(tokens));
 const full=t.map(x=>x.length>3&&(fullWords.has(x)||all.some(r=>searchable(r).raw.has(x)))),stems=t.map(x=>words(x)[0]);
 const found=t.length?list.filter(r=>{const s=searchable(r);return t.every((x,i)=>s.raw.has(x)||stems[i]&&s.stems.has(stems[i])||[...s.raw].some(w=>w.startsWith(x)&&(!full[i]||w.length-x.length<3)))}):[];
 // fragment ze środka słowa szukamy dopiero wtedy, gdy nic innego nie pasuje
 return found.length||strict||full.some(Boolean)?found:list.filter(r=>searchable(r).text.includes(q))}
function card(r){const b=el('button',null,{className:'r',onclick:()=>open(r)}),d=el('div');d.append(el('h3',r.name),el('span',r.cat+(r.time?', '+r.time+' min':'')));b.append(pic(r),d);return b}
function grid(a){const g=el('div',null,{className:'grid'});g.append(...a.map(card));return g}
const slug=c=>c.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-');
let view=location.hash.slice(1),pos={},ready=false,loadFailed=false;
const loading=()=>loadFailed?'Nie można wczytać przepisów. Sprawdź internet i spróbuj ponownie.':'Wczytuję przepisy…';
try{pos=JSON.parse(sessionStorage.getItem('pos'))||{}}catch(e){}
history.scrollRestoration='manual';
function keep(){if(view.includes('='))return;pos[view]=scrollY;try{sessionStorage.setItem('pos',JSON.stringify(pos))}catch(e){}}
let forward=false;
function go(h){if(h==view){scrollTo(0,0);return}
 // krok zamkniętego okna właśnie znika: przechodzimy zaraz potem
 if(winBack){winThen=()=>go(h);return}
 keep();forward=true;
 // przejście prosto z okna: nowy widok zajmuje jego krok, więc „Wstecz” wraca do strony spod okna.
 // Safari zostawia przy zmianie adresu stan okna i strona od razu by się cofnęła, dlatego najpierw go czyścimy.
 if(history.state?.win){clearTimeout(winTimer);win=null;history.replaceState(null,'');location.replace('#'+h)}else location.hash=h}
let typing=false,toHead=false;
addEventListener('hashchange',()=>{toHead=!typing&&!view.includes('=');typing=false;if(!forward)pos[view]=scrollY;view=location.hash.slice(1);if(forward)delete pos[view];forward=false;render();if(portionWarn&&warn.textContent==portionWarn)warn.hidden=true;scrollTo(0,pos[view]||0)});
addEventListener('pagehide',keep);
// Kliknięcie w puste miejsce okna ma ten sam cel co kliknięcie w tło, więc o zamknięciu decyduje położenie.
// Liczy się też początek: zaznaczanie tekstu myszką zakończone poza oknem go nie zamyka.
function onBackdrop(d,close){let began=false;
 const outside=e=>{const b=d.getBoundingClientRect();return e.target==d&&(e.clientX<b.left||e.clientX>=b.right||e.clientY<b.top||e.clientY>=b.bottom)};
 d.addEventListener('pointerdown',e=>began=outside(e));
 d.addEventListener('click',e=>{const hit=began&&outside(e);began=false;if(hit)close()})}
// Każde otwarte okno (menu, lista, lodówka, losowanie, gotowanie, polityka, formularz, pytanie) ma własny krok w historii,
// więc „Wstecz” zamyka tylko okno. Okno zamknięte inaczej samo ten krok usuwa.
let win=null,winThen=null,winBack=false,winTimer;
const WINS={cart:()=>closeCart(),fridge:()=>closeFridge(),calc:()=>closeCalc(),menu:()=>shut(),cook:()=>ck.close(),draw:()=>dr.close(),priv:()=>priv.close(),dish:()=>pk.close(),timers:()=>td.close(),
 ask:()=>{if(rmBusy)winOpen('ask');else rmDlg.close()},
 // przy niezapisanym tekście formularz zostaje, a strona pyta
 edit:()=>{if(rmDlg.open)rmDlg.close();else if($('ks').open)$('ks').close();else formClose();if($('edit').open)winOpen('edit')}};
function winOpen(id){if(win)return;if(winBack){winThen=()=>winOpen(id);return}
 clearTimeout(winTimer);win=id;if(history.state?.win)history.replaceState({win:id},'');else history.pushState({win:id},'')}
// chwilę czekamy: jeśli zaraz otworzy się następne okno albo widok, przejmie ten krok
function winShut(id,then){const mine=win==id;if(mine)win=null;if(!mine||!history.state?.win){then?.();return}
 const back=()=>{if(!history.state?.win){then?.();return} // adres zmienił się w międzyczasie, nie ma czego cofać
  winThen=then;winBack=true;history.back()};if(then)back();else winTimer=setTimeout(back)}
addEventListener('popstate',()=>{const id=win,then=winThen;winThen=null;winBack=false;
 if(id&&!history.state?.win){win=null;if(id!='edit'&&rmDlg.open&&!rmBusy)rmDlg.close();WINS[id]()}
 // krok okna, którego już nie ma (np. po „Dalej” albo odświeżeniu strony), pomijamy
 else if(!id&&history.state?.win){winBack=true;history.back()}
 then?.()});
if(history.state?.win)history.back();
function pick(c){$('q').value='';shut();document.activeElement.blur();go(c=='Wszystkie'?'':'kat-'+slug(c));render()}
function group(t,icon,items){const d=el('div',null,{className:'g'}),h=el('button',null,{className:'h'}),sub=el('div',null,{className:'sub'});h.append(el('span',icon),t);
 const show=()=>{for(const x of d.parentNode.children)x.classList.toggle('on',x==d)};h.onpointerenter=h.onfocus=show;
 d.onpointerenter=()=>clearTimeout(d.t);d.onpointerleave=e=>{if(e.pointerType=='mouse')d.t=setTimeout(()=>d.classList.remove('on'),300)};h.onclick=e=>{e.stopPropagation();show()};
 sub.append(...items.map(([n,f],i)=>{const b=el('button',n,{onclick:f});b.style.setProperty('--i',i);return b}));d.append(h,sub);return d}
// pozycja menu bez listy obok: od razu otwiera widok
function link(t,icon,to){const d=el('div',null,{className:'g'}),h=el('button',null,{className:'h',onclick:()=>{shut();$('q').value='';go(to);render()}});h.append(el('span',icon),t);
 h.onpointerenter=h.onfocus=()=>{for(const x of d.parentNode.children)x.classList.remove('on')};d.append(h);return d}
function shut(){const f=document.activeElement;if(f&&f!=$('mb')&&$('menu').contains(f))$('mb').focus({preventScroll:true});$('mb').parentNode.classList.remove('open');$('mb').setAttribute('aria-expanded',false);winShut('menu')}
const svg=(t,a,...k)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const x in a)e.setAttribute(x,a[x]);e.append(...k);return e};
function addBtn(){const b=el('button',null,{className:'addr',onclick:()=>{shut();form(null)}});b.append(svg('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':2.4,'stroke-linecap':'round','aria-hidden':'true'},svg('path',{d:'M12 5v14M5 12h14'})),'Dodaj przepis');return b}
function extras(){const t=el('div',null,{className:'top'});t.append(el('button','✕',{className:'mx',ariaLabel:'Zamknij menu',onclick:shut}));
 if(assets)t.append(addBtn());
 const g=el('div',null,{className:'tiles'});[['🎰','Co dziś ugotować?','lucky'],['🥘','Wszystkie przepisy','home']].forEach(([i,n,id])=>{const b=el('button',null,{onclick:e=>{if(id=='home'){shut();$('q').value='';go('wszystkie')}else{e.stopPropagation();drawFrom(b)}}});b.append(el('span',i),el('b',n));g.append(b)});
 $('menu').prepend(t);$('menu').append(g);
 if(all.length){const now=today(),a=inspiration(dishes(),now),los=c=>all.filter(x=>x!==a&&x.cat==c).sort((x,y)=>hash(now+x.id)-hash(now+y.id))[0],f=el('div',null,{className:'feat'});
  f.append(...[['Inspiracja dnia',a],['A może coś słodkiego?',los('Ciasta i desery')],['Czy wolisz jakiś przysmak?',los('Przekąski')]].filter(x=>x[1]).map(([t,r])=>{const c=el('button',null,{onclick:()=>{shut();open(r)}});c.append(el('span',t,{className:'tag'}),pic(r),el('b',r.name),el('small',r.time?'⏱ '+r.time+' min':''));return c}));t.after(f)}}
const NAZWY={Śniadanie:'Śniadania',Obiad:'Obiady',Kolacja:'Kolacje'},label=c=>NAZWY[c]||c;
const ING=[['Jajka',/jaj/],['Mleko',/\bmlek/],['Mąka',/\bmak[ai]\b/],['Masło',/\bmasl(o|a|em)\b/],['Cukier',/\bcuk(ier|r)/],['Pomidory',/pomidor/],['Sery i twaróg',/\bsera?\b|feta|twar/],['Chleb',/chleb/],['Makaron',/makaron/],['Ryż',/\bryz/],['Kurczak',/kurcz/],['Czekolada i kakao',/czekolad|kakao/],['Owoce',/jabl|banan/]];
const withIng=i=>all.filter(r=>i[1].test(fold(r.ing||'')));
function render(){draw();account();document.title=(view=='konto'?'Moje konto':!$('page').hidden?$('page').querySelector('h1')?.textContent||'Przepis':$('h').textContent==greet()?'':$('h').textContent).replace(/(.)$/,'$1 – ')+'Moja kuchnia'}
// pomocnicy są tylko w przepisach: minutnik w każdym, przeliczniki przy przekąskach i deserach, czasy gotowania przy całej reszcie
const SWEETS=['Przekąski','Ciasta i desery','Przysmaki'];
let toolsFor=null;
function helpers(r){toolsFor=r;const sweet=SWEETS.includes(r?.cat);$('tools').hidden=!r;for(const x of $('tools').querySelectorAll('.miary'))x.hidden=!sweet;$('tools').querySelector('.czasy').hidden=sweet}
function draw(){
 shopPage();sections();
 const cats=[...new Set([...BASE,...all.map(r=>r.cat)])];
 const cols=el('div',null,{className:'cols'});cols.append(group('Jedzenie','🍝',['Wszystkie',...cats].map(c=>[label(c),c=='Wszystkie'?()=>{$('q').value='';go('wszystkie')}:()=>pick(c)])),
  link('Ulubione','❤️','ulubione'),link('Plan tygodnia','📅','plan'),
  link('Szybkie danie','⚡','do-30-minut'));
 $('menu').replaceChildren(cols);
 extras();
 const id=view.startsWith('przepis-')?view.slice(8):'',r=all.find(x=>x.id==id),quick=view=='do-30-minut';
 if(kept&&kept.id!=id)keepPortions(null);
 cat=view.startsWith('kat-')?cats.find(c=>'kat-'+slug(c)==view)||RENAMED[Object.keys(RENAMED).find(c=>'kat-'+slug(c)==view)]||'Wszystkie':'Wszystkie';
 const known=homeView()||['konto','skladniki','wszystkie','do-30-minut','ulubione','plan','zakupy'].includes(view)||!!id||cat!='Wszystkie'||ING.some(i=>view=='skladnik-'+slug(i[0]));
 const crumb=[el('button','Strona główna',{onclick:()=>pick('Wszystkie')})],add=(t,f)=>crumb.push(el('span','›'),f?el('button',t,{onclick:f}):el('span',t,{ariaCurrent:'page'}));
 $('head').hidden=$('list').hidden=$('msg').hidden=!!id;$('page').hidden=!id;$('bc').hidden=!id;helpers(r);
 if(id){$('msg').hidden=!!r;$('msg').textContent=ready?'Nie ma takiego przepisu. Mógł zostać usunięty.':loading();
  if(r){add(label(r.cat),()=>pick(r.cat));add(r.name);page(r)}else $('page').replaceChildren();
  $('bc').replaceChildren(...crumb);return}
 // dopiero po wczytaniu przepisów wiadomo, jakie są kategorie
 if(!known&&ready){$('h').textContent='Nie ma takiej strony.';$('msg').textContent='';add($('h').textContent);$('bc').replaceChildren(...crumb);
  const row=el('div',null,{className:'row'});row.append(el('button','Przejdź do strony głównej',{className:'on',onclick:()=>pick('Wszystkie')}));$('list').replaceChildren(row);return}
 if(view=='zakupy'){$('h').textContent='Lista zakupów';$('msg').textContent='';return}
 if(view=='skladniki'){$('h').textContent='Składniki';$('msg').textContent=ready?'':loading();const row=el('div',null,{className:'row'});
  row.append(...ING.filter(i=>withIng(i).length).map(i=>el('button',i[0]+' ('+withIng(i).length+')',{onclick:()=>go('skladnik-'+slug(i[0]))})));$('list').replaceChildren(row);return}
 if(view=='plan'){$('h').textContent='Plan tygodnia';add('Plan tygodnia');$('bc').replaceChildren(...crumb);$('msg').textContent=ready?'':loading();$('list').replaceChildren(...(ready?planView():[]));return}
 const ing=ING.find(i=>view=='skladnik-'+slug(i[0]));
 const every=view=='wszystkie',fav=view=='ulubione';
 const s=every?all:fav?favs():quick?all.filter(x=>x.time&&x.time<=30):ing?withIng(ing):shown(),home=!every&&!fav&&!quick&&!ing&&cat=='Wszystkie'&&!$('q').value;
 $('h').textContent=home?greet():every?'Wszystkie przepisy':fav?'Ulubione':quick?'Szybkie danie do 30 minut':ing?ing[0]:cat=='Wszystkie'?'Wyniki wyszukiwania':label(cat);
 if(!home)add($('h').textContent);$('bc').replaceChildren(...crumb);
 $('msg').textContent=s.length?'':!ready?loading():fav?'Nie masz jeszcze ulubionych. Otwórz przepis i dotknij serduszka.':all.length?'Nic tu nie ma. Wybierz inną kategorię lub hasło.':'Nie ma jeszcze przepisów.';
 if(!home||!s.length){const g=grid(s);g.querySelectorAll('h3').forEach(x=>x.ariaLevel=2);$('list').replaceChildren(g);return}
 $('list').replaceChildren(hero(inspiration(dishes(),today())));
}
const MEALS=[['Śniadania','Śniadanie',12],['Obiady','Obiad',18],['Kolacje','Kolacja',24]];
const meals=()=>MEALS.filter(m=>new Date().getHours()<m[2]);
let shownMeal;
// adres z „=” to powrót z logowania Supabase, a nie osobna strona
const homeView=()=>!view||view.includes('=');
// każda sekcja pokazuje najwyżej dwa przepisy, codziennie inne; reszta jest w menu pod swoją kategorią
// domieszanie bitów: bez niego przepisy o podobnych ID wypadałyby zawsze obok siebie
const shuffled=(id,day)=>{let h=hash(day+id);h=Math.imul(h^h>>>16,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);return (h^h>>>16)>>>0};
const daily=a=>{const d=today();return [...a].sort((x,y)=>shuffled(x.id,d)-shuffled(y.id,d))};
// Ulubione na stronie głównej: przy każdym wejściu inna kolejność. Dania, które stały na początku poprzednio, idą na koniec.
let favRnd=new Map(),favTop=[],atHome=false;
function homeFavs(){const a=favs();for(const r of a)if(!favRnd.has(r.id))favRnd.set(r.id,Math.random()+(favTop.includes(r.id)?1:0));
 a.sort((x,y)=>favRnd.get(x.id)-favRnd.get(y.id));return a}
function sections(){const home=homeView()&&!$('q').value;
 if(home&&ready&&!atHome){favRnd.clear();favTop=homeFavs().slice(0,3).map(r=>r.id)}if(ready)atHome=home;
 const left=$('hfav').querySelector('.mrow')?.scrollLeft||0,f=home&&ready?homeFavs():[];$('hfav').hidden=!f.length;$('hfav').replaceChildren(...(f.length?[slider('h2','Ulubione',f)]:[]));if(f.length&&left)$('hfav').querySelector('.mrow').scrollLeft=left;
 $('hplan').hidden=!home||!ready;$('hplan').replaceChildren(...(home&&ready?planToday():[]));
 shownMeal=meals().length;
 const fill=(box,list)=>{const parts=list.flatMap(([title,...c])=>{const a=daily(all.filter(r=>c.includes(r.cat))).slice(0,2);return a.length?[el('h2',title),grid(a)]:[]});$(box).hidden=!home||!parts.length;$(box).replaceChildren(...parts)};
 fill('meal',meals());fill('sweets',[['Przekąski i desery',...SWEETS]])}
const tickMeal=()=>{if(meals().length!=shownMeal)sections()};
setInterval(tickMeal,5000);document.addEventListener('visibilitychange',tickMeal);
const NUM=String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+\s+i\s+(?:pół(?=\s)|\d+\/\d+|[½¼¾⅓⅔])|[1-9]\d?[ \u00a0]\d{3}(?=\s*(?:g|gram\p{L}*|ml)(?!\p{L}))|\d+(?:[.,]\d+)?(?:\s?[½¼¾⅓⅔])?|[½¼¾⅓⅔]|[Pp]ół(?=\s)(?!\s+na\s))`;
const range=n=>'('+n+')(?:\\s*[-–]\\s*('+n+'))?',RANGE=range(NUM);
// „30-dniowy” to nie ilość
const SCALE=new RegExp('^'+RANGE+'(?![.,]?\\d|-\\p{L})','u');
// ilość z miarą na końcu wiersza: „Mięso mielone 400g”, „Czekolada (200 g)”; sama liczba („mąka typ 500”) to nie ilość
// „mąka typ 45 500 g” to 500 g, a nie 45 500 g, dlatego na końcu wiersza tysiące mają tylko jedną cyfrę z przodu
const MEASURE=String.raw`(?:kg|dag|dkg|g|gram\p{L}*|ml|l|litr\p{L}*|szt\.?|sztuk\p{L}*|szklan\p{L}+|łyż\p{L}+|opak\.?|opakowa\p{L}+)`;
const TAIL=new RegExp('^(\\D.*?[\\s(])('+range(NUM.replace('[1-9]\\d?[','[1-9]['))+'\\s*'+MEASURE+')(\\)?\\s*)$','iu');
// przy dwóch ilościach („100 g lub 200 g”) nie przeliczamy tylko jednej z nich
const MEASURED=new RegExp('[\\d½¼¾⅓⅔]\\s*'+MEASURE+'(?!\\p{L})','iu');
const num=t=>t.replace(/(\d)[ \u00a0](?=\d{3}$)/,'$1').replace(/(\d)\s+i\s+/,'$1 ').replace(/pół/i,'1/2').replace(/[½¼¾⅓⅔]/,c=>' '+{'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3'}[c]).trim().split(/\s+/).reduce((sum,p)=>{const [a,b]=p.split('/');return sum+(b?a/b:+a.replace(',','.'))},0);
// obsługuje też „1 1/2”, „2-3” i „½”
const UNIT=/^(\s*)(kg|kilo|kilogram(?:y|ów|a)?|l|litr(?:y|ów|a)?)(?![\p{L}\d])/iu;
// mniej niż 1 kg pokazujemy w gramach, a mniej niż 1 l w mililitrach (w zakresie obie liczby)
function scale(line,k){const m=k==1?null:SCALE.exec(line);if(!m)return line;
 let v=[m[1],m[2]].filter(Boolean).map(t=>num(t)*k),rest=line.slice(m[0].length);if(!v.every(isFinite))return line;
 const u=UNIT.exec(rest),small=u&&v.some(n=>n>0&&n<.99999);
 if(small){v=v.map(n=>n*1000);rest=u[1]+(/^k/i.test(u[2])?'g':'ml')+rest.slice(u[0].length)}
 return v.map(n=>String(n>0?Math.max(.01,+n.toFixed(small&&n>=100?0:2)):0).replace('.',',')).join('–')+rest}
const WORDS=['szklanka szklanki szklanek','łyżka łyżki łyżek','łyżeczka łyżeczki łyżeczek','ząbek ząbki ząbków ząbka','kromka kromki kromek','plaster plastry plastrów plastra','jajko jajka jajek','żółtko żółtka żółtek','białko białka białek','pomidor pomidory pomidorów pomidora','banan banany bananów banana','papryka papryki papryk','ogórek ogórki ogórków ogórka','jabłko jabłka jabłek','garść garście garści','rzodkiewka rzodkiewki rzodkiewek','oliwka oliwki oliwek',
 'cebula cebule cebul cebuli','marchewka marchewki marchewek','ziemniak ziemniaki ziemniaków ziemniaka','cytryna cytryny cytryn','limonka limonki limonek','gruszka gruszki gruszek','pieczarka pieczarki pieczarek','bułka bułki bułek','filet filety filetów fileta',
 'puszka puszki puszek','kostka kostki kostek','szczypta szczypty szczypt','opakowanie opakowania opakowań','torebka torebki torebek','słoik słoiki słoików słoika','sztuka sztuki sztuk','kawałek kawałki kawałków kawałka','główka główki główek','gałązka gałązki gałązek','listek listki listków listka','liść liście liści liścia','litr litry litrów litra','kilogram kilogramy kilogramów kilograma',
 'placek placki placków placka','tortilla tortille tortilli tortilli','por pory porów pora','pęczek pęczki pęczków pęczka','burak buraki buraków buraka','jajo jaja jaj','marchew marchwie marchwi marchwi','kalafior kalafiory kalafiorów kalafiora','brokuł brokuły brokułów brokuła','batat bataty batatów batata','cukinia cukinie cukinii cukinii','bakłażan bakłażany bakłażanów bakłażana','pierś piersi piersi piersi','udko udka udek','kotlet kotlety kotletów kotleta','kubek kubki kubków kubka','kieliszek kieliszki kieliszków kieliszka','butelka butelki butelek','paczka paczki paczek','arkusz arkusze arkuszy arkusza','laska laski lasek','kropla krople kropli kropli','kiełbasa kiełbasy kiełbas','parówka parówki parówek','śliwka śliwki śliwek','truskawka truskawki truskawek','pomarańcza pomarańcze pomarańczy pomarańczy','szalotka szalotki szalotek','śledź śledzie śledzi śledzia','daktyl daktyle daktyli daktyla'].map(w=>w.split(' '));
// Przymiotniki przy tych nazwach: „1 duże jajko”, „2 duże jajka”, „5 dużych jajek”, „0,5 dużego jajka”.
const FEM=new Set(['garść','marchew','pierś']),ADJ=new Map();
for(const w of 'duży mały średni spory świeży czerwony żółty zielony biały dojrzały młody cały kiszony suszony pszenny kukurydziany gruby cienki wielki słodki ostry'.split(' ')){
 const s=w.slice(0,-1),y=/[kg]i$/.test(w)?'':w.endsWith('i')?'i':'',e=w.endsWith('i')?'i':'',i=w.endsWith('i')?'i':'y',f={m:[w,s+e+'e',s+i+'ch',s+e+'ego'],f:[s+y+'a',s+e+'e',s+i+'ch',s+e+'ej'],n:[s+e+'e',s+e+'e',s+i+'ch',s+e+'ego']};
 for(const x of new Set(Object.values(f).flat()))ADJ.set(x,f)}
const formOf=n=>n==1?0:!Number.isInteger(n)?3:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?1:2;
function decline(line){const m=/^((?:\d+(?:,\d+)?–)?\d+(?:,\d+)?)(\s+)(?=\p{L})/u.exec(line);if(!m)return line;
 const find=w=>WORDS.find(f=>f.includes(w)),i=formOf(+m[1].split('–').pop().replace(',','.')),head=line.slice(m[0].length).split(/([^\p{L}]+)/u);
 // najwyżej dwa znane przymiotniki, potem znana nazwa
 let at=0;while(at<4&&ADJ.has(head[at])&&/^\s+$/.test(head[at+1]))at+=2;const f=find(head[at]);if(!f)return line;
 const kind=FEM.has(f[0])||f[0].endsWith('a')?'f':/[oe]$/.test(f[0])?'n':'m';
 for(let j=0;j<at;j+=2)head[j]=ADJ.get(head[j])[kind][i];head[at]=i==3?f[3]||f[1]:f[i];
 // „2 cebule czerwone”: przymiotnik po nazwie tylko na końcu wiersza, bo „łyżka słodkiej papryki” to co innego
 if(head.length==at+3&&/^\s+$/.test(head[at+1])&&ADJ.has(head[at+2]))head[at+2]=ADJ.get(head[at+2])[kind][i];
 return m[1]+m[2]+head.join('')}
function lines(s){return (s||'').split('\n').filter(x=>x.trim())}
const part=(l,k)=>{const t=SCALE.test(l)?null:TAIL.exec(l);return t&&!MEASURED.test(t[1])?t[1]+decline(scale(t[2],k))+t[5]:decline(scale(l,k))};
// Druga ilość w wierszu: „1 kg i 200 g mięsa”, „100 g lub 200 g sera”. Nie dzielimy w nawiasie („1 puszka (400 g lub 500 g)”),
// przy procentach („mleko 2 lub 3%”) ani po liczbie bez miary na końcu słów („mąka typ 500 lub 550”).
const JOIN=new RegExp('(\\s+(?:lub|albo|i|oraz|plus)\\s+|\\s*\\+\\s*)(?='+RANGE+'\\s*\\p{L})','giu');
function pieces(l){const out=[];let from=0;for(const m of l.matchAll(JOIN)){const s=l.slice(from,m.index);
  if(!s.trim()||s.split('(').length>s.split(')').length||/[\p{L}%.]\s+\d+$/u.test(s)||SCALE.exec(l.slice(from))?.[0].length>s.length)continue;out.push(s,m[1]);from=m.index+m[1].length}
 return [...out,l.slice(from)]}
const amount=(l,k)=>k==1?l:pieces(l).map((s,i)=>i%2?s:part(s,k)).join('');
// Składnik na liście zakupów rozpoznajemy po wierszu z przepisu, a nie po przeliczonym tekście. Długi wiersz skracamy, bo baza ogranicza rozmiar wpisu.
const lineKey=l=>{l=l.trim();return l.length>120?l.slice(0,60)+'#'+hash(l):l};
// starsze pozycje nie mają ID ani wiersza z przepisu: porównujemy je bez ilości
const bare=t=>decline(t.trim().replace(SCALE,'1'));
// Skąd wzięła się ilość na liście: ks={przepis:2,'plan-20808':1} to dwie ilości z przepisu i jedna z planu danego tygodnia, razem potrójna.
const shares=x=>x?.ks&&typeof x.ks=='object'?x.ks:{};
// inne źródła, z których ten przepis jest już na liście i czeka na kupienie; ponowne dodanie tej samej ilości o nic nie pyta
const others=(r,k,src)=>[...new Set(shop.filter(x=>x.rid==r.id&&!x.done&&shares(x)[src]!=k).flatMap(x=>Object.keys(shares(x))).filter(s=>s!=src))];
// Dodaje przepis do listy albo odświeża jego ilości; odhaczone zostają odhaczone. Składniki skreślone w przepisie pomija,
// a jeśli były już na liście, zdejmuje je. join: true dolicza do ilości z innych źródeł, false je zastępuje. Zwraca false, gdy lista jest pełna.
function toList(r,k,src,join){
 const keys=ingKeys(r),ing=lines(r.ing).filter((l,i)=>!isDone(r.id,keys[i])),mine=shop.filter(x=>x.rid==r.id),old=shop.filter(x=>!x.rid&&x.from==r.name&&x.from!='Dopisane');
 const take=(a,ok)=>{const i=a.findIndex(ok);return i<0?null:a.splice(i,1)[0]};
 const found=ing.map(l=>take(mine,x=>x.line==lineKey(l)));
 ing.forEach((l,i)=>found[i]=found[i]||take(old,x=>bare(x.text)==bare(l)));
 // stare pozycje bez ID mogą należeć do innego przepisu o tej samej nazwie: wtedy zostają
 const extra=all.some(x=>x.id!=r.id&&x.name==r.name)?mine:[...mine,...old],kept=found.filter(Boolean),more=ing.length-extra.length-kept.length;
 if(more>0&&(goods().length+more>LIST_MAX||shop.length+more>SHOP_MAX))return false;
 del(extra);shop=shop.filter(x=>!kept.includes(x));
 ing.forEach((l,i)=>{const x=found[i]||{id:newId(),done:false},was=shares(x),again=x.done&&x.ks&&!(src in was); // kupione na inny dzień: trzeba kupić od nowa
  x.ks=!again&&(join||join==null&&was[src]==k)?{...was,[src]:k}:{[src]:k};if(again)x.done=false;
  Object.assign(x,{rid:r.id,from:r.name,line:lineKey(l),text:amount(l,Object.values(x.ks).reduce((s,n)=>s+ +n,0)).slice(0,500),at:Date.now()+i});shop.push(x);put(x)});
 saveShop();return true}
// ten sam przepis jest już na liście z innego miejsca: pytamy, czy zsumować ilości, zamiast po cichu je podmienić
function askJoin(names,from,act){askSure('Składniki są już na liście','Na liście zakupów są już składniki do: '+names.join(', ')+'. Dodano je z '+from+'. Zsumować ilości czy zastąpić je nowymi?','Zsumuj',()=>{rmDlg.close();act(true)},'Anuluj',[],['Zastąp',()=>{rmDlg.close();act(false)}])}
const fromWhere=a=>[a.includes('przepis')&&'przepisu',a.some(s=>s!='przepis')&&'planu tygodnia'].filter(Boolean).join(' i ');
function open(r){remember();go('przepis-'+r.id)}
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch(e){}
 const a=el('textarea',null,{value:t,readOnly:true}),f=document.activeElement;a.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(a);a.select();
 let ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();f?.focus({preventScroll:true});return ok}
// okienko z ostrzeżeniem przed usunięciem przepisu i wyczyszczeniem listy zakupów
const rmDlg=el('dialog',null,{id:'rmdlg'}),rmH=el('h2',null,{id:'rmh'}),rmText=el('p'),rmMore=el('div',null,{hidden:true,className:'rmmore',tabIndex:0}),rmErr=el('p',null,{role:'status',className:'rmerr'}),rmNo=el('button','Anuluj',{type:'button',onclick:()=>rmDlg.close()}),rmYes=el('button',null,{type:'button'}),rmAlt=el('button',null,{type:'button'});
{const row=el('div',null,{className:'row'});row.append(rmNo,rmAlt,rmYes);rmText.id='rmt';rmDlg.setAttribute('role','alertdialog');rmDlg.setAttribute('aria-labelledby','rmh');rmDlg.setAttribute('aria-describedby','rmt');rmDlg.append(rmH,rmText,rmMore,rmErr,row);document.body.append(rmDlg)}
let rmBusy=false;
// alt: trzecia odpowiedź [napis, co zrobić]; wtedy to wybór, a nie ostrzeżenie, więc bez czerwonego przycisku
function askSure(title,text,yes,act,no='Anuluj',more=[],alt=null){rmAlt.hidden=!alt;if(alt)[rmAlt.textContent,rmAlt.onclick]=alt;rmYes.className=alt?'on':'danger';rmNo.textContent=no;rmMore.replaceChildren(...more);rmMore.hidden=!more.length;rmH.textContent=title;rmText.textContent=text;rmYes.textContent=yes;rmErr.textContent='';rmYes.onclick=act;if(!rmDlg.open)rmDlg.showModal();if(!formAsking)winOpen('ask');rmNo.focus()}
function askDelete(r){askSure('Usunąć przepis?','Przepis „'+r.name+'” zniknie na stałe. Tego nie da się cofnąć.','Usuń przepis',async()=>{if(rmBusy)return;rmBusy=rmYes.disabled=rmNo.disabled=true;rmErr.textContent='Usuwam…';
  try{const t=await deleteRecipe(r);rmBusy=false;
   if(t){const p=changedParts(tidy(r),t);askSure('Przepis zmieniono na innym urządzeniu','Od otwarcia tej strony zmieniono: '+p.map(x=>x[0]).join(', ')+'. Usunięcie skasuje też te zmiany.','Usuń mimo to',()=>{rmDlg.close();askDelete({...clean(t,r.id)});rmYes.click()},'Anuluj',showParts(p,t))}
   else{rmDlg.close();try{localStorage.removeItem('szkic-'+r.id)}catch(e){}const x=shop.filter(x=>x.fav==r.id||x.dish==r.id);if(x.length){del(x);saveShop()}if(view=='przepis-'+r.id)go('')}}
  catch(e){rmErr.textContent='Nie udało się usunąć. '+errText(e)}
  rmBusy=rmYes.disabled=rmNo.disabled=false})}
// Usuwa tylko tę wersję przepisu, którą widać na stronie. Gdy w bazie jest już inna, niczego nie usuwa i zwraca ją.
async function deleteRecipe(r){const doc=db.doc('recipes/'+r.id),seen=JSON.stringify(tidy(r));
 for(let n=0;n<4;n++){const now=await doc.read();if(!now){await doc.refresh();return null}
  const t=tidy(now);if(JSON.stringify(t)!=seen){doc.refresh();return t}
  if(await doc.remove(now.rev))return null;
  if((await doc.read())?.rev==now.rev)throw new Error('permission denied')}
 throw Object.assign(new Error('Przepis właśnie zmienia się na innym urządzeniu. Spróbuj ponownie.'),{polish:true})}
rmDlg.addEventListener('close',()=>{if(!rmDlg.open)winShut('ask')});
rmDlg.oncancel=e=>{if(rmBusy)e.preventDefault()};
onBackdrop(rmDlg,()=>{if(!rmBusy)rmDlg.close()});
addEventListener('hashchange',()=>{if(rmDlg.open&&!rmBusy)rmDlg.close()});
// kopiuje składniki przepisu dla wybranej liczby porcji
function copyBtn(text){const b=el('button',null,{type:'button',className:'copy',ariaLabel:'Kopiuj składniki',title:'Kopiuj składniki'});let t;
 b.append(svg('svg',{viewBox:'0 0 24 24',width:22,height:22,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},
  svg('path',{class:'cp',d:'M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5'}),svg('rect',{class:'cp',x:8.5,y:8.5,width:11.5,height:11.5,rx:2}),svg('path',{class:'ok',d:'m5 12.5 4.5 4.5L19 7.5'})));
 b.onclick=async()=>{if(!await copyText(text())){say(b,'Nie udało się skopiować składników.');return}
  say(b,'Skopiowano składniki.');b.classList.add('done');clearTimeout(t);t=setTimeout(()=>b.classList.remove('done'),2000)};return b}
// wysyła nazwę przepisu i link; gdy przeglądarka nie ma okna udostępniania, kopiuje link
function shareBtn(r){const b=el('button',null,{type:'button',className:'copy round share',ariaLabel:'Udostępnij przepis',title:'Udostępnij przepis'});let t,busy=false;
 b.append(svg('svg',{viewBox:'0 0 24 24',width:22,height:22,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},
  svg('path',{class:'cp',d:'M12 15V3.5M8 7l4-3.5L16 7M8 10.5H6.5a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5.5a2 2 0 0 0-2-2H16'}),svg('path',{class:'ok',d:'m5 12.5 4.5 4.5L19 7.5'})));
 b.onclick=async()=>{if(busy)return;busy=true;const url=location.href.split('#')[0]+'#przepis-'+r.id;
  try{if(navigator.share){try{await navigator.share({title:r.name,text:r.name,url});return}catch(e){if(e.name=='AbortError')return}} // zamknięcie okna to nie błąd
   if(!await copyText(url)){say(b,'Nie udało się skopiować linku.');return}
   say(b,'Skopiowano link do przepisu.');b.classList.add('done');clearTimeout(t);t=setTimeout(()=>b.classList.remove('done'),2000)}finally{busy=false}};return b}
function favBtn(r){const b=el('button',null,{type:'button',className:'round fav',ariaLabel:'Ulubiony przepis',title:'Ulubiony przepis',ariaPressed:String(isFav(r.id))});b.dataset.id=r.id;
 b.append(svg('svg',{viewBox:'0 0 24 24',width:23,height:23,stroke:'currentColor','stroke-width':1.7,'stroke-linejoin':'round','aria-hidden':'true'},svg('path',{d:'M12 20.3 4.6 13a4.8 4.8 0 0 1 0-6.8 4.8 4.8 0 0 1 6.8 0l.6.6.6-.6a4.8 4.8 0 0 1 6.8 0 4.8 4.8 0 0 1 0 6.8z'})));
 b.onclick=()=>{setFav(b,r.id);if(isFav(r.id)&&!calm())b.firstChild.animate([{transform:'none'},{transform:'scale(1.35)'},{transform:'none'}],{duration:320})};return b}
// inne przepisy z tej samej kategorii: trzy widoczne, resztę przesuwa się w bok; kolejność zmienia się co dzień
function more(r){const a=daily(all.filter(x=>x.id!=r.id&&x.cat==r.cat)).slice(0,12);return a.length?[slider('h3','Zobacz też: '+label(r.cat),a)]:[]}
// rząd przepisów przesuwany w bok: palcem albo strzałkami
function slider(tag,title,a){const sec=el('section',null,{className:'more'}),top=el('div',null,{className:'mtop'}),row=el('div',null,{className:'mrow'}),by=k=>()=>row.scrollBy({left:k*row.clientWidth,behavior:calm()?'auto':'smooth'});
 top.append(el(tag,title,{ariaLevel:2}));
 if(a.length>3)top.append(el('button','←',{type:'button',className:'marr',ariaLabel:'Poprzednie przepisy',onclick:by(-1)}),el('button','→',{type:'button',className:'marr',ariaLabel:'Następne przepisy',onclick:by(1)}));
 row.append(...a.map(x=>{const c=card(x);c.lastChild.lastChild.textContent=x.time?x.time+' min':'';return c}));sec.append(top,row);return sec}
/* Skreślone składniki i zrobione kroki. Są zapisane w przeglądarce, wspólne dla strony przepisu i trybu gotowania, i znikają codziennie o 4:00 czasu lokalnego. */
const ODHACZONE='odhaczone';
// „dzień” zaczyna się o 4:00
const markDay=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate()-(d.getHours()<4?1:0)).toDateString()};
let marks={day:markDay(),done:{}},marksOk=true,redraw=null;
function loadMarks(){const day=markDay();let m=marks;
 if(marksOk)try{m=JSON.parse(localStorage.getItem(ODHACZONE));if(m&&m.day!=day)localStorage.removeItem(ODHACZONE)}catch(e){}
 marks=m&&m.day==day&&m.done&&typeof m.done=='object'?m:{day,done:{}}}
function saveMarks(){try{localStorage.setItem(ODHACZONE,JSON.stringify(marks));marksOk=true}catch(e){marksOk=false}}
const doneOf=id=>Array.isArray(marks.done[id])?marks.done[id]:[],isDone=(id,k)=>doneOf(id).includes(k);
function setDone(id,k,on){loadMarks();const a=doneOf(id).filter(x=>x!=k);if(on)a.push(k);if(a.length)marks.done[id]=a;else delete marks.done[id];saveMarks()}
// oznaczenie należy do treści wiersza, a nie do jego numeru, więc przetrwa dopisanie innego wiersza w przepisie
const markKeys=(kind,a)=>{const n=new Map();return a.map(l=>{const k=kind+lineKey(l),c=(n.get(k)||0)+1;n.set(k,c);return c>1?k+'#'+c:k})};
const ingKeys=r=>markKeys('s:',lines(r.ing)),stepKeys=r=>markKeys('k:',lines(r.steps));
const newDay=()=>{if(marks.day!=markDay()){loadMarks();redraw?.()}};
loadMarks();setInterval(newDay,20000);document.addEventListener('visibilitychange',newDay);addEventListener('pageshow',newDay);
addEventListener('storage',e=>{if(e.key==ODHACZONE||e.key==null){loadMarks();redraw?.()}});
// komunikat o porcjach dotyczy tylko otwartego przepisu: po zmianie widoku znika
let portionWarn='';
// wybrana liczba porcji otwartego przepisu: zostaje, gdy strona rysuje się od nowa albo karta się odświeży; znika po wyjściu z przepisu
let kept=null;try{kept=JSON.parse(sessionStorage.getItem('porcje'))}catch(e){}
function keepPortions(x){kept=x;try{if(x)sessionStorage.setItem('porcje',JSON.stringify(x));else sessionStorage.removeItem('porcje')}catch(e){}}
function page(r){
 const base=+r.serv>0?+r.serv:4,v=$('page'),ul=el('ul'),ol=el('ol'),n=el('input',null,{type:'number',min:1,value:base,id:'ps',ariaLabel:r.unit=='sztuki'?'Sztuki':'Porcje'});
 // przepis na 200 sztuk też musi dać się zwiększyć
 n.dataset.limit=Math.max(MAXN.ps,Math.ceil(base*10));
 // good: ostatnia poprawna liczba porcji. Kasowanie cyfr jej nie zmienia, bo „1” po skasowaniu z „15” to jeszcze nie wybór.
 // Autor zmienił w przepisie liczbę porcji: wybór dotyczył starej, więc zaczynamy od nowej.
 let good=kept?.id==r.id&&kept.base==base&&kept.n>=.1&&kept.n<=+n.dataset.limit?kept.n:base;n.value=good;const valid=()=>+n.value>=.1,portions=()=>valid()?+n.value:good;
 const chosen=()=>{good=+n.value;if(view=='przepis-'+r.id)keepPortions({id:r.id,base,n:good})};
 const fix=()=>{if(valid()){if(good!=+n.value)chosen();return}n.value=good;fill();if(view=='przepis-'+r.id)say(n,portionWarn='Wpisz liczbę większą od zera. Zostaje: '+String(good).replace('.',',')+'.')};
 const ik=ingKeys(r),sk=stepKeys(r),BUY='🛒 Dodaj do listy zakupów';
 const changed=()=>{buy.textContent=BUY;wipe.hidden=!doneOf(r.id).length};
 const fill=()=>ul.replaceChildren(...lines(r.ing).map((l,i)=>{const li=el('li'),lb=el('label');const box=el('input',null,{type:'checkbox',checked:isDone(r.id,ik[i])});box.onchange=()=>{setDone(r.id,ik[i],box.checked);changed()};lb.append(box,el('span',' '+amount(l,portions()/base)));li.append(lb);return li}));
 n.oninput=e=>{if(valid()&&!/^delete/.test(e.inputType||''))chosen();fill()};n.onblur=fix;
 const fillSteps=()=>{ol.replaceChildren(...lines(r.steps).map((l,i)=>{const on=isDone(r.id,sk[i]),li=el('li',null,{className:on?'done':''}),t=el('span',l);
  const lb=el('label'),box=el('input',null,{type:'checkbox',checked:on});box.onchange=()=>{setDone(r.id,sk[i],box.checked);li.classList.toggle('done',box.checked);changed()};lb.append(box,t);li.append(lb);return li}))};
 const p=el('p',r.unit=='sztuki'?'Sztuki: ':'Porcje: ');p.append(n);
 const row=el('div',null,{className:'row'});
 if(assets){row.append(el('button','Edytuj',{onclick:()=>form(r)}));
  row.append(el('button','Usuń',{onclick:()=>askDelete(r)}))}
 const buy=el('button',BUY,{onclick:()=>{fix();loadMarks();const k=portions()/base,o=others(r,k,'przepis'),add=join=>{
   const skip=ik.filter(k=>isDone(r.id,k)).length,had=shop.some(x=>x.rid==r.id);if(!toList(r,k,'przepis',join)){buy.textContent='Lista jest pełna ('+LIST_MAX+'). Usuń coś.';return}
   if(skip&&skip==ik.length){buy.textContent=had?'Wszystko skreślone, zdjęto z listy':'Wszystko skreślone, nic nie dodano';return}
   buy.textContent=(join?'Zsumowano ✓':skip?'Dodano ✓':'Dodano do listy ✓')+(skip?' Pominięte skreślone: '+skip:'');flyToCart(buy)};
  if(o.length&&ik.some(k=>!isDone(r.id,k)))askJoin([r.name],fromWhere(o),add);else add()}});
 n.addEventListener('input',()=>buy.textContent=BUY);
 const tip=el('p','Dotknij kroku, gdy go skończysz.',{className:'steptip'});
 const wipe=el('button','Wyczyść oznaczenia',{type:'button',onclick:()=>{loadMarks();delete marks.done[r.id];saveMarks();redraw()}});row.prepend(wipe);
 const copy=copyBtn(()=>{fix();return r.name+' ('+(r.unit=='sztuki'?'sztuki: ':'porcje: ')+String(portions()).replace('.',',')+')\n'+lines(r.ing).map(l=>'- '+amount(l,portions()/base)).join('\n')});
 const box=(c,...k)=>{const d=el('div',null,{className:c});d.append(...k);return d};v.replaceChildren(pic(r),box('phead',el('h1',r.name),el('p',r.time?'⏱ '+r.time+' min':''),p),box('pside',box('ping',el('h3','Składniki',{ariaLevel:2}),ul,box('buyrow',copy,buy))),box('psteps',el('h3','Przygotowanie',{ariaLevel:2}),sk.length?tip:el('p','Ten przepis nie ma jeszcze opisu przygotowania.',{className:'nosteps'}),ol,row),...more(r));
 v.querySelector('.phead').append(box('ckrow',...(sk.length?[ckBtn('👨‍🍳 Tryb gotowania',()=>cook(r),'on ckstart')]:[]),favBtn(r),shareBtn(r)));
 redraw=()=>{fill();fillSteps();changed()};redraw();
}
// osobne listy: gość i zalogowany administrator nigdy się nie mieszają
const tryb=window.shopOwner?.(),LISTA=tryb=='admin'?'zakupy-admin':'zakupy',USUNIETE=LISTA+'-usuniete';
// Baza przyjmuje 300 wpisów na konto, a leżą tam też ulubione i plan. Lista zakupów zajmuje najwyżej 200, więc na nie zawsze zostaje 100.
const LIST_MAX=200,SHOP_MAX=300;
let shop=[],ref=null;const chains={},gone=new Set();
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const stored=k=>{try{const a=JSON.parse(localStorage.getItem(k));return Array.isArray(a)?a:[]}catch(e){return []}};
// sent: ta pozycja była już na koncie (znacznik tylko na tym urządzeniu)
const readShop=()=>stored(LISTA).filter(x=>x&&typeof x.text=='string').map(x=>tryb=='admin'&&x.id&&!x.local?{...x,sent:true}:x);
shop=readShop();
shop.forEach((x,i)=>{x.from=x.from||'Dopisane';if(!x.id){x.id=newId();x.at=Date.now()+i;x.local=true}});
// Stara lista bez ID: nadane ID zapisujemy od razu, bo po powrocie do karty lista jest czytana od nowa.
if(stored(LISTA).some(x=>x&&!x.id))try{localStorage.setItem(LISTA,JSON.stringify(shop))}catch(e){}
stored(USUNIETE).forEach(id=>gone.add(id));
const syncText=t=>{if($('sync').textContent!=t)$('sync').replaceChildren(el('small',t))};
const errText=e=>window.polish?window.polish(e):'Spróbuj ponownie.';
// stan listy administratora: co jest na koncie, a co tylko na tym urządzeniu
let saveErr='',loadErr='',linkErr='',localOk=true,retryT;
function status(){
 const n=shop.filter(x=>x.local).length+gone.size;
 syncText(!localOk?'Przeglądarka blokuje zapis. Lista zniknie po zamknięciu strony'+(tryb=='admin'&&ref&&!n?', ale jest zapisana na Twoim koncie.':'.')
  :tryb!='admin'?'Lista jest zapisana na tym urządzeniu.'
  :!ref?(linkErr?'Lista jest tylko na tym urządzeniu. '+linkErr:'Łączę z Twoim kontem…')
  :n&&saveErr?'Nie zapisano na koncie (zmiany: '+n+'). Są tylko na tym urządzeniu. '+saveErr
  :n?'Zapisuję na Twoim koncie…'
  :loadErr?'Nie można wczytać listy z konta. Widzisz listę z tego urządzenia. '+loadErr
  :'Lista jest zapisana na Twoim koncie.');
}
function failed(e){const first=!saveErr;saveErr=errText(e);status();if(first)say($('sync'),'Lista nie zapisała się na koncie. Zmiana jest tylko na tym urządzeniu.');
 clearTimeout(retryT);retryT=setTimeout(flush,30000)}
function saved(){if(!shop.some(x=>x.local)&&!gone.size)saveErr='';status()}
function store(){try{localStorage.setItem(LISTA,JSON.stringify(shop));localStorage.setItem(USUNIETE,JSON.stringify([...gone].slice(-500)));localOk=true}catch(e){localOk=false}status()}
function saveShop(){store();drawShop()}
function remote(id,op){chains[id]=(chains[id]||Promise.resolve()).then(op).then(saved,failed)}
// treść pozycji bez znaczników tego urządzenia (v zostało w pozycjach zapisanych przez starszą wersję strony)
const content=({id,local,sent,v,...data})=>data;
// W trakcie zapisu druga karta mogła podmienić całą listę, więc pozycji szukamy po ID, a nie trzymamy starego obiektu.
// Inaczej zapisana zmiana dalej „czekała” i po czasie nadpisywała nowszą z innego urządzenia.
function send(x){if(!ref)return;const id=x.id,find=()=>shop.find(y=>y.id==id);remote(id,async()=>{
 const now=find()||(gone.has(id)?null:x);if(!now||!now.local)return;const data=content(now),was=JSON.stringify(data),same=y=>y&&JSON.stringify(content(y))==was;
 // pozycji usuniętej na innym urządzeniu nie przywraca samo odhaczenie; odznaczona („jednak kupić”) wraca na listę
 if(now.sent&&data.done){if(!await ref.doc(id).change(data)){const y=find();if(same(y)){shop=shop.filter(z=>z!=y);saveShop();account()}return}}
 else await ref.doc(id).set(data);
 const y=find();if(y){y.sent=true;if(same(y))delete y.local;store()}})}
// znacznik local: zmiana czeka na zapis i ma pierwszeństwo przed tym, co przyjdzie z bazy
function put(x){x.local=true;send(x)}
function erase(id){remote(id,async()=>{await ref.doc(id).delete();gone.delete(id);store()})}
function del(items){shop=shop.filter(x=>!items.includes(x));if(tryb=='admin')items.forEach(x=>{gone.add(x.id);if(ref)erase(x.id)})}
// ponawia zapisy, które się nie udały (np. bez internetu)
function flush(){clearTimeout(retryT);if(!ref){syncShop();return}shop.filter(x=>x.local).forEach(send);gone.forEach(erase)}
addEventListener('online',flush);document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();flush()}});addEventListener('pageshow',e=>{if(e.persisted)refresh()});
// ta sama lista w drugiej karcie: bierzemy jej zmiany, zamiast je nadpisać
function pull(){shop=readShop();gone.clear();stored(USUNIETE).forEach(id=>gone.add(id));drawShop();status();account()}
addEventListener('storage',e=>{if(e.key==LISTA||e.key==USUNIETE)pull()});
// Uśpiona karta mogła przegapić zmiany: po powrocie czyta listę od nowa, zanim cokolwiek zapisze. Gdy przeglądarka blokuje zapis, lista jest tylko w pamięci karty.
const refresh=()=>{if(!document.hidden&&localOk&&JSON.stringify([readShop(),stored(USUNIETE)])!=JSON.stringify([shop,[...gone].slice(-500)]))pull()};
let syncing=false;
async function syncShop(){if(tryb!='admin'||syncing||ref)return;syncing=true;try{const d=await window.claude?.use('db'),u=await window.claude?.use('user'),id=await u?.id();if(!d||!id){linkErr=d?'Zaloguj się ponownie, aby zapisać ją na koncie.':'Brak połączenia. Sprawdź internet.';status();return}
 ref=d.collection('data/users/'+id+'/lists/zakupy');linkErr='';status();
 flush();await Promise.all(Object.values(chains));
 ref.onSnapshot(s=>{loadErr='';if(s.metadata?.fromCache&&!s.docs.length)return;
  const waiting=new Map(shop.filter(x=>x.local).map(x=>[x.id,x]));
  // niepełny wpis w bazie nie może wyłączyć całej listy
  const list=s.docs.filter(d=>!gone.has(d.id)&&typeof d.data()?.text=='string').map(d=>{const mine=waiting.get(d.id);waiting.delete(d.id);return Object.assign(mine||{...d.data(),id:d.id},{sent:true})});
  shop=list.concat(...waiting.values()).sort((a,b)=>a.at-b.at);saveShop();account()},e=>{loadErr=errText(e);status()})}catch(e){linkErr=errText(e);status();clearTimeout(retryT);retryT=setTimeout(flush,30000)}finally{syncing=false}}
/* losowe składniki: 15 w lodówce, 5 w koszyku; nowe dopiero, gdy okno było zamknięte dłużej niż 10 sekund */
const HINTS=['jajka','mleko','masło','mąka','cukier','ser','twaróg','jogurt','śmietana','pomidory','ogórki','papryka','cebula','czosnek','ziemniaki','marchewka','sałata','szpinak','cukinia','brokuły','pieczarki','ryż','makaron','chleb','bułki','kurczak','łosoś','szynka','boczek','jabłka','banany','cytryny','truskawki','miód','czekolada','kakao','oliwa','olej','fasola','kukurydza','awokado','krewetki','ananas','majonez','ketchup','musztarda','koperek','słonecznik','cheddar','mozzarella','feta','dynia','orzechy','tuńczyk'],HINT_KEEP=10000;
// pool: z czego losować, has: czy składnik jest już wybrany, flip: dodaj albo usuń
function hints(title,count,pool,has,flip){const box=el('div',null,{className:'hints',hidden:true,role:'group',ariaLabel:title}),row=el('div',null,{className:'hrow'});let set=[],pins=[],closed=0;box.append(el('b',title),row);
 const same=(a,b)=>fold(a)==fold(b)||words(a).join()==words(b).join(),
  fill=()=>row.replaceChildren(...[...pins,...set.filter(x=>!pins.some(p=>same(p,x)))].map(x=>el('button',null,{type:'button',hint:x,onclick:()=>{flip(x);draw()}})));
 const draw=()=>{box.hidden=!set.length;for(const b of row.children){const on=has(b.hint);b.classList.toggle('on',on);b.ariaPressed=String(on);b.textContent=(on?'✓ ':'+ ')+b.hint}};
 // pin: wpisane ręcznie składniki stają na początku rzędu, przed wylosowanymi
 return {box,draw,pin(a){pins=a.filter((x,i)=>a.findIndex(y=>same(x,y))==i);fill();row.scrollLeft=0},shut(){closed=Date.now()},open(){if(!set.length||closed&&Date.now()-closed>HINT_KEEP){// najpierw te, których nie było w poprzednim zestawie
   set=pool().map(x=>[Math.random()+(set.includes(x)?1:0),x]).sort((a,b)=>a[0]-b[0]).slice(0,count).map(x=>x[1]);fill()}
  closed=0;draw()}}}
const ownItem=t=>shop.find(x=>!x.rid&&!x.done&&fold(x.text)==fold(t));
const cartHints=hints('Może czegoś brakuje?',5,()=>HINTS.filter(t=>!shop.some(x=>!x.done&&fold(x.text).includes(fold(t)))),t=>!!ownItem(t),t=>{const x=ownItem(t);if(x){del([x]);saveShop()}else addOwn(t)});
$('items').before(cartHints.box);
// Ten sam produkt nie wchodzi drugi raz. Jeśli był już odhaczony jako kupiony, wraca do kupienia.
function addOwn(t){if(ownItem(t)){say($('own'),'„'+t+'” już jest na liście.');return false}
 const old=shop.find(x=>!x.rid&&fold(x.text)==fold(t));if(old){old.done=false;put(old);saveShop();return true}
 if(goods().length>=LIST_MAX||shop.length>=SHOP_MAX){say($('own'),'Lista jest pełna. Zmieści się '+LIST_MAX+' pozycji.');return false}
 const x={id:newId(),from:'Dopisane',text:t,done:false,at:Date.now()};shop.push(x);put(x);saveShop();return true}
// Ulubione (pole fav: ID przepisu) i plan tygodnia (plan: dzień, dish: ID przepisu) leżą w tym samym miejscu co lista zakupów, więc tak samo zapisują się na koncie i czekają na internet.
// Lista zakupów pokazuje i czyści tylko goods().
const FULL_SHOP='Nie ma już miejsca. Usuń coś z ulubionych, planu albo listy zakupów.',goods=()=>shop.filter(x=>!x.fav&&!x.plan),favs=()=>[...new Set(shop.filter(x=>x.fav).sort((a,b)=>b.at-a.at).map(x=>x.fav))].map(id=>all.find(r=>r.id==id)).filter(Boolean);
const isFav=id=>shop.some(x=>x.fav==id);
function setFav(b,id){const old=shop.filter(x=>x.fav==id);
 if(old.length)del(old);else{if(shop.length>=SHOP_MAX){say(b,FULL_SHOP);return}
  const x={id:newId(),fav:id,from:'Ulubione',text:'',done:false,at:Date.now()};shop.push(x);put(x)}
 saveShop();say(b,old.length?'Usunięto z ulubionych.':tryb=='admin'?'Dodano do ulubionych.':'Dodano do ulubionych na tym urządzeniu.')}
let favSeen='';
// serduszko na otwartym przepisie, ulubione i plan nadążają za zmianami z innych urządzeń i kart
function drawFavs(){const b=$('page').querySelector('.fav');if(b)b.ariaPressed=String(isFav(b.dataset.id));
 const sig=shop.filter(x=>x.fav||x.plan).map(x=>x.id).sort().join();if(sig==favSeen)return;favSeen=sig;if(!ready)return;if(view=='ulubione'||view=='plan')draw();else if(homeView())sections()}
// produkty, które są na liście więcej niż raz; działa dopiero, gdy wczyta się porównywanie nazw (niżej)
let doubles=()=>new Set();
function drawShop(){drawFavs();cartHints.draw();const shop=goods(),left=shop.filter(x=>!x.done).length;if(left>+$('count').textContent&&!calm())$('count').animate([{transform:'none'},{transform:'scale(1.6)'},{transform:'none'}],{duration:380,delay:$('page').hidden?0:520});$('count').textContent=left;$('count').hidden=!left;
 const name=x=>x.from||'Dopisane',key=x=>x.rid?'id '+x.rid:'nazwa '+name(x),own=x=>!x.rid&&name(x)=='Dopisane',
  // własne produkty są na górze, pod napisem „Dopisane”
  groups=[...new Set([...shop.filter(own),...shop].map(key))];
 const twice=doubles(shop.filter(x=>!x.done)),back=focusSpot();
 $('items').replaceChildren(...(shop.length?groups.flatMap(g=>{const ul=el('ul'),items=shop.filter(x=>key(x)==g);ul.append(...items.map(x=>{const again=twice.has(x),li=el('li',null,{className:again?'twice':''}),lb=el('label'),box=el('input',null,{type:'checkbox',checked:x.done});li.dataset.id=x.id;if(again)box.ariaLabel=x.text+', powtarza się na liście';box.onchange=()=>{x.done=box.checked;put(x);saveShop()};
  lb.append(box,el('span',x.text));li.append(lb,el('button','✕',{ariaLabel:'Usuń '+x.text,onclick:()=>{del([x]);saveShop()}}));return li}));return [el('h3',name(items[0])),ul]}):[el('p','Lista jest pusta. Otwórz przepis i dodaj składniki albo dopisz produkt powyżej.')]));back()}
// Lista rysuje się od nowa po każdej zmianie. Przy obsłudze klawiaturą fokus wraca na to samo miejsce, a po usunięciu na sąsiedni produkt.
function focusSpot(){const f=document.activeElement,li=f?.closest?.('#items li');if(!li||document.documentElement.classList.contains('tap'))return ()=>{};
 const at=[...$('items').querySelectorAll('li')].indexOf(li),id=li.dataset.id,kind=f.tagName;
 return ()=>{const a=[...$('items').querySelectorAll('li')],to=a.find(x=>x.dataset.id==id)||a[Math.min(at,a.length-1)];if(to)to.querySelector(kind).focus({preventScroll:true});else{$('items').tabIndex=-1;$('items').focus({preventScroll:true})}}}
// Lista na cały ekran (#zakupy). To ta sama lista co w wysuwanym panelu, tylko przeniesiona na stronę.
let shopFrom=null;
// Przy wychodzeniu odjeżdża w prawo kopia listy, a pod nią jest już poprzednia strona. Kopia stoi na końcu dokumentu, więc $() dalej znajduje oryginały.
function shopLeave(){if(calm())return;const c=el('div',null,{className:'shop shopout',inert:true,ariaHidden:'true'}),m=el('div');
 m.append($('head').cloneNode(true),$('cartin').cloneNode(true));c.append(m);document.body.append(c);c.scrollTop=pos.zakupy||0;
 const a=c.animate([{transform:'none'},{transform:'translateX(calc(100% + 30px))'}],{duration:380,easing:'cubic-bezier(.4,0,.7,.6)',fill:'forwards'});a.onfinish=a.oncancel=()=>c.remove()}
// Przy wchodzeniu panel rozszerza się do lewej krawędzi. Lista jest już na stronie, a poprzednią stronę udaje jej kopia, którą krawędź panelu zasłania.
let shopFx=[];
const shopStop=()=>{for(const x of shopFx.splice(0))x.cancel?x.cancel():x.remove()};
function shopEnter(){const c=$('cart'),t=$('cartfull').firstChild,rng=document.createRange();rng.selectNodeContents(t);
 const from=c.getBoundingClientRect(),head=rng.getBoundingClientRect(),size=parseFloat(getComputedStyle($('cartfull')).fontSize),ink=getComputedStyle($('cartfull')).color,card=getComputedStyle(c).backgroundColor,H=innerHeight,
  old=el('div',null,{className:'shopold',inert:true,ariaHidden:'true'}),edge=el('i'),page=el('div');
 page.append(document.querySelector('main').cloneNode(true),...[...document.querySelectorAll('body>.corner')].map(x=>x.cloneNode(true)));old.append(edge,page);document.body.append(old);page.scrollTop=pos[shopFrom]||0;shopFx.push(old);
 // dopiero gdy strona z listą jest już narysowana, wiadomo, dokąd wszystko ma dojechać
 queueMicrotask(()=>{const main=document.querySelector('main'),h=$('h'),to=$('cartin').getBoundingClientRect().left,dx=from.left+21-to,hb=h.getBoundingClientRect(),k=size/parseFloat(getComputedStyle(h).fontSize),
   cut=(x,r)=>`path("M0 0H${x+r}A${r} ${r} 0 0 0 ${x} ${r}V${H-r}A${r} ${r} 0 0 0 ${x+r} ${H}H0Z")`,go=(e,...k)=>{const m=e.animate(k,{duration:420,easing:'cubic-bezier(.3,.7,.2,1)',fill:'backwards'});shopFx.push(m);return m};
  go(page,{clipPath:cut(from.left,24)},{clipPath:cut(-3,0)}).onfinish=shopStop;go(edge,{clipPath:cut(from.left+3,21)},{clipPath:cut(0,0)});
  go(main,{transform:`translateX(${dx}px)`},{transform:'none'});go(document.body,{backgroundColor:card},{backgroundColor:getComputedStyle(document.body).backgroundColor});
  go(h,{transformOrigin:'0 50%',transform:`translate(${head.left-hb.left-dx}px,${(head.top+head.bottom-hb.top-hb.bottom)/2}px) scale(${k})`,color:ink},{transformOrigin:'0 50%',transform:'none',color:getComputedStyle(h).color});
  go($('shopback'),{opacity:0},{opacity:0,offset:.9},{opacity:1})})}
function shopPage(){const on=view=='zakupy',box=$('cartin');if(!on)shopStop();else if($('cart').open&&!calm()&&box.parentNode==$('cart'))shopEnter();if(!on&&box.parentNode==$('list'))shopLeave();document.body.classList.toggle('shop',on);$('shopback').hidden=!on;
 if(on==(box.parentNode==$('list')))return;
 if(on){if($('cart').open)$('cart').close();$('list').replaceChildren(box);cartHints.open()}else{cartHints.shut();$('cart').append(box)}}
$('cartfull').onclick=()=>{shopFrom=view;go('zakupy')};
$('shopback').onclick=()=>{if(shopFrom==null)go('');else history.back()};
$('cartbtn').onclick=()=>{drawShop();cartHints.open();$('cart').showModal();winOpen('cart')};$('cartclose').onclick=()=>closeCart();
// lista wysuwa się w prawo i dopiero potem zamyka
let cartOut=null;
function closeCart(x=0){const c=$('cart');if(!c.open||cartOut)return;if(calm()){c.close();return}
 c.classList.add('out');cartOut=c.animate([{transform:x?`translateX(${x}px)`:'none'},{transform:'translateX(100%)'}],{duration:x?200:280,easing:x?'ease-out':'cubic-bezier(.4,0,.8,.4)',fill:'forwards'});cartOut.onfinish=()=>c.close()}
$('cart').addEventListener('close',()=>{cartHints.shut();cartOut?.cancel();cartOut=null;$('cart').classList.remove('out','swiped','drag');winShut('cart')});
$('cart').addEventListener('cancel',e=>{if(e.target==$('cart')&&!calm()){e.preventDefault();closeCart()}});
onBackdrop($('cart'),()=>closeCart());
$('addform').onsubmit=e=>{e.preventDefault();const t=$('own').value.trim();if(t&&addOwn(t)){$('own').value='';drawTips()}};
/* podpowiedzi przy dopisywaniu: popularne produkty i składniki z zapisanych przepisów */
const PRODUCTS=[...HINTS,'ser żółty','ser biały','serek wiejski','mascarpone','parmezan','kefir','maślanka','śmietanka 30%','żółtka','margaryna','smalec','indyk','wołowina','wieprzowina','mięso mielone','schab','kiełbasa','parówki','kabanosy','pasztet','dorsz','makrela','śledzie','por','pietruszka','seler','buraki','kapusta','kapusta kiszona','kalafior','bakłażan','rzodkiewka','szczypiorek','rukola','bataty','imbir','groszek','fasolka szparagowa','ciecierzyca','soczewica','oliwki','kapary','pomidory suszone','passata pomidorowa','koncentrat pomidorowy','gruszki','śliwki','winogrona','pomarańcze','mandarynki','limonki','borówki','maliny','wiśnie','brzoskwinie','arbuz','mango','kiwi','rodzynki','żurawina','migdały','sezam','wiórki kokosowe','mleko kokosowe','kasza gryczana','kasza jaglana','kasza manna','płatki owsiane','bułka tarta','tortilla','drożdże','proszek do pieczenia','soda oczyszczona','cukier puder','cukier waniliowy','budyń','galaretka','żelatyna','dżem','masło orzechowe','sól','pieprz','cynamon','oregano','bazylia','kurkuma','curry','papryka słodka','liść laurowy','ziele angielskie','przyprawa do pierników','ocet','sos sojowy','chrzan','bulion','miso','nori','kawa','herbata','woda','sok','piwo','wino','lody','chipsy','mięta','natka pietruszki','pasta tahini','sos rybny','sos tatarski','sos cezar','ocet ryżowy','orzeszki ziemne','mrożone warzywa','masa krówkowa','kiełki','tofu','wasabi','przecier pomidorowy','papier toaletowy','ręczniki papierowe'];
// z przepisów bierzemy linie bez ilości na początku („Ryż do sushi”); przy ilości nazwa jest odmieniona („300 g masła”)
function known(){const out=new Map(PRODUCTS.map(p=>[fold(p),p]));
 for(const r of all)for(const l of lines(r.ing)){if(/^\s*([\d½¼¾⅓⅔]|pół\s)/i.test(l))continue;
  const n=l.replace(/\([^)]*\)/g,' ').replace(/\s\d[\d.,]*\s*(g|kg|dag|ml|l|%|szt\.?)?(?=\s|$)/gi,' ').replace(/\s+/g,' ').trim();if(n.length<3||n.length>40)continue;
  const name=n[0].toLowerCase()+n.slice(1);if(!out.has(fold(name)))out.set(fold(name),name)}
 return [...out.values()]}
const tips=el('div',null,{id:'tips',hidden:true,role:'group',ariaLabel:'Podpowiedzi'});$('addform').append(tips);$('own').autocomplete='off';
let tipPool=[];
// najpierw nazwy zaczynające się od wpisanych liter, potem te, w których zaczyna się od nich dalsze słowo
function match(pool,text,max){const t=text.trim().toLowerCase(),q=fold(t),same=n=>n.toLowerCase().startsWith(t)?0:1,at=n=>{const f=fold(n);return f.startsWith(q)?0:f.includes(' '+q)?1:2};
 return q?pool.filter(n=>at(n)<2&&fold(n)!=q).sort((x,y)=>at(x)-at(y)||same(x)-same(y)||x.length-y.length||x.localeCompare(y,'pl')).slice(0,max):[]}
function drawTips(){const v=$('own').value,amt=v.match(/^\s*[\d.,\/½¼¾⅓⅔]+\s*((kg|g|dag|ml|l|szt|opak)\.?\s+)?/i)?.[0]||'',a=match(tipPool,v.slice(amt.length),6);
 tips.hidden=!a.length||!$('addform').contains(document.activeElement);
 tips.replaceChildren(...a.map(n=>{const on=!!ownItem(amt+n),b=el('button',null,{type:'button',disabled:on,onclick:()=>{if(addOwn((amt+n).trim())){$('own').value='';$('own').focus();drawTips()}}});b.append(el('span',n),el('small',on?'✓ na liście':'+'));return b}))}
$('own').onfocus=()=>{tipPool=known();drawTips()};$('own').oninput=drawTips;
// dotknięcie podpowiedzi nie zamyka klawiatury, można dodawać kolejne produkty
tips.onmousedown=e=>e.preventDefault();
$('addform').addEventListener('focusout',e=>{if(!$('addform').contains(e.relatedTarget))tips.hidden=true});
$('addform').addEventListener('keydown',e=>{if(tips.hidden)return;if(e.key=='Escape'){e.preventDefault();e.stopPropagation();$('own').focus();tips.hidden=true;return}
 if(e.key!='ArrowDown'&&e.key!='ArrowUp')return;e.preventDefault();const a=[$('own'),...tips.querySelectorAll('button:not(:disabled)')],i=a.indexOf(document.activeElement);a[(Math.max(i,0)+(e.key=='ArrowDown'?1:a.length-1))%a.length].focus()});
$('clearDone').onclick=()=>{del(goods().filter(x=>x.done));saveShop()};
$('clearAll').onclick=()=>{const n=goods().length;if(n)askSure('Wyczyścić listę?','Z listy zakupów znikną wszystkie produkty ('+n+'). Tego nie da się cofnąć.','Wyczyść listę',()=>{del(goods());saveShop();rmDlg.close()})};
drawShop();status();syncShop();
const F={name:'en',cat:'ec',time:'et',serv:'es',unit:'eu',ing:'ei',steps:'ep'};
// draft: jedno otwarcie formularza. Ponowny zapis po błędzie nie tworzy drugiego przepisu ani drugiego pliku zdjęcia.
let draft=null;
// Komunikat w formularzu. bad: coś poszło nie tak, więc jest w czerwonej ramce; fields: pola do poprawienia.
function note(t,bad=false,...fields){$('em').textContent=t;$('em').classList.toggle('bad',bad);
 for(const i of Object.values(F))if(fields.includes(i))$(i).setAttribute('aria-invalid','true');else $(i).removeAttribute('aria-invalid');
 if(bad)$('save').scrollIntoView({block:'nearest'})}
function form(r){cur=r;draft={id:r?r.id:'r'+Date.now(),key:'szkic-'+(r?r.id:readDraft('szkic-nowy')?'nowy':lostDraft()||'nowy'),file:null,img:'',noimg:false,base:r?tidy(r):null,revs:[]};
 $('ec').replaceChildren(el('option','Wybierz kategorię',{value:''}),...[...new Set([...BASE,...all.map(x=>x.cat)])].map(c=>el('option',c,{value:c})));
 for(const k in F)$(F[k]).value=r?r[k]||'':k=='serv'?4:'';if(!$('eu').value)$('eu').value='porcje';$('ef').value='';note('');formStart=formText();formRestore();drawCat();drawTime();drawServ();drawPhoto();addEventListener('beforeunload',formLeave);$('edit').showModal();winOpen('edit')}
// Niezapisany przepis nie znika bez pytania. formStart: treść po otwarciu albo po ostatnim zapisie; null, gdy formularz wolno zamknąć.
let formStart=null,formAsking=false;
const formText=()=>JSON.stringify([...Object.values(F).map(i=>[$(i).value,$(i).validity.badInput]),[...$('ef').files].map(f=>[f.name,f.size,f.lastModified])]),unsaved=()=>formStart!=null&&(formText()!=formStart||draft.noimg);
const formLeave=e=>{if(unsaved()){e.preventDefault();e.returnValue=''}};
// Szkic na tym urządzeniu: telefon może zamknąć kartę bez ostrzeżenia. Bez zdjęcia, bo pliku nie da się tu odłożyć.
const readDraft=k=>{try{const d=JSON.parse(localStorage.getItem(k));return d&&d.id&&d.v?d:null}catch(e){return null}};
// szkic przepisu, który tymczasem usunięto na innym urządzeniu: „Edytuj” już nie ma, więc wraca w „Dodaj przepis”
function lostDraft(){if(!ready)return '';try{for(const k of Object.keys(localStorage))if(k.startsWith('szkic-')&&k!='szkic-nowy'&&readDraft(k)&&!all.some(r=>'szkic-'+r.id==k))return k.slice(6)}catch(e){}return ''}
function dropDraft(d){if(readDraft(d.key)?.id==d.id)try{localStorage.removeItem(d.key)}catch(e){}}
function keepDraft(){if(formStart==null)return;if(!unsaved()){dropDraft(draft);return}
 const v={};for(const k in F)v[k]=$(F[k]).value;
 try{localStorage.setItem(draft.key,JSON.stringify({id:draft.id,start:formStart,at:Date.now(),photo:!!$('ef').files.length,img:cur?.img||'',noimg:draft.noimg,base:draft.base,revs:draft.revs,v}))}catch(e){}}
function formRestore(){const d=readDraft(draft.key),editing=!!cur;if(!d)return;
 // nowy przepis zachowuje swoje ID, więc ponowny zapis nie tworzy duplikatu
 if(!cur){draft.id=d.id;if(d.img)cur={img:d.img}}
 draft.noimg=!!(d.noimg&&cur?.img);
 // zmiany z innych urządzeń liczymy od wersji, od której zaczął się szkic
 if(Array.isArray(d.revs))draft.revs=d.revs;
 if(d.base)draft.base=tidy(d.base);else if(cur&&d.start)try{const v=JSON.parse(d.start),b={img:d.img};Object.keys(F).forEach((k,i)=>b[k]=v[i][0]);draft.base=tidy(b)}catch(e){}
 for(const k in F)if(typeof d.v[k]=='string')$(F[k]).value=k=='cat'?RENAMED[d.v[k]]||d.v[k]:d.v[k];
 if(!unsaved()&&!d.photo){dropDraft(draft);return}
 $('em').textContent='Przywrócono niezapisany tekst ('+new Date(d.at).toLocaleString('pl-PL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+').'+(d.photo?' Zdjęcie wybierz jeszcze raz.':'')+(!editing&&draft.key!='szkic-nowy'?' Ten przepis usunięto na innym urządzeniu.':d.start!=formStart&&editing?' Od tego czasu przepis się zmienił. Przy zapisie sprawdzę, czy nic nie zginie.':'')}
for(const t of ['input','change'])$('edit').addEventListener(t,keepDraft);
// Kategoria: wartość trzyma ukryta lista #ec, a wybiera się ją w okienku z kafelkami
const IKONY={Śniadanie:'🍳',Obiad:'🍝',Kolacja:'🥪','Kuchnia azjatycka':'🍣','Fast food':'🍔',Zupy:'🍲',Sałatki:'🥗',Przekąski:'🥨','Ciasta i desery':'🍰',Drinki:'🍹',Inne:'🧂'};
const catIcon=c=>el('i',IKONY[c]||'🍽️',{ariaHidden:'true'}),arrows=(...d)=>svg('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},...d.map(d=>svg('path',{d})));
// zmiana wartości ze skryptu ma działać tak jak wpisana ręcznie: zapisuje szkic i zdejmuje czerwoną ramkę
function setField(id,v){if($(id).value==v)return;$(id).value=v;for(const t of ['input','change'])$(id).dispatchEvent(new Event(t,{bubbles:true}))}
function drawCat(){const c=$('ec').value;$('ecb').replaceChildren(...(c?[catIcon(c),c]:['Wybierz kategorię']),arrows('M7 10l5 5 5-5'))}
$('ecb').onclick=()=>{const c=$('ec').value;$('ksl').replaceChildren(...[...$('ec').options].filter(o=>o.value).map(({value:v})=>{const b=el('button',null,{type:'button',className:v==c?'on':'',ariaPressed:String(v==c),onclick:()=>{setField('ec',v);drawCat();$('ks').close()}});b.append(catIcon(v),el('span',v));return b}));$('ks').showModal();($('ksl').querySelector('.on')||$('ksl').firstChild).focus()};
$('ksx').onclick=()=>$('ks').close();onBackdrop($('ks'),()=>$('ks').close());
// Czas: na komputerze wpisywany, na telefonie ustawiany kółkami. Minuty trzyma pole #et.
let timeBox=null,timeDone=null;
const timeText=m=>[m>=60?Math.floor(m/60)+' godz':'',m%60?m%60+' min':''].filter(Boolean).join(' ');
function drawTime(){timeBox?.remove();timeBox=timeDone=null;const touch=matchMedia('(pointer:coarse)').matches,b=$('etb');$('et').hidden=$('etm').hidden=touch;b.hidden=!touch;b.ariaExpanded='false';
 b.replaceChildren(timeText(+$('et').value)||'Ustaw czas',arrows('M8 9.5 12 5.5l4 4M8 14.5l4 4 4-4'))}
$('etb').onclick=()=>{const b=$('etb'),was=Math.max(0,Math.round(+$('et').value||0)),h=Math.floor(was/60),box=el('div',null,{className:'kbox'}),tw=el('div',null,{className:'tw',role:'group',ariaLabel:'Czas'});
 // bez ruszenia kółek zostaje dokładnie to, co było; zero oznacza brak czasu
 const read=()=>{if(timeBox!=box)return;const m=wh.value*60+wm.value;if(m!=was||touched){touched=true;setField('et',m?String(m):'')}};let touched=false;
 const wh=wheel('Godziny','godz',Math.max(24,h+1),h,null,read),wm=wheel('Minuty','min',60,was%60,null,read);
 timeBox=box;timeDone=read;tw.append(wh.box,wm.box);box.append(tw);b.after(box);b.hidden=true;b.ariaExpanded='true';wm.box.firstChild.focus({preventScroll:true});
 if(!calm()){const o={duration:220,easing:'cubic-bezier(.2,.8,.2,1)'};box.animate([{height:'44px'},{height:'112px'}],o);tw.animate([{transform:'translateY(-34px)'},{transform:'none'}],o)}
 // dotknięcie środkowego wiersza zwija kółka, a sąsiedniego ustawia go na środku; przeciąganie myszką to nie dotknięcie
 let y=0,mouse=false;tw.addEventListener('pointerdown',e=>{y=e.clientY;mouse=e.pointerType=='mouse'});
 tw.addEventListener('click',e=>{if(Math.abs(e.clientY-y)>4)return;const r=tw.getBoundingClientRect(),k=Math.round((e.clientY-r.top-r.height/2)/WH);if(!k)shutTime(true);else if(!mouse)(wh.box.contains(e.target)?wh:wm).step(k)});
 // przed kółkiem, bo tam Enter włącza minutnik
 box.addEventListener('keydown',e=>{if(!['Enter',' ','Escape'].includes(e.key))return;e.preventDefault();e.stopPropagation();shutTime(true)},true)};
function shutTime(focus){if(!timeBox)return;const h=timeBox.offsetHeight;timeDone();drawTime();if(focus)$('etb').focus({preventScroll:true});
 if(!calm())$('etb').animate([{height:h+'px',lineHeight:h-4+'px'},{height:'44px',lineHeight:'40px'}],{duration:180,easing:'ease-out'})}
// Ile wychodzi: gotowe liczby, a pole #es pokazuje się w miejscu „Inna”. Porcje albo sztuki trzyma ukryta lista #eu.
const ILE=['1','2','4','6','8','12'].map(n=>el('button',n,{type:'button',onclick:()=>{setField('es',n);drawServ()}})),JEDN=[...$('eu').options].map(o=>el('button',o.textContent,{type:'button',onclick:()=>{setField('eu',o.value);drawServ()}}));
$('esn').prepend(...ILE);$('eub').append(...JEDN);
// w trakcie wpisywania pole zostaje: „12” może być początkiem „120”
function drawServ(other=document.activeElement==$('es')){const v=$('es').value,on=(b,x)=>{b.classList.toggle('on',x);b.ariaPressed=String(x)};
 other=other||$('es').validity.badInput||!!v&&!ILE.some(b=>b.textContent==v);
 for(const b of ILE)on(b,!other&&b.textContent==v);$('eso').hidden=other;$('es').hidden=!other;JEDN.forEach((b,i)=>on(b,$('eu').selectedIndex==i))}
$('eso').onclick=()=>{drawServ(true);$('es').focus();$('es').select()};
// Dotknięcie czegokolwiek innego w formularzu zwija kółka. Dopiero „click”, bo wcześniej przycisk uciekłby spod palca.
$('edit').addEventListener('click',e=>{if(timeBox&&!timeBox.contains(e.target))shutTime()},true);
// poprawione pole traci czerwoną ramkę, a komunikat znika razem z ostatnią
$('edit').addEventListener('input',e=>{if(!e.target.matches('[aria-invalid]'))return;e.target.removeAttribute('aria-invalid');if(!$('edit').querySelector('[aria-invalid]'))note('')});
// Zdjęcie w formularzu. draft.noimg: zdjęcie ma zniknąć z przepisu przy zapisie; wybrany plik ma pierwszeństwo.
// Usuwamy tylko powiązanie z przepisem, sam plik zostaje w magazynie.
let picked=null,pickedUrl='';
function dropPicked(){if(pickedUrl)URL.revokeObjectURL(pickedUrl);picked=null;pickedUrl=''}
function drawPhoto(){const f=$('ef').files[0],old=cur?.img||'',off=!f&&draft.noimg;if(f!==picked){dropPicked();if(f){picked=f;pickedUrl=URL.createObjectURL(f)}}
 $('foto').hidden=!f&&!old;$('foto').classList.toggle('off',off);if($('foto').hidden){$('fotoi').removeAttribute('src');return}
 const src=f?pickedUrl:window.photoUrl(old);if($('fotoi').getAttribute('src')!=src)$('fotoi').src=src;
 $('fotot').textContent=f?'Wybrane zdjęcie':off?'Zdjęcie zniknie z przepisu po zapisaniu.':'Obecne zdjęcie';$('fotob').textContent=f?'Cofnij wybór':off?'Przywróć zdjęcie':'Usuń zdjęcie'}
$('ef').addEventListener('change',drawPhoto);
$('fotob').onclick=()=>{if($('ef').files.length)$('ef').value='';else draft.noimg=!draft.noimg;drawPhoto();keepDraft();if($('foto').hidden)$('ef').focus()};
// w trakcie zapisu nie można zmienić decyzji o usunięciu zdjęcia
const saving=on=>{$('save').disabled=$('fotob').disabled=on};
// keep: trwa zapis, więc szkic zniknie dopiero wtedy, gdy zapis się uda
function formShut(keep){if(keep!==true&&draft)dropDraft(draft);formStart=null;if(formAsking)rmDlg.close();if($('ks').open)$('ks').close();$('edit').close()}
function formClose(){if(!unsaved()){formShut();return}if(rmDlg.open)return;
 const busy=$('save').disabled;formAsking=true;
 askSure(busy?'Zamknąć podczas zapisywania?':'Odrzucić zmiany?',busy?'Przepis właśnie się zapisuje. Jeśli zapis się nie uda, wpisany tekst wróci po ponownym otwarciu formularza.':'Wpisany tekst nie jest zapisany i przepadnie.',busy?'Zamknij':'Odrzuć zmiany',()=>formShut(busy&&$('save').disabled),'Wróć')}
rmDlg.addEventListener('close',()=>{if(!rmDlg.open)formAsking=false});
$('cancel').onclick=formClose;
// drugi Esc z rzędu przeglądarka zamyka bez pytania strony, dlatego łapiemy sam klawisz
$('edit').addEventListener('keydown',e=>{if(e.key=='Escape'&&!e.isComposing){e.preventDefault();formClose()}});
// „Wstecz” na telefonie; zamknięcie okna wyboru zdjęcia też wysyła „cancel”, ale nie dotyczy formularza
$('edit').addEventListener('cancel',e=>{if(e.target==$('edit')){e.preventDefault();formClose()}});
$('edit').addEventListener('close',e=>{if($('edit').open)return; // spóźnione zdarzenie, formularz otwarto już ponownie
 if(unsaved()){e.stopImmediatePropagation();$('edit').showModal();formClose();return}formStart=null;dropPicked();removeEventListener('beforeunload',formLeave);winShut('edit')});
// Ten sam przepis zmieniony na dwóch urządzeniach. Porównujemy trzy wersje: od której zaczęto (base), z bazy i z formularza.
// Porcje i składniki idą razem, bo ilości dotyczą konkretnej liczby porcji.
const PARTS=[['nazwę',['name']],['kategorię',['cat']],['czas',['time']],['porcje lub składniki',['serv','unit','ing']],['przygotowanie',['steps']],['zdjęcie',['img']]];
const changedParts=(a,b)=>PARTS.filter(p=>p[1].some(k=>a[k]!=b[k]));
const showParts=(p,t)=>p.flatMap(([n,ks])=>[el('b','Tam zmieniono '+n+':'),el('p',ks[0]=='img'?t.img?'inne zdjęcie':'bez zdjęcia':ks[0]=='serv'?(t.unit=='sztuki'?'Sztuki: ':'Porcje: ')+(t.serv||'brak')+'\n'+(t.ing||'(bez składników)'):t[ks[0]]||'(puste)')]);
function tidy(d){const r=clean(d);delete r.id;for(const k in r)r[k]=r[k].replace(/\r\n?/g,'\n').trim();r.unit=r.unit||'porcje';return r}
async function saveRecipe(mine,r){const doc=db.doc('recipes/'+mine.id);
 for(let n=0;n<4;n++){const now=await doc.read(),out={...r},added=[],clash=[],rev=newId();
  if(now){const t=tidy(now);
   // poprzedni zapis z tego formularza doszedł, choć odpowiedź nie wróciła
   if(now.rev&&mine.revs.includes(now.rev))mine.base=t;
   for(const p of PARTS){const base=mine.base,moved=k=>!base||t[k]!=base[k];if(!p[1].some(moved)||p[1].every(k=>t[k]==r[k]))continue;
    if(base&&p[1].every(k=>r[k]==base[k])){for(const k of p[1])out[k]=t[k];added.push(p)}else clash.push(p)}
   if(clash.length&&mine.over!=JSON.stringify(t))throw Object.assign(new Error('Na innym urządzeniu zmieniono: '+clash.map(p=>p[0]).join(', ')+'.'),{polish:true,clash,theirs:t})}
  else if(mine.base&&!mine.again)throw Object.assign(new Error('Ten przepis usunięto na innym urządzeniu.'),{polish:true,clash:[]});
  mine.revs=[...mine.revs.slice(-9),rev];if(draft===mine)keepDraft();
  if(now?await doc.replace({...out,rev},now.rev):await doc.create({...out,rev}))return {out,added};
  // nic nie zapisano, a wersja jest ta sama: to nie cudza zmiana, tylko brak uprawnień
  if(now&&(await doc.read())?.rev==now.rev)throw new Error('permission denied')}
 throw Object.assign(new Error('Ten przepis właśnie zmienia się na innym urządzeniu. Spróbuj ponownie.'),{polish:true})}
function askClash(mine,e){formAsking=true;const t=e.theirs;
 if(!t){askSure('Przepis usunięto na innym urządzeniu','Twoja wersja nie jest zapisana. Możesz dodać ten przepis ponownie.','Dodaj ponownie',()=>{mine.again=true;rmDlg.close();$('save').click()},'Wróć');return}
 askSure('Przepis zmieniono na innym urządzeniu','Twoja wersja nie jest jeszcze zapisana. Jeśli ją zapiszesz, zastąpi to, co jest poniżej.','Zapisz moją wersję',()=>{mine.over=JSON.stringify(t);rmDlg.close();$('save').click()},'Wróć',showParts(e.clash,t))}
$('save').onclick=async()=>{
 const r={img:draft.noimg?'':cur?.img||''},mine=draft,sent=formText();for(const k in F)r[k]=$(F[k]).value.trim();
 if(!r.name){note('Wpisz nazwę przepisu.',true,'en');return}
 for(const [i,t] of [['et','Czas'],['es','Liczba porcji albo sztuk']])if($(i).validity.badInput||$(i).value&&!(+$(i).value>0)){note(t+': wpisz liczbę większą od zera.',true,i);return}
 if(!r.cat){note('Wybierz kategorię.',true,'ec');return}
 // pusty przepis zapisujemy dopiero po potwierdzeniu; o to, czego brakowało już wcześniej, nie pytamy przy każdej edycji
 const bare=[['ing','składników'],['steps','przygotowania']].filter(([k])=>!r[k]&&(!mine.base||mine.base[k])).map(x=>x[1]).join(' i ');
 if(bare&&mine.bare!=bare){formAsking=true;note('Nie zapisano: przepis nie ma '+bare+'.',true,...['ing','steps'].filter(k=>!r[k]&&(!mine.base||mine.base[k])).map(k=>F[k]));
  askSure('Zapisać bez '+bare+'?','Przepis nie ma jeszcze '+bare+'. Możesz to uzupełnić teraz albo później.','Zapisz mimo to',()=>{mine.bare=bare;rmDlg.close();$('save').click()},'Wróć');return}
 saving(true);note('Zapisuję…');
 try{const f=$('ef').files[0];
  if(f){if(mine.file!==f){mine.img=(await assets.upload(await shrink(f))).id;mine.file=f}r.img=mine.img}
  const {out,added}=await saveRecipe(mine,r);if(draft!==mine||!$('edit').open||formText()==sent)dropDraft(mine);if(draft===mine&&$('edit').open){
   // coś dopisano w trakcie zapisywania: formularz zostaje otwarty
   if(formText()!=sent){formStart=sent;cur={...out,id:mine.id};mine.noimg=false;const was=mine.base;mine.base=tidy(out);
    // części z innego urządzenia wpisujemy do formularza, chyba że w trakcie zapisu ktoś je tu zmienił: wtedy następny zapis zapyta
    for(const [,ks] of added)if(ks[0]!='img'){if(ks.every(k=>$(F[k]).value.trim()==r[k]))for(const k of ks)$(F[k]).value=out[k];else for(const k of ks)mine.base[k]=was[k]}
    drawCat();drawTime();drawServ();drawPhoto();keepDraft();if(formAsking)rmDlg.close();note('Zapisano, ale bez ostatnich zmian. Zapisz jeszcze raz.');saving(false);return}
   formShut()}
  if(added.length)say($('page'),'Zapisano przepis „'+out.name+'”. Zachowano zmiany z innego urządzenia: '+added.map(p=>p[0]).join(', ')+'.',9000);else say($('page'),'Zapisano przepis „'+out.name+'”.')}
 catch(e){if(e.clash)db.doc('recipes/'+mine.id).refresh();const t='Nie zapisano: '+errText(e);if(draft===mine&&$('edit').open){if(formAsking)rmDlg.close();note(t,true);if(e.clash)askClash(mine,e)}else say($('page'),'„'+r.name+'”. '+t+(e.clash?' Twój tekst wróci po ponownym otwarciu formularza.':''),e.clash?9000:3000,true)}
 saving(false)};
$('q').oninput=()=>{if(view){typing=true;go('')}render();drawRecent()};
/* ostatnio wyszukiwane: pięć haseł, tylko w tej przeglądarce */
const RECENT='ostatnie-szukane',recent=el('div',null,{id:'recent',hidden:true,role:'group',ariaLabel:'Ostatnio wyszukiwane'}),recents=()=>stored(RECENT).filter(x=>typeof x=='string').slice(0,5);
document.querySelector('nav').append(recent);
function keepRecent(a){try{if(a.length)localStorage.setItem(RECENT,JSON.stringify(a.slice(0,5)));else localStorage.removeItem(RECENT)}catch(e){}}
// zapisujemy gotowe hasło, które coś znalazło; dłuższa wersja ostatniego („jaj”, potem „jajka”) je zastępuje
function remember(){const t=$('q').value.trim().slice(0,60),f=fold(t);if(f.length<2||!shown().length)return;
 const a=recents();if(a.length&&f.startsWith(fold(a[0])))a.shift();keepRecent([t,...a.filter(x=>fold(x)!=f)])}
/* podpowiedzi podczas pisania: najpierw nazwy przepisów, potem kategoria i składnik */
const byName=(list,name,q)=>{const m=new Map(list.map(x=>[{name:name(x),cat:'',ing:''},x]));return search([...m.keys()],q,true).map(k=>m.get(k))};
function searchTips(q){const f=fold(q),n=search(all,q).length;if(f.length<2||!n)return [];
 const cats=byName([...new Set(all.map(r=>r.cat))],c=>c+' '+label(c),q).slice(0,1),ings=byName(ING.filter(i=>withIng(i).length),i=>i[0],q).slice(0,1),begins=r=>fold(r.name).startsWith(f);
 let found=byName(all,r=>r.name,q).sort((a,b)=>begins(b)-begins(a)),why=r=>r.cat;
 // hasło jest tylko wśród składników, na przykład „szczypiorek”
 if(!found.length&&!cats.length&&!ings.length){found=search(all,q);why=()=>'w składnikach'}
 // z pełną nazwą przepisu wraca się do wyników, a w „Ostatnio wyszukiwane” nie zostaje urwane słowo
 return [...found.slice(0,5-cats.length-ings.length).map(r=>[r.name,why(r),()=>{$('q').value=r.name;open(r)}]),
  ...cats.map(c=>[label(c),'kategoria',()=>pick(c)]),
  ...ings.map(i=>[i[0],'składnik',()=>{$('q').value='';go('skladnik-'+slug(i[0]))}]),
  ['Pokaż wyniki ('+n+')','',remember]]}
function drawRecent(){const q=$('q').value.trim(),a=q?searchTips(q):recents();recent.ariaLabel=q?'Podpowiedzi':'Ostatnio wyszukiwane';
 recent.hidden=!a.length||!(document.activeElement==$('q')||recent.contains(document.activeElement));if(recent.hidden)return;
 if(q){const ul=el('ul');ul.append(...a.map(([t,kind,act])=>{const li=el('li'),b=el('button',null,{type:'button',className:'rgo rtip'+(kind?'':' rall'),onclick:()=>{act();document.activeElement.blur();recent.hidden=true}});
   b.append(el('span',t));if(kind)b.append(el('small',kind));li.append(b);return li}));recent.replaceChildren(ul);return}
 const top=el('div',null,{className:'rtop'}),ul=el('ul');
 top.append(el('b','Ostatnio wyszukiwane'),el('button','Wyczyść',{type:'button',className:'rclear',ariaLabel:'Wyczyść ostatnio wyszukiwane',onclick:()=>{keepRecent([]);$('q').focus();drawRecent()}}));
 ul.append(...a.map(t=>{const li=el('li');li.append(el('button',t,{type:'button',className:'rgo',onclick:()=>{$('q').value=t;$('q').oninput();$('q').focus();$('q').blur()}}),
  el('button','✕',{type:'button',className:'rdel',ariaLabel:'Usuń '+t,onclick:()=>{keepRecent(recents().filter(x=>x!=t));$('q').focus();drawRecent()}}));return li}));
 recent.replaceChildren(top,ul)}
// dotknięcie listy nie zabiera kursora z wyszukiwarki, więc lista nie znika przed kliknięciem
recent.onmousedown=e=>e.preventDefault();
$('q').autocomplete='off';$('q').onfocus=$('q').onclick=drawRecent;$('q').onblur=e=>{if(!recent.contains(e.relatedTarget))remember()};
$('q').onkeydown=e=>{if(e.key=='Enter'){remember();$('q').blur()}};
document.querySelector('nav').addEventListener('focusout',e=>{if(e.relatedTarget!=$('q')&&!recent.contains(e.relatedTarget))recent.hidden=true});
document.querySelector('nav').addEventListener('keydown',e=>{if(e.key=='Escape'&&!recent.hidden){$('q').focus();recent.hidden=true;return}
 if(recent.hidden||e.key!='ArrowDown'&&e.key!='ArrowUp')return;e.preventDefault();const a=[$('q'),...recent.querySelectorAll('.rgo')],i=a.indexOf(document.activeElement);a[(Math.max(i,0)+(e.key=='ArrowDown'?1:a.length-1))%a.length].focus()});
// iPhone nie zabiera kursora po dotknięciu pustego miejsca, a lista zasłaniałaby wyniki
document.addEventListener('pointerdown',e=>{if(!recent.contains(e.target)&&e.target!=$('q'))recent.hidden=true});
let shownDay=today();setInterval(()=>{if(today()!=shownDay){shownDay=today();render()}},60000);
$('home').onclick=()=>pick('Wszystkie');

const openMenu=()=>{$('mb').parentNode.classList.add('open');$('mb').setAttribute('aria-expanded',true);winOpen('menu')};
const vv=window.visualViewport,dd=$('mb').parentNode;$('mb').onclick=()=>{dd.classList.remove('swiped');openMenu()};
document.addEventListener('click',e=>{if(e.isTrusted&&dd.classList.contains('open')&&!dd.contains(e.target)&&!ringBox.contains(e.target)){e.preventDefault();e.stopPropagation();shut()}},true);
let tx,ty;addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});
document.addEventListener('touchend',e=>{const t=e.changedTouches[0];if(dd.classList.contains('open')&&!dd.contains(e.target)&&!ringBox.contains(e.target)&&Math.hypot(t.clientX-tx,t.clientY-ty)<10){e.preventDefault();shut()}},{passive:false});
// menu i lista zakupów idą za palcem: w prawo menu (albo chowanie listy), w lewo lista (albo chowanie menu)
const EDGE=window.CSS?.supports('-webkit-touch-callout','none')?24:0; // iPhone: brzeg ekranu to gest „wstecz”
const sideways=x=>{for(;x&&x!=document.body&&x.tagName!='DIALOG';x=x.parentElement)if(x.scrollWidth>x.clientWidth+1&&/auto|scroll/.test(getComputedStyle(x).overflowX))return true;return false};
// k: -1 menu z lewej, 1 lista z prawej; from: czy panel był otwarty; p: ile go widać, od 0 do 1
function panel(dx){const c=$('cart'),menu=dd.classList.contains('open');
 if(c.open?dx<0:menu&&dx>0)return null;
 const d=c.open||!menu&&dx<0?{k:1,el:c,box:c,from:c.open}:{k:-1,el:$('menu'),box:dd,from:menu};
 if(d.k>0&&!d.from){drawShop();cartHints.open();c.classList.add('swiped');c.showModal()}
 d.box.classList.add('swiped','drag');d.w=d.el.offsetWidth;return d}
function place(d,dx){d.p=Math.min(1,Math.max(0,(d.from?1:0)-d.k*dx/d.w));d.box.style.setProperty('--x',d.k*(1-d.p)*d.w+'px');d.box.style.setProperty('--p',d.p)}
function drop(d,open){d.box.classList.remove('drag');
 if(d.k<0){if(open)openMenu();else shut();return}
 const x=(1-d.p)*d.w;if(open)winOpen('cart');if(!open)closeCart(x);else if(x&&!calm())d.el.animate([{transform:`translateX(${x}px)`},{transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'})}
let dragging=false;
addEventListener('touchstart',e=>{if(dragging||rmDlg.open||view=='zakupy')return;const t=e.touches[0],on=e.target,dlg=document.querySelector('dialog[open]');
 if(e.touches.length>1||cartOut||dlg&&dlg!=$('cart')||t.clientX<EDGE||t.clientX>innerWidth-EDGE||(vv?.scale||1)>1.01||String(getSelection())||on.closest('input,textarea,select')||sideways(on))return;
 let d=null,x0=t.clientX,trail=[];const y0=t.clientY;dragging=true;
 const move=e=>{const q=e.touches[0],x=q.clientX;if(e.touches.length>1){end();return}
   if(!d){const dx=x-x0,dy=q.clientY-y0;if(Math.hypot(dx,dy)<8)return;if(Math.abs(dx)<1.3*Math.abs(dy)||!(d=panel(dx))){end();return}x0=x}
   trail=trail.filter(a=>e.timeStamp-a.t<100);trail.push({x,t:e.timeStamp});place(d,x-x0)},
  // o wyniku decyduje szybki ruch palca, a przy wolnym to, ile panelu widać
  end=e=>{for(const [n,f] of [['touchmove',move],['touchend',end],['touchcancel',end]])on.removeEventListener(n,f);dragging=false;if(!d)return;
   const a=trail[0],b=trail[trail.length-1],v=e?.type=='touchend'&&e.timeStamp-b.t<80&&b.t>a.t?-d.k*(b.x-a.x)/(b.t-a.t):0;
   drop(d,e?.type=='touchend'?Math.abs(v)>.35?v>0:d.p>.5:d.from)};
 // słuchamy na dotkniętym elemencie: gdy lista odświeży się w trakcie gestu, zdarzenia nadal dochodzą
 on.addEventListener('touchmove',move,{passive:true});on.addEventListener('touchend',end);on.addEventListener('touchcancel',end)},{passive:true});
addEventListener('keydown',e=>{if(e.key=='Escape')shut()});
$('menu').addEventListener('click',e=>{if(e.target.closest('button'))shut()});
function lucky(){const f=shown(),s=f.length?f:all;if(s.length)open(s[Math.random()*s.length|0]);else $('msg').textContent=ready?'Najpierw potrzebny jest choć jeden przepis.':loading()}
let ac;
function beep(){const all=[];navigator.vibrate?.([300,150,300,150,300]);if(!ac)return all;
 if(ac.state!='running'){ac.resume().catch(()=>{});return all} // wstrzymany dźwięk zagrałby potem wszystkie zaległe sygnały naraz
 for(let i=0;i<6;i++){const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.4;o.frequency.value=880;g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.3);all.push(o)}return all}
// Zwraca bezpieczne zdjęcie do wysłania. Zapis od nowa usuwa z pliku dane dodatkowe, np. miejsce zrobienia zdjęcia (GPS).
async function shrink(file){
 const bad=t=>Object.assign(new Error(t),{polish:true}),LIMIT=5242880;
 if(file.size>30*1048576)throw bad('Plik jest za duży. Wybierz zdjęcie do 30 MB.');
 const type=await window.photoType(file),heic=/^image\/(heic|heif|avif)$/.test(file.type);
 if(!type&&!heic)throw bad('To nie jest zdjęcie JPG, PNG, WebP ani GIF.');
 let img;try{img=await createImageBitmap(file,{imageOrientation:'from-image'})}
 catch(e){throw bad(heic?'Ta przeglądarka nie otwiera zdjęć HEIC ani AVIF. Zapisz zdjęcie jako JPG.':'Nie można odczytać tego zdjęcia. Plik może być uszkodzony.')}
 const k=Math.min(1,1600/Math.max(img.width,img.height));
 if(type=='image/gif'&&k==1&&file.size<600000)return new File([file],'zdjecie.gif',{type});
 const draw=(t,q)=>new Promise(ok=>{const c=el('canvas',null,{width:Math.max(1,Math.round(img.width*k)),height:Math.max(1,Math.round(img.height*k))}),x=c.getContext('2d');
  if(t=='image/jpeg'||type=='image/jpeg'){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height)}x.drawImage(img,0,0,c.width,c.height);c.toBlob(ok,t,q)});
 // małe PNG i WebP zachowują przezroczystość, reszta to WebP albo JPEG, gdy przeglądarka nie zapisuje WebP
 let t=k==1&&file.size<600000&&(type=='image/png'||type=='image/webp')?type:'image/webp',b=await draw(t,t=='image/webp'?.8:.85);
 if(t!='image/jpeg'&&(!b||b.type!=t||b.size>LIMIT)){t='image/jpeg';b=await draw(t,.85)}
 if(!b)throw bad('Nie udało się przygotować zdjęcia. Spróbuj z mniejszym plikiem.');
 return new File([b],'zdjecie',{type:t})}
const priv=el('dialog',null,{id:'priv',ariaLabel:'Polityka prywatności'});
priv.append(el('button','✕ Zamknij',{type:'button',onclick:()=>priv.close()}),el('h2','Polityka prywatności'),...[
 ['Kto prowadzi stronę','Stronę prowadzi hobbystycznie Moja Kuchnia, która jest administratorem danych osobowych opisanych poniżej. W sprawie strony i swoich danych napisz na adres: ',el('a','mojakuchnia.kontakt@gmail.com',{href:'mailto:mojakuchnia.kontakt@gmail.com'})],
 ['Jakie dane zbieramy','Odwiedzający nie zakładają kont i nie podają żadnych danych. Przepisy można przeglądać bez logowania. Logować może się tylko właściciel strony. Lista zakupów, ulubione przepisy, plan tygodnia i ostatnie wyszukiwania odwiedzającego zostają w jego przeglądarce.'],
 ['Gdy do nas napiszesz','Otrzymamy Twój adres e-mail i treść wiadomości. Użyjemy ich tylko po to, żeby odpowiedzieć, i usuniemy je, gdy nie będą już potrzebne. Skrzynkę obsługuje Gmail (Google).'],
 ['Po co i na jakiej podstawie','Adres IP jest potrzebny, żeby wyświetlić stronę i chronić ją przed nadużyciami, a dane z wiadomości, żeby na nią odpowiedzieć. Podstawą jest nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO). Podanie danych w wiadomości jest dobrowolne.'],
 ['Kto otrzymuje dane techniczne','GitHub Pages (hosting strony), który zapisuje adres IP odwiedzających ze względów bezpieczeństwa, oraz Supabase (baza przepisów). Czcionki i biblioteki wczytują się z tej samej strony, bez innych serwerów. Dostawcy ci otrzymują Twój adres IP i mogą przetwarzać dane poza Europejskim Obszarem Gospodarczym.'],
 ['Ciasteczka i pamięć przeglądarki','Strona nie tworzy własnych plików cookie. Serwer Supabase, z którego wczytują się przepisy i zdjęcia, może wysłać techniczne ciasteczko __cf_bm firmy Cloudflare, które chroni przed botami i wygasa po około 30 minutach. W pamięci przeglądarki zapisujemy tylko to, co potrzebne do jej działania: informację o zalogowaniu, kopię strony, przepisów i obejrzanych zdjęć (żeby działały bez internetu), listę zakupów, ulubione przepisy, plan tygodnia, pięć ostatnich wyszukiwań, ustawione minutniki, skreślone składniki i zrobione kroki w przepisach (codziennie o 4:00 tracą ważność i są usuwane, a gdy strona jest wtedy zamknięta, przy następnym otwarciu) i miejsce przewinięcia strony (to ostatnie do zamknięcia karty). Możesz to usunąć, czyszcząc dane witryny w ustawieniach przeglądarki, a ostatnie wyszukiwania także przyciskiem „Wyczyść” pod wyszukiwarką. Nie używamy reklam, statystyk ani narzędzi do śledzenia.'],
 ['Twoje prawa','Możesz poprosić o dostęp do swoich danych, ich poprawienie, usunięcie lub ograniczenie przetwarzania, a także sprzeciwić się ich przetwarzaniu. Wystarczy napisać na adres podany na górze. Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (uodo.gov.pl).'],
].flatMap(([h,...t])=>{const p=el('p');p.append(...t);return [el('h3',h),p]}),el('p','Ostatnia aktualizacja: 25.12.2026'));
const openPriv=()=>{priv.showModal();winOpen('priv')};priv.addEventListener('close',()=>winShut('priv'));
const foot=el('footer');foot.append(el('button','Polityka prywatności',{type:'button',className:'privlink',onclick:openPriv}));document.body.append(priv,foot);
let from=null;
document.addEventListener('click',e=>{const c=e.target.closest('.r,.hero,.feat button');from=c&&c.getBoundingClientRect()},true);
addEventListener('hashchange',()=>{const f=from,p=$('page');from=null;if(!f||!f.width||p.hidden||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const b=p.getBoundingClientRect();p.animate([{transformOrigin:'0 0',transform:`translate(${f.left-b.left}px,${f.top-b.top}px) scale(${f.width/b.width})`,opacity:.4},{transformOrigin:'0 0',transform:'none',opacity:1}],{duration:525,easing:'cubic-bezier(.2,.8,.2,1)'})});
const acct=el('section',null,{id:'acct',hidden:true});$('page').after(acct);
const acard=(...k)=>{const d=el('div',null,{className:'acard'});d.append(...k);return d};
const who=el('div'),cnt=el('p'),mine=acard(el('h3','Przepisy'),el('p','Możesz dodawać i zmieniać przepisy.'),addBtn());
// kopia przepisów i zdjęć na urządzenie właściciela
const bkBtn=el('button','Pobierz kopię',{type:'button'}),bkMsg=el('p',null,{role:'status'}),bk=acard(el('h3','Kopia przepisów'),el('p','Zapisuje na tym urządzeniu jeden plik ZIP ze wszystkimi przepisami i zdjęciami oraz instrukcją odtworzenia. Rób kopię po dodaniu nowych przepisów.'),bkBtn,bkMsg);
bkBtn.onclick=async()=>{bkBtn.disabled=true;bkMsg.textContent='Wczytuję przepisy…';
 try{const rows=await assets.rows();if(!rows.length){bkMsg.textContent='W bazie nie ma jeszcze przepisów.';return}
  const b=await window.recipesBackup(rows,(n,all)=>{bkMsg.textContent=all?'Pobieram zdjęcia: '+n+' z '+all+'…':'Przygotowuję plik…'}),url=URL.createObjectURL(b.file),a=el('a',null,{href:url,download:b.name});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  bkMsg.textContent='Kopia gotowa. Przepisy: '+rows.length+', zdjęcia: '+b.photos+', rozmiar: '+(b.file.size/1048576).toFixed(1).replace('.',',')+' MB. Plik: '+b.name+'.'+(b.lost.length?' W magazynie nie ma zdjęcia do: '+b.lost.join(', ')+'.':'');
 }catch(e){bkMsg.textContent='Nie udało się zrobić kopii. '+errText(e)}finally{bkBtn.disabled=false}};
const apath=el('p');apath.append(el('button','Strona główna',{className:'alink',onclick:()=>go('')}),el('span',' › Konto'));
acct.append(apath,el('h1','Moje konto'),acard(who),acard(el('h3','Lista zakupów'),cnt,el('button','Otwórz listę',{onclick:()=>$('cartbtn').click()})),mine,bk,el('button','Polityka prywatności',{className:'privlink',onclick:openPriv}));
function account(){const on=view=='konto';acct.hidden=!on;document.body.classList.toggle('acc',on);if(!on)return;
 const n=goods().filter(x=>!x.done).length;cnt.textContent=n?'Do kupienia: '+n:'Lista jest pusta.';mine.hidden=bk.hidden=!assets;
 if(window.mountAuth)window.mountAuth(who);else who.replaceChildren(el('h3','Logowanie'),el('p','W tej wersji logujesz się kontem Claude. Logowanie e-mailem i hasłem jest na publicznej stronie.'))}
addEventListener('DOMContentLoaded',account);$('cart').addEventListener('close',account);
account();
/* pomocnicy: minutniki */
// Wspólny stan wszystkich kart leży w localStorage. Każdy minutnik ma stałe id i numer wersji (rev), a karty łączą zapisy
// po id, zamiast podmieniać całą listę. Wygrywa zawsze ten sam zapis, bez względu na kolejność, w jakiej karty go zobaczą.
const MINUTNIKI='minutniki',HOUR=3600000;
const tform=$('tform'),tname=$('tn'),tmsg=$('tmsg'),tlist=$('timers'),timers=new Map(),rows=new Map();
// ważniejsze jest usunięcie (gone), potem nowszy reset (rev), późniejszy koniec i to, że alarm już był (rang)
const newer=(a,b)=>{for(const k of ['gone','rev','end','rang'])if(a[k]!=b[k])return a[k]>b[k];return false};
function tread(text){let a;try{a=JSON.parse(text)}catch(e){}
 // zapis sprzed tej wersji nie ma id ani ustawionego czasu; id z treści jest takie samo w każdej karcie
 return (Array.isArray(a)?a:[]).filter(Boolean).map(t=>({id:t.id?String(t.id):'0-'+t.end+'-'+t.name,name:String(t.name??''),min:+t.min||0,end:+t.end||0,rev:+t.rev||0,rang:+t.rang||0,gone:+t.gone||0,old:!t.id}))}
function tmerge(text){const now=Date.now();for(const {old,...t} of tread(text)){const mine=timers.get(t.id);
  if(!mine&&!t.gone&&t.end<=now-HOUR)continue;
  if(old&&!mine&&[...timers.values()].some(x=>x.name==t.name&&x.end==t.end))continue;
  if(!mine||newer(t,mine))timers.set(t.id,t)}}
const sorted=()=>[...timers.values()].sort((a,b)=>a.id<b.id?-1:1);
// ślad po usuniętym (end:0) zostaje 26 godzin, czyli dłużej, niż uśpiona karta mogłaby przywrócić ten minutnik (24 h + 1 h)
const ttext=()=>{const now=Date.now();return JSON.stringify(sorted().filter(t=>t.gone?t.gone>now-26*HOUR:t.end>now-HOUR))};
const tget=()=>{try{return localStorage.getItem(MINUTNIKI)}catch(e){return null}};
function tsync(){tmerge(tget());const text=ttext();if(text!=(tget()||'[]'))try{localStorage.setItem(MINUTNIKI,text)}catch(e){}drawTimers()}
// Zmiany z różnych kart idą po kolei. Gdy blokady nie ma albo trzyma ją uśpiona karta, zmiana i tak przechodzi: chroni ją łączenie zapisów.
function change(job){let done=false;const run=()=>{if(done)return;done=true;tmerge(tget());job();tsync();tick()};
 if(!navigator.locks)return run();
 const stop=new AbortController(),t=setTimeout(()=>stop.abort(),2000);
 // chwila przerwy, żeby zapis dotarł do pozostałych kart, zanim następna zacznie swoją zmianę
 navigator.locks.request(MINUTNIKI,{signal:stop.signal},()=>{clearTimeout(t);run();return document.hidden?null:new Promise(ok=>setTimeout(ok,30))}).catch(run)}
const doneText=name=>'⏰ Gotowe: '+name;
const bell='BroadcastChannel' in window?new BroadcastChannel(MINUTNIKI):null;if(bell)bell.onmessage=()=>tick();
// Bez Web Locks alarm przydziela IndexedDB: ten sam klucz da się dodać tylko raz, więc uda się to jednej karcie.
// Gdy baza przeglądarki nie działa albo milczy, dzwonimy mimo to: lepszy podwójny alarm niż żaden.
function claimOld(id,end,ring){let done=false;const once=ok=>{if(done)return;done=true;if(ok)ring()};setTimeout(()=>once(true),1000);
 try{const q=indexedDB.open(MINUTNIKI,1);q.onupgradeneeded=()=>q.result.createObjectStore('alarmy');q.onerror=()=>once(true);
  q.onsuccess=()=>{const d=q.result;try{const x=d.transaction('alarmy','readwrite'),s=x.objectStore('alarmy');x.oncomplete=x.onabort=()=>d.close();
    s.delete(IDBKeyRange.upperBound([Date.now()-26*HOUR]));const a=s.add(1,[end,id]);a.onsuccess=()=>once(true);
    a.onerror=e=>{e.preventDefault();once(a.error?.name!='ConstraintError')}}catch(e){d.close();once(true)}}}catch(e){once(true)}}
// Alarm dzwoni, aż się go wyłączy: rang 1 to alarm, który już się zaczął, a rang 2 wyłączony (także w pozostałych kartach).
// Pasek z przyciskiem „Wyłącz” jest w każdej karcie, a dzwoni tylko ta, która zajęła alarm (r.mine).
const ringBox=el('div',null,{id:'ring',hidden:true}),ringText=el('b',null,{role:'alert'}),RING_EVERY=3000;let ringBells=[],ringNext=0;
ringBox.append(ringText,el('button','Wyłącz',{type:'button',onclick:()=>{const ids=ringing().map(x=>x[0]);
 change(()=>{for(const id of ids){const t=timers.get(id);if(t&&!t.gone&&t.end<=Date.now())timers.set(id,{...t,rang:2})}})}}));document.body.append(ringBox);
const ringing=()=>[...rows].filter(([id,r])=>r.over&&(timers.get(id)?.rang||0)<2);
function drawRing(){const a=ringing(),text=doneText(a.map(([,r])=>r.name).join(', '));
 for(const [id,r] of rows)if(r.over&&timers.get(id)?.rang==2){r.seen=true;if(tmsg.textContent==doneText(r.name))tmsg.textContent=''}
 ringBox.hidden=!a.length;if(a.length){if(ringText.textContent!=text)ringText.textContent=text;
  // otwarte okno zasłania resztę strony i blokuje w niej dotyk, więc pasek przechodzi do tego, które jest na wierzchu
  const top=[rmDlg,$('ks')].find(d=>d.open)||[...document.querySelectorAll('dialog[open]')].pop()||document.body;if(ringBox.parentNode!=top)top.append(ringBox)}
 else ringText.textContent='';
 const now=performance.now();if(a.some(([,r])=>r.mine)){if(now>=ringNext){ringNext=now+RING_EVERY;ringBells=beep()}}
 else if(ringNext){ringNext=0;ringBells.forEach(o=>o.stop());ringBells=[];navigator.vibrate?.(0)}}
// Alarm włącza tylko jedna karta: ta, która pierwsza zajmie blokadę tego odliczania. Pozostałe widzą zajętą blokadę albo zapisane rang.
function alarm({id,end,name}){
 const ring=()=>{tmerge(tget());const t=timers.get(id);if(!t||t.gone||t.rang||t.end!=end)return null;
  timers.set(id,{...t,rang:1});const r=rows.get(id);if(r)r.mine=true;change(()=>{});drawRing();return new Promise(ok=>setTimeout(ok,60000))};
 const claim=()=>navigator.locks?navigator.locks.request(MINUTNIKI+' alarm '+id+' '+end,{ifAvailable:true},lock=>lock&&ring()).catch(()=>claimOld(id,end,ring)):claimOld(id,end,ring);
 // karta w tle ma spowolniony zegar, więc budzimy ją wiadomością; pierwszeństwo ma karta, która może zagrać dźwięk
 bell?.postMessage('');
 if(ac?.state=='running')claim();else setTimeout(claim,document.hidden?800:300)}
// Czas jak w iPhonie: przewijają się tylko te cyfry, które się zmieniły. W dół przy odliczaniu, w górę, gdy czasu przybyło.
const CLOCK=/^\d+(:\d\d)+$/,secs=t=>t.split(':').reduce((a,x)=>a*60+ +x,0),two=x=>String(x).padStart(2,'0');
// od godziny w górę: 1:05:00
const clock=s=>s>=3600?Math.floor(s/3600)+':'+two(Math.floor(s/60)%60)+':'+two(s%60):Math.floor(s/60)+':'+two(s%60);
function roll(box,text){const was=box.shown||'';if(was==text)return;box.shown=text;
 if(!CLOCK.test(text)){box.textContent=text;return}
 const ran=CLOCK.test(was),way=ran&&secs(text)>secs(was)?-1:1,still=!ran||calm()||document.hidden;if(!ran)box.replaceChildren();
 // porównujemy od prawej, bo „10:00” zmienia się w „9:59”
 while(box.children.length>text.length)box.firstChild.remove();while(box.children.length<text.length)box.prepend(el('span',null,{className:'dg'}));
 [...text].forEach((c,i)=>{const cell=box.children[i],old=cell.lastChild;if(cell.digit==c)return;cell.digit=c;cell.classList.toggle('sep',c==':');
  const now=el('span',c);cell.replaceChildren(...(old&&!still?[old,now]:[now]));if(still)return;
  const o={duration:420,easing:'cubic-bezier(.3,1.25,.5,1)'},off=k=>({transform:`translateY(${k*way*70}%) scale(.8)`,opacity:0,filter:'blur(2px)'}),on={transform:'none',opacity:1,filter:'blur(0)'};
  now.animate([off(-1),on],o);if(old){old.className='out';old.animate([on,off(1)],{...o,easing:'ease-out',fill:'forwards'}).onfinish=()=>old.remove()}})}
function tick(){for(const [id,r] of rows){if(r.over)continue;const s=Math.max(0,Math.ceil((r.end-Date.now())/1000));roll(r.out,s?clock(s):'⏰ Gotowe!');
  if(!s){r.over=true;r.li.classList.add('done');tmsg.textContent=doneText(r.name);if(!timers.get(id)?.rang)alarm({id,end:r.end,name:r.name})}}drawMini()}
setInterval(tick,250);
const sound=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}};
const FULL='Możesz mieć najwyżej 10 minutników. Usuń któryś.';
function dropTimer(id){const t=timers.get(id);if(t&&!t.gone)timers.set(id,{...t,name:'',end:0,gone:Date.now()})}
function addRow({id,name,min,end}){const out=el('output',null,{ariaLive:'off'}),li=el('li'),r={name,out,li,end,over:end<=Date.now()};
 li.append(el('span',name),out);
 // minutnik zapisany przez poprzednią wersję strony nie pamięta ustawionego czasu
 if(min>0)li.append(el('button','↻',{type:'button',title:'Zacznij od nowa',ariaLabel:'Zresetuj minutnik: '+name,onclick:()=>{const now=Date.now();sound();tmsg.textContent='';
  change(()=>{const t=timers.get(id);if(t&&!t.gone)timers.set(id,{...t,end:now+t.min*60000,rev:t.rev+1,rang:0})})}}));
 li.append(el('button','✕',{type:'button',ariaLabel:'Usuń minutnik: '+name,onclick:()=>{tmsg.textContent='';
  change(()=>dropTimer(id))}}));
 if(r.over){roll(out,'⏰ Gotowe!');li.classList.add('done')}
 rows.set(id,r);return r}
function drawTimers(){const quiet=r=>{if(r.over&&tmsg.textContent==doneText(r.name))tmsg.textContent=''};
 for(const [id,r] of rows){const t=timers.get(id);if(!t||t.gone){quiet(r);r.li.remove();rows.delete(id)}}
 let prev=null;for(const t of sorted()){if(t.gone)continue;let r=rows.get(t.id);
  if(!r){r=addRow(t);if(prev)prev.after(r.li);else tlist.prepend(r.li)}
  else if(r.end!=t.end){quiet(r);r.end=t.end;r.over=r.seen=r.mine=false;r.li.classList.remove('done')}
  prev=r.li}
 if(!rows.size&&tlist.closest('dialog[open]'))tlist.closest('dialog').close();
 drawMini();overLimit()}
// Zapis z drugiej karty potrafi dotrzeć z opóźnieniem i wtedy obie dodają dziesiąty. Karta, która dodała później, wycofuje swój.
let fresh=null;
function overLimit(){if(!fresh||rows.size<=10||performance.now()>fresh.till||[...rows.keys()].sort().indexOf(fresh.id)<10)return;
 const {id,name}=fresh;fresh=null;change(()=>dropTimer(id));tname.value=tname.value||name;tmsg.textContent=FULL}
/* kółka do ustawiania czasu jak w iPhonie: zwykłe przewijanie z zatrzaskiem, więc palcem kręci się tak płynnie jak lista */
const WH=36;
// names: zamiast liczb słowa, np. rodzaje potraw; picked: co zrobić, gdy kółko stanie na innej pozycji
// loop: false zatrzymuje kółko na pierwszej i ostatniej pozycji
function wheel(name,unit,n,start,names,picked,loop=true){const box=el('div',null,{className:'wc'+(names?' names':'')}),wh=el('div',null,{className:'wh',tabIndex:0,role:'spinbutton',ariaLabel:name,ariaValueMin:'0',ariaValueMax:String(n-1)});
 // liczby powtarzają się w kółko: po 59 jest znowu 0. Po zatrzymaniu wracamy niezauważalnie do środkowego powtórzenia.
 const REP=loop?2*Math.max(3,Math.ceil(60/n))+1:1,mid=(REP-1)/2*n,len=REP*n,items=[...Array(len).keys()].map(i=>el('span',names?names[i%n]:String(i%n)));wh.append(...items);box.append(wh);if(unit)box.append(el('span',unit,{className:'wu',ariaHidden:'true'}));
 let at=mid+start,goal=null,held=false,shown=false,last=start,timer,typed='',typedAt=0,drag=null;
 const paint=()=>{const c=wh.scrollTop/WH;for(let i=Math.max(0,Math.floor(c)-3);i<=Math.min(len-1,Math.ceil(c)+3);i++){const d=i-c;items[i].style.transform=`perspective(300px) rotateX(${(-d*21).toFixed(1)}deg)`;items[i].style.opacity=Math.max(.12,1-Math.abs(d)*.36).toFixed(2)}};
 const tell=()=>{wh.ariaValueNow=String(at%n);wh.ariaValueText=names?names[at%n]:at%n+' '+unit};
 const put=i=>{at=i;wh.scrollTop=i*WH;paint();tell()};
 const settle=()=>{if(held||drag){timer=setTimeout(settle,150);return}goal=null;if(at<mid||at>=mid+n)put(mid+at%n);tell();if(at%n!=last)picked?.(last=at%n)};
 const spin=i=>{goal=Math.max(0,Math.min(len-1,i));wh.scrollTo({top:goal*WH,behavior:calm()?'auto':'smooth'})},step=k=>spin((goal??at)+k);
 // ukryte kółko nie ma wysokości i gubi położenie, więc ustawiamy je za każdym razem, gdy się pokaże
 new ResizeObserver(()=>{const on=wh.clientHeight>0;if(on&&!shown)put(at);shown=on}).observe(wh);
 wh.addEventListener('scroll',()=>{if(!shown||!wh.clientHeight)return;at=Math.max(0,Math.min(len-1,Math.round(wh.scrollTop/WH)));paint();clearTimeout(timer);timer=setTimeout(settle,150)},{passive:true});
 wh.addEventListener('touchstart',()=>{held=true;goal=null},{passive:true});for(const t of ['touchend','touchcancel'])wh.addEventListener(t,()=>held=false,{passive:true});
 // myszka: jeden ząbek rolki to jedna liczba. Gdy właśnie przewija się strona, kółko jej nie zatrzymuje.
 wh.addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaY)<50&&!e.deltaMode)return;e.preventDefault();if(performance.now()-pageMoved<300){scrollBy(0,e.deltaMode?e.deltaY*30:e.deltaY);return}step(Math.sign(e.deltaY))},{passive:false});
 // myszka: przeciąganie albo kliknięcie liczby
 wh.addEventListener('pointerdown',e=>{if(e.pointerType!='mouse'||e.button)return;drag={y:e.clientY,top:wh.scrollTop,moved:false};wh.setPointerCapture(e.pointerId)});
 wh.addEventListener('pointermove',e=>{if(!drag)return;const d=e.clientY-drag.y;if(Math.abs(d)>4&&!drag.moved){drag.moved=true;wh.classList.add('drag')}if(drag.moved)wh.scrollTop=drag.top-d});
 const drop=e=>{if(!drag)return;const {moved,top}=drag;drag=null;if(moved){spin(at);setTimeout(()=>wh.classList.remove('drag'),calm()?0:260);return}
  if(e.type=='pointerup')spin(Math.round(top/WH)+Math.round((e.clientY-wh.getBoundingClientRect().top-wh.clientHeight/2)/WH))};
 wh.addEventListener('pointerup',drop);wh.addEventListener('pointercancel',drop);
 // klawiatura: strzałki albo wpisana liczba; Enter włącza minutnik
 wh.addEventListener('keydown',e=>{const k={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5}[e.key];if(k){e.preventDefault();step(k);return}if(names)return;
  if(e.key=='Enter'){e.preventDefault();tform.requestSubmit();return}
  if(!/^\d$/.test(e.key)||e.ctrlKey||e.metaKey||e.altKey)return;const now=performance.now();typed=now-typedAt<1200?typed+e.key:e.key;if(+typed>=n)typed=e.key;typedAt=now;turn(+typed)});
 // najkrótszą drogą do podanej liczby
 const turn=v=>{let i=at-at%n+v;if(loop){if(i-at>n/2)i-=n;else if(at-i>n/2)i+=n}spin(i)};
 return {box,step,turn,get value(){return (goal??at)%n}}}
let pageMoved=-1e9;addEventListener('scroll',()=>pageMoved=performance.now(),{passive:true});
const whH=wheel('Godziny','godz',24,0),whM=wheel('Minuty','min',60,10);$('tw').append(whH.box,whM.box);
// no: co zrobić, gdy jest już dziesięć minutników; yes: gdy minutnik ruszył
function startTimer(name,min,no,yes){if(rows.size>=10)return no();const now=Date.now();sound();tmsg.textContent='';
 // w kolejce do zmiany druga karta mogła dodać dziesiąty
 change(()=>{drawTimers();if(rows.size>=10)return no();
  const id=now+'-'+Math.random().toString(36).slice(2,10);fresh={id,name,till:performance.now()+5000};timers.set(id,{id,name:name||'Minutnik '+(rows.size+1),min,end:now+min*60000,rev:0,rang:0,gone:0});yes?.()})}
tform.onsubmit=e=>{e.preventDefault();const min=whH.value*60+whM.value,name=tname.value.trim();if(!(min>0)){tmsg.textContent='Ustaw czas na kółkach.';return}
 startTimer(name,min,()=>{tname.value=tname.value||name;tmsg.textContent=FULL},()=>{if(tname.value.trim()==name)tname.value=''})};
/* czasy gotowania: dotknięcie włącza minutnik. [na przycisku, minuty, nazwa minutnika, gdy inna] */
const CZASY=[
 ['Jajka','Licz od włożenia do wrzącej wody.',[['Na miękko',5,'Jajka na miękko'],['Półmiękkie',7,'Jajka półmiękkie'],['Na twardo',10,'Jajka na twardo']]],
 ['Makaron','Licz od wrzucenia do wrzątku. Gdy na opakowaniu jest inny czas, trzymaj się opakowania.',[['Nitki',4],['Tagliatelle',7],['Spaghetti',9],['Świderki',10],['Penne',11]]],
 ['Ryż i kasze','Licz od zagotowania, na małym ogniu. Kuskus tylko zalej wrzątkiem i przykryj.',[['Kuskus',5],['Ryż basmati',12],['Ryż biały',15],['Kasza gryczana',15],['Kasza jaglana',15],['Pęczak',30],['Ryż brązowy',30]]],
 ['Warzywa','Licz od zagotowania. Sprawdź widelcem, bo czas zależy od wielkości kawałków.',[['Brokuł, różyczki',5,'Brokuł'],['Kalafior, różyczki',8,'Kalafior'],['Marchewka, plasterki',10,'Marchewka'],['Fasolka szparagowa',12],['Ziemniaki, kawałki',20,'Ziemniaki'],['Buraki w całości',50,'Buraki']]]];
const drawCzasy=i=>{const [,tip,a]=CZASY[i];$('cztip').textContent=tip;
 $('czl').replaceChildren(...a.map(([t,min,name=t])=>{const b=el('button',null,{type:'button',ariaLabel:t+', '+min+' min, włącz minutnik',onclick:()=>startTimer(name,min,()=>say(b,FULL),()=>say(b,'Minutnik ruszył: '+name+', '+min+' min.'))});b.append(el('span',t),el('b','▶ '+min+' min'));return b}))};
$('czw').append(wheel('Co gotujesz','',CZASY.length,0,CZASY.map(c=>c[0]),drawCzasy).box);drawCzasy(0);
// lista minutników: na stronie przepisu przewijamy do niej, a wszędzie indziej otwiera się w okienku
const td=el('dialog',null,{id:'tdlg',ariaLabel:'Minutniki'}),tcard=tlist.parentNode;
{const top=el('div',null,{className:'top'});top.append(el('h2','Minutniki'),el('button','✕',{type:'button',ariaLabel:'Zamknij',onclick:()=>td.close()}));td.append(top);document.body.append(td)}
// Szklanki na gramy: [na kółku, gramy w mililitrze, pełna nazwa, gdy inna]
const ILOSC=[['¼',.25],['⅓',1/3],['½',.5],['⅔',2/3],['¾',.75],['1',1],['1½',1.5],['2',2],['2½',2.5],['3',3],['4',4],['5',5],['6',6],['7',7],['8',8],['9',9],['10',10]],MIARY=[['szklanka',250],['łyżka',15],['łyżeczka',5]],
 PRODUKTY=[['mąka',.65,'mąka pszenna'],['cukier',.88],['cukier puder',.56],['masło',.94,'masło roztopione'],['woda, mleko',1],['olej',.92],['ryż',.85],['płatki',.36,'płatki owsiane']];
const grams=()=>{const [,n]=ILOSC[caN.value],[m,ml]=MIARY[caM.value],[p,d,full=p]=PRODUKTY[caP.value],g=n*ml*d;$('co').textContent=g<1?'mniej niż 1 g':Math.round(g)+' g';$('cop').textContent=full+', '+m+' '+ml+' ml'},
 caN=wheel('Ilość','',ILOSC.length,5,ILOSC.map(x=>x[0]),grams,false),caM=wheel('Miara','',MIARY.length,0,MIARY.map(x=>x[0]),grams,false),caP=wheel('Produkt','',PRODUKTY.length,0,PRODUKTY.map(x=>x[0]),grams,false);
$('caw').append(caN.box,caM.box,caP.box);grams();
// Zmiana formy: liczy się pole dna, więc okrągłą można przeliczyć na prostokątną i odwrotnie
const CM=(from,to)=>Array.from({length:to-from+1},(_,i)=>String(from+i));
function tin(slot,name,d){const sides=CM(5,60),diam=CM(10,40),mk=(t,list,v)=>wheel(t+' w cm, '+name,'',list.length,list.indexOf(String(v)),list,()=>formaDraw(),false),
  r=mk('Średnica',diam,d),x=mk('Pierwszy bok',sides,20),y=mk('Drugi bok',sides,30),box=(...k)=>{const e=el('div',null,{className:'tw'});e.append(...k);return e},
  round=box(r.box),rect=box(x.box,el('span','×',{className:'razy'}),y.box),cap=el('p'),seg=el('div',null,{className:'seg',role:'group',ariaLabel:'Kształt, '+name}),out={flat:false,
   get area(){return out.flat?sides[x.value]*sides[y.value]:Math.PI*(diam[r.value]/2)**2}},st={fill:'none',stroke:'currentColor','stroke-width':2.2},
  show=flat=>{out.flat=flat;round.hidden=flat;rect.hidden=!flat;cap.textContent=flat?'boki w cm':'średnica w cm';[...seg.children].forEach((b,i)=>{b.classList.toggle('on',!!i==flat);b.ariaPressed=String(!!i==flat)})};
 seg.append(...[['Okrągła',svg('circle',{cx:12,cy:12,r:8.5,...st})],['Prostokątna',svg('rect',{x:2.5,y:6,width:19,height:12,rx:1.5,...st})]].map(([t,shape],i)=>{const b=el('button',null,{type:'button',ariaLabel:t,title:t,onclick:()=>{show(!!i);formaDraw()}});b.append(svg('svg',{viewBox:'0 0 24 24',width:22,height:22,'aria-hidden':'true'},shape));return b}));
 show(false);$(slot).append(seg,round,rect,cap);return out}
const tinA=tin('fa','forma z przepisu',24),tinB=tin('fb','Twoja forma',20);
function formaDraw(){const k=tinB.area/tinA.area,t=k.toFixed(2).replace(/\.?0+$/,'').replace('.',',');$('fo').textContent='× '+t;$('fop').textContent=t=='1'?'Składniki zostają bez zmian':'Zamiast 300 g mąki daj '+Math.round(300*k)+' g'}
formaDraw();
// Podpowiedzi przy nazwie minutnika: dotknięcie wpisuje nazwę i ustawia kółka. Przy pustym polu najpierw otwarty przepis.
const tnTips=$('tntips'),TN_MORE=[['Herbata',3],['Pizza',12],['Muffinki',20],['Ciasto w piekarniku',45],['Wyrastanie ciasta',60]];
function drawTnTips(){const t=tname.value.trim(),mins=new Map(),add=(n,m)=>{if(m>0&&m<1440&&!mins.has(n))mins.set(n,Math.round(m))},own=toolsFor?.name;
 if(toolsFor)add(own,+toolsFor.time);for(const [,,a] of CZASY)for(const [s,m,n=s] of a)add(n,m);for(const [n,m] of TN_MORE)add(n,m);for(const r of all)add(r.name,+r.time);
 const start=SWEETS.includes(toolsFor?.cat)?['Ciasto w piekarniku','Muffinki','Wyrastanie ciasta']:['Jajka na twardo','Spaghetti','Ryż biały','Ziemniaki'];
 // „makaron” podpowiada też jego rodzaje
 const kinds=t.length>2?CZASY.filter(c=>fold(c[0]).startsWith(fold(t))).flatMap(c=>c[2].map(x=>x[2]||x[0])):[];
 const list=t?[...new Set([...kinds,...match([...mins.keys()],t,4)])].slice(0,Math.max(4,kinds.length)):[...new Set([own,...start])].filter(n=>mins.has(n)).slice(0,4);
 tnTips.replaceChildren(...list.map(n=>{const m=mins.get(n),b=el('button',null,{type:'button',onclick:()=>{tname.value=n;whH.turn(Math.floor(m/60));whM.turn(m%60);tmsg.textContent='';tname.blur();tnTips.hidden=true}});b.append(el('span',n),el('b',m+' min'));return b}));
 tnTips.hidden=!list.length}
tname.onfocus=tname.oninput=drawTnTips;
// dotknięcie podpowiedzi nie zamyka klawiatury, zanim zadziała
tnTips.onmousedown=e=>e.preventDefault();
tcard.addEventListener('focusout',e=>{if(e.relatedTarget!=tname&&!tnTips.contains(e.relatedTarget))tnTips.hidden=true});
tcard.addEventListener('keydown',e=>{if(e.key=='Escape')tnTips.hidden=true});
function showTimers(){if(tcard.offsetParent){tcard.scrollIntoView();return}td.append(tlist);td.showModal();winOpen('timers')}
td.addEventListener('close',()=>{tcard.append(tlist);winShut('timers')});onBackdrop(td,()=>td.close());addEventListener('hashchange',()=>{if(td.open)td.close()});
// w trybie gotowania minutniki są pod paskiem postępu; po alarmie zostają na nim, aż się go wyłączy
const ckTimers=el('ul',null,{id:'cktimers',ariaLabel:'Minutniki',hidden:true});let ckKey='';
function drawCook(){const on=[...rows].filter(([id,r])=>!(r.over&&timers.get(id)?.rang==2)).map(x=>x[1]).sort((x,y)=>x.end-y.end),key=JSON.stringify(on.map(r=>[r.name,r.end]));
 if(key!=ckKey){ckKey=key;ckTimers.replaceChildren(...on.map(r=>{const li=el('li');li.append(el('span',r.name),el('b'));return li}));ckTimers.hidden=!on.length}
 on.forEach((r,i)=>{ckTimers.children[i].classList.toggle('done',r.over);roll(ckTimers.children[i].lastChild,r.over?'Gotowe!':r.out.shown||'')})}
// mały minutnik na środku u dołu, gdy listy minutników nie widać na ekranie
const mini=el('button',null,{id:'mini',type:'button',title:'Pokaż minutniki',hidden:true,onclick:showTimers}),miniRows=el('span');let listSeen=false,miniOut=null,miniKey='';
{const st={stroke:'currentColor','stroke-width':1.4,'stroke-linejoin':'round','stroke-linecap':'round'};
 mini.append(svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},
  svg('g',{class:'steam',fill:'none',...st,'stroke-width':1.2},...[8,12,16].map(x=>svg('path',{d:`M${x} 6.5q-1.4-1.4 0-2.8t0-2.8`}))),
  svg('g',{class:'pot'},svg('path',{d:'M4.5 13H2.2M19.5 13h2.3',fill:'none',...st,'stroke-width':2}),svg('path',{d:'M4.5 10.5h15v8a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z',fill:'#c8322b',...st}),svg('path',{d:'M7.3 13.3v4.4',fill:'none',stroke:'#fff','stroke-opacity':.6,'stroke-width':1.3,'stroke-linecap':'round'})),
  svg('g',{class:'lid'},svg('path',{d:'M3.8 10.5c.6-2.6 4-3.6 8.2-3.6s7.6 1 8.2 3.6z',fill:'#e8893a',...st}),svg('circle',{cx:12,cy:6.2,r:1.1,fill:'#fff2bf',...st,'stroke-width':1.1}))),miniRows)}
// wskakuje od dołu, a znika, zjeżdżając pod krawędź
function showMini(on){
 if(on){miniOut?.cancel();miniOut=null;if(!mini.hidden)return;mini.hidden=false;
  if(!calm())mini.animate([{translate:'0 130%',scale:.7,opacity:0},{translate:'0 -14%',scale:1.05,opacity:1,offset:.55},{translate:'0 4%',scale:.98,offset:.78},{translate:'0 0',scale:1}],{duration:620,easing:'ease-out'});return}
 if(mini.hidden||miniOut)return;if(calm()){mini.hidden=true;return}
 const a=miniOut=mini.animate([{},{translate:'0 130%',scale:.8,opacity:0}],{duration:240,easing:'ease-in',fill:'forwards'});
 a.onfinish=()=>{if(miniOut!=a)return;mini.hidden=true;miniOut=null;a.cancel()}}
function drawMini(){drawRing();drawCook();if(listSeen)for(const r of rows.values())if(r.over)r.seen=true;
 const loud=new Set(ringing().map(x=>x[1])),on=[...rows.values()].filter(t=>!t.seen&&!loud.has(t)).sort((x,y)=>x.end-y.end),show=!listSeen&&on.length>0;if(!show){showMini(false);return}
 const top=on.slice(0,3),key=JSON.stringify([on.length,...top.map(t=>[t.name,t.end])]);
 // wiersze zostają te same, dopóki nie zmieni się zestaw minutników: inaczej cyfry nie miałyby z czego się przewinąć
 if(key!=miniKey){miniKey=key;miniRows.replaceChildren(...top.map(t=>{const d=el('span');d.append(el('span',t.name),el('b'));return d}),...(on.length>3?[el('small','i jeszcze '+(on.length-3))]:[]))}
 top.forEach((t,i)=>roll(miniRows.children[i].lastChild,t.over?'Gotowe!':t.out.shown||''));mini.classList.toggle('done',on.some(t=>t.over));
 showMini(true);document.body.style.setProperty('--mini',mini.offsetHeight+'px')}
document.body.append(mini);
new IntersectionObserver(e=>{listSeen=e[e.length-1].isIntersecting;drawMini()},{threshold:.3}).observe(tlist);
// zmiana w innej karcie; jeśli jej zapis pominął coś, co ta karta zna, dopisujemy to z powrotem
addEventListener('storage',e=>{if(e.key!=MINUTNIKI&&e.key!=null)return;
 if(e.newValue==null)timers.clear();else tmerge(e.newValue);
 drawTimers();tick();if(ttext()!=(tget()||'[]'))change(()=>{})});
const wake=()=>{if(!document.hidden){tmerge(tget());drawTimers();tick()}};
document.addEventListener('visibilitychange',wake);addEventListener('pageshow',wake);
tsync();tick();addEventListener('pointerdown',()=>{if([...rows.values()].some(r=>!r.over)||ringing().length)sound()});
/* ograniczniki pól */
const MAXL={pkq:60,frq:200,q:60,tn:30,own:80,en:80,ei:3000,ep:6000,ae:254,ap:72},MAXN={et:1440,es:2000,ps:200};
const warn=el('p',null,{id:'warn',role:'alert',hidden:true});let warnT;
function say(i,t,ms=3000,bad=false){warn.classList.toggle('bad',bad);(i.closest('dialog')||document.body).append(warn);warn.textContent=t;warn.hidden=false;clearTimeout(warnT);warnT=setTimeout(()=>warn.hidden=true,ms)}
function limit(i){if(!i.matches?.('input,textarea'))return;
 if(i.type=='number'){const max=+i.dataset.limit||MAXN[i.id]||100;i.max=max;if(+i.value>max){i.value=max;say(i,'Największa możliwa wartość to '+max+'.')}}
 else if(MAXL[i.id])i.maxLength=MAXL[i.id]}
addEventListener('input',e=>limit(e.target),true);addEventListener('focusin',e=>limit(e.target));
document.querySelectorAll('input,textarea').forEach(limit);
/* animacje */
function calm(){return matchMedia('(prefers-reduced-motion:reduce)').matches}
const SOFT='cubic-bezier(.2,.8,.2,1)';
let eye=null,revealAt=0,toolsSeen=false;
// po wejściu na widok elementy wjeżdżają po kolei, gdy pojawią się na ekranie; zwykłe odświeżenie danych nic nie rusza
function reveal(again){if(calm())return;
 if(view=='zakupy'){eye?.disconnect();return} // lista ma własną animację wejścia
 eye?.disconnect();if(!again)revealAt=performance.now();
 const recipe=!$('page').hidden,q=s=>[...document.querySelectorAll(s)];
 const list=recipe?q('.phead>*,.ping li,.psteps li'):q('#h,#list>.hero,#list .r,#list .row>button,#meal>h2,#meal .r,#sweets>h2,#sweets .r,#hfav .more,#hplan>*,#list .pd');
 if(!toolsSeen)list.push($('tools'),...q('.tools h2,.tools .grid>div'));
 let first=true;
 eye=new IntersectionObserver(es=>{let i=0;for(const e of es){if(!e.isIntersecting)continue;const x=e.target;eye.unobserve(x);
   if(x==$('tools')){toolsSeen=true;x.classList.add('seen');continue}
   const a=x.animate([{opacity:0,transform:`translateY(${recipe?14:28}px)`},{opacity:1,transform:'none'}],{duration:recipe?380:520,delay:(recipe?140:0)+Math.min(i++,10)*(recipe?40:60),easing:SOFT,fill:'backwards'});
   if(first&&again)a.currentTime=performance.now()-revealAt}
  first=false});
 list.forEach(x=>eye.observe(x))}
addEventListener('hashchange',()=>reveal());
const FOOD=['🍅','🥕','🌿','🧀','🍋','🥚','🍓','🧄'];
function flying(t,x,y){const s=el('span',t,{className:'fly',ariaHidden:'true'});(document.querySelector('dialog[open]')||document.body).append(s);s.style.transform=`translate(${x}px,${y}px)`;return s}
const fly=(s,frames,o)=>{const a=s.animate(frames,{fill:'both',...o});a.onfinish=a.oncancel=()=>s.remove()};
// rozsypuje małe warzywa z podanego miejsca
function burst(x,y,n){if(calm())return;
 for(let i=0;i<n;i++){const s=flying(FOOD[i%FOOD.length],x,y),w=(Math.random()-.5)*Math.min(innerWidth*.9,560),h=120+Math.random()*190,spin=(Math.random()-.5)*540;
  fly(s,[{transform:`translate(${x-12}px,${y}px) scale(.3)`,opacity:1,easing:'cubic-bezier(.2,.7,.5,1)'},{transform:`translate(${x-12+w*.65}px,${y-h}px) rotate(${spin*.6}deg)`,opacity:1,offset:.42,easing:'cubic-bezier(.5,0,.9,.6)'},{transform:`translate(${x-12+w}px,${y+230}px) rotate(${spin}deg)`,opacity:0}],{duration:1100+Math.random()*500})}}
// składniki wskakują z przycisku do koszyka
function flyToCart(b){if(calm())return;
 const f=b.getBoundingClientRect(),c=$('cartbtn').getBoundingClientRect(),x=f.left+f.width/2-12,y=f.top,tx=c.left+c.width/2-12,ty=Math.max(c.top+8,-40);
 for(let i=0;i<5;i++){const s=flying(FOOD[i],x,y),bend=(i-2)*34;
  fly(s,[{transform:`translate(${x}px,${y}px) scale(.4)`,opacity:0},{transform:`translate(${x+bend}px,${y-46}px) scale(1.15)`,opacity:1,offset:.25},{transform:`translate(${tx}px,${ty}px) scale(.45)`,opacity:.9}],{duration:640,delay:i*55,easing:'cubic-bezier(.45,.05,.35,1)'})}
 $('cartbtn').animate([{transform:'none'},{transform:'scale(1.18) rotate(-7deg)'},{transform:'scale(1.1) rotate(6deg)'},{transform:'none'}],{duration:420,delay:600})}
/* losowanie potrawy */
// Safari rysuje ramkę fokusu także po dotknięciu, gdy fokus ustawia skrypt; ramka ma być tylko przy obsłudze klawiaturą
const tapped=on=>document.documentElement.classList.toggle('tap',on);
addEventListener('pointerdown',()=>tapped(true),true);addEventListener('keydown',()=>tapped(false),true);
const dr=el('dialog',null,{id:'draw',ariaLabel:'Losowanie potrawy'}),drStrip=el('div',null,{className:'strip',ariaHidden:'true'}),drWon=el('div',null,{className:'won',role:'status'});
const drArm=el('i'),drLever=el('button',null,{type:'button',className:'lever',ariaLabel:'Pociągnij dźwignię w dół'}),drCook=el('button','Gotuję to',{type:'button',className:'on',onclick:()=>{const x=drPick;dr.close();open(x)}});
{const top=el('div',null,{className:'top'}),slot=el('div',null,{className:'slot'}),reel=el('div',null,{className:'reel'}),row=el('div',null,{className:'row'});
 top.append(el('h2','Co dziś ugotować?'),el('button','✕',{type:'button',ariaLabel:'Zamknij losowanie',onclick:()=>dr.close()}));
 drLever.append(drArm);reel.append(drStrip);slot.append(reel,drLever);row.append(drCook);dr.append(top,slot,drWon,row);document.body.append(dr)}
let drPick=null,drRun=0,drAnim=null,drClicks=null;
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const drPic=x=>{const p=pic(x);p.loading='eager';p.alt='';return p};
function drStop(){drRun++;drAnim?.cancel();drAnim=null;drClicks?.disconnect();drClicks=null}
function drReset(){drStop();armGo++;arm(0);armTaps=0;drPick=null;drCook.hidden=true;drLever.disabled=false;
 const a=mix(dishes());drStrip.style.transform='translateY(-100%)';drStrip.replaceChildren(...[0,1,2].map(i=>drPic(a[i%a.length])));
 drWon.replaceChildren(el('p','Złap dźwignię i pociągnij w dół.'))}
// dźwignia: kulka idzie za palcem lub myszą; puszczona dość nisko uruchamia losowanie, za wysoko tylko wraca
const ARM=98,PULL=160,PULL_OK=96;let armAt=0,armGo=0,armGrab=null,armTaps=0;
function arm(v){armAt=Math.max(0,Math.min(PULL,v));drArm.style.height=Math.abs(ARM-armAt)+'px';drArm.style.transform=armAt>ARM?'rotate(180deg)':''}
function armTo(v,ms,back){const run=++armGo,a=armAt,t0=performance.now();if(calm()){arm(v);return Promise.resolve()}
 return new Promise(ok=>{const f=now=>{if(run!=armGo)return ok();const k=Math.min(1,Math.max(0,(now-t0)/ms)),e=back?1+2.2*(k-1)**3+1.2*(k-1)**2:k*(2-k);arm(a+(v-a)*e);k<1?requestAnimationFrame(f):ok()};requestAnimationFrame(f)})}
drLever.onpointerdown=e=>{if(e.button||armGrab)return;armGo++;armGrab={id:e.pointerId,y:e.clientY,from:armAt,k:drLever.getBoundingClientRect().height/150||1,ready:false,moved:false};drLever.setPointerCapture(e.pointerId);drLever.classList.add('held')};
drLever.onpointermove=e=>{if(e.pointerId!=armGrab?.id)return;const d=(e.clientY-armGrab.y)/armGrab.k;if(Math.abs(d)>8)armGrab.moved=true;arm(armGrab.from+d);const ready=armAt>=PULL_OK;if(ready&&!armGrab.ready)navigator.vibrate?.(15);armGrab.ready=ready};
const armDrop=(e,ok)=>{if(e.pointerId!=armGrab?.id)return;const g=armGrab;armGrab=null;drLever.classList.remove('held');if(ok&&g.ready){armTaps=0;armTo(0,520,true);spin();return}
 if(ok&&!g.moved&&++armTaps>=3){armTaps=0;armPlay();return} // trzecie zwykłe kliknięcie też losuje: dla osób, które nie mogą przeciągać
 if(ok&&!g.moved)armTo(34,140).then(()=>armTo(0,320,true));else armTo(0,320,true);
 if(ok&&drWon.lastChild)drWon.lastChild.textContent=g.moved?'Jeszcze niżej! Pociągnij dźwignię do końca.':'Przytrzymaj kulkę i pociągnij ją w dół.'};
drLever.onpointerup=e=>{drLever.onpointermove(e);armDrop(e,true)};drLever.onpointercancel=e=>armDrop(e,false);
// klawiatura: Enter lub spacja
const armPlay=()=>{armTo(PULL,220).then(()=>armTo(0,520,true));spin()};
drLever.onclick=e=>{if(!e.detail)armPlay()};
// przycisk w menu podskakuje, a okienko wyrasta z jego miejsca
let drWait=false;
async function drawFrom(b){if(drWait||dr.open)return;
 if(!all.length){shut();lucky();return}
 let from=null;
 if(!calm()){drWait=true;b.firstChild.animate([{transform:'none'},{transform:'rotate(-18deg) scale(1.25)'},{transform:'rotate(16deg) scale(1.35)'},{transform:'rotate(-10deg) scale(1.25)'},{transform:'none'}],{duration:420});
  try{await b.animate([{transform:'none'},{transform:'scale(.93)',offset:.25},{transform:'scale(1.05)',offset:.65},{transform:'none'}],{duration:420,easing:'ease-out'}).finished}catch(e){}
  drWait=false;from=b.getBoundingClientRect()}
 shut();drReset();dr.showModal();winOpen('draw');drLever.focus();
 if(from?.width){const d=dr.getBoundingClientRect();dr.animate([{transform:`translate(${from.left+from.width/2-d.left-d.width/2}px,${from.top+from.height/2-d.top-d.height/2}px) scale(${from.width/d.width})`,opacity:.3},{transform:'none',opacity:1}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'})}}
// jedno kliknięcie na każde zdjęcie mijające środek; czasy wynikają z równomiernego hamowania bębna
function drSound(steps,ms){if(ac?.state!='running')return;
 const out=drClicks=ac.createGain(),t0=ac.currentTime;out.connect(ac.destination);
 for(let k=0;k<steps;k++){const o=ac.createOscillator(),g=ac.createGain(),t=t0+ms/1000*(1-Math.sqrt(1-(k+.5)/steps));
  o.type='triangle';o.frequency.setValueAtTime(k==steps-1?1500:1900,t);o.frequency.exponentialRampToValueAtTime(500,t+.025);
  g.gain.setValueAtTime(k==steps-1?.35:.2,t);g.gain.exponentialRampToValueAtTime(.001,t+.03);o.connect(g).connect(out);o.start(t);o.stop(t+.035)}}
async function spin(){
 if(!all.length||drLever.disabled)return;
 drStop();sound();
 const run=drRun,last=drPick,still=calm(),dish=dishes(),rest=dish.filter(x=>x.id!=last?.id),from=rest.length?rest:dish,win=from[Math.random()*from.length|0];
 drLever.disabled=drCook.hidden=true;drWon.replaceChildren(el('p','Losuję…'));
 // najwyżej 12 różnych zdjęć na bębnie; wynik jest przedostatni, a na początku zostaje to, co widać teraz
 const few=mix(dishes()).slice(0,11),now=[...drStrip.children].slice(-3),n=still?0:46,ms=3250,end=3+n;
 drStrip.replaceChildren(...now,...Array.from({length:n},(_,i)=>drPic(few[i%few.length])),drPic(win),drPic(few[(n+1)%few.length]));drStrip.style.transform='translateY(-100%)';
 await Promise.race([Promise.all([...drStrip.querySelectorAll('img')].map(i=>i.decode().catch(()=>{}))),new Promise(ok=>setTimeout(ok,1500))]);
 if(run!=drRun||!dr.open)return;
 const to=`translateY(${-end*100}%)`;
 if(!still){drSound(end-1,ms);drAnim=drStrip.animate([{transform:'translateY(-100%)'},{transform:to}],{duration:ms,easing:'cubic-bezier(.3333,.6667,.6667,1)'});try{await drAnim.finished}catch(e){return}if(run!=drRun)return}
 drStrip.style.transform=to;drPick=win;
 drWon.replaceChildren(el('h3',win.name),el('p',win.cat+(win.time?', '+win.time+' min':'')),el('small','Pociągnij dźwignię w dół, żeby losować jeszcze raz.'));
 drCook.hidden=drLever.disabled=false;drCook.focus();
 if(!still){const b=drStrip.parentNode.getBoundingClientRect();burst(b.left+b.width/2,b.top+b.height*.6,16);drWon.firstChild.animate([{transform:'scale(.6)',opacity:0},{transform:'scale(1.08)',opacity:1,offset:.6},{transform:'none'}],{duration:420,easing:'ease-out'})}}
dr.addEventListener('close',()=>{drStop();winShut('draw')});onBackdrop(dr,()=>dr.close());
addEventListener('hashchange',()=>{if(dr.open)dr.close()});
/* pojedynek sztućców nad pomocnikami */
const duFork=svg('g',{},svg('path',{d:'M17 3v6a4.5 4.5 0 0 0 9 0V3M21.5 3v22'})),duSpoon=svg('g',{},svg('path',{d:'M40 14.5V25'}),svg('ellipse',{cx:40,cy:8.5,rx:4.5,ry:6,fill:'currentColor'})),duKnife=svg('g',{},svg('path',{d:'M60 25V3c-4.5 2.5-5.5 8-4.5 13.5H60',fill:'currentColor'}));
const duArt=svg('svg',{viewBox:'0 0 80 28',width:80,height:28,'aria-hidden':'true'},duFork,duSpoon,duKnife),duBtn=el('button',null,{id:'duel',type:'button',ariaLabel:'Pojedynek sztućców',title:'Kliknij, a zaczną walczyć'});
duBtn.append(duArt);$('tools').prepend(duBtn);
// czas [ms], a dalej przesunięcie i obrót: widelec, łyżka, nóż; na końcu miejsce iskier przy zderzeniu
const DUEL=[[0,[0,0,0],[0,0,0],[0,0,0]],[260,[-9,0,-28],[0,-1,10],[9,0,28]],
 [480,[1,0,30],[1,0,-22],[10,0,24],[32,0]],[680,[-9,0,-24],[2,-1,18],[11,0,32]],
 [880,[-10,0,-28],[-1,0,22],[-1,0,-30],[47,0]],[1080,[-12,0,-34],[0,-15,150],[12,0,34]],
 [1300,[10,0,34],[0,-24,360],[-10,0,-34],[40,2]],[1500,[-3,0,-16],[0,-27,480],[3,0,16]],
 [1700,[9,-3,48],[0,-25,600],[-9,-3,-48],[40,0]],[1960,[-13,0,-38],[0,-30,720],[13,0,38]],
 [2240,[8,1,32],[0,-9,720],[-8,1,-32],[40,-3,2]],[2480,[-6,0,-16],[0,-7,720],[6,0,16]],[2700,[0,0,16],[0,0,734],[0,0,-16]],[2950,[0,0,0],[0,0,720],[0,0,0]]];
const duMs=2950,duHits=DUEL.filter(f=>f[4]);
// brzęk: krótki szum uderzenia i kilka wysokich, nierównych tonów stali
function clang(t,loud){const out=ac.createGain();out.gain.value=.16*loud;out.connect(ac.destination);
 const n=ac.createBufferSource(),b=ac.createBuffer(1,ac.sampleRate*.05|0,ac.sampleRate),d=b.getChannelData(0),f=ac.createBiquadFilter(),k=1+(Math.random()-.5)*.16;
 for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);f.type='highpass';f.frequency.value=2500;n.buffer=b;n.connect(f).connect(out);n.start(t);
 [[1150,.5,.35],[2730,.8,.5],[3910,.6,.42],[5480,.45,.3],[7350,.3,.2]].forEach(([hz,v,len])=>{const o=ac.createOscillator(),g=ac.createGain();len*=loud;o.type='triangle';o.frequency.setValueAtTime(hz*k*1.02,t);o.frequency.exponentialRampToValueAtTime(hz*k,t+.06);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v*.5,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(out);o.start(t);o.stop(t+len+.02)})}
let duOn=false;
duBtn.onclick=async()=>{if(duOn)return;duOn=true;
 try{sound();if(ac)await Promise.race([ac.resume(),new Promise(k=>setTimeout(k,250))]);const loud=ac?.state=='running',t0=loud?ac.currentTime+.02:0;
  if(calm()){if(loud)clang(t0,1.3);return}
  if(loud)duHits.forEach(f=>clang(t0+f[0]/1000,f[4][2]?1.5:1));
  const o={duration:duMs,easing:'linear'},run=[duFork,duSpoon,duKnife].map((g,i)=>g.animate(DUEL.map(f=>({offset:f[0]/duMs,transform:`translate(${f[i+1][0]}px,${f[i+1][1]}px) rotate(${f[i+1][2]}deg)`,easing:f[4]?'ease-out':'ease-in'})),o));
  run.push(duArt.animate([{transform:'none'},{transform:'scale(2.2)',offset:.09},{transform:'scale(2.2)',offset:.88},{transform:'none'}],{duration:duMs,easing:'ease-in-out'}));
  for(const [ms,,,,[x,y,big]] of duHits){const s=svg('path',{class:'spark',d:'M0-3v-4M0 3v4M-3 0h-4M3 0h4M-2-2l-3-3M2 2l3 3M-2 2l-3 3M2-2l3-3'});duArt.append(s);
   const a=k=>`translate(${x}px,${y}px) scale(${k})`;const an=s.animate([{opacity:1,transform:a(.2)},{opacity:1,transform:a(big?1.5:1),offset:.4},{opacity:0,transform:a(big?2:1.2)}],{delay:ms,duration:big?420:260,easing:'ease-out'});an.finished.catch(()=>{}).then(()=>s.remove())}
  await Promise.all(run.map(a=>a.finished))}catch(e){}finally{duOn=false}};
/* niespodzianki: napis zależny od dnia i pory, śnieg na święta, deszcz jedzenia */
function greet(d=new Date()){const day=(d.getMonth()+1)+'-'+d.getDate(),h=d.getHours();return day=='5-25'||day=='3-23'?'Wszystkiego najlepszego! 🎂':h>=22||h<4?'Znowu podjadasz?':'Co dziś gotujemy?'}
let shownGreet=greet();
// iPhone, strona otwarta z ekranu głównego: po geście „wstecz” animacja CSS śniegu staje i skacze dopiero przy przewijaniu.
// Tam płatki przesuwa skrypt, tym samym torem co @keyframes snow; gdy klatki ekranu nie przychodzą, zastępuje je zegar.
function snowSteps(s){s.classList.add('steps');
 const fs=[...s.children].map(f=>({f,t:parseFloat(f.style.animationDuration),d:parseFloat(f.style.animationDelay),dx:parseFloat(f.style.getPropertyValue('--dx'))}));
 let frame,timer;
 const step=()=>{cancelAnimationFrame(frame);clearTimeout(timer);
  if(!s.isConnected){document.removeEventListener('visibilitychange',step);return}
  if(document.hidden)return; // wznawia visibilitychange
  if(!calm()){const now=performance.now()/1000,h=innerHeight+60;
   for(const {f,t,d,dx} of fs){const p=(now-d)/t%1;f.style.transform=`translate3d(${dx*(1-Math.abs(2*p-1))}px,${p*h-30}px,0)`}}
  frame=requestAnimationFrame(step);timer=setTimeout(step,40)};
 document.addEventListener('visibilitychange',step);step()}
function winter(){const d=new Date(),on=d.getMonth()==11&&d.getDate()>=20&&d.getDate()<=28,was=$('snow');if(on==!!was)return;
 if(!on){was.remove();$('hat')?.remove();return}
 const s=el('div',null,{id:'snow',ariaHidden:'true'});for(let i=0;i<(innerWidth<600?16:28);i++){const f=el('i',i%4?'':'❄\uFE0E'),t=9+Math.random()*9,r=4+Math.random()*5;if(i%4)f.style.width=f.style.height=r+'px';else f.style.fontSize=r*2.4+'px';
  f.style.left=Math.random()*100+'%';f.style.setProperty('--dx',(Math.random()*80-40|0)+'px');f.style.animationDuration=t+'s';f.style.animationDelay=-Math.random()*t+'s';s.append(f)}
 document.body.append(s);if(navigator.standalone)snowSteps(s);
 $('home').append(svg('svg',{id:'hat',viewBox:'0 0 40 32','aria-hidden':'true'},svg('path',{d:'M5 24C9 9 20 2 35 13c-6-1-6 5-5 11z',fill:'#c8322b'}),svg('rect',{x:2,y:22,width:31,height:7,rx:3.5,fill:'#fff',stroke:'#d9cfc4'}),svg('circle',{cx:35,cy:14,r:4,fill:'#fff',stroke:'#d9cfc4'})))}
winter();setInterval(()=>{const was=shownGreet;shownGreet=greet();if(shownGreet!=was&&$('h').textContent==was)$('h').textContent=shownGreet;winter()},30000);
let homeHits=[],raining=false;
$('home').addEventListener('click',()=>{const t=performance.now();homeHits=homeHits.filter(x=>t-x<2000).concat(t);if(homeHits.length>=5){homeHits=[];foodRain()}});
async function foodRain(){if(raining)return;const F=['🍣','🍜','🍅','🧀'];if(calm()){say($('home'),F.join(' '));return}
 raining=true;try{const n=innerWidth<600?28:48,runs=[];for(let i=0;i<n;i++){const x=Math.random()*(innerWidth-40),s=flying(F[i%4],x,-70),r=(Math.random()*720-360)|0;s.style.fontSize=1.6+Math.random()*1.4+'rem';
  runs.push(s.animate([{transform:`translate(${x}px,-70px) rotate(0)`},{transform:`translate(${x+Math.random()*60-30}px,${innerHeight+70}px) rotate(${r}deg)`}],{duration:1500+Math.random()*1300,delay:Math.random()*1500,easing:'cubic-bezier(.4,0,.9,.7)',fill:'both'}).finished.catch(()=>{}).then(()=>s.remove()))}
  await Promise.all(runs)}finally{raining=false}}
/* co mam w lodówce: dopasowanie przepisów do składników, bez AI i bez wysyłania danych */
const fr=el('dialog',null,{id:'fridge',ariaLabel:'Co mam w lodówce?'}),frBtn=el('button',null,{id:'frbtn',className:'corner',type:'button',ariaLabel:'Co mam w lodówce?',title:'Co mam w lodówce?'});
{const st={stroke:'#4d6b7a','stroke-width':1.5,'stroke-linejoin':'round','stroke-linecap':'round'},door=(c,d,h)=>svg('g',{class:'door '+c},svg('path',{d,fill:'#cfe6ef',...st}),svg('path',{d:h,fill:'none',...st}));
 frBtn.append(svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},svg('path',{d:'M7 20.5v2M17 20.5v2',stroke:'#4d6b7a','stroke-width':2,'stroke-linecap':'round'}),
  svg('rect',{x:4.5,y:1.5,width:15,height:19.5,rx:2.5,fill:'#fff2bf',...st}),
  svg('path',{d:'M5.5 8.5h13M5.5 14.5h13',stroke:'#9dbccb','stroke-width':.9}),
  svg('rect',{x:7,y:5,width:4,height:3,rx:.5,fill:'#8fc3dd'}),svg('circle',{cx:15,cy:6.4,r:1.6,fill:'#e9a7b8'}),
  svg('rect',{x:7,y:10,width:2.6,height:4,rx:.6,fill:'#fff',stroke:'#9dbccb','stroke-width':.5}),svg('circle',{cx:12.4,cy:12.5,r:1.5,fill:'#c8322b'}),svg('circle',{cx:16,cy:12.6,r:1.4,fill:'#e8893a'}),
  svg('path',{d:'M7 20v-3.4L11.5 18v2z',fill:'#f0b93a'}),svg('ellipse',{cx:15,cy:18.4,rx:2.6,ry:1.5,fill:'#6fa24a'}),
  door('dtop','M7 1.5h10A2.5 2.5 0 0 1 19.5 4v4.5h-15V4A2.5 2.5 0 0 1 7 1.5z','M16 4.5v1.8'),door('dbot','M4.5 8.5h15v10A2.5 2.5 0 0 1 17 21H7a2.5 2.5 0 0 1-2.5-2.5z','M16 11.5v4')),el('span','Co mam w lodówce?'))}
const frIn=el('input',null,{id:'frq',maxLength:200,placeholder:'Wpisz produkty',ariaLabel:'Produkty, które masz',autocomplete:'off'}),frInfo=el('p',null,{role:'status'}),frOut=el('div',null,{id:'frout'});
fr.append(el('button','✕',{id:'frx',type:'button',ariaLabel:'Zamknij pomocnika',onclick:()=>closeFridge()}),el('h2','Co mam w lodówce?'),frIn);
// losujemy tylko to, z czego da się coś ugotować według zapisanych przepisów
const frParts=()=>splitProducts(frIn.value),frHints=hints('Może masz?',15,()=>HINTS.filter(t=>all.some(r=>lines(r.ing).some(l=>compare(t,l)))),t=>frParts().some(x=>fold(x)==fold(t)),
 t=>{const a=frParts(),b=a.filter(x=>fold(x)!=fold(t)),w=(b.length<a.length?b:[...a,t]).join(', '),v=w+(w&&document.activeElement==frIn?', ':'');if(v.length>frIn.maxLength){say(frIn,'Pole jest pełne. Usuń najpierw jakiś produkt.');return}frIn.value=v;frIn.oninput()});
// najwyżej dwie podpowiedzi do składnika, przy którym stoi kursor; tylko takie, które są w przepisach
const frTips=el('div',null,{className:'hrow frtips',hidden:true,role:'group',ariaLabel:'Podpowiedzi'});let frPool=[];
frIn.onfocus=()=>{const l=all.flatMap(r=>lines(r.ing).map(words));frPool=known().filter(n=>{const w=words(n);return w.length&&l.some(x=>w.every(y=>x.includes(y)))})};
function drawFrTips(){const v=frIn.value,c=frIn.selectionStart??v.length,from=v.lastIndexOf(',',c-1)+1,next=v.indexOf(',',c),to=next<0?v.length:next,has=frParts().map(fold);
 frTips.replaceChildren(...match(frPool.filter(n=>!has.includes(fold(n))),v.slice(from,to),2).map(n=>el('button',n,{type:'button',onclick:()=>{
  const head=v.slice(0,from)+(from?' ':'')+n+(next<0?', ':''),t=head+v.slice(to);if(t.length>frIn.maxLength){say(frIn,'Pole jest pełne. Usuń najpierw jakiś produkt.');return}
  frIn.value=t;frIn.focus();frIn.setSelectionRange(head.length,head.length);frIn.oninput(true)}})));frTips.hidden=!frTips.children.length}
// dotknięcie składnika nie zamyka klawiatury; pasek przewijania rzędu działa normalnie
frTips.onmousedown=frHints.box.onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()};
fr.append(frTips,frHints.box,frInfo,frOut);document.body.append(frBtn,fr);
// odmiana: nieregularne słowa mają stałą formę, w reszcie odcinamy końcówkę; przymiotnik („ryżowy”) i zdrobnienie („serek”) to inne słowa niż „ryż” i „ser”
const FORMS=[[/^jaj(a|o|em|ami|k[aoiu]|kiem|kami|ek)?$/,'jajko'],[/^cuk(ier|ru|rem)$/,'cukier'],[/^(mak[aieo]|mace)$/,'maka'],[/^oliw[aeoy]$/,'oliwa'],[/^mies(o|a|em)$/,'mieso'],[/^masl(o|a|em)$/,'maslo'],[/^oc(et|tu|tem)$/,'ocet'],[/^march(ew|wi|ewk[aieo]|ewek)$/,'marchewka']];
const ENDING=/^(.{3,}?)(iego|iemu|iami|ego|emu|ami|iem|iej|ich|imi|ach|ych|ymi|ow|om|em|ej|im|ym|ia|ie|ii|iu|[aeiouy])$/;
const stem=w=>(FORMS.find(f=>f[0].test(w))||[0,w.replace(ENDING,'$1').replace(/([^aeiouy])ek$/,'$1k')])[1];
const setOf=t=>new Set(t.split(' '));
// miary na początku i słowa, które nie zmieniają produktu
const UNITS=setOf('lyzk lyzeczk szklank garsc garstk plaster plastr plasterk kromk zabk lisc listk arkusz opakowan paczk puszk sloik sloiczk kostk szczypt odrobin galazk peczk kawalk kropl sztuk szt dag dkg litr kieliszk krazk torebk butelk porcj glowk pol polow czubat plask lodyg');
const PLAIN=setOf('oraz mam jest tez troch dla okol kilk swiez surow posiekan pokrojon start ugotowan duz mal sredni drobn drobno cienk miekk zimn ciepl goracy gorac roztopion rozpuszczon obran umyt dojrzal plynn przesian ulubion domow typ extr ekstr');
// odmiany, które nadal są tym samym produktem: „mąka” pasuje do mąki pszennej, ale nie do ziemniaczanej
const KINDS=Object.fromEntries(Object.entries({tortill:'plack pszenn kukurydzian pelnoziarnist',maka:'pszenn pelnoziarnist tortow uniwersaln krupczatk',ryz:'sush bial basmat jasminow dlugoziarnist',ser:'zolt',jajko:'wiejsk kurz',mlek:'krow',chleb:'tostow pszenn zytn razow bial',
 makaron:'spaghett penn fusill tagliatell farfall swiderk',cukier:'bial krysztal',cebul:'zolt bial czerwon',papryk:'czerwon zolt zielon',pomidor:'malinow koktajlow',ziemniak:'mlod',kurczak:'piers filet udk',indyk:'piers filet',losos:'filet sush',dorsz:'filet',
 oliwa:'oliwk virgin',olej:'rzepakow slonecznikow roslinn',jogurt:'naturaln greck',bulk:'pszenn burger',bulion:'warzywn drobiow wolow',salat:'rzymsk lodow maslow',czekolad:'gorzk',miod:'lipow wielokwiatow',mieso:'mielon',wolowin:'mielon',wieprzowin:'mielon',cynamon:'mielon',
 fet:'ser',cheddar:'ser',mozzarell:'ser',parmezan:'ser'}).map(([k,v])=>[k,setOf(v)]));
const PURPOSE=/(^| )do (\S+[ae]nia|smaku|dekoracji|formy)(?= |$)/g,wordsMemo=new Map();
// nazwa produktu bez ilości, miary i przygotowania: „400 ml mleka kokosowego” → mlek, kokosow
function words(t){let w=wordsMemo.get(t);if(w)return w;
 w=fold(t).replace(PURPOSE,(m,_,x)=>x=='pieczenia'?m:' ').split(/[^a-z]+/).filter(x=>x.length>2).map(stem).filter(x=>!PLAIN.has(x));
 while(w.length>1&&UNITS.has(w[0]))w.shift();
 if(wordsMemo.size>3000)wordsMemo.clear();wordsMemo.set(t,w);return w}
// 2: ten sam produkt, 1: podobny, ale niepewny (jedna nazwa jest ogólniejsza albo to zdrobnienie), 0: inny
// „mięso wołowe” to to samo co „wołowina”
const MEAT=['wolow','wieprzow','cielec','jagniec'],meat=w=>{const m=w.includes('mieso')&&MEAT.find(x=>w.includes(x));return m?[...w.filter(x=>x!='mieso'&&x!=m),m+'in']:w};
const compareWords=(a,b)=>Math.max(sameWords(a,b),sameWords(meat(a),meat(b)));
function sameWords(a,b){if(!a.length||!b.length)return 0;
 // samo „ser” może oznaczać każdy z tych serów, ale tego nie wiemy
 if(a.length==1&&a[0]=='ser'&&b.some(x=>CHEESE.has(x)))return 1;
 const small=(x,y)=>x+'k'==y||y+'k'==x,both=a.filter(x=>b.includes(x)),near=both.length?[]:a.filter(x=>b.some(y=>small(x,y)));if(!both.length&&!near.length)return 0;
 const extra=(x,y)=>x.filter(v=>!y.includes(v)&&!near.some(n=>n==v||small(n,v))),ea=extra(a,b),eb=extra(b,a),kind=x=>both.some(k=>KINDS[k]?.has(x));
 if(ea.length&&eb.length)return [...ea,...eb].every(kind)?1:0;
 return !near.length&&[...ea,...eb].every(kind)?2:1}
// linia przepisu może podawać zamienniki: „masło lub margaryna”
const options=line=>line.replace(/([^\d\s]\s*)\/(?=\s*[^\d\s])/g,'$1 lub ').split(/\s(?:lub|albo)\s/i).map(words),
 compare=(have,line)=>Math.max(...options(line).map(x=>compareWords(words(have),x)));
// przecinki i „i” rozdzielają produkty; bez przecinków szukamy w tekście znanych nazw, a dalsze określenia dołączamy do poprzedniej
const HEADS=new Set(PRODUCTS.map(p=>words(p)[0]).filter(x=>x!='mrozon')),CHEESE=setOf('fet cheddar mozzarell parmezan');
doubles=items=>{const out=new Set(),opts=items.map(x=>options(x.text));
 items.forEach((x,i)=>{for(let j=0;j<i;j++)if(opts[i].some(p=>opts[j].some(q=>compareWords(p,q)==2)))out.add(x).add(items[j])});return out};
drawShop();
function splitProducts(text){const parts=text.split(/[,;+&\n]|\s(?:i|oraz)\s/i).map(x=>x.trim()).filter(Boolean);if(/[,;\n]/.test(text))return parts;
 const names=[...PRODUCTS,...all.flatMap(r=>lines(r.ing))].map(words).filter(w=>w.length);
 return parts.flatMap(p=>{const raw=p.split(/\s+/),w=raw.map(x=>words(x)[0]),out=[];let cur=[],full=false,glue=false;
  for(let i=0;i<raw.length;i++){const next=w.slice(i).filter(Boolean),fits=names.filter(n=>n.every((x,j)=>x==next[j])).reduce((m,n)=>Math.max(m,n.length),0),amount=/^[\d½¼¾⅓⅔]/.test(raw[i])&&!raw[i].includes('%')&&i<raw.length-1,
    starts=w[i]&&(fits||HEADS.has(w[i])||UNITS.has(w[i]))&&!(CHEESE.has(w[i])&&w[i-1]=='ser');
   if(full&&!glue&&(starts||amount)){out.push(cur.join(' '));cur=[];full=false}
   cur.push(raw[i]);if(w[i])glue=false;if(/^(z|ze|do|na|w|bez|od)$/i.test(raw[i]))glue=true;
   if(starts&&!UNITS.has(w[i])){full=true;for(let left=fits-1;left>0&&i<raw.length-1;){cur.push(raw[++i]);if(w[i])left--}}}
  if(cur.length)out.push(cur.join(' '));return out})}
const always=l=>/^(szczypta |odrobina )?(sol|soli|pieprz|pieprzu|woda|wody)( |$)/.test(fold(l).replace(/^[\d.,\/½¼¾⅓⅔\s–-]+(ml|g|l|lyzk\S*|lyzecz\S*|szklan\S*)?\s*/,''));
function fridge(){frHints.draw();
 const q=frParts().filter(x=>words(x).length);
 if(!q.length){frInfo.textContent=all.length?'':'Nie ma jeszcze przepisów.';frOut.replaceChildren();return}
 const found=all.map(r=>{const l=lines(r.ing).map(x=>[x,Math.max(...q.map(k=>compare(k,x)))]),pick=n=>l.filter(x=>x[1]==n&&(n==2||!always(x[0]))).map(x=>x[0]),have=pick(2);
  return {r,have,check:pick(1),miss:pick(0),hits:q.filter(k=>have.some(x=>compare(k,x)==2)).length}})
  .filter(x=>x.hits||x.check.length).sort((a,b)=>b.hits-a.hits||a.miss.length-b.miss.length||(a.r.time||999)-(b.r.time||999)).slice(0,12);
 frInfo.textContent=found.length?'Pasujące przepisy: '+found.length+'. Na górze te, do których masz najwięcej.':'Żaden przepis nie pasuje do tych składników.';
 frOut.replaceChildren(...found.map(({r,have,check,miss})=>{const b=el('button',null,{type:'button',onclick:()=>closeFridge(()=>open(r))});
  b.append(el('b',r.name+(r.time?', '+r.time+' min':'')),...[have.length&&'✓ Masz: '+have.join(', '),check.length&&'Sprawdź: '+check.join(', '),miss.length?'Brakuje: '+miss.join(', '):!check.length&&'Masz wszystko!'].filter(Boolean).map(t=>el('span',t)));return b}))}
// po pierwszej literze okno idzie w górę i mieści się nad klawiaturą telefonu; puste pole przywraca je na miejsce
let frMove=null;
function frFit(){if(!fr.open)return;const z=vv&&vv.scale<1.01,h=z?vv.height:innerHeight,top=z?vv.offsetTop:0;fr.style.translate='';
 if(!fr.classList.contains('up')){const over=Math.min(fr.offsetTop+fr.offsetHeight+8-top-h,fr.offsetTop-top-8);if(over>0)fr.style.translate='0 '+-over+'px';return}
 const room=innerWidth<=1000&&h>520?112:12;
 fr.style.setProperty('--top',top+12+'px');fr.style.setProperty('--room',h-12-room+'px')}
vv?.addEventListener('resize',frFit);vv?.addEventListener('scroll',frFit);addEventListener('resize',frFit);
// rząd składników znika tylko na czas podpowiedzi do niedokończonego słowa; wpisane produkty, które są w przepisach, stają w nim pierwsze (najnowszy na początku)
frIn.oninput=e=>{const up=!!frIn.value.trim();if(e){drawFrTips();if(frTips.hidden)frHints.pin(frParts().filter(x=>all.some(r=>lines(r.ing).some(l=>compare(x,l)==2))).map(x=>x[0].toLowerCase()+x.slice(1)).reverse())}else frTips.hidden=true;frHints.box.classList.toggle('typed',!frTips.hidden);const moved=up!=fr.classList.contains('up'),was=fr.getBoundingClientRect().top;fridge();fr.scrollTop=0;
 if(moved){frMove?.cancel();fr.classList.toggle('up',up);frFit();const d=was-fr.getBoundingClientRect().top;if(!calm()&&!frGone&&d)frMove=fr.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.8,.2,1)'})}};
// okno wylatuje z otwartej lodówki, a przy zamykaniu do niej wraca i drzwi się zamykają
let frFly=null,frGone=false,frThen=null;
const frIcon=frBtn.firstChild;
const flyAt=(icon,box)=>{const f=icon.getBoundingClientRect(),d=box.getBoundingClientRect(),k=Math.min(f.width*.6/d.width,f.height*.7/d.height),x=f.left+f.width/2-d.left-d.width/2,y=f.top+f.height/2-d.top-d.height/2;
 return {inside:`translate(${x}px,${y}px) scale(${k})`,above:`translate(${x*.75}px,${y*.6}px) scale(${Math.max(k,.35)})`}},frAt=()=>flyAt(frIcon,fr);
function openFridge(){frHints.open();fridge();frGone=false;fr.classList.toggle('up',!!frIn.value.trim());
 // miejsce docelowe mierzymy przy już powiększonej lodówce
 frBtn.classList.add('still','open');fr.showModal();winOpen('fridge');frFit();fr.scrollTop=0;const at=frAt();if(calm()){frBtn.classList.remove('still');return}
 frBtn.classList.remove('open');frIcon.getBoundingClientRect();frBtn.classList.remove('still');frBtn.classList.add('open');
 frFly=fr.animate([{transform:at.inside,opacity:0},{transform:at.inside,opacity:1,offset:.08},{transform:at.above,opacity:1,offset:.45},{transform:'none',opacity:1}],{duration:520,delay:240,easing:'cubic-bezier(.3,.1,.2,1)',fill:'backwards'})}
function closeFridge(then){if(!fr.open||frGone)return;frGone=true;frThen=then;const end=()=>fr.close();if(calm()){end();return}
 const c=getComputedStyle(fr),now={transform:c.transform,opacity:c.opacity};frFly?.cancel();frMove?.cancel();const at=frAt();fr.classList.add('out');
 frFly=fr.animate([now,{transform:at.above,opacity:1,offset:.5},{transform:at.inside,opacity:1,offset:.92},{transform:at.inside,opacity:0}],{duration:420,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'});frFly.onfinish=end}
fr.addEventListener('close',()=>{frTips.hidden=true;frHints.box.classList.remove('typed');frHints.shut();frFly?.cancel();frFly=null;fr.classList.remove('out','up');frBtn.classList.remove('open');const then=frThen;frThen=null;winShut('fridge',then)});
fr.addEventListener('cancel',e=>{if(e.target==fr&&!calm()){e.preventDefault();closeFridge()}});
frBtn.onclick=openFridge;
// przyciski w rogach chowają się podczas przewijania i wracają chwilę po zatrzymaniu
let lastY=scrollY,cornerTimer;addEventListener('scroll',()=>{const y=Math.max(0,scrollY),away=on=>{for(const b of [frBtn,clBtn])b.classList.toggle('away',on)};
 if(Math.abs(y-lastY)>6){lastY=y;if(!fr.open&&!cl.open)away(true)}clearTimeout(cornerTimer);cornerTimer=setTimeout(()=>away(false),300)},{passive:true});
onBackdrop(fr,()=>closeFridge());
/* kalkulator w prawym rogu: ikonka urasta do kalkulatora, a przy zamykaniu maleje z powrotem */
const cl=el('dialog',null,{id:'calc',ariaLabel:'Kalkulator'}),clBtn=el('button',null,{id:'clbtn',className:'corner',type:'button',ariaLabel:'Kalkulator',title:'Kalkulator'});
// Ikonka to pomniejszony kalkulator: ekran i klawisze leżą tam, gdzie prawdziwe (239 × 324), więc przy powiększaniu jedno płynnie przechodzi w drugie
const clArt=()=>{const key=(c,r,fill,n=1)=>svg('rect',{x:25+c*51,y:85+r*45,width:36+(n-1)*51,height:29,rx:9,fill}),k=[];
 for(let r=0;r<5;r++)for(let c=0;c<4;c++)if(r<4||c!=1)k.push(key(c,r,r==4&&c==3?'#c8322b':c==3?'#e8893a':r?'#4d6b7a':'#7fa3b5',r==4&&!c?2:1));
 return svg('g',{},svg('rect',{x:8,y:8,width:223,height:308,rx:30,fill:'#cfe6ef',stroke:'#4d6b7a','stroke-width':16}),svg('rect',{x:28,y:28,width:183,height:40,rx:10,fill:'#fff'}),...k)};
{const g=clArt();g.setAttribute('transform','translate(4,1.2) scale(.0667)');clBtn.append(svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},g),el('span','Kalkulator'))}
const clScr=el('div',null,{id:'clscr',tabIndex:-1,autofocus:true}),clExp=el('div',null,{id:'clexp'}),clRes=el('div',null,{id:'clres',role:'status'}),clKeys=el('div',null,{id:'clkeys'});
// clText: działanie tak, jak je widać, np. „200+10%”; clDone: na ekranie jest gotowy wynik
// clAns: dokładny wynik, który na ekranie jest zaokrąglony; liczy się, dopóki działanie zaczyna się od niego
let clText='',clDone=false,clAns=null;
const clNum=t=>+t.replace(',','.'),clShow=n=>n.toFixed(8).replace(/\.?0+$/,'').replace('.',',').replace(/^-0$/,'0').replace('-','−'),
 clPretty=t=>t.replace(/(\d+)(,\d*)?/g,(m,i,f='')=>i.replace(/\B(?=(\d{3})+$)/g,'\u00a0')+f).replace(/([^(])([+−×÷])/g,'$1 $2 ');
// Najpierw mnożenie i dzielenie, potem dodawanie i odejmowanie. „200+10%” to 220, a „10%×200” to 20.
function clCount(t){t=t.replace(/[+−×÷]+$/,'');const m=t.match(/[+−×÷]|[\d,]+%?/g)||[];if(!m.length)return null;
 const exact=clAns&&t.startsWith(clAns.t)&&!/[\d,]/.test(t[clAns.t.length]||'')?Math.abs(clAns.n):null;let neg=false;if(m[0]=='−'){neg=true;m.shift()}
 const terms=[];let sign=neg?-1:1;
 for(let i=0;i<m.length;i+=2){const pct=m[i].endsWith('%'),v=(i||exact==null?clNum(m[i].replace('%','')):exact)/(pct?100:1),op=m[i-1];
  if(op=='×'||op=='÷'){const l=terms.at(-1);if(op=='÷'&&!v)throw new Error('Nie dziel przez zero.');l.v=op=='×'?l.v*v:l.v/v;l.pct=false}
  else{if(i)sign=op=='−'?-1:1;terms.push({v,sign,pct:pct&&i>0})}}
 const n=+terms.reduce((s,x)=>s+x.sign*(x.pct?s*x.v:x.v),0).toPrecision(12);if(Math.abs(n)>=1e15)throw new Error('Za duża liczba.');return n}
function clDraw(){let r='';if(!clDone)try{const n=/\d.*[+−×÷%]/.test(clText)?clCount(clText):null;if(n!=null)r='= '+clPretty(clShow(n))}catch(e){r=e.message}
 clExp.textContent=clPretty(clText)||'0';clRes.textContent=r;clExp.style.fontSize=clExp.textContent.length>12?'1rem':'';clExp.scrollLeft=clExp.scrollWidth}
function clPress(k){const last=clText.at(-1)||'',num=clText.match(/[\d,]*$/)[0];
 if(k=='C')clText='';
 else if(k=='⌫')clText=clDone?'':clText.slice(0,-1);
 else if(k=='='){try{const n=clCount(clText);if(n==null)return;clText=clShow(n);clAns={t:clText,n};clDone=true;clDraw()}catch(e){}return}
 else if(/\d|,/.test(k)){if(clDone)clText='',clAns=null;const n=clDone?'':num;if(!clDone&&last=='%'||n.replace(',','').length>=12||clText.length>=80||k==','&&n.includes(','))return;
  if(k==',')clText+=n?',':'0,';else clText=n=='0'?clText.slice(0,-1)+k:clText+k}
 else if(k=='%'){if(!/\d/.test(last))return;clText+=k}
 else{if(!clText||clText=='−'){if(k!='−')return;clText='−'}else clText=clText.replace(/[+−×÷,]+$/,'')+k}
 if(clAns&&!clText.startsWith(clAns.t))clAns=null;clDone=false;clDraw()}
for(const k of ['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0',',','='])clKeys.append(el('button',k,{type:'button',className:k=='='?'on':k=='0'?'zero':/[\d,]/.test(k)?'':'op',ariaLabel:{C:'Wyczyść','⌫':'Usuń ostatni znak','%':'procent','÷':'podzielić przez','×':'razy','−':'minus','+':'plus',',':'przecinek','=':'równa się'}[k]||k,onclick:()=>clPress(k)}));
{const top=el('div',null,{id:'cltop'});clScr.append(clExp,clRes);top.append(el('button','✕',{type:'button',ariaLabel:'Zamknij kalkulator',onclick:()=>closeCalc()}),clScr);cl.append(top,clKeys);document.body.append(clBtn,cl);clDraw()}
cl.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k={'*':'×',x:'×','/':'÷',':':'÷','-':'−','.':',',Enter:'=',Backspace:'⌫',Delete:'C',c:'C'}[e.key]||e.key;
 if(k=='='&&e.target.closest('#cltop button')||!/^[\dC⌫%÷×−+,=]$/.test(k))return;e.preventDefault();clPress(k)});
// na czas ruchu kalkulator ma na sobie powiększony rysunek z ikonki, który przechodzi w prawdziwe klawisze
let clFly=[],clGone=false;const clIcon=clBtn.firstChild,clPic=svg('svg',{id:'clpic',viewBox:'0 0 239 324',preserveAspectRatio:'none','aria-hidden':'true'},clArt());cl.append(clPic);
function clAt(){const f=clIcon.getBoundingClientRect(),d=cl.getBoundingClientRect(),k=f.width/24;return `translate(${f.left+4*k-d.left}px,${f.top+1.2*k-d.top}px) scale(${239*.0667*k/d.width},${324*.0667*k/d.height})`}
const clStop=()=>{for(const x of clFly)x.cancel();clFly=[]};
// Rusza łagodnie, żeby było widać, że rośnie ikonka, i długo wyhamowuje. Rysunek z ikonki po drodze przechodzi w prawdziwe klawisze.
function openCalc(){clGone=false;cl.showModal();winOpen('calc');clExp.scrollLeft=clExp.scrollWidth;const at=clAt();clBtn.classList.add('open');if(calm())return;
 const o={duration:460,delay:20,fill:'backwards'};clFly=[cl.animate([{transform:at},{transform:'none'}],{...o,easing:'cubic-bezier(.35,0,.1,1)'}),clPic.animate([{opacity:1},{opacity:1,offset:.1},{opacity:0,offset:.55},{opacity:0}],o)]}
// Ikonka w rogu wraca pod koniec, pod malejącym rysunkiem, więc nic nie przeskakuje
function closeCalc(){if(!cl.open||clGone)return;clGone=true;if(calm()){cl.close();return}
 const from=getComputedStyle(cl).transform,pic=getComputedStyle(clPic).opacity;clStop();const at=clAt(),o={duration:360,fill:'forwards'};cl.classList.add('out');
 clFly=[cl.animate([{transform:from},{transform:at}],{...o,easing:'cubic-bezier(.5,0,.2,1)'}),clPic.animate([{opacity:pic},{opacity:pic,offset:.15},{opacity:1,offset:.5},{opacity:1}],o)];
 setTimeout(()=>{if(clGone)clBtn.classList.remove('open')},190);clFly[0].onfinish=()=>cl.close()}
cl.addEventListener('close',()=>{clStop();cl.classList.remove('out');clBtn.classList.remove('open');winShut('calc')});
cl.addEventListener('cancel',e=>{if(e.target==cl&&!calm()){e.preventDefault();closeCalc()}});
clBtn.onclick=openCalc;onBackdrop(cl,closeCalc);
/* plan tygodnia: dni to numery jak w today(), tydzień zaczyna się w poniedziałek */
const DNI=['pon','wt','śr','czw','pt','sob','niedz'],DNIACH=['poniedziałek','wtorek','środa','czwartek','piątek','sobota','niedziela'],MIES=['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const monday=d=>d-(d+3)%7,dateOf=d=>new Date(d*864e5),dayMonth=d=>dateOf(d).getUTCDate()+' '+MIES[dateOf(d).getUTCMonth()];
const planned=d=>shop.filter(x=>x.plan==d).sort((a,b)=>a.at-b.at).map(x=>({x,r:all.find(r=>r.id==x.dish)})).filter(p=>p.r);
let planWeek=0;addEventListener('hashchange',()=>{if(view!='plan'&&!view.startsWith('przepis-'))planWeek=0});
function planRow({x,r},edit){const d=el('div',null,{className:'di'}),b=el('button',null,{type:'button',className:'dgo',onclick:()=>open(r)}),t=el('span');
 t.append(el('strong',r.name),el('small',[r.time&&r.time+' min',r.serv&&(r.unit=='sztuki'?'sztuki: ':'porcje: ')+r.serv].filter(Boolean).join(', ')));b.append(pic(r),t);d.append(b);
 if(edit)d.append(el('button','✕',{type:'button',className:'dx',ariaLabel:'Usuń z planu: '+r.name,onclick:()=>{const day=x.plan;del([x]);saveShop();planFocus(day)}}));return d}
const planFocus=d=>$('list').querySelector('[data-day="'+d+'"] .ad')?.focus({preventScroll:true});
function planView(){const now=today(),mon=monday(now)+planWeek*7,sun=mon+6,week=[...Array(7).keys()].map(i=>mon+i);
 const move=k=>()=>{planWeek+=k;draw();$('list').querySelector(k<0?'.pw button':'.pw button:last-child').focus({preventScroll:true})};
 const top=el('div',null,{className:'pw'}),same=dateOf(mon).getUTCMonth()==dateOf(sun).getUTCMonth();
 top.append(el('button','←',{type:'button',className:'round',ariaLabel:'Poprzedni tydzień',disabled:planWeek<=-4,onclick:move(-1)}),el('b',(same?dateOf(mon).getUTCDate()+'–':dayMonth(mon)+' – ')+dayMonth(sun),{role:'status'}),el('button','→',{type:'button',className:'round',ariaLabel:'Następny tydzień',disabled:planWeek>=8,onclick:move(1)}));
 const g=el('div',null,{className:'plan'});g.append(...week.map((d,i)=>{const a=planned(d),c=el('section',null,{className:'pd'+(d==now?' now':''),ariaLabel:DNIACH[i]+', '+dayMonth(d)}),t=el('div',null,{className:'dt'}),s=el('div',null,{className:'ds'});c.dataset.day=d;
  t.append(el('small',DNI[i]),el('b',String(dateOf(d).getUTCDate())));
  s.append(...a.map(p=>planRow(p,true)),el('button',a.length?'+ Dodaj kolejne':'+ Wybierz danie',{type:'button',className:'ad'+(a.length?' next':''),onclick:()=>pkOpen(d,DNIACH[i]+', '+dayMonth(d))}));c.append(t,s);return c}));
 // dań z dni, które już minęły, nie trzeba kupować
 const todo=week.filter(d=>d>=now).flatMap(planned),out=[top,g];
 if(sun>=now){const b=el('button','🛒 Dodaj składniki do listy zakupów',{type:'button',className:'on go',disabled:!todo.length,onclick:()=>planBuy(b,todo.map(p=>p.r))});out.push(b)}
 out.push(el('p',(sun<now?'Ten tydzień już minął.':planWeek?'Zaplanowane dania: '+todo.length+'.':'Zaplanowane dania od dziś do niedzieli: '+todo.length+'.')+(tryb=='admin'?'':' Plan jest zapisany na tym urządzeniu.'),{className:'pn'}));return out}
// to samo danie w dwa dni: jedna pozycja na liście z podwójną ilością
function planBuy(b,a){loadMarks();const src='plan-'+(monday(today())+planWeek*7),dishes=[...new Set(a)].map(r=>[r,a.filter(x=>x==r).length]),left=r=>ingKeys(r).some(k=>!isDone(r.id,k)),
  clash=dishes.filter(([r,k])=>left(r)&&others(r,k,src).length),add=join=>{let skip=0;for(const [r,k] of dishes){skip+=ingKeys(r).filter(k=>isDone(r.id,k)).length;
   if(!toList(r,k,src,clash.some(x=>x[0]==r)?join:undefined)){say(b,'Lista zakupów jest pełna ('+LIST_MAX+'). Usuń coś i spróbuj ponownie.');return}}
  say(b,dishes.some(([r])=>left(r)||!lines(r.ing).length)?'Składniki są na liście zakupów.'+(skip?' Pominięte skreślone: '+skip+'.':''):'Wszystkie składniki są skreślone, nic nie dodano.')};
 if(clash.length)askJoin(clash.map(([r])=>r.name),fromWhere(clash.flatMap(([r,k])=>others(r,k,src))),add);else add()}
// na stronie głównej widać tylko dzisiejszy dzień
function planToday(){const a=planned(today()),c=el('div',null,{className:'pd'}),s=el('div',null,{className:'ds'});
 s.append(...(a.length?a.map(p=>planRow(p)):[el('p','Na dziś nic nie zaplanowano.')]),el('button','Otwórz plan tygodnia',{type:'button',onclick:()=>go('plan')}));c.append(s);return [el('h2','Plan na dziś'),c]}
// okno wyboru dania: najpierw ulubione, potem reszta po kolei
const pk=el('dialog',null,{id:'pick',ariaLabel:'Wybierz danie'}),pkDay=el('p'),pkQ=el('input',null,{id:'pkq',type:'search',placeholder:'Szukaj dania…',ariaLabel:'Szukaj dania'}),pkList=el('div',null,{className:'pkl'});let pkFor=0;
{const top=el('div',null,{className:'top'});top.append(el('h2','Wybierz danie'),el('button','✕',{type:'button',ariaLabel:'Zamknij',onclick:()=>pk.close()}));pk.append(top,pkDay,pkQ,pkList);document.body.append(pk)}
function pkDraw(){const f=favs(),a=search([...f,...all.filter(r=>!f.includes(r))],pkQ.value);
 pkList.replaceChildren(...(a.length?a.map(r=>{const b=el('button',null,{type:'button',className:'dgo',onclick:()=>pkAdd(r)}),t=el('span');t.append(el('strong',r.name),el('small',(f.includes(r)?'♥ ':'')+label(r.cat)+(r.time?', '+r.time+' min':'')));b.append(pic(r),t);return b}):[el('p',all.length?'Nic nie pasuje.':'Nie ma jeszcze przepisów.')]))}
function pkOpen(d,name){pkFor=d;pkDay.textContent=name;pkQ.value='';pkDraw();pk.showModal();pkList.scrollTop=0;winOpen('dish')}
function pkAdd(r){if(shop.length>=SHOP_MAX){say(pkQ,FULL_SHOP);return}
 // plan sprzed ponad pięciu tygodni nie jest już nigdzie widoczny, więc nie zajmuje miejsca
 del(shop.filter(x=>x.plan&&x.plan<today()-35));
 const x={id:newId(),plan:pkFor,dish:r.id,from:'Plan tygodnia',text:'',done:false,at:Date.now()};shop.push(x);put(x);pk.close();saveShop();planFocus(pkFor)}
pkQ.oninput=pkDraw;pk.addEventListener('close',()=>winShut('dish'));onBackdrop(pk,()=>pk.close());
/* tryb gotowania */
const ck=el('dialog',null,{id:'cook',ariaLabel:'Tryb gotowania'});
const ckName=el('strong'),ckNum=el('p',null,{className:'cknum'}),ckBar=el('progress'),ckText=el('p',null,{className:'cktext',ariaLive:'polite'}),ckIng=el('ul'),ckNote=el('small',null,{role:'status'});
const ckBtn=(t,f,c)=>el('button',t,{type:'button',onclick:f,className:c||''});
const ckPrev=ckBtn('← Wstecz',()=>ckGo(ckAt-1)),ckNext=ckBtn('Dalej →',()=>{if(ckOpen){ckOpen=false;ckGo(ckAt);return} // najpierw wracamy do kroku, którego nie widać
 ckDone();if(ckAt<ckList.length-1)ckGo(ckAt+1);else{ck.close();burst(innerWidth/2,innerHeight*.55,26)}},'main'),ckShow=ckBtn('Składniki',()=>{ckOpen=!ckOpen;ckGo(ckAt)});
const ckRow=(c,...k)=>{const d=el('div',null,{className:c});d.append(...k);return d};
ck.append(ckRow('cktop',ckName,ckBtn('✕ Zakończ',()=>ck.close())),ckBar,ckTimers,ckRow('ckmid',ckNum,ckText,ckIng),ckNote,ckRow('ckbot',ckPrev,ckShow,ckNext));
document.body.append(ck);
let ckList=[],ckAt=0,ckOpen=false,ckLock=null,ckId='',ckKeys=[];
// przejście dalej oznacza krok jako zrobiony, także na stronie przepisu
function ckDone(){setDone(ckId,ckKeys[ckAt],true);redraw?.()}
function ckGo(i){const was=ckAt;ckAt=Math.max(0,Math.min(i,ckList.length-1));ckIng.hidden=!ckOpen;ckText.hidden=ckNum.hidden=ckOpen;ckShow.textContent=ckOpen?'Wróć do kroku':'Składniki';
 ckNum.textContent='Krok '+(ckAt+1)+' z '+ckList.length+(isDone(ckId,ckKeys[ckAt])?' ✓ zrobiony':'');ckText.textContent=ckList[ckAt]||'';ckBar.max=ckList.length;ckBar.value=ckAt+1;ckPrev.disabled=!ckAt;ckNext.textContent=ckAt<ckList.length-1?'Dalej →':'Gotowe ✓';
 if(ckAt!=was&&!calm())for(const e of [ckNum,ckText])e.animate([{transform:`translateX(${ckAt>was?56:-56}px)`,opacity:0},{transform:'none',opacity:1}],{duration:340,easing:'cubic-bezier(.2,.8,.2,1)'})}
async function ckAwake(){try{if(!ck.open||ckLock)return;const l=await navigator.wakeLock.request('screen');if(!ck.open){l.release();return}ckLock=l;l.addEventListener('release',()=>{if(ckLock===l)ckLock=null});ckNote.textContent='Ekran nie zgaśnie, dopóki trwa tryb gotowania.'}catch(e){ckNote.textContent='Tu nie udało się zablokować wygaszania ekranu.'}}
// zaczyna od pierwszego kroku, który nie jest jeszcze zrobiony
function cook(r){loadMarks();ckList=lines(r.steps);ckKeys=stepKeys(r);ckId=r.id;const next=Math.max(0,ckKeys.findIndex(k=>!isDone(r.id,k)));ckAt=next;ckOpen=false;ckName.textContent=r.name;
 ckIng.replaceChildren(...[...$('page').querySelectorAll('.ping li')].map(li=>el('li',li.textContent,{className:li.querySelector('input').checked?'done':''})));ckNote.textContent='';ck.showModal();winOpen('cook');ckGo(next);ckAwake()}
ck.addEventListener('close',()=>{winShut('cook');ckLock?.release().catch(()=>{});ckLock=null});
ck.addEventListener('keydown',e=>{if(e.key=='ArrowRight'&&ckAt<ckList.length-1)ckNext.click();if(e.key=='ArrowLeft')ckGo(ckAt-1)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible')ckAwake()});
addEventListener('hashchange',()=>{if(ck.open)ck.close()});
// Po zmianie widoku czytnik ekranu zaczyna od nagłówka. Ten blok jest po zamykaniu okien, bo zamykane okno oddaje fokus przyciskowi.
addEventListener('hashchange',()=>{if(!toHead)return;const h=view=='konto'?acct.querySelector('h1'):$('page').hidden?$('h'):$('page').querySelector('h1')||$('msg');h.tabIndex=-1;h.focus({preventScroll:true})});
foot.append(el('p','Strona powstała z pomocą AI. To nie jest profesjonalna strona, służy do użytku prywatnego.',{id:'about',style:'text-align:center;font-size:.85rem;opacity:.75;margin:0 auto;padding:0 16px 20px;max-width:520px'}));
(async()=>{
 const shown1=()=>document.querySelector('main').classList.remove('wait');setTimeout(shown1,4000);
 // Baza może też przyjąć połączenie i nigdy nie odpowiedzieć. Po 15 s mówimy o tym, ale spóźniona odpowiedź nadal się liczy.
 let seen='',col,late,stale;
 const fresh=()=>{if(!ready)$('msg').textContent=loading();retry.hidden=ready||!loadFailed};
 const off=()=>{clearTimeout(late);shown1();loadFailed=!ready;fresh()};
 const wait=()=>{loadFailed=false;clearTimeout(late);late=setTimeout(off,15000);fresh()};
 const retry=el('button','Spróbuj ponownie',{type:'button',className:'on',hidden:true,onclick:()=>{if(!col)return location.reload();wait();col.doc('').refresh()}});
 $('msg').after(retry);wait();
 try{db=await window.claude?.use('db');if(!db)return off();col=db.collection('recipes');
  col.onSnapshot(s=>{clearTimeout(stale);
   // przepisy z pamięci: mówimy o tym dopiero wtedy, gdy świeże nie przyjdą zaraz potem
   if(s.metadata?.fromCache)stale=setTimeout(()=>say(document.body,'Nie ma połączenia z bazą. Widzisz przepisy zapamiętane na tym urządzeniu.',6000),2500);
   const list=s.docs.map(d=>clean(d.data(),d.id)).sort((a,b)=>a.name.localeCompare(b.name,'pl'));
   // bez zmian w danych nie przebudowujemy strony (zostają odhaczone składniki i porcje)
   const sig=JSON.stringify(list);if(ready&&sig==seen)return;seen=sig;clearTimeout(late);
   all=list;const first=!ready;ready=true;loadFailed=false;retry.hidden=true;shown1();render();if(first){scrollTo(0,pos[view]||0);reveal()}},off);
  }catch(e){off()}
 // brak internetu przy sprawdzaniu konta: próbujemy ponownie, gdy wróci
 const admin=async()=>{if(assets)return;try{assets=await window.claude?.use('assets')||null;if(assets){render();if(performance.now()-revealAt<900)reveal(true)}}catch(e){}};
 await admin();addEventListener('online',admin);document.addEventListener('visibilitychange',()=>{if(!document.hidden)admin()});
})();
// strona otwiera się też bez internetu (sw.js)
if('serviceWorker' in navigator&&window.top==window.self)navigator.serviceWorker.register('sw.js').catch(()=>{});
