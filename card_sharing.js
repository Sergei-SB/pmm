(() => {
 const labels={admin:'Адмін',moderator:'Модератор',user:'Юзер'};
 const sessionKey='__sync_local_vehicle_card_sessions', sessions=new Map(), cards=new Map();
 try {const saved=JSON.parse(sessionStorage.getItem(sessionKey)||'{}');for(const r of ['developer','admin','moderator'])if(typeof saved[r]==='string')sessions.set(r,saved[r]);}catch{}
 const controls=document.createElement('span'),status=document.createElement('span');status.setAttribute('role','status');
 const currentRole=()=>window.getCurrentAppRole?.()??window.currentRole??'user';
 let role=currentRole(),active,pending=Promise.resolve();
 const key=(id,p,owner=role)=>`__sync_local_vehicle_card_${owner}_${p}_${id}`;
 const clean=v=>v&&JSON.stringify({...v,topFields:{...v.topFields,updatedAt:undefined}});
 // Cache only the last few confirmed, read-only previews per role; never publish them.
 const viewCacheKey=owner=>'__sync_local_vehicle_preview_v2_'+owner;
 function rememberedView(card){return local(viewCacheKey(card.owner))?.find?.(entry=>entry.key===card.key);}
 function cacheView(card){
  try{const entries=local(viewCacheKey(card.owner))||[];const next=[{key:card.key,version:card.viewVersion,original:card.original},...entries.filter(e=>e.key!==card.key)].slice(0,6);localStorage.setItem(viewCacheKey(card.owner),JSON.stringify(next));}catch{}
 }
 function restoreView(card){const saved=card.owner==='developer'?null:rememberedView(card);if(saved){card.original=saved.original;card.draft=saved.original;card.viewVersion=saved.version;}return card;}
 const local=name=>{try{return JSON.parse(localStorage.getItem(name)||'null');}catch{return null;}};
 const redraw=()=>{if(typeof loadCarDataForActivePeriod==='function')loadCarDataForActivePeriod();};
 // Keep the server-limited session outside report exports and shared storage.
 let sessionEpoch=0;
 const rejected=new Set();
 const authDB=new Promise(resolve=>{
  if(!window.indexedDB)return resolve(null);
  const req=indexedDB.open('pmm-card-auth',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('sessions');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=req.onblocked=()=>resolve(null);
 }).catch(()=>null);
 async function remember(token){
  const db=await authDB;
  if(!db)return;
  try{
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('sessions','readwrite');
    tx.oncomplete=resolve;tx.onerror=tx.onabort=reject;
    const store=tx.objectStore('sessions');
    if(token)store.put({token},'developer');
    else store.delete('developer');
   });
  }catch{}
 }
 async function restore(switching=false){
  if((currentRole()!=='developer'&&!switching)||sessions.has('developer'))return;
  const epoch=sessionEpoch,db=await authDB;
  if(!db)return;
  try{
   const req=db.transaction('sessions').objectStore('sessions').get('developer');
   await new Promise(resolve=>{
   req.onerror=()=>resolve();
   req.onsuccess=()=>{
    resolve();
    const item=req.result;
    if(epoch!==sessionEpoch||(currentRole()!=='developer'&&!switching)||!item?.token||rejected.has(item.token))return;
    
    window.vehicleCardSharing.setSession('developer',item.token,true);
   };
   });
  }catch{}
 }
 function rejectSession(token){
  if(!token||token!==sessions.get('developer'))return;
  rejected.add(token);
  // A different tab may already have replaced this credential in IndexedDB.
  sessions.delete('developer');sessionEpoch++;
  try{sessionStorage.setItem(sessionKey,JSON.stringify(Object.fromEntries(sessions)));}catch{}
 }
 async function validateDeveloperSession(){
  for(let attempt=0;attempt<2;attempt++){
   await restore(true);
   const session=sessions.get('developer');
   if(!session)return false;
   try{
    const response=await fetch((window.APP_SERVER_URL||'https://pmm-server.onrender.com')+'/api/vehicle-cards/session',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session}),
     cache:'no-store',signal:AbortSignal.timeout(70000)});
    if(response.status===401){rejectSession(session);continue;}
    if(!response.ok)return null;
    const result=await response.json();
    if(result.ok&&result.role==='developer'&&session===sessions.get('developer'))return true;
    if(session!==sessions.get('developer'))continue;
    rejectSession(session);
   }catch{return null;}
  }
  return false;
 }
 async function transferWithSession(card,snapshot,note){
  const valid=()=>active===card&&currentRole()==='developer'&&card.draft===snapshot;
  const check=()=>{if(!valid())throw Error('Картка або роль змінилася. Повторіть перенесення з потрібної картки.');};
  for(let attempt=0;attempt<2;attempt++){
   await restore();check();
   if(!sessions.has('developer'))break;
   try{return await request(card,'transfer',{snapshot,note});}
   catch(error){if(!error.unauthorized)throw error;}
  }
  check();
  localStorage.setItem(card.key+'_reportQueue',JSON.stringify({snapshot,note,version:card.version}));
  status.textContent='';status.hidden=true;
  return {queued:true};
 }
 let draining=false;
 function flushReports(){
  if(window.navigator?.locks?.request)return navigator.locks.request('pmm-report-queue',{ifAvailable:true},lock=>lock?drainReports():undefined);
  return drainReports();
 }
 async function drainReports(){
  if(draining||document.hidden||currentRole()!=='developer')return;
  draining=true;
  try{
   await restore();
   const auth=sessions.get('developer');
   const valid=()=>auth&&sessions.get('developer')===auth&&currentRole()==='developer';
   if(!valid())return;
   const keys=[];
   for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(k?.startsWith('__sync_local_vehicle_card_developer_')&&k.endsWith('_reportQueue'))keys.push(k);
   }
   for(const k of keys){
    if(!valid())break;
    const match=/^__sync_local_vehicle_card_developer_([0-9.]+-[0-9.]+)_([0-9]+)_reportQueue$/.exec(k);
    if(!match)continue;
    const [,period,id]=match,name=key(id,period,'developer'),q=local(k),card=cards.get(name)||{owner:'developer',id,period,key:name};
    if(!q?.snapshot?.topFields||card.transferring||card.fetching||card.saving)continue;
    const same=()=>!local(k)?.changed&&clean(local(k)?.snapshot)===clean(q.snapshot)&&clean(local(name))===clean(q.snapshot);
    if(!same()){message(card,'Картку змінено · повторіть перенесення');continue;}
    card.transferring=true;
    try{
     const remote=await request(card,'read');
     if(!valid()||!same())continue;
     if(remote.draft&&(!q.version||remote.version!==q.version)&&clean(remote.draft)!==clean(q.snapshot)){
      message(card,'На сервері інша картка · звірте перед перенесенням');continue;
     }
     const result=await request(card,'transfer',{snapshot:q.snapshot,note:q.note});
     if(!result.transferred||!valid())continue;
     if(clean(local(k)?.snapshot)===clean(q.snapshot))localStorage.removeItem(k);
     if(clean(card.draft)===clean(q.snapshot)){
      card.version=result.version;card.ready=true;card.unsaved=false;card.conflict=false;cache(card);
     }
     message(card,'Картку та звіт збережено на сервері.');
     await window.refreshPmmSharedState?.();
    }catch{message(card,'У черзі · запис у звіт не підтверджено');}
    finally{card.transferring=false;}
   }
  }finally{draining=false;}
 }
 function expire(owner){
  sessions.delete(owner);
  if(owner==='developer'){sessionEpoch++;remember(null);}
  try{sessionStorage.setItem(sessionKey,JSON.stringify(Object.fromEntries(sessions)));}catch{}
 }
 const message=(card,text,error=false)=>{if(active!==card||currentRole()!==card.owner)return;status.textContent=text;status.hidden=card.owner!=='developer'&&!error;};

 const personalKey=card=>card.key+'_private_v1';
 function updateView(card){
  if(active!==card||card.owner==='developer')return;
  const own=local(personalKey(card));
  controls.replaceChildren(); controls.hidden=!own;
  status.hidden=!card.personal;
  status.textContent=card.personal?'Моя копія • лише в цьому браузері':card.original?'Картка розробника • правки лише для себе':'Правки лише в цьому браузері';
  if(!own)return;
  const button=document.createElement('button');
  button.type='button';button.className='action-btn';
  button.textContent=card.personal?'Показати оригінал':'Моя копія';
  button.onclick=()=>{
   if(active!==card||currentRole()!==card.owner)return;
   card.personal=!card.personal;card.touched=false;
   card.draft=card.personal?own:card.original??local(card.key);
   redraw();
  };
  controls.append(button);
 }
 function isCardField(el){
  return !!el?.closest?.('#card-view') && el.id!=='car-search-input' && !el.closest('.card-period-box') && !el.closest('.vehicle-card-header');
 }
 document.addEventListener?.('input',e=>{
  if(active?.preview&&e.isTrusted&&isCardField(e.target))active.edited=true;
  if(active&&active.owner!=='developer'&&e.isTrusted&&isCardField(e.target) && (e.target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)))active.touched=true;
 },true);
 function protectQueue(card){
  const k=card.key+'_reportQueue',q=local(k);
  if(q&&!q.changed&&(clean(q.snapshot)!==clean(local(card.key))||clean(q.snapshot)!==clean(card.draft))){
   localStorage.setItem(k,JSON.stringify({...q,changed:true}));
  }
 }
 function cache(card){protectQueue(card);localStorage.setItem(card.key,JSON.stringify(card.draft));if(card.unsaved)localStorage.setItem(card.key+'_pending',JSON.stringify({snapshot:card.draft,version:card.version}));else localStorage.removeItem(card.key+'_pending');}
 function revoke(token){
  if(!token)return;
  fetch((window.APP_SERVER_URL||'https://pmm-server.onrender.com')+'/api/vehicle-cards/logout',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session:token}),keepalive:true
  }).then(r=>{if(!r.ok)throw Error();}).catch(()=>window.alert?.('На цьому пристрої виконано вихід. Сервер не підтвердив завершення сесії.'));
 }
 async function request(card,action,fields={}){
  if(card.owner==='developer'&&!sessions.has('developer'))await restore();
  const session=card.owner==='user'?undefined:sessions.get(card.owner)||sessions.get('developer');
  if(card.owner!=='user'&&!session&&action!=='read')throw Error('Очікує входу Розробника.');
  const base=window.APP_SERVER_URL||'https://pmm-server.onrender.com';
  const response=await fetch(base+'/api/vehicle-cards/'+encodeURIComponent(card.id)+'/'+encodeURIComponent(card.period),{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,session,viewRole:card.owner,includeDeveloperView:action==='read'&&(!session||card.owner!=='developer'),...fields}),signal:AbortSignal.timeout(action==='read'?85000:90000)});
  if(response.status===401&&session&&action==='read'&&card.owner!=='developer'){if(session===sessions.get(card.owner))expire(card.owner);return request({...card,owner:'user'},'read');}
  if(response.status===401&&card.owner==='developer'){
   rejectSession(session);
   throw Object.assign(Error('Немає активного сеансу на сервері.'),{unauthorized:true});
  }
  if(!response.ok){const error=Error(response.status===409?'Інший користувач цієї ролі змінив картку. Локальні зміни збережено; потрібно звірити версії.':'Не вдалося синхронізувати картку. Ваші зміни залишилися на цьому пристрої.');error.conflict=response.status===409;throw error;}
  return response.json();
 }
 function activity(d){
  if(!d?.topFields)return false;
  const nonzero=v=>v!=null&&String(v).trim()!==''&&Number(String(v).replace(',','.'))>0;
  return nonzero(d.topFields.fuelSpent)||d.rows?.some(r=>[r?.driverManualTotal,r?.driverOdometer,...(r?.inputs?.slice?.(2,6)||[])].some(nonzero));
 }
 function bestAvailable(id,draft){
  if(activity(draft)||!draft?.topFields)return draft;
  const full=Object.values(variants[id]||{}).map(v=>v.card).filter(activity);
  if(!full.length)return draft;
  const matching=full.filter(c=>richerThan(draft,c));
  if(!matching.length)return draft;
  return matching.sort((a,b)=>(Date.parse(b.topFields.updatedAt)||0)-(Date.parse(a.topFields.updatedAt)||0))[0];
 }
 function editing(){
  const el=document.activeElement;
  return isCardField(el) && !el.disabled && !el.readOnly && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
 }
 function resume(card){
  if(!card.refreshDue || card.fetching || card.saving || card.conflict || document.hidden || editing())return;
  card.refreshDue=false;
  if(cards.get(card.key)===card && currentRole()===card.owner)fetchCard(card);
 }
 // The role session is kept inside this closure. Never put drafts into shared report storage.
 let syncTimer,syncRunning=false,again=false,revision='',firstSync=true,deviceId,calcDirty=true;
 
 function scheduleLibrary(delay=350){
  if(currentRole()!=='developer'||document.hidden)return;
  clearTimeout(syncTimer);
  syncTimer=setTimeout(syncLibrary,delay);
 }
 function libraryStatus(text){
  const node=document.getElementById?.('developer-sync-status');
  if(node){node.hidden=currentRole()!=='developer';node.textContent=text;}
 }
 function showCalculators(items){
  const panel=document.getElementById?.('developer-calculations');
  if(!panel)return;
  panel.replaceChildren();
  panel.hidden=currentRole()!=='developer';
  if(panel.hidden)return;
  const title=document.createElement('summary');
  title.textContent='Розрахунки з усіх пристроїв ('+Object.keys(items).length+')';
  panel.append(title);
  for(const [id,{state,at}] of Object.entries(items).sort((a,b)=>b[1].at.localeCompare(a[1].at))){
   const details=document.createElement('details'),caption=document.createElement('summary');
   caption.textContent='А/Л '+(state.waybillNumber||'без номера')+' · '+(state.customAggText||'Агрегат')+' · '+new Date(at).toLocaleString('uk-UA')+' · '+(id.startsWith(deviceId+':')?'цей пристрій':id.slice(0,6));
   details.append(caption);
   const table=document.createElement('table');
   function line(values){const tr=table.insertRow();for(const value of values)tr.insertCell().textContent=value??'';}
   line(['№','Днів','На початок','Отримано','Дата','Витрачено','Залишок']);
   state.rows.forEach((r,i)=>{if(r)line([i+1,r.days,r.start,r.rec,r.receiptDate,r.spent,r.end]);});
   details.append(table);panel.append(details);
  }
 }
 const panel=document.getElementById?.('developer-card-library');
 const button=document.getElementById?.('developer-connect');
 const list=document.getElementById?.('developer-card-list');
 const search=document.getElementById?.('developer-card-search');
 let visibleDrafts={},variants={};
 function richerThan(base,next){
  if(!base?.topFields||!next?.topFields)return false;
  // A deliberately corrected opening is authoritative even when it is zero.
  if(['fuelStart','odo1'].some(k=>base.topFields.manualOpening?.[k]===true &&
     (next.topFields.manualOpening?.[k]!==true||String(base.topFields[k])!==String(next.topFields[k]))))return false;
  const filled=v=>v!=null&&String(v).trim()!==''&&!/^0+([.,]0+)?$/.test(String(v).trim());
  const trips=c=>filled(c.topFields.fuelSpent)||c.rows?.some(r=>filled(r?.driverOdometer)||filled(r?.driverManualTotal)||r?.inputs?.slice(2,6).some(filled));
  return !trips(base)&&trips(next)&&['fuelReceived','fuelStart','adblueReceived','adblueStart','odo1','odo2','oilReceived','washerReceived'].every(k=>!filled(base.topFields[k])||String(base.topFields[k])===String(next.topFields[k]));
 }
 function syncNow(){
  firstSync=true;revision='';libraryStatus('Звіряю картки з сервером…');scheduleLibrary(0);
 }
 function showLibrary(){}
 function resetLibrary(){
  variants={};revision='';firstSync=true;calcDirty=true;clearTimeout(syncTimer);
  showLibrary({});showCalculators({});libraryStatus('');scheduleLibrary();
 }
 async function syncLibrary(){
  const session=sessions.get('developer');
  if(currentRole()!=='developer'||document.hidden)return;
  if(!session){showLibrary({});libraryStatus('Картки цього браузера збережені локально.');return;}
  if(syncRunning){again=true;return;}
  syncRunning=true;
  try{
   const deviceKey='__sync_local_developer_device';
   deviceId=localStorage.getItem(deviceKey)||crypto.randomUUID();
   localStorage.setItem(deviceKey,deviceId);
   const candidates=[],backups=[];
   if(firstSync){
    for(let i=0;i<localStorage.length;i++){
     const name=localStorage.key(i);
     const match=/^__sync_local_vehicle_card_developer_(\d{1,2}\.\d{1,2}(?:\.\d{4})?-\d{1,2}\.\d{1,2}(?:\.\d{4})?)_(\d{1,12})$/.exec(name);
     if(!match)continue;
     const draft=local(name+'_pending')?.snapshot||local(name);
     const previous=local(name+'_before_remote')?.snapshot;
     if(previous?.topFields && Array.isArray(previous.rows) && previous.rows.length<=1000 && JSON.stringify(previous).length<=500000 && clean(previous)!==clean(draft))backups.push([match[2]+':'+match[1],previous]);
     if(draft?.topFields && Array.isArray(draft.rows) && draft.rows.length<=1000 && JSON.stringify(draft).length<=500000)candidates.push([match[2]+':'+match[1],draft]);
    }
   }
   const calcKey='aggregates_calc_saved_state';
   const calc=calcDirty?local(calcKey):null;
   const calculator=Array.isArray(calc?.rows)&&calc.rows.length===10&&calc.rows.some(r=>r&&(r.rec||r.start||r.spent||r.end))?calc:undefined;
   calcDirty=false;
   const valid=()=>session===sessions.get('developer')&&currentRole()==='developer';
   let result;
   do{
    const batch=Object.fromEntries((candidates.length?candidates:backups).splice(0,40));
    const response=await fetch((window.APP_SERVER_URL||'https://pmm-server.onrender.com')+'/api/vehicle-cards/developer-sync',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session,device:deviceId,cards:batch,calculator,since:revision}),signal:AbortSignal.timeout(45000)});
    if(!valid())return;
    if(response.status===401){rejectSession(session);showLibrary({});showCalculators({});revision='';firstSync=true;}
    if(!response.ok)throw Error(response.status===401?'Сервер не підтвердив доступ.':'Синхронізація недоступна. Локальні дані збережено.');
    result=await response.json();
    if(!valid())return;
   }while(candidates.length||backups.length);
   if(!result.drafts){firstSync=false;return;}
   variants=result.variants||{};
   showLibrary(result.drafts);
   let changed=0,conflicts=0;
   for(const [id,original] of Object.entries(result.drafts)){
    const draft=bestAvailable(id,original);
    const [car,period]=id.split(':'),name=key(car,period,'developer'),card=cards.get(name);
    if(!draft?.topFields||!Array.isArray(draft.rows))continue;
    const saved=local(name);
    if(activity(saved)&&!activity(original)){
     if(!card&&local(name+'_pending'))window.vehicleCardSharing.previous(car,period);
     continue;
    }
    const queued=local(name+'_pending');
    const archived=Object.values(variants[id]||{}).some(v=>clean(v.card)===clean(queued?.snapshot));
    if(queued && !card?.transferring && !card?.saving && !card?.fetching && !(card && card===active && editing()) &&
       clean(queued.snapshot)===clean(saved) && (clean(saved)===clean(draft) || (archived&&richerThan(saved,draft)))){
      localStorage.setItem(name+'_recovered',JSON.stringify(queued));
      localStorage.removeItem(name+'_pending');
      if(card){card.conflict=false;card.unsaved=false;card.ready=false;card.refreshDue=true;resume(card);}
    }
    if(clean(saved)===clean(draft))continue;
    if(!saved && !card && local(name+'_pending')==null && clean(local('isolated_car_routes_'+period+'_'+car))===clean(draft))continue;
    if(local(name+'_pending')||card?.unsaved||card?.conflict){conflicts++;continue;}
    if(card && card===active || card?.saving || card?.fetching){if(card) {card.refreshDue=true;resume(card);}continue;}
    if(saved)localStorage.setItem(name+'_before_remote',JSON.stringify({snapshot:saved,version:card?.version}));
    localStorage.setItem(name,JSON.stringify(draft));
    if(card)cards.delete(name);
    changed++;
   }
   revision=result.revision;firstSync=false;
   showCalculators(result.calculators||{});
   libraryStatus('Карток на сервері: '+Object.keys(result.drafts).length+(conflicts?' · Різні версії: '+conflicts:''));
   if(changed&&!editing()){
    if(document.querySelector('#report-view.active'))window.renderReportTable?.();
    if(document.querySelector('#subdivisions-view.active'))window.renderSubdivisionsView?.();
    if(document.querySelector('#deputy-tech-report-view.active'))window.renderDeputyTechReport?.(true);
    if(window.activeReportCarId)window.renderCarDetailsData?.();
   }
  }catch(err){calcDirty=true;libraryStatus(err.name==='QuotaExceededError'?'Недостатньо місця у браузері. Локальні картки збережено.':err.message);}
  finally{syncRunning=false;if(again){again=false;scheduleLibrary();}}
 }

 function onSharedUpdate(){
  scheduleLibrary();
  if(active&&currentRole()===active.owner&&active.owner!=='developer'&&!document.hidden){
    const prev=window.getPrevPeriodKey?.(active.period);
    const previous=prev&&cards.get(key(active.id,prev,active.owner));
    fetchCard(active);if(previous)fetchCard(previous);return;
   }
  if(currentRole()!=='developer'||active?.owner!=='developer')return;
  const prev=window.getPrevPeriodKey?.(active.period);
  for(const card of [active,prev && cards.get(key(active.id,prev,'developer'))]){
   if(!card)continue;
   card.refreshDue=true;
   resume(card);
  }
 }
 window.addEventListener?.('focus',onSharedUpdate);
 document.addEventListener?.('visibilitychange',onSharedUpdate);
 document.addEventListener?.('focusout',e=>{
  if(isCardField(e.target) && active)setTimeout(onSharedUpdate,0);
 });
 function enqueueSave(card){
  if(!sessions.has('developer')||card.owner!=='developer'||card.transferring||!card.unsaved||!card.ready||card.conflict||card.saving)return;card.saving=true;
  pending=pending.then(async()=>{try{
   while(!card.transferring&&card.unsaved&&!card.conflict){const snapshot=card.draft;const data=await request(card,'save',{snapshot,baseVersion:card.version});card.version=data.version;if(card.draft===snapshot)card.unsaved=false;cache(card);}
   if(!card.unsaved&&!card.conflict)message(card,'Картку збережено на сервері для всіх користувачів.');
  }catch(error){card.conflict=Boolean(error.conflict);if(card.conflict&&card.owner==='developer')syncNow();message(card,error.message,true);}finally{card.saving=false;resume(card);}});
 }
 async function fetchCard(card){
  protectQueue(card);
  if(card.transferring||card.fetching||card.saving||Date.now()<(card.readRetryAt||0)||(card.conflict&&card.owner==='developer'&&activity(card.draft)))return;card.fetching=true;
  const before=card.version,authorized=sessions.get('developer');
  try{const data=await request(card,'read',card.owner!=='developer'&&card.viewVersion?{knownViewVersion:card.viewVersion}:{});
   card.readFailures=0;card.readRetryAt=0;card.lastReadAt=Date.now();

   if(card.owner==='developer'&&!authorized){
    if(sessions.has('developer')){card.refreshDue=true;return;}
    if(card.unsaved||card.conflict||currentRole()!=='developer'||cards.get(card.key)!==card||active===card&&editing())return;
    const view=data.developerView;
    if(!view || (!card.preview && activity(card.draft)) || clean(card.draft)===clean(view))return;
    card.preview=true;card.edited=false;
    card.draft=view;
    if(active===card || (active?.id===card.id && window.getPrevPeriodKey?.(active.period)===card.period && !editing()))redraw();
    return;
   }
   if(card.owner!=='developer'){
    if(cards.get(card.key)!==card||currentRole()!==card.owner)return;
    card.ready=true;
    if(!data.notModified){
     card.original=data.developerView??data.draft??null;
     card.viewVersion=data.viewVersion;cacheView(card);
    }
    if(active===card)updateView(card);
    if(card.personal||card.touched||(active===card&&editing()))return;
    const changed=clean(card.draft)!==clean(card.original);
    card.draft=card.original;
    if(changed&&active===card)redraw();
    else if(changed&&active?.id===card.id&&!active.personal&&!active.touched&&!editing()&&window.getPrevPeriodKey?.(active.period)===card.period)redraw();
    return;
   }
   if(card.owner==='developer'){
    if(card.preview){card.preview=false;card.draft=local(card.key);card.ready=false;card.version=undefined;}
    const remote=data.draft;
    if(card.transferring||cards.get(card.key)!==card||currentRole()!==card.owner||card.saving||before!==card.version)return;
    if(activity(card.draft)&&!activity(remote)&&!card.conflict){
     const t=remote?.topFields;
     const blank=t&&String(t.odo1)===String(t.odo2)?{...remote,topFields:{...t,odo2:''}}:remote;
     if((card.unsaved||card.publish||active===card)&&(!card.version||card.version===data.version)&&(!remote||richerThan(blank,card.draft))){
      card.publish=false;card.version=data.version;card.ready=true;card.unsaved=true;cache(card);enqueueSave(card);return;
     }
     if(!card.unsaved&&!card.publish){message(card,'Маршрути лише на цьому пристрої. Натисніть «Зберегти зміни».');return;}
     card.conflict=true;message(card,'Дані сервера відрізняються. Локальну копію збережено для звірки.',true);return;
    }
    if(card.publish&&activity(card.draft)&&clean(card.draft)!==clean(remote)&&!card.ready&&!card.version){
     card.conflict=true;message(card,'На сервері інша картка. Локальну копію збережено для звірки.',true);return;
    }
    card.publish=false;
    data.draft=bestAvailable(card.id+':'+card.period,remote);
    if(active===card&&!card.unsaved&&!card.conflict)message(card,data.draft!==remote?'Завантажено збережену копію з маршрутами.':activity(remote)?'Картку отримано із сервера.':'На сервері немає заповнених маршрутів за цей період.');
   }
   if(card.transferring||cards.get(card.key)!==card || currentRole()!==card.owner || card.saving || before!==card.version)return;
   if(card.owner==='developer' && !card.unsaved){
    if(card.draft && richerThan(data.draft,card.draft) && !card.requestedImport){
     card.requestedImport=true;syncNow();return;
    }
    if(!data.draft && card.draft){
     if(!card.ready&&!card.requestedImport){card.requestedImport=true;firstSync=true;revision='';scheduleLibrary();}
     message(card,'Сервер не повернув картку. Локальну копію збережено.',true);
     return;
    }
    if(editing() && clean(card.draft)!==clean(data.draft)){
     card.refreshDue=true;
     return;
    }
    if(card.draft && clean(card.draft)!==clean(data.draft)){
     localStorage.setItem(card.key+'_before_remote',JSON.stringify({snapshot:card.draft,version:card.version}));
    }
   }
   if(card.owner==='developer'&&card.unsaved&&richerThan(card.draft,data.draft)&&!editing()){
    localStorage.setItem(card.key+'_recovered_'+Date.now(),JSON.stringify({snapshot:card.draft,version:card.version}));
    card.unsaved=false;card.conflict=false;
   }
   if(card.unsaved && clean(card.draft)===clean(data.draft)){message(card,'Синхронізовано');card.unsaved=false;card.ready=true;card.version=data.version;cache(card);return;}
   if(card.conflict)return;
   if(card.unsaved){if(!card.ready){if((card.version&&card.version!==data.version)||(!card.version&&data.draft)){card.conflict=true;message(card,'На сервері вже є інша версія цієї ролі. Локальні зміни збережено.',true);return;}card.version=data.version;card.ready=true;}}
   else{const changed=clean(card.draft)!==clean(data.draft);card.draft=data.draft;card.version=data.version;card.ready=true;cache(card);if(changed&&currentRole()===card.owner&&(active===card||(active?.id===card.id&&window.getPrevPeriodKey?.(active.period)===card.period)))redraw();}
   enqueueSave(card);
  }catch(error){
   card.readFailures=(card.readFailures||0)+1;
   card.readRetryAt=Date.now()+Math.min(30000,5000*2**(card.readFailures-1));
   if(error.name==='TimeoutError'||error.name==='AbortError'||error instanceof TypeError)message(card,'Сервер тимчасово не відповідає. Повторюю автоматично; збережені дані не видаляються.',true);
   else message(card,error.message,true);
  }finally{card.fetching=false;resume(card);}
 }
 function renderControls(){
  controls.replaceChildren();controls.hidden=role!=='developer';if(!active||role!=='developer')return;
  const card=active,select=document.createElement('select');select.setAttribute('aria-label','Отримувач картки');select.add(new Option('Вибрати роль',''));for(const[value,label]of Object.entries(labels))select.add(new Option(label,value));controls.append(select);
  const send=document.createElement('button');send.type='button';send.className='action-btn';send.textContent='Перенести';controls.append(send);
  send.onclick=async()=>{const recipient=select.value;if(!Object.hasOwn(labels,recipient)||currentRole()!=='developer'||active!==card)return;
   if(recipient==='user'&&!confirm('Картка буде доступна всім Юзерам. Перенести?'))return;send.disabled=true;
   try{saveCarRoutesForPeriod(card.period,card.id);await pending;if(card.unsaved||!card.ready)throw Error('Спочатку потрібно синхронізувати картку розробника.');await request(card,'send',{recipient});message(card,'Картку перенесено. Роль: '+labels[recipient]+'.');}catch(error){message(card,error.message,true);}finally{send.disabled=false;}
  };
 }
 window.vehicleCardSharing={
  markPersonalEdit(id,p){if(this.canSave(id,p)){active.touched=true;active.edited=true;}},
  showingPreview:()=>Boolean(active?.preview),
  personalMode:()=>currentRole()!=='developer',
  syncCurrent(id,p){
   if(!this.canSave(id,p)||role!=='developer'||active.conflict)return;
   active.publish=true;
   if(!sessions.has(role)){message(active,'Очікує входу Розробника.');restore();return;}
   if(active.unsaved&&active.ready)enqueueSave(active);else fetchCard(active);
  },
  needsLogin(){return !sessions.has('developer');},
  validateDeveloperSession,
  async transfer(id,p,note){
   if(currentRole()!=='developer'||!this.canSave(id,p))throw Error('Відкрийте картку Розробника.');
   const card=active;
   if(card.transferring)throw Error('Триває перенесення.');
   card.transferring=true;
   let snapshot;
   try{
    card.capture=value=>{snapshot=value;};
    try{saveCarRoutesForPeriod(p,id,true);}finally{delete card.capture;}
    if(!snapshot)throw Error('Дочекайтеся завантаження картки й повторіть.');
    card.preview=false;card.draft=snapshot;card.unsaved=true;cache(card);
    await pending;
    const result=await transferWithSession(card,snapshot,note);
    if(result.queued)return result;
    if(result.transferred)localStorage.removeItem(card.key+"_reportQueue");
    if(!result.transferred)throw Error('Сервер не підтвердив перенесення.');
    card.version=result.version;card.ready=true;card.conflict=false;
    card.unsaved=card.draft!==snapshot;cache(card);
    message(card,'Картку та звіт збережено на сервері.');
    if(card.unsaved)card.refreshDue=true;
    return snapshot;
   }finally{card.transferring=false;if(card.ready&&card.unsaved&&card.draft!==snapshot)enqueueSave(card);resume(card);}
  },
  onSharedUpdate,
  calculatorChanged(){if(currentRole()==='developer'){calcDirty=true;scheduleLibrary(1200);}},
  reportKey(id,p){return currentRole()==='developer' && localStorage.getItem(key(id,p,'developer')) ? key(id,p,'developer') : 'isolated_car_routes_'+p+'_'+id;},
  storageKey:(id,p)=>key(id,p,currentRole()),
  setSession(owner,token,restored=false){
   let persisted=Promise.resolve();
   if(owner==='developer'){
    sessionEpoch++;
    if(!restored){if(!token)revoke(sessions.get(owner));persisted=remember(token);}
   }
   if(typeof token==='string'&&token)sessions.set(owner,token);else sessions.delete(owner);
   try{sessionStorage.setItem(sessionKey,JSON.stringify(Object.fromEntries(sessions)));}catch{}
   if(owner==='developer'){resetLibrary();status.textContent='';status.hidden=true;}
   if(token&&owner==='developer')persisted.then(()=>setTimeout(flushReports,100));
   if(token&&owner===role&&active){if(owner==='developer'&&!active.preview&&activity(active.draft))active.publish=true;fetchCard(active);}
   return persisted;
  },
  refreshRole(){restore();const next=currentRole();if(role===next){if(panel)panel.hidden=next!=='developer';return;}role=next;resetLibrary();active=null;cards.clear();controls.replaceChildren();status.textContent='';status.hidden=true;redraw();},
  read(id,period){if(role!==currentRole())this.refreshRole();const name=key(id,period);
   if(active?.key!==name){active=cards.get(name);if(active&&role!=='developer'){active.personal=false;active.touched=false;active.draft=active.original??local(name);}if(!active){const queued=local(name+'_pending');active=restoreView({id,period,key:name,owner:role,draft:queued?.snapshot??local(name),version:queued?.version,unsaved:Boolean(queued),ready:false});cards.set(name,active);}status.hidden=true;status.textContent='';fetchCard(active);}
   renderControls();updateView(active);return this.previous(id,period);
  },
  previous(id,p){const name=key(id,p,currentRole());let card=cards.get(name);if(!card){const queued=local(name+'_pending');card=restoreView({id,period:p,key:name,owner:currentRole(),draft:queued?.snapshot??local(name),version:queued?.version,unsaved:Boolean(queued),ready:false});cards.set(name,card);}if(!card.ready&&!card.fetching)fetchCard(card);return JSON.stringify(card.draft);},
  canSave(id,p){return Boolean(active?.key===key(id,p,currentRole()));},
  saveCurrent(id,p){saveCarRoutesForPeriod(p,id,true);},
  save(id,p,snapshot){if(!this.canSave(id,p))return;const card=active;if(card.preview&&!card.edited&&!card.capture)return;if(card.capture){card.capture(snapshot);return;}if(clean(card.draft)===clean(snapshot))return;
   if(card.owner!=='developer'){

    if(!card.touched&&!card.personal)return;
    localStorage.setItem(personalKey(card),JSON.stringify(snapshot));
    card.personal=true;card.draft=snapshot;card.ready=true;updateView(card);return;
   }
   card.draft=snapshot;card.unsaved=true;cache(card);if(card.conflict&&card.owner==='developer')syncNow();else if(card.ready)enqueueSave(card);else fetchCard(card);}
 };
 if(typeof window.addEventListener==='function'){
  window.addEventListener('load',()=>scheduleLibrary(500));
  window.addEventListener('online',flushReports);
  setInterval(flushReports,15000);
  setInterval(()=>scheduleLibrary(),30000);
 }
 const toolbar=document.querySelector('.card-period-box');if(toolbar)toolbar.append(controls,status);
 window.addEventListener?.('online',()=>{restore();onSharedUpdate();});
 window.addEventListener?.('focus',()=>restore());
 window.addEventListener?.('storage',e=>{if(e.key==='isDeveloperLoggedIn'&&e.newValue==='false')expire('developer');});
 if(localStorage.getItem('isDeveloperLoggedIn')==='false')expire('developer');
 else restore();
 setInterval(()=>{
  if(document.hidden||!active||currentRole()!==active.owner)return;
  fetchCard(active);
  const prev=window.getPrevPeriodKey?.(active.period);
  const previous=prev&&cards.get(key(active.id,prev,active.owner));
  if(previous&&previous!==active&&(!previous.ready||Date.now()-(previous.lastReadAt||0)>=30000))fetchCard(previous);
 },5000);
})();
