/* QQCross wardrobe: real SVG layers + reversible preview; purchases/equipping stay server-authoritative. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const SPRITE="./assets/companion-wardrobe.svg?v=20261214-v2";
 const basePath="M37 105C20 101 13 88 17 73c3-12 13-20 27-21 1-19 17-33 37-31 13-18 40-18 53-1 18-1 32 13 31 30 14 5 21 17 18 31-3 15-15 24-31 24H43c-2 0-4 0-6 0Z";
 let generation=0,mascotObserver=null,activeUserId="";
 let live={equipped:[],preview:null,previewBundleId:"",previewLookId:"",catalog:[],owned:new Set(),bundleItems:new Map(),bundleTitles:new Map()};
 function use(id){return '<use href="'+SPRITE+'#'+encodeURIComponent(id)+'" xlink:href="'+SPRITE+'#'+encodeURIComponent(id)+'"></use>'}
 function cloudArt(items=[]){
  const layers=[...items].sort((a,b)=>(a.layer_order||0)-(b.layer_order||0)).map(x=>use(x.id)).join("");
  return '<svg viewBox="0 0 180 142" role="img" aria-label="Векторный образ Облачка"><path d="'+basePath+'" fill="#f8f2ff" stroke="#d8c6e8" stroke-width="2.4"/><path d="M25 79c2-10 10-17 22-18m38-37c10-7 24-7 34 1m40 29c7 4 11 11 10 19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><ellipse cx="69" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><ellipse cx="111" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><path d="M83 88q7 8 14 0" fill="none" stroke="#9b607e" stroke-width="2.8" stroke-linecap="round"/>'+layers+'</svg>';
 }
 function mascotLayerMarkup(items){
  return '<svg class="qq-cloud-wardrobe-svg" viewBox="0 0 180 142" aria-hidden="true">'+[...items].sort((a,b)=>(a.layer_order||0)-(b.layer_order||0)).map(x=>use(x.id)).join("")+'</svg>';
 }
 function paintMascot(){
  const mascot=$("#qq-cloud-companion");
  if(!mascot){
   if(!mascotObserver&&document.body&&window.MutationObserver){
    mascotObserver=new MutationObserver(()=>{if($("#qq-cloud-companion")){mascotObserver.disconnect();mascotObserver=null;paintMascot()}});
    mascotObserver.observe(document.body,{childList:true,subtree:true});
   }
   return;
  }
  const base=mascot.querySelector(".qq-cloud-svg");if(!base)return;
  let layer=base.querySelector(".qq-cloud-wardrobe-svg");
  if(!layer){layer=document.createElementNS("http://www.w3.org/2000/svg","svg");layer.setAttribute("class","qq-cloud-wardrobe-svg");layer.setAttribute("viewBox","0 0 180 142");layer.setAttribute("aria-hidden","true");base.appendChild(layer);}
  const ids=live.preview!==null?live.preview:live.equipped;
  const items=ids.map(id=>live.catalog.find(x=>x.id===id)).filter(Boolean);
  layer.innerHTML=items.sort((a,b)=>(a.layer_order||0)-(b.layer_order||0)).map(x=>use(x.id)).join("");
 }
 function markup(){
  return '<section class="qq-wardrobe card" aria-label="Гардероб Облачка"><div class="qq-wardrobe-head"><div><span class="qq-companion-eyebrow">КОЛЛЕКЦИЯ</span><h2>Гардероб</h2><p class="muted">Примеряй детали на живое Облачко. Изменения сохраняются только после подтверждения.</p></div><span class="qq-wardrobe-mark" aria-hidden="true">✦</span></div><div class="qq-wardrobe-status" id="qqWardrobeStatus" role="status" aria-live="polite">Загружаем коллекцию…</div><div class="qq-wardrobe-preview-actions" id="qqWardrobePreviewActions" hidden><div><b id="qqWardrobePreviewTitle">Примерка</b><small id="qqWardrobePreviewNote">Это временный образ — он ещё не сохранён.</small></div><div class="qq-wardrobe-preview-buttons"><button class="btn" type="button" id="qqWardrobeCancelPreview">Отменить</button><button class="btn primary" type="button" id="qqWardrobeConfirmPreview">Подтвердить образ</button></div></div><div class="qq-wardrobe-grid" id="qqWardrobeGrid"></div><div class="qq-wardrobe-looks"><h3>Сохранённые образы</h3><form id="qqWardrobeSaveForm"><input class="input" id="qqWardrobeLookName" maxlength="32" placeholder="Название образа" aria-label="Название образа"><button class="btn" type="submit">Сохранить текущий образ</button></form><div id="qqWardrobeLooksList" class="qq-wardrobe-looks-list"><span class="muted small">Загрузка…</span></div></div></section>';
 }
 function bind(context={}){
  const root=$(".qq-wardrobe");if(!root)return;
  const supabase=context.supabase||null,userId=String(context.userId||""),isCloud=!!supabase&&!!userId&&!userId.startsWith("local-");
  const status=$("#qqWardrobeStatus"),grid=$("#qqWardrobeGrid"),looksList=$("#qqWardrobeLooksList"),saveForm=$("#qqWardrobeSaveForm"),saveInput=$("#qqWardrobeLookName");
  const actions=$("#qqWardrobePreviewActions"),previewTitle=$("#qqWardrobePreviewTitle"),previewNote=$("#qqWardrobePreviewNote"),confirm=$("#qqWardrobeConfirmPreview");
  const saveButton=saveForm?.querySelector("button");
  if(saveButton){saveButton.disabled=false;saveButton.textContent="Сохранить текущий образ";}
  if(confirm){confirm.disabled=false;confirm.textContent="Подтвердить образ";}
  const ticket=++generation;
  if(activeUserId!==userId){activeUserId=userId;live.equipped=[];live.preview=null;live.previewBundleId="";live.previewLookId="";live.catalog=[];live.owned=new Set();live.bundleItems.clear();live.bundleTitles.clear();grid.replaceChildren();looksList.textContent="Загружаем коллекцию…";actions.hidden=true;if(saveInput)saveInput.value="";if(confirm)confirm.disabled=true;paintMascot();}
  const cancelPreview=()=>{live.preview=null;live.previewBundleId="";live.previewLookId="";actions.hidden=true;paintMascot();};
  $("#qqWardrobeCancelPreview")&&( $("#qqWardrobeCancelPreview").onclick=cancelPreview );
  if(!isCloud){live.equipped=[];live.preview=null;live.previewBundleId="";live.previewLookId="";live.catalog=[];live.owned=new Set();live.bundleItems.clear();live.bundleTitles.clear();grid.replaceChildren();actions.hidden=true;if(saveButton)saveButton.disabled=true;if(confirm)confirm.disabled=true;paintMascot();status.textContent="Гардероб и облачное сохранение доступны после входа в аккаунт.";looksList.textContent="Войди в аккаунт, чтобы сохранять образы.";return}
  const refresh=async()=>{
   status.textContent="Загружаем наборы…";grid.replaceChildren();
   try{
    const [bundles,catalog,inventory,profile,looks]=await Promise.all([
     supabase.from("companion_bundles").select("id,title,price_coins,sort_order").eq("is_active",true).order("sort_order"),
     supabase.from("companion_catalog_items").select("id,bundle_id,title,category,layer_order,visual_key").order("layer_order"),
     supabase.from("companion_inventory").select("item_id").eq("user_id",userId),
     supabase.from("companion_profiles").select("equipped_items").eq("user_id",userId).maybeSingle(),
     supabase.from("companion_looks").select("id,name,item_ids,created_at").eq("user_id",userId).order("created_at",{ascending:false})
    ]);
    if(ticket!==generation||!root.isConnected)return;
    const failure=[bundles,catalog,inventory,profile,looks].find(x=>x.error);if(failure)throw failure.error;
    live.catalog=catalog.data||[];live.owned=new Set((inventory.data||[]).map(x=>x.item_id));
    live.equipped=Array.isArray(profile.data?.equipped_items)?profile.data.equipped_items:[];
    live.bundleItems=new Map();live.bundleTitles=new Map();
    live.catalog.forEach(item=>{if(!live.bundleItems.has(item.bundle_id))live.bundleItems.set(item.bundle_id,[]);live.bundleItems.get(item.bundle_id).push(item)});
    (bundles.data||[]).forEach(b=>live.bundleTitles.set(b.id,b.title));
    paintMascot();
    if(live.preview!==null){actions.hidden=false;previewTitle.textContent=live.previewBundleId?"Примерка: "+(live.bundleTitles.get(live.previewBundleId)||"Образ"):"Собранный образ";const allOwned=live.preview.length>0&&live.preview.every(itemId=>live.owned.has(itemId));previewNote.textContent=!live.preview.length?"Добавь хотя бы одну деталь.":allOwned?"Всё готово к сохранению. Пока не подтвердил — прежний образ не изменён.":"Можно рассмотреть детали. Чтобы сохранить образ, сначала собери выбранные предметы.";confirm.disabled=!allOwned;}else{actions.hidden=true;}
    const rows=bundles.data||[];
    if(!rows.length){status.textContent="Каталог пока пуст.";return}
    status.textContent="10 тематических комплектов · 1000 монет за комплект · надето деталей: "+live.equipped.length;
    grid.innerHTML=rows.map(bundle=>{
     const items=live.bundleItems.get(bundle.id)||[],has=items.length>0&&items.every(item=>live.owned.has(item.id)),wearing=has&&items.every(item=>live.equipped.includes(item.id));
     return '<article class="qq-wardrobe-item"><div class="qq-wardrobe-item__art">'+cloudArt(items)+'</div><div class="qq-wardrobe-item__copy"><h3>'+esc(bundle.title)+'</h3><ul>'+items.map(item=>'<li><button class="qq-wardrobe-item-toggle" type="button" data-wardrobe-item="'+esc(item.id)+'" aria-pressed="false">'+esc(item.title)+' <span>＋</span></button></li>').join("")+'</ul><div class="qq-wardrobe-item__foot"><b>🪙 '+Number(bundle.price_coins||1000)+'</b><button class="btn '+(has?"":"primary")+'" type="button" data-wardrobe-buy="'+esc(bundle.id)+'" '+(has?"disabled":"")+'>'+(has?"В коллекции":"Купить")+'</button></div><button class="btn qq-wardrobe-equip" type="button" data-wardrobe-preview="'+esc(bundle.id)+'">'+(wearing?"Примерить снова":"Примерить")+'</button></div></article>';
    }).join("");
    const selectedIds=live.preview!==null?live.preview:live.equipped;grid.querySelectorAll("[data-wardrobe-item]").forEach(node=>{const selected=selectedIds.includes(node.dataset.wardrobeItem);node.setAttribute("aria-pressed",String(selected));node.querySelector("span").textContent=selected?"✓":"＋"});
    const saved=looks.data||[];
    looksList.innerHTML=saved.length?saved.map(look=>'<div class="qq-wardrobe-look"><div class="qq-wardrobe-look__details"><input class="input" type="text" maxlength="32" data-wardrobe-look-name="'+esc(look.id)+'" value="'+esc(look.name)+'" aria-label="Название образа '+esc(look.name)+'"><small>'+look.item_ids.length+' предметов</small></div><div class="qq-wardrobe-look__actions"><button class="btn" type="button" data-wardrobe-rename="'+esc(look.id)+'">Переименовать</button><button class="btn" type="button" data-wardrobe-delete="'+esc(look.id)+'">Удалить</button><button class="btn" type="button" data-wardrobe-activate="'+esc(look.id)+'">Примерить</button></div></div>').join(""):'<p class="muted small">Пока нет сохранённых образов.</p>';
    grid.querySelectorAll("[data-wardrobe-item]").forEach(button=>button.addEventListener("click",()=>{
     const id=button.dataset.wardrobeItem,item=live.catalog.find(x=>x.id===id);if(!item)return;
     const draft=live.preview===null?[...live.equipped]:[...live.preview];
     const existing=draft.indexOf(id);if(existing>=0)draft.splice(existing,1);else{if(item.category!=="extra"){for(let i=draft.length-1;i>=0;i--){const current=live.catalog.find(x=>x.id===draft[i]);if(current?.category===item.category)draft.splice(i,1)}}draft.push(id)}
     live.preview=draft;live.previewBundleId="";live.previewLookId="";actions.hidden=false;previewTitle.textContent="Собранный образ";
     const allOwned=draft.length>0&&draft.every(itemId=>live.owned.has(itemId));previewNote.textContent=!draft.length?"Добавь хотя бы одну деталь.":allOwned?"Выбранные детали есть в коллекции. Можно подтвердить образ.":"Это примерка. Чтобы сохранить образ, сначала собери выбранные предметы.";confirm.disabled=!allOwned;
     grid.querySelectorAll("[data-wardrobe-item]").forEach(node=>{const selected=draft.includes(node.dataset.wardrobeItem);node.setAttribute("aria-pressed",String(selected));node.querySelector("span").textContent=selected?"✓":"＋"});paintMascot();status.textContent="Детали можно смешивать между комплектами. Изменения ещё не сохранены.";
    }));
    grid.querySelectorAll("[data-wardrobe-preview]").forEach(button=>button.addEventListener("click",()=>{
     const id=button.dataset.wardrobePreview;live.previewBundleId=id;live.previewLookId="";live.preview=(live.bundleItems.get(id)||[]).map(x=>x.id);
     actions.hidden=false;previewTitle.textContent="Примерка: "+(live.bundleTitles.get(id)||"Образ");
     const allOwned=live.preview.length>0&&live.preview.every(itemId=>live.owned.has(itemId));
     previewNote.textContent=allOwned?"Всё готово к сохранению. Пока не подтвердил — прежний образ не изменён.":"Можно рассмотреть комплект. Чтобы надеть его, сначала собери все детали.";
     confirm.disabled=!allOwned;paintMascot();
     status.textContent="Временная примерка включена. Нажми «Отменить» или подтверди образ.";
    }));
    grid.querySelectorAll("[data-wardrobe-buy]").forEach(button=>button.addEventListener("click",async()=>{
     const id=button.dataset.wardrobeBuy;button.disabled=true;button.textContent="Покупаем…";
     try{
      const {data,error}=await supabase.rpc("purchase_companion_bundle",{p_bundle_id:id});if(error)throw error;
      if(ticket!==generation||!root.isConnected)return;
      if(data?.balance!==undefined&&typeof context.onBalance==="function")context.onBalance(data.balance);
      status.textContent=data?.already_owned?"Этот комплект уже есть в коллекции.":"Комплект добавлен в коллекцию.";await refresh();
     }catch(error){if(ticket!==generation||!root.isConnected)return;status.textContent=/function|schema cache|does not exist|could not find/i.test(String(error?.message||""))?"Каталог готов, но серверная миграция гардероба ещё не применена.":String(error?.message||"Не удалось купить комплект.");button.disabled=false;button.textContent="Повторить"}
    }));
    looksList.querySelectorAll("[data-wardrobe-activate]").forEach(button=>button.addEventListener("click",()=>{
     const look=(looks.data||[]).find(x=>x.id===button.dataset.wardrobeActivate);if(!look)return;
     live.preview=[...(look.item_ids||[])];live.previewLookId=look.id;live.previewBundleId="";
     actions.hidden=false;previewTitle.textContent="Примерка: "+look.name;
     const allOwned=live.preview.length>0&&live.preview.every(itemId=>live.owned.has(itemId));
     previewNote.textContent=allOwned?"Сохранённый образ готов. Нажми «Подтвердить образ», чтобы надеть его.":"В коллекции не хватает некоторых предметов. Этот образ нельзя применить.";
     confirm.disabled=!allOwned;paintMascot();status.textContent="Временная примерка сохранённого образа. Можно отменить или подтвердить.";
    }));
    looksList.querySelectorAll("[data-wardrobe-rename]").forEach(button=>button.addEventListener("click",async()=>{
     const id=button.dataset.wardrobeRename,input=looksList.querySelector('[data-wardrobe-look-name="'+id+'"]'),name=String(input?.value||"").trim();
     if(!name||name.length>32){status.textContent="Название образа должно содержать от 1 до 32 символов.";return}
     button.disabled=true;button.textContent="Сохраняем…";
     try{const {error}=await supabase.rpc("rename_companion_look",{p_look_id:id,p_name:name});if(error)throw error;if(ticket!==generation||!root.isConnected)return;status.textContent="Название образа обновлено.";await refresh()}
     catch(error){if(ticket!==generation||!root.isConnected)return;status.textContent=error?.message||"Не удалось переименовать образ.";button.disabled=false;button.textContent="Переименовать"}
    }));
    looksList.querySelectorAll("[data-wardrobe-delete]").forEach(button=>button.addEventListener("click",async()=>{
     const id=button.dataset.wardrobeDelete,look=(looks.data||[]).find(x=>x.id===id);if(!look)return;
     if(!window.confirm("Удалить сохранённый образ «"+String(look.name||"")+"»?"))return;
     button.disabled=true;button.textContent="Удаляем…";
     try{const {error}=await supabase.rpc("delete_companion_look",{p_look_id:id});if(error)throw error;if(ticket!==generation||!root.isConnected)return;if(live.previewLookId===id){live.preview=null;live.previewLookId="";live.previewBundleId="";actions.hidden=true;paintMascot()}status.textContent="Сохранённый образ удалён.";await refresh()}
     catch(error){if(ticket!==generation||!root.isConnected)return;status.textContent=error?.message||"Не удалось удалить образ.";button.disabled=false;button.textContent="Удалить"}
    }));
   }catch(error){
    if(ticket!==generation||!root.isConnected)return;
    status.textContent=/relation|schema cache|does not exist|could not find/i.test(String(error?.message||""))?"Каталог появится после применения миграции гардероба на сервере.":"Не удалось загрузить гардероб. Проверь подключение и повтори позже.";
    looksList.textContent="Сохранённые образы появятся после обновления сервера.";
   }
  };
  confirm.onclick=async()=>{
   const ids=live.preview;if(!Array.isArray(ids)||!ids.length){previewNote.textContent="Добавь хотя бы одну деталь.";return;}
   if(!ids.every(id=>live.owned.has(id))){previewNote.textContent="Для этого образа нужно собрать весь комплект.";return}
   confirm.disabled=true;confirm.textContent="Сохраняем…";
   try{
    const {data,error}=live.previewLookId
      ?await supabase.rpc("activate_companion_look",{p_look_id:live.previewLookId})
      :await supabase.rpc("equip_companion_items",{p_item_ids:ids});
    if(error)throw error;
    if(ticket!==generation||!root.isConnected)return;
    live.equipped=Array.isArray(data)?data:ids;live.preview=null;live.previewBundleId="";live.previewLookId="";actions.hidden=true;paintMascot();status.textContent="Образ сохранён и надет.";await refresh();
   }catch(error){if(ticket!==generation||!root.isConnected)return;status.textContent=error?.message||"Не удалось сохранить образ.";confirm.disabled=false}
   finally{if(ticket===generation&&root.isConnected)confirm.textContent="Подтвердить образ"}
  };
  if(saveForm)saveForm.onsubmit=async event=>{
   event.preventDefault();const name=String(saveInput?.value||"").trim();
   if(!name){status.textContent="Укажи название образа.";return}
   if(!live.equipped.length){status.textContent="Сначала подтверди и надень хотя бы один предмет.";return}
   const button=saveForm.querySelector("button");button.disabled=true;button.textContent="Сохраняем…";
   try{const {error}=await supabase.rpc("save_companion_look",{p_name:name,p_item_ids:live.equipped});if(error)throw error;if(ticket!==generation||!root.isConnected)return;saveInput.value="";status.textContent="Образ сохранён.";await refresh()}
   catch(error){if(ticket!==generation||!root.isConnected)return;status.textContent=error?.message||"Не удалось сохранить образ."}
   finally{if(ticket===generation&&root.isConnected){button.disabled=false;button.textContent="Сохранить текущий образ"}}
  };
  refresh();
 }
 window.QQCompanionWardrobe={markup,bind};
})();