/* QQCross companion wardrobe UI. All ownership and coin changes remain server-authoritative. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const symbols={"deputat":"🎩","prisoner":"🧢","thief":"🕶️","samurai":"🪖","claw-hero":"🦸","cat":"🐱","old-man":"🧔","chicken":"🐔","traffic-controller":"🚦","mummy":"🧻"};
 let generation=0;
 function markup(){return '<section class="qq-wardrobe card" aria-label="Гардероб Облачка"><div class="qq-wardrobe-head"><div><span class="qq-companion-eyebrow">КОЛЛЕКЦИЯ</span><h2>Гардероб</h2><p class="muted">Собирай образы и открывай новые детали для своего Облачка.</p></div><span class="qq-wardrobe-mark" aria-hidden="true">✦</span></div><div class="qq-wardrobe-status" id="qqWardrobeStatus" role="status" aria-live="polite">Загружаем коллекцию…</div><div class="qq-wardrobe-grid" id="qqWardrobeGrid"></div><div class="qq-wardrobe-looks"><h3>Сохранённые образы</h3><form id="qqWardrobeSaveForm"><input class="input" id="qqWardrobeLookName" maxlength="32" placeholder="Название образа" aria-label="Название образа"><button class="btn" type="submit">Сохранить текущий образ</button></form><div id="qqWardrobeLooksList" class="qq-wardrobe-looks-list"><span class="muted small">Загрузка…</span></div></div></section>'}
 function bind(context={}){
  const root=$(".qq-wardrobe");if(!root)return;
  const supabase=context.supabase||null,userId=String(context.userId||""),isCloud=!!supabase&&!!userId&&!userId.startsWith("local-");
  const status=$("#qqWardrobeStatus"),grid=$("#qqWardrobeGrid"),looksList=$("#qqWardrobeLooksList"),saveForm=$("#qqWardrobeSaveForm"),saveInput=$("#qqWardrobeLookName");
  const ticket=++generation;
  if(!isCloud){status.textContent="Гардероб, сохранение образов и покупки будут доступны после входа в аккаунт.";looksList.textContent="Войди в аккаунт, чтобы сохранять образы.";return}
  let equipped=[];
  const refresh=async()=>{
   status.textContent="Загружаем наборы…";grid.replaceChildren();
   try{
    const [bundles,catalog,inventory,profile,looks]=await Promise.all([
     supabase.from("companion_bundles").select("id,title,price_coins,sort_order").eq("is_active",true).order("sort_order"),
     supabase.from("companion_catalog_items").select("id,bundle_id,title,category,layer_order").order("layer_order"),
     supabase.from("companion_inventory").select("item_id").eq("user_id",userId),
     supabase.from("companion_profiles").select("equipped_items").eq("user_id",userId).maybeSingle(),
     supabase.from("companion_looks").select("id,name,item_ids,created_at").eq("user_id",userId).order("created_at",{ascending:false})
    ]);
    if(ticket!==generation||!root.isConnected)return;
    const failure=[bundles,catalog,inventory,profile,looks].find(x=>x.error);
    if(failure)throw failure.error;
    const owned=new Set((inventory.data||[]).map(x=>x.item_id));
    equipped=Array.isArray(profile.data?.equipped_items)?profile.data.equipped_items:[];
    const itemsByBundle=new Map();
    (catalog.data||[]).forEach(item=>{if(!itemsByBundle.has(item.bundle_id))itemsByBundle.set(item.bundle_id,[]);itemsByBundle.get(item.bundle_id).push(item)});
    const rows=bundles.data||[];
    if(!rows.length){status.textContent="Каталог пока пуст.";return}
    status.textContent="10 тематических образов · 1000 монет за набор · выбрано деталей: "+equipped.length;
    grid.innerHTML=rows.map(bundle=>{
     const items=itemsByBundle.get(bundle.id)||[],has=items.length>0&&items.every(item=>owned.has(item.id)),wearing=has&&items.every(item=>equipped.includes(item.id));
     return '<article class="qq-wardrobe-item"><div class="qq-wardrobe-item__art"><span>'+esc(symbols[bundle.id]||"☁")+'</span><small>'+items.length+' детали</small></div><div class="qq-wardrobe-item__copy"><h3>'+esc(bundle.title)+'</h3><ul>'+items.map(item=>'<li>'+esc(item.title)+'</li>').join("")+'</ul><div class="qq-wardrobe-item__foot"><b>🪙 '+Number(bundle.price_coins||1000)+'</b><button class="btn '+(has?"":"primary")+'" type="button" data-wardrobe-buy="'+esc(bundle.id)+'" '+(has?"disabled":"")+'>'+(has?"В коллекции":"Купить")+'</button></div>'+(has?'<button class="btn qq-wardrobe-equip" type="button" data-wardrobe-equip="'+esc(bundle.id)+'" '+(wearing?"disabled":"")+'>'+(wearing?"Надето":"Надеть образ")+'</button>':"")+'</div></article>';
    }).join("");
    const saved=looks.data||[];
    looksList.innerHTML=saved.length?saved.map(look=>'<div class="qq-wardrobe-look"><span><b>'+esc(look.name)+'</b><small>'+look.item_ids.length+' предметов</small></span><button class="btn" type="button" data-wardrobe-activate="'+esc(look.id)+'">Применить</button></div>').join(""):'<p class="muted small">Пока нет сохранённых образов.</p>';
    grid.querySelectorAll("[data-wardrobe-buy]").forEach(button=>button.addEventListener("click",async()=>{
     const id=button.dataset.wardrobeBuy;button.disabled=true;button.textContent="Покупаем…";
     try{
      const {data,error}=await supabase.rpc("purchase_companion_bundle",{p_bundle_id:id});
      if(error)throw error;
      if(data?.balance!==undefined&&typeof context.onBalance==="function")context.onBalance(data.balance);
      status.textContent=data?.already_owned?"Этот набор уже есть в коллекции.":"Набор добавлен в коллекцию.";
      await refresh();
     }catch(error){status.textContent=/function|schema cache|does not exist|could not find/i.test(String(error?.message||""))?"Магазин подготовлен, но серверная миграция ещё не применена.":String(error?.message||"Не удалось купить набор.");button.disabled=false;button.textContent="Повторить"}
    }));
    grid.querySelectorAll("[data-wardrobe-equip]").forEach(button=>button.addEventListener("click",async()=>{
     const bundleId=button.dataset.wardrobeEquip,ids=(itemsByBundle.get(bundleId)||[]).map(x=>x.id);
     button.disabled=true;button.textContent="Надеваем…";
     try{const {error}=await supabase.rpc("equip_companion_items",{p_item_ids:ids});if(error)throw error;status.textContent="Образ применён к Облачку.";await refresh()}
     catch(error){status.textContent=error?.message||"Не удалось надеть образ.";button.disabled=false;button.textContent="Повторить"}
    }));
    looksList.querySelectorAll("[data-wardrobe-activate]").forEach(button=>button.addEventListener("click",async()=>{
     button.disabled=true;button.textContent="Применяем…";
     try{const {error}=await supabase.rpc("activate_companion_look",{p_look_id:button.dataset.wardrobeActivate});if(error)throw error;status.textContent="Сохранённый образ применён.";await refresh()}
     catch(error){status.textContent=error?.message||"Не удалось применить образ.";button.disabled=false;button.textContent="Повторить"}
    }));
   }catch(error){
    if(ticket!==generation||!root.isConnected)return;
    status.textContent=/relation|schema cache|does not exist|could not find/i.test(String(error?.message||""))?"Каталог появится после применения миграции гардероба на сервере.":"Не удалось загрузить гардероб. Проверь подключение и повтори позже.";
    looksList.textContent="Сохранённые образы появятся после обновления сервера.";
   }
  };
  if(saveForm)saveForm.onsubmit=async event=>{
   event.preventDefault();const name=String(saveInput?.value||"").trim();
   if(!name){status.textContent="Укажи название образа.";return}
   if(!equipped.length){status.textContent="Сначала надень хотя бы один предмет.";return}
   const button=saveForm.querySelector("button");button.disabled=true;button.textContent="Сохраняем…";
   try{const {error}=await supabase.rpc("save_companion_look",{p_name:name,p_item_ids:equipped});if(error)throw error;saveInput.value="";status.textContent="Образ сохранён.";await refresh()}
   catch(error){status.textContent=error?.message||"Не удалось сохранить образ."}
   finally{button.disabled=false;button.textContent="Сохранить текущий образ"}
  };
  refresh();
 }
 window.QQCompanionWardrobe={markup,bind};
})();