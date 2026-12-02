const REG=['Toshkent','Samarqand','Andijon',"Farg'ona",'Namangan','Buxoro','Xorazm','Qashqadaryo','Surxondaryo','Jizzax','Sirdaryo','Navoiy',"Qoraqalpog'iston"];
const CAT=['Sabzavot','Meva','Poliz',"Ko'kat"];
const STEPS=['Qabul qilindi','Tayyorlanmoqda',"Yo'lda",'Yetkazildi'];
const NAMES={potato:'Kartoshka', tomato:'Pomidor',cucumber:'Bodring',carrot:'Sabzi',onion:'Piyoz',pepper:'Bolgar qalampiri',cabbage:'Karam',eggplant:'Baqlajon',garlic:'Sarimsoq',zucchini:'Qovoqcha',mushroom:"Qo'ziqorin",apple:'Olma',greenapple:'Yashil olma',redyellow:'Qizil-sariq olma',pear:'Nok',nectarine:'Nektarin',cherry:'Gilos',whitecherry:'Oq gilos',strawberry:'Qulupnay',raspberry:'Malina',plum:"Olxo'ri",grape:'Uzum',redgrape:'Qizil uzum',melon:'Qovun',orange:'Apelsin',kiwi:'Kivi',banana:'Banan',avocado:'Avokado',papaya:'Papayya'};

let S={me:null,users:[],items:[],reqs:[],notes:[],favs:[],ratings:{},logs:[],online:[],settings:{}};
let view={p:'home'},tab='live',f={q:'',cat:'',reg:'',sort:'',fav:false},lq={who:'',q:''},last='',busy=false,seq=0;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const me=()=>S.users.find(u=>u.id===S.me);
const user=id=>S.users.find(u=>u.id===id)||{name:'—',phone:''};
const item=id=>S.items.find(i=>i.id===id);
const money=n=>Number(n).toLocaleString('ru-RU')+" so'm";
const phone=p=>p?'+998 '+p.replace(/(\d{2})(\d{3})(\d{2})(\d{2})/,'$1 $2 $3 $4'):'';
const when=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return p(d.getDate())+'.'+p(d.getMonth()+1)+' '+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())};
const rating=id=>{const r=S.ratings[id];return r?'★ '+(r.reduce((a,b)=>a+b,0)/r.length).toFixed(1)+' ('+r.length+')':"Hali baho yo'q"};
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,2800)}

