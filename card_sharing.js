(() => {
 const labels={admin:'Адмін',moderator:'Модератор',user:'Юзер'};
 const sessionKey='__sync_local_vehicle_card_sessions', sessions=new Map(), cards=new Map();
 try {const saved=JSON.parse(sessionStorage.getItem(sessionKey)||'{}');for(const r of ['developer','admin','moderator'])if(typeof saved[r]==='string')sessions.set(r,saved[r]);}catch{}
 const controls=document.createElement('span'),status=document.createElement('span');status.setAttribute('role','status');
 const currentRole=()=>window.getCurrentAppRole?.()??window.currentRole??'user';
 let role=currentRole(),active,pending=Promise.resolve();
 const key=(id,p,owner=role)=>`__sync_local_vehicle_card_${owner}_${p}_${id}`;
 const clean=v=>v&&JSON.stringify({...v,topFields:{...v.topFields,updatedAt:undefined}});
 const local=name=>{try{return JSON.parse(localStorage.getItem(name)||'null');}catch{return null;}};
 const redraw=()=>{if(typeof loadCarDataForActivePeriod==='function')loadCarDataForActivePeriod();};
 const message=(card,text,error=false)=>{if(active!==card||currentRole()!==card.owner)return;status.textContent=text;status.hidden=card.owner!=='developer'&&!error;};
 function cache(card){localStorage.setItem(card.key,JSON.stringify(card.draft));if(card.unsaved)localStorage.setItem(card.key+'_pending',JSON.stringify({snapshot:card.draft,version:card.version}));else localStorage.removeItem(card.key+'_pending');}
 async function request(card,action,fields={}){
  const session=sessions.get(card.owner)||sessions.get('developer');
  if(card.owner!=='user'&&!session)throw Error('Зміни збережено на цьому пристрої; для синхронізації потрібна чинна сесія ролі.');
  const base=window.APP_SERVER_URL||'https://pmm-server.onrender.com';
  const response=await fetch(base+'/api/vehicle-cards/'+encodeURIComponent(card.id)+'/'+encodeURIComponent(card.period),{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,session,viewRole:card.owner,...fields}),signal:AbortSignal.timeout(20000)});
  if(!response.ok){const error=Error(response.status===409?'Інший користувач цієї ролі змінив картку. Локальні зміни збережено; потрібно звірити версії.':'Не вдалося синхронізувати картку. Ваші зміни залишилися на цьому пристрої.');error.conflict=response.status===409;throw error;}
  return response.json();
 }
 function editing(){
  const el=document.activeElement;
  return el?.closest?.('#card-view') && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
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
  const filled=v=>v!=null&&String(v).trim()!==''&&!/^0+([.,]0+)?$/.test(String(v).trim());
  const trips=c=>filled(c.topFields.fuelSpent)||c.rows?.some(r=>filled(r?.driverOdometer)||filled(r?.driverManualTotal)||r?.inputs?.slice(2,6).some(filled));
  return !trips(base)&&trips(next)&&['fuelReceived','fuelStart','adblueReceived','adblueStart','odo1','odo2','oilReceived','washerReceived'].every(k=>!filled(base.topFields[k])||String(base.topFields[k])===String(next.topFields[k]));
 }
 function syncNow(){
  firstSync=true;revision='';libraryStatus('Звіряю картки з сервером…');scheduleLibrary(0);
 }
 function showLibrary(drafts){
  if(!panel)return;
  visibleDrafts=drafts;
  const enabled=currentRole()==='developer';
  panel.hidden=!enabled;
  button.hidden=sessions.has('developer');
  document.getElementById('developer-compare').hidden=!button.hidden;
  list.replaceChildren();
  const details=list.closest('details');
  details.hidden=!enabled||button.hidden===false;
  if(details.hidden)return;
  const query=search.value.trim().toLowerCase();
  const all=Object.entries(drafts).sort((a,b)=>String(b[1].topFields?.updatedAt||'').localeCompare(String(a[1].topFields?.updatedAt||'')));
  details.querySelector('summary').textContent='Картки з усіх пристроїв ('+all.length+')';
  const registry=new Map((typeof carsData!=='undefined'&&Array.isArray(carsData)?carsData:[]).map(car=>[String(car.id),car]));
  const table=document.createElement('table');
  table.style.cssText='width:100%;font-size:13px;text-align:left';
  const head=table.insertRow();
  for(const title of ['Авто','Період','Одометр','Отримано, л','Витрачено, л','Залишок, л','AdBlue, л','']){
   const th=document.createElement('th');th.textContent=title;head.append(th);
  }
  for(const [id,primary] of all){
   const copies=Object.values(variants[id]||{}).map(v=>v.card).filter(v=>clean(v)!==clean(primary));
   const [unit,range]=id.split(':');
   const pendingCopy=local(key(unit,range,'developer')+'_pending')?.snapshot;
   if(pendingCopy&&clean(pendingCopy)!==clean(primary)&&!copies.some(v=>clean(v)===clean(pendingCopy)))copies.push(pendingCopy);
   for(const [pos,draft] of [primary,...copies].entries()){
   const [carId,period]=id.split(':'),car=registry.get(carId);
   const label=car?[car.plate,car.model].filter(Boolean).join(' · '):'ID '+carId;
   if(!(label+' '+period).toLowerCase().includes(query))continue;
   const fields=draft.topFields||{},tr=table.insertRow();
   for(const value of [label,period,[fields.odo1,fields.odo2].join(' → '),fields.fuelReceived,fields.fuelSpent,fields.savedFuelLeft,fields.adblueReceived])tr.insertCell().textContent=value??'';
   const open=document.createElement('button');
   open.type='button';open.textContent='Відкрити';
   if(!car||pos)open.textContent='Переглянути';
   if(pos){tr.cells[0].textContent=label+' · Копія '+pos;tr.style.background='#fff3cd';}
   const preview=()=>{
    const row=table.insertRow(tr.rowIndex+1),cell=row.insertCell();
    cell.colSpan=8;cell.style.textAlign='left';
    const title=document.createElement('strong');
    title.textContent=label+' · '+period+' · Збережена копія без редагування';
    cell.append(title);
    const summary=document.createElement('p');
    summary.textContent='На початку: '+(fields.fuelStart||'—')+' л · Отримано: '+(fields.fuelReceived||'—')+' л · Витрачено: '+(fields.fuelSpent||'—')+' л · Залишок: '+(fields.savedFuelLeft||'—')+' л';
    cell.append(summary);
    for(const [i,route] of (draft.rows||[]).entries()){
     const line=document.createElement('div');
     const parts=Array.isArray(route?.inputs)?route.inputs:[route?.name,route?.time];
     line.textContent=(i+1)+'. '+parts.filter(x=>x!==''&&x!=null).join(' · ');
     cell.append(line);
    }
    const extra=document.createElement('details'),caption=document.createElement('summary'),raw=document.createElement('pre');
    caption.textContent='Усі збережені поля';
    raw.style.whiteSpace='pre-wrap';raw.textContent=JSON.stringify(draft,null,2);
    extra.append(caption,raw);cell.append(extra);
    open.textContent='Згорнути';
    open.onclick=()=>{row.remove();open.textContent='Переглянути';open.onclick=preview;};
   };
   open.onclick=()=>{
    if(currentRole()!=='developer')return;
    if(!car||pos){preview();return;}
    if(local(key(carId,period,'developer')+'_pending') && clean(local(key(carId,period,'developer')))!==clean(draft)){
     alert('На пристрої є незбережені зміни. У списку показано версію сервера, у картці — локальні дані.');
    }
    details.open=false;window.openReportCarCard(car.id,period);
   };
   const actions=tr.insertCell();actions.append(open);
   if(car&&!pos&&copies.length){
    const view=document.createElement('button');view.type='button';view.textContent='Сервер';
    view.onclick=()=>{preview();view.hidden=true;};actions.append(view);
   }
   }
  }
  list.append(table);
 }
 if(panel){
  document.getElementById('developer-compare').onclick=syncNow;
  search.oninput=()=>showLibrary(visibleDrafts);
  list.closest('details').ontoggle=e=>{if(e.target.open)showLibrary(visibleDrafts);};
  button.onclick=()=>window.showCustomPasswordModal('Пароль Розробника для синхронізації карток',async pwd=>{
   if(!pwd || currentRole()!=='developer')return;
   libraryStatus('Підключення…');
   const ok=await window.verifyRolePassword('developer',pwd);
   if(!ok)libraryStatus(ok===false?'Перевірте пароль Розробника.':'Не вдалося підключитися.');
  });
  showLibrary({});
 }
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
    if(response.status===401){sessions.delete('developer');showLibrary({});showCalculators({});revision='';firstSync=true;}
    if(!response.ok)throw Error(response.status===401?'Увійдіть повторно як Розробник':'Синхронізація недоступна. Локальні дані збережено.');
    result=await response.json();
    if(!valid())return;
   }while(candidates.length||backups.length);
   if(!result.drafts){firstSync=false;return;}
   variants=result.variants||{};
   showLibrary(result.drafts);
   let changed=0,conflicts=0;
   for(const [id,draft] of Object.entries(result.drafts)){
    const [car,period]=id.split(':'),name=key(car,period,'developer'),card=cards.get(name);
    if(!draft?.topFields||!Array.isArray(draft.rows))continue;
    const saved=local(name);
    const queued=local(name+'_pending');
    const archived=Object.values(variants[id]||{}).some(v=>clean(v.card)===clean(queued?.snapshot));
    if(queued && !card?.saving && !card?.fetching && !(card && card===active && editing()) &&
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
  if(e.target?.closest?.('#card-view') && active?.owner==='developer')setTimeout(onSharedUpdate,0);
 });
 function enqueueSave(card){
  if(!card.unsaved||!card.ready||card.conflict||card.saving)return;card.saving=true;
  pending=pending.then(async()=>{try{
   while(card.unsaved&&!card.conflict){const snapshot=card.draft;const data=await request(card,'save',{snapshot,baseVersion:card.version});card.version=data.version;if(card.draft===snapshot)card.unsaved=false;cache(card);}
   message(card,'Картку збережено для цієї ролі.');
  }catch(error){card.conflict=Boolean(error.conflict);if(card.conflict&&card.owner==='developer')syncNow();message(card,error.message,true);}finally{card.saving=false;resume(card);}});
 }
 async function fetchCard(card){
  if(card.fetching||card.saving||card.conflict)return;card.fetching=true;
  const before=card.version;
  try{const data=await request(card,'read');
   if(cards.get(card.key)!==card || currentRole()!==card.owner || card.saving || before!==card.version)return;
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
   if(card.unsaved && clean(card.draft)===clean(data.draft)){card.unsaved=false;card.ready=true;card.version=data.version;cache(card);return;}
   if(card.unsaved){if(!card.ready){if((card.version&&card.version!==data.version)||(!card.version&&data.draft)){card.conflict=true;message(card,'На сервері вже є інша версія цієї ролі. Локальні зміни збережено.',true);return;}card.version=data.version;card.ready=true;}}
   else{const changed=clean(card.draft)!==clean(data.draft);card.draft=data.draft;card.version=data.version;card.ready=true;cache(card);if(changed&&currentRole()===card.owner&&(active===card||(active?.id===card.id&&window.getPrevPeriodKey?.(active.period)===card.period)))redraw();}
   enqueueSave(card);
  }catch(error){if(card.unsaved||card.owner==='developer')message(card,error.message,true);}finally{card.fetching=false;resume(card);}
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
  onSharedUpdate,
  calculatorChanged(){if(currentRole()==='developer'){calcDirty=true;scheduleLibrary(1200);}},
  reportKey(id,p){return currentRole()==='developer' && localStorage.getItem(key(id,p,'developer')) ? key(id,p,'developer') : 'isolated_car_routes_'+p+'_'+id;},
  storageKey:(id,p)=>key(id,p,currentRole()),
  setSession(owner,token){if(typeof token==='string'&&token)sessions.set(owner,token);else sessions.delete(owner);try{sessionStorage.setItem(sessionKey,JSON.stringify(Object.fromEntries(sessions)));}catch{}if(owner==='developer'){resetLibrary();status.textContent='';status.hidden=true;}if(owner===role&&active)fetchCard(active);},
  refreshRole(){const next=currentRole();if(role===next){if(panel)panel.hidden=next!=='developer';return;}role=next;resetLibrary();active=null;cards.clear();controls.replaceChildren();status.textContent='';status.hidden=true;redraw();},
  read(id,period){if(role!==currentRole())this.refreshRole();const name=key(id,period);
   if(active?.key!==name){active=cards.get(name);if(!active){const queued=local(name+'_pending');active={id,period,key:name,owner:role,draft:queued?.snapshot??local(name),version:queued?.version,unsaved:Boolean(queued),ready:false};cards.set(name,active);}status.hidden=true;status.textContent='';fetchCard(active);}
   renderControls();return this.previous(id,period);
  },
  previous(id,p){const name=key(id,p,currentRole());let card=cards.get(name);if(!card){const queued=local(name+'_pending');card={id,period:p,key:name,owner:currentRole(),draft:queued?.snapshot??local(name),version:queued?.version,unsaved:Boolean(queued),ready:false};cards.set(name,card);}if(!card.ready&&!card.fetching)fetchCard(card);return JSON.stringify(card.draft);},
  canSave(id,p){return Boolean(active?.key===key(id,p,currentRole()));},
  saveCurrent(id,p){saveCarRoutesForPeriod(p,id,true);},
  save(id,p,snapshot){if(!this.canSave(id,p))return;const card=active;if(clean(card.draft)===clean(snapshot))return;card.draft=snapshot;card.unsaved=true;cache(card);if(card.conflict&&card.owner==='developer')syncNow();else if(card.ready)enqueueSave(card);else fetchCard(card);}
 };
 if(typeof window.addEventListener==='function'){
  window.addEventListener('load',()=>scheduleLibrary(500));
  setInterval(()=>scheduleLibrary(),30000);
 }
 const toolbar=document.querySelector('.card-period-box');if(toolbar)toolbar.append(controls,status);
 setInterval(()=>{if(!document.hidden&&active&&currentRole()===active.owner)fetchCard(active);},5000);
})();