/* ---------- server bilan aloqa ---------- */
function pageName(){
  const i=view.p==='item'&&item(view.id);
  return i?'Mahsulot: '+i.title:({home:'Bozor',item:'Mahsulot',login:'Kirish',register:"Ro'yxatdan o'tish",new:"Yangi e'lon",mine:"E'lonlarim",reqs:"Buyurtmalar",notes:'Bildirishnomalar',admin:'Admin panel'})[view.p];
}
// admin uchun: odam hozir nima bilan band
function doing(){
  if(view.p==='item'&&$('#kg')&&item(view.id))return $('#kg').value+' kg hisoblayapti = '+money($('#kg').value*item(view.id).price);
  if(view.p==='home'&&f.q)return 'Qidiryapti: '+f.q;
  if(view.p==='new'&&$('#t')&&$('#t').value)return "E'lon yozyapti: "+$('#t').value+($('#qt').value?', '+$('#qt').value+' kg':'');
  return '';
}
async function post(name,body){
  const r=await fetch('/api/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||'Xatolik');
  return data;
}
function apply(data){S=Object.assign({logs:[],online:[],settings:{}},data);last=JSON.stringify(data)}
// amal yuborish: muvaffaqiyatli bo'lsa true
async function act(name,body,done){
  if(busy)return false;busy=true;seq++;
  try{apply(await post(name,body));if(done)toast(done);return true}
  catch(e){toast(e.message==='Failed to fetch'?"Server bilan aloqa yo'q":e.message);return false}
  finally{busy=false}
}
let offline=false;
async function ping(){
  if(busy)return;const n=seq;
  try{
    const data=await post('ping',{page:pageName(),detail:doing()});
    if(n!==seq)return;offline=false;
    if(JSON.stringify(data)===last)return;
    apply(data);refresh();
  }catch(e){if(!offline){offline=true;toast("Server bilan aloqa yo'q")}}
}
// yozayotgan odamning matnini o'chirmasdan yangilash
function refresh(){
  const a=document.activeElement,typing=a&&a.matches('input,textarea,select');
  const dirty=[...document.querySelectorAll('#app form input,#app form textarea')].some(e=>e.value!==e.defaultValue);
  nav();
  if(view.p==='home'&&$('#list')){$('#list').innerHTML=cards();return}
  if(view.p==='admin'&&$('#panel')){$('#stats').innerHTML=adminStats();if(tab!=='logs')$('#panel').innerHTML=adminTab();else{$('#logs').innerHTML=logTable();if(document.activeElement!==$('#lwho'))$('#lwho').innerHTML=whoOptions()}return}
  if(view.p==='item'){const i=item(view.id);if(i&&$('#left')&&Number($('#left').dataset.q)!==i.qty){const kg=$('#kg')?.value;render(false);if($('#kg')&&kg){$('#kg').value=Math.min(kg,i.qty);calc()}}return}
  if(!typing&&!dirty&&!['login','register','new'].includes(view.p))render(false);
}

/* ---------- ko'rinishlar ---------- */
const btn=(a,label,id='',cls='')=>`<button class="btn ${cls}" data-a="${a}" data-id="${id}">${label}</button>`;
const opts=(list,sel)=>list.map(x=>`<option ${x===sel?'selected':''}>${esc(x)}</option>`).join('');
const src=i=>i.img||('images/'+(NAMES[i.key]?i.key:'apple')+'.jpg');
const pic=i=>`<div class="pic"><img src="${esc(src(i))}" alt="${esc(i.title)}"></div>`;
const visible=()=>{const l=S.items.filter(i=>{const o=user(i.owner);return o.ok&&!o.blocked&&(!f.cat||i.cat===f.cat)&&(!f.reg||i.region===f.reg)&&(!f.fav||S.favs.includes(i.id))&&i.title.toLowerCase().includes(f.q.toLowerCase())});if(f.sort)l.sort((a,b)=>f.sort==='up'?a.price-b.price:b.price-a.price);return l};
const stock=i=>{const all=i.qty+i.sold;return `<progress max="${all||1}" value="${i.qty}" aria-label="Qolgan miqdor" style="width:100%"></progress><span class="mut">${i.qty?`<b>${i.qty} kg qoldi</b> (${all} kg dan)`:'<b>Sotib bo\'lindi</b>'}</span>`};
const cards=()=>visible().sort((a,b)=>!a.qty-!b.qty).map(i=>`<div class="box rv"><button class="card prod" data-a="open" data-id="${i.id}">${pic(i)}<div><h3>${esc(i.title)}</h3><span class="price">${money(i.price)} / kg</span><span class="mut">${esc(i.region)}</span>${stock(i)}<span class="mut">${esc(user(i.owner).name)} · ${rating(i.owner)}</span><span class="buy">${i.qty?'Sotib olish':'Tugagan'}</span></div></button>${me()?.role==='xaridor'?`<button class="fav" data-a="fav" data-id="${i.id}" aria-label="Sevimli">${S.favs.includes(i.id)?'♥':'♡'}</button>`:''}</div>`).join('')||`<p class="mut">Mahsulot topilmadi.</p>`;

const logTable=()=>{const l=S.logs.filter(x=>(!lq.who||String(x.uid||x.vid.slice(0,4))===lq.who)&&(x.name+' '+x.text).toLowerCase().includes(lq.q.toLowerCase()));return l.length?`<table><tr><th>Vaqt</th><th>Kim</th><th>Nima qildi</th></tr>${l.slice(0,200).map(x=>`<tr><td>${when(x.at)}</td><td>${esc(x.name)}<br><span class="mut">${esc(x.role)}</span></td><td>${esc(x.text)}</td></tr>`).join('')}</table>`:`<p class="mut">Mos amal yo'q.</p>`};

const whoOptions=()=>{const p=new Map();S.logs.forEach(l=>p.set(String(l.uid||l.vid.slice(0,4)),l.name));return `<option value="">Hamma</option>`+[...p].map(([k,n])=>`<option value="${esc(k)}" ${lq.who===k?'selected':''}>${esc(n)}</option>`).join('')};

const TABS={live:'Jonli',logs:'Amallar',orders:'Buyurtmalar',items:"E'lonlar",users:'Foydalanuvchilar'};
const good=r=>!['Rad etildi','Bekor qilindi'].includes(r.status);
const table=(head,rows)=>rows.length?`<div class="log"><table><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`:`<p class="mut">Hozircha bo'sh.</p>`;
const adminStats=()=>{const o=S.reqs.filter(good);return [['Hozir saytda',S.online.filter(o=>o.role!=='admin').length],['Foydalanuvchi',S.users.filter(u=>u.role!=='admin').length],["E'lon",S.items.length],['Buyurtma',S.reqs.length],['Buyurtma qilingan',o.reduce((a,r)=>a+r.kg,0)+' kg'],['Buyurtma summasi',money(o.reduce((a,r)=>a+r.sum,0))]].map(a=>`<div class="card"><span class="price">${a[1]}</span><span class="mut">${a[0]}</span></div>`).join('')};
const adminTab=()=>{const others=S.users.filter(u=>u.role!=='admin');
if(tab==='live'){const on=S.online.filter(o=>o.role!=='admin');return `<div class="grid">${on.map(o=>`<div class="card"><b><span class="dot"></span>${esc(o.name)}</b><span class="mut">${esc(o.role)} · ${esc(o.device)} · ${when(o.since).slice(6)} dan beri</span><span>Sahifa: <b>${esc(o.page)}</b></span>${o.detail?`<span class="tag new">${esc(o.detail)}</span>`:''}${o.last?`<span class="mut">Oxirgi amal: ${esc(o.last)}</span>`:''}</div>`).join('')||`<p class="mut">Hozir sizdan boshqa hech kim yo'q.</p>`}</div><h3>So'nggi amallar</h3>${table(['Vaqt','Kim','Nima qildi'],S.logs.slice(0,15).map(l=>[when(l.at),esc(l.name),esc(l.text)]))}`}
if(tab==='orders')return table(['Vaqt','Xaridor → Fermer','Mahsulot','Summa','Holat','Izoh va yozishma'],S.reqs.map(r=>[when(r.at),`${esc(user(r.buyer).name)}<br>→ ${esc(user(r.farmer).name)}`,`${esc(r.title)}<br><b>${r.kg} kg</b>`,money(r.sum),`${esc(r.status)}${r.stars?'<br>'+'★'.repeat(r.stars):''}`,`${esc(r.delivery)}${r.msg?'<br>'+esc(r.msg):''}${r.chat.map(m=>`<br><b>${esc(user(m.from).name)}:</b> ${esc(m.text)}`).join('')}`]));
if(tab==='items')return table(['Mahsulot','Fermer','Narx','Qoldiq','Buyurtma',''],S.items.map(i=>[esc(i.title),esc(user(i.owner).name),money(i.price),i.qty+' kg',i.sold+' kg',btn('remove',"O'chirish",i.id,'bad')]));
const wait=others.filter(u=>u.role==='fermer'&&!u.ok);
return `<div class="card"><div class="row"><span>Yangi fermerni qo'lda tasdiqlash: <b>${S.settings.approval?'yoqilgan':"o'chirilgan"}</b></span>${btn('setting',S.settings.approval?"O'chirish":'Yoqish','','alt')}</div></div>${wait.map(u=>`<div class="card"><div class="row"><b>${esc(u.name)} tasdiq kutyapti</b><div class="row">${btn('approve','Tasdiqlash',u.id)}${btn('deny','Rad etish',u.id,'bad')}</div></div></div>`).join('')}
${table(['Ism','Telefon','Rol va hudud','Faoliyat',''],others.map(u=>{const o=S.reqs.filter(r=>good(r)&&(r.buyer===u.id||r.farmer===u.id));return [esc(u.name)+(u.blocked?' <span class="tag no">blok</span>':''),esc(phone(u.phone)),esc(u.role)+'<br>'+esc(u.region),`${o.length} buyurtma<br>${money(o.reduce((a,r)=>a+r.sum,0))}`,btn('who','Amallari',u.id,'alt')+' '+btn('block',u.blocked?'Ochish':'Bloklash',u.id,'bad')]}))}`};

const pages={
home(){const u=me();return `<section class="hero"><h1>Dalada pishdi. Xaridor shu yerda.</h1><p>Fermer hosilini e'lon qiladi, restoran, do'kon yoki oila to'g'ridan-to'g'ri so'rov yuboradi.</p><div class="route"><span>🧑‍🌾 Fermer</span><i></i><span>🚚 Yetkazish</span><i></i><span>🛒 Xaridor</span></div><div class="row" style="justify-content:flex-start">${!u?btn('go',"Ro'yxatdan o'tish",'register')+btn('go','Kirish','login','alt'):u.role==='fermer'?btn('go','+ Hosil sotaman','new'):''}</div></section>
<section class="rv"><h2>Meva va sabzavotlar</h2><div class="strip">${Object.keys(NAMES).map(k=>`<button class="chip" data-a="pick" data-id="${k}"><img src="images/${k}.jpg" alt="">${esc(NAMES[k])}</button>`).join('')}</div></section>
<h2 id="market">Bozordagi hosil</h2><div class="filters"><input id="q" placeholder="Qidirish" aria-label="Qidirish" value="${esc(f.q)}"><select id="freg" aria-label="Hudud"><option value="">Barcha hududlar</option>${opts(REG,f.reg)}</select><select id="fsort" aria-label="Saralash"><option value="">Saralash</option><option value="up" ${f.sort==='up'?'selected':''}>Avval arzoni</option><option value="down" ${f.sort==='down'?'selected':''}>Avval qimmati</option></select></div>
<div class="row" style="justify-content:flex-start">${['',...CAT].map(c=>btn('cat',c||'Hammasi',c,f.cat===c?'':'alt')).join('')}${u?.role==='xaridor'?btn('onlyfav',f.fav?'Hammasini ko\'rsatish':'♥ Sevimlilar','','alt'):''}</div><div class="grid" id="list">${cards()}</div>`},
item(){const i=item(view.id);if(!i)return `<p>Bu e'lon endi yo'q.</p><div>${btn('go','Bozorga qaytish','home')}</div>`;const u=me(),least=Math.min(i.min,i.qty),first=Math.min(Math.max(100,least),i.qty);
return `<div>${btn('go','← Bozorga qaytish','home','quiet')}</div><div class="two"><div class="card prod" style="cursor:auto">${pic(i)}<div><h2>${esc(i.title)}</h2><span class="price">${money(i.price)} / kg</span><p>${esc(i.desc)}</p><span id="left" data-q="${i.qty}"></span>${stock(i)}<span class="mut">${esc(i.region)} · eng kami ${least} kg</span><span class="mut">Fermer: ${esc(user(i.owner).name)} · ${rating(i.owner)}</span></div></div>
<div class="card"><h3>Qancha olasiz?</h3>${!i.qty?`<p>Bu mahsulot sotib bo'lindi.</p>`:u&&u.role!=='xaridor'?`<p class="mut">Sotib olish uchun xaridor akkauntidan kiring.</p>`:`<form id="request"><label>Miqdor (kg)<input id="kg" type="number" min="${least}" max="${i.qty}" step="1" value="${first}" required></label><input id="range" type="range" min="${least}" max="${i.qty}" value="${first}" aria-label="Miqdorni surish"><div class="row" style="justify-content:flex-start">${[50,100,200,i.qty].filter((n,x,l)=>n>=least&&n<=i.qty&&l.indexOf(n)===x).map(n=>`<button type="button" class="btn alt" data-a="kg" data-id="${n}">${n===i.qty?'Hammasi ('+n+' kg)':n+' kg'}</button>`).join('')}</div>
<div class="bill"><span id="calc">${first} kg × ${money(i.price)}</span><b id="sum">${money(first*i.price)}</b><span id="rest">Sizdan keyin ${i.qty-first} kg qoladi</span></div>
${u?`<label>Qabul qilish<select id="dl"><option value="deliver">Yetkazib berish kerak</option><option value="pickup">O'zim olib ketaman</option></select></label><label>Manzil yoki izoh<textarea id="msg" rows="3" maxlength="300"></textarea></label><span class="mut">To'lov saytda olinmaydi, fermer bilan kelishiladi. Yetkazish narxi jami summaga kirmagan.</span><button class="btn big">Sotib olish</button>`:btn('go','Sotib olish uchun kiring','login','big')}</form>`}</div></div>`},
login(){return `<div class="narrow"><h2>Kirish</h2><p class="mut">Sinov uchun demo akkauntlar:</p><div class="row" style="justify-content:flex-start;margin-block:10px">${btn('demo','🧑‍🌾 Fermer','901111111','alt')}${btn('demo','🛒 Xaridor','905555555','alt')}</div><form id="login"><label>Telefon<input id="ph" autocomplete="username" required></label><label>Parol<input id="pw" type="password" autocomplete="current-password" required></label><button class="btn">Kirish</button></form><p>${btn('go',"Ro'yxatdan o'tish",'register','quiet')}</p></div>`},
register(){return `<div class="narrow"><h2>Ro'yxatdan o'tish</h2><form id="register"><label>Ism<input id="nm" maxlength="50" required></label><label>Telefon (9 ta raqam)<input id="ph" inputmode="tel" required></label><label>Parol (kamida 8 belgi)<input id="pw" type="password" minlength="8" required></label><label>Kimsiz?<select id="rl"><option value="xaridor">Xaridor</option><option value="fermer">Fermer</option></select></label><label>Hudud<select id="rg">${opts(REG)}</select></label><button class="btn">Akkaunt ochish</button></form></div>`},
new(){const u=me();return `<div class="narrow"><h2>Hosil sotish</h2>${u.ok?'':`<p class="tag new">Admin tasdiqlagach e'loningiz bozorda ko'rinadi</p>`}<form id="add"><label>Mahsulot nomi<input id="t" maxlength="40" required></label><label>Turi<select id="c">${opts(CAT)}</select></label><label>Tayyor rasm<select id="key"><option value="">Tanlang</option>${Object.keys(NAMES).map(k=>`<option value="${k}">${esc(NAMES[k])}</option>`).join('')}</select></label><label>1 kg narxi (so'm)<input id="pr" type="number" min="100" required></label><label>Bor miqdor (kg)<input id="qt" type="number" min="1" required></label><label>Eng kam buyurtma (kg)<input id="mn" type="number" min="1" value="10" required></label><label>Hudud<select id="rg">${opts(REG,u.region)}</select></label><label>Tavsif<textarea id="ds" rows="3" maxlength="300"></textarea></label><label>Yoki o'z rasmingiz<input id="im" type="file" accept="image/*"></label><div class="bill"><span>Hammasi sotilsa</span><b id="all">Narx va miqdorni yozing</b></div><button class="btn">E'lonni joylash</button></form></div>`},
mine(){const l=S.items.filter(i=>i.owner===S.me),r=S.reqs.filter(r=>r.farmer===S.me);return `<h2>E'lonlarim</h2><div class="grid">${[["Kutayotgan so'rov",r.filter(x=>x.status==='Kutilmoqda').length],['Qabul qilingan savdo',money(r.filter(x=>STEPS.includes(x.status)).reduce((a,x)=>a+x.sum,0))],['Reyting',rating(S.me)]].map(a=>`<div class="card"><span class="price">${a[1]}</span><span class="mut">${a[0]}</span></div>`).join('')}</div><div class="grid">${l.map(i=>`<div class="card prod" style="cursor:auto">${pic(i)}<div><h3>${esc(i.title)}</h3>${stock(i)}<span class="mut">Buyurtma qilingan: ${i.sold} kg</span>${S.reqs.filter(r=>r.item===i.id&&!["Rad etildi","Bekor qilindi"].includes(r.status)).map(r=>`<span>${esc(user(r.buyer).name)}: <b>${r.kg} kg</b>, ${money(r.sum)}</span>`).join("")}<form class="edit" data-id="${i.id}"><label>Narx (so'm/kg)<input name="price" type="number" min="100" value="${i.price}"></label><label>Qoldiq (kg)<input name="qty" type="number" min="0" value="${i.qty}"></label><button class="btn">Saqlash</button></form>${btn('del',"O'chirish",i.id,'bad')}</div></div>`).join('')||`<p class="mut">Hali e'lon yo'q.</p>`}</div>`},
reqs(){const farm=me().role==='fermer';return `<h2>Buyurtmalar</h2>${S.reqs.map(r=>{const o=user(farm?r.buyer:r.farmer),ok=STEPS.includes(r.status);return `<div class="card"><div class="row"><h3>${esc(r.title)} · ${r.kg} kg</h3><span class="tag ${r.status==='Kutilmoqda'?'new':''}">${esc(r.status)}</span></div><span class="price">${money(r.sum)}</span><span class="mut">${farm?'Xaridor':'Fermer'}: ${esc(o.name)} · ${esc(r.delivery)}</span>${r.msg?`<span>${esc(r.msg)}</span>`:''}
${ok?`<progress max="4" value="${STEPS.indexOf(r.status)+1}" style="width:100%"></progress><span>Telefon: <b>${esc(phone(o.phone))}</b></span>`:''}
${farm&&r.status==='Kutilmoqda'?`<div class="row" style="justify-content:flex-start">${btn('accept','Qabul qilish',r.id)}${btn('reject','Rad etish',r.id,'bad')}</div>`:''}
${farm&&ok&&r.status!=='Yetkazildi'?`<div>${btn('step','Keyingi bosqich: '+STEPS[STEPS.indexOf(r.status)+1],r.id,'alt')}</div>`:''}
${!farm&&r.status==='Kutilmoqda'?`<div>${btn('cancel',"So'rovni bekor qilish",r.id,'bad')}</div>`:''}
${r.chat.map(m=>`<span class="mut"><b>${esc(user(m.from).name)}:</b> ${esc(m.text)}</span>`).join('')}
<form class="chat" data-id="${r.id}" style="flex-direction:row;gap:8px"><input name="text" maxlength="200" placeholder="Xabar yozing" aria-label="Xabar" required><button class="btn alt">Yuborish</button></form>
${!farm&&ok&&!r.stars?`<div class="stars">Baho: ${[1,2,3,4,5].map(n=>`<button data-a="star" data-id="${r.id}" data-n="${n}" aria-label="${n} yulduz">★</button>`).join('')}</div>`:''}${r.stars?`<span>Baho: ${'★'.repeat(r.stars)}</span>`:''}</div>`}).join('')||`<p class="mut">Hali buyurtma yo'q.</p>`}`},
notes(){return `<h2>Bildirishnomalar</h2>${S.notes.map(n=>`<div class="card"><span>${esc(n.text)}</span></div>`).join('')||`<p class="mut">Xabar yo'q.</p>`}`},
admin(){return `<h2>Admin panel</h2><div class="grid" id="stats">${adminStats()}</div><div class="row" style="justify-content:flex-start">${Object.entries(TABS).map(([k,l])=>btn('tab',l,k,tab===k?'':'alt')).join('')}</div><div id="panel" style="display:flex;flex-direction:column;gap:14px">${tab==='logs'?`<div class="filters"><select id="lwho" aria-label="Kim">${whoOptions()}</select><input id="lq" placeholder="Qidirish" aria-label="Qidirish" value="${esc(lq.q)}"></div><div class="log" id="logs">${logTable()}</div>`:adminTab()}</div>`}
};

function calc(){
  const i=item(view.id),kg=Number($('#kg').value),ok=Number.isInteger(kg)&&kg>=Math.min(i.min,i.qty)&&kg<=i.qty;
  $('#range').value=kg;$('#calc').textContent=kg+' kg × '+money(i.price);$('#sum').textContent=ok?money(kg*i.price):'—';
  $('#rest').textContent=ok?'Sizdan keyin '+(i.qty-kg)+' kg qoladi':Math.min(i.min,i.qty)+' dan '+i.qty+' kg gacha butun son yozing';
}

function nav(){const u=me(),b=(p,l)=>btn('go',l,p,'quiet'+(view.p===p?' on':''));
let n=`<button class="logo" data-a="go" data-id="home">🌱 Hosilbor</button>${b('home','Bozor')}`;
if(u){if(u.role==='fermer')n+=b('new','+ Hosil sotaman')+b('mine',"E'lonlarim");
if(u.role==='admin')n+=b('admin','Admin panel');else n+=b('reqs',"Buyurtmalar");
const c=S.notes.filter(x=>!x.read).length;n+=b('notes',`🔔${c?`<span class="count">${c}</span>`:''}`)+btn('out','Chiqish','','alt')}
else n+=btn('go','Kirish','login')+btn('go',"Ro'yxatdan o'tish",'register','alt');
$('#nav').innerHTML=n}

const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const io='IntersectionObserver' in window&&!still?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.remove('wait');io.unobserve(e.target)}})):null;
function reveal(){if(!io)return;document.querySelectorAll('.rv').forEach((el,i)=>{if(el.getBoundingClientRect().top>innerHeight){el.style.transitionDelay=(i%4)*70+'ms';el.classList.add('wait');io.observe(el)}})}
addEventListener('scroll',()=>{if(!still)$('#bg').style.transform='translateY('+(-(scrollY*.05)%60)+'px)'},{passive:true});

function render(animate=true){
  const u=me(),needs={new:'fermer',mine:'fermer',admin:'admin',reqs:'any',notes:'any'}[view.p];
  if(needs&&(!u||(needs!=='any'&&u.role!==needs)))view={p:'home'};
  nav();$('#app').innerHTML=pages[view.p]();if(animate)reveal();
}
function go(p,id){view={p,id};render();scrollTo({top:0,behavior:'instant'});ping()}

/* ---------- hodisalar ---------- */
async function login(ph,pw){if(await act('login',{phone:ph,pass:pw}))go(me().role==='admin'?'admin':'home')}
const simple={accept:"Qabul qilindi",reject:'Rad etildi',cancel:'Bekor qilindi',step:'Bosqich yangilandi',del:"E'lon o'chirildi",approve:'Tasdiqlandi',deny:'Ariza rad etildi',block:'Saqlandi',remove:"E'lon o'chirildi"};
document.addEventListener('click',async e=>{const el=e.target.closest('[data-a]');if(!el)return;const a=el.dataset.a,id=el.dataset.id;
if(a==='go'){if(id==='admin')tab='live';go(id);if(id==='notes'&&await act('read'))nav()}
else if(a==='open')go('item',+id);
else if(a==='demo')login(id,'demo12345');
else if(a==='out'){if(await act('logout'))go('login')}
else if(a==='kg'){$('#kg').value=id;calc()}
else if(a==='tab'){tab=id;render(false)}
else if(a==='setting'){if(await act('setting',{}))render(false)}
else if(a==='cat'){f.cat=id;render(false)}
else if(a==='onlyfav'){f.fav=!f.fav;render(false)}
else if(a==='pick'){f.q=NAMES[id];f.cat=f.reg='';f.fav=false;render(false);$('#market').scrollIntoView()}
else if(a==='who'){tab='logs';lq={who:id,q:''};render(false);$('#jurnal').scrollIntoView()}
else if(a==='fav'){if(await act('fav',{id}))$('#list').innerHTML=cards()}
else if(a==='star'){if(await act('star',{id,stars:+el.dataset.n},'Baho uchun rahmat'))render(false)}
else if(simple[a]){if(await act(a,{id},simple[a]))render(false)}
});
document.addEventListener('input',e=>{const t=e.target;
if(t.id==='q')f.q=t.value;else if(t.id==='freg')f.reg=t.value;else if(t.id==='fsort')f.sort=t.value;
else if(t.id==='lq'||t.id==='lwho'){lq[t.id==='lq'?'q':'who']=t.value;$('#logs').innerHTML=logTable();return}
else if(t.id==='kg'){calc();return}
else if(t.id==='range'){$('#kg').value=t.value;calc();return}
else if(t.id==='nt'||t.id==='pr'||t.id==='qt'){total();return}
else return;$('#list').innerHTML=cards()});
const total=()=>{const p=Number($('#pr').value),q=Number($('#qt').value);$('#all').textContent=p&&q?q+' kg × '+money(p)+' = '+money(p*q):'Narx va miqdorni yozing'};
const shrink=file=>new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,600/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.75))};im.onerror=()=>rej();im.src=u});
document.addEventListener('submit',async e=>{e.preventDefault();const form=e.target,v=k=>$('#'+k).value;
if(form.id==='request'&&!me())return go('login');
if(form.classList.contains('chat')){if(await act('chat',{id:form.dataset.id,text:form.elements.text.value}))render(false)}
else if(form.classList.contains('edit')){if(await act('update',{id:form.dataset.id,price:form.elements.price.value,qty:form.elements.qty.value},'Saqlandi'))render(false)}
else if(form.id==='login')login(v('ph'),v('pw'));
else if(form.id==='register'){if(await act('register',{name:v('nm'),phone:v('ph'),pass:v('pw'),role:v('rl'),region:v('rg')},'Akkaunt ochildi'))go('home')}
else if(form.id==='request'){if(await act('request',{id:view.id,kg:v('kg'),delivery:v('dl'),msg:v('msg')},"Buyurtma fermerga yuborildi"))go('reqs')}
else if(form.id==='add'){let photo='';const file=$('#im').files[0];if(file){try{photo=await shrink(file)}catch(_){return toast('Rasm ochilmadi')}}
if(await act('add',{title:v('t'),cat:v('c'),key:v('key'),price:v('pr'),qty:v('qt'),min:v('mn'),region:v('rg'),desc:v('ds'),photo},"E'lon joylandi"))go('mine')}
});

(async()=>{try{apply(await post('ping',{page:'Bozor'}))}catch(e){toast("Server bilan aloqa yo'q. Terminalda: node server.js")}render();setInterval(ping,3000)})();
