/* QQCross companion wardrobe UI. All ownership and coin changes remain server-authoritative. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const symbols={"deputat":"🎩","prisoner":"🧢","thief":"🕶️","samurai":"🪖","claw-hero":"🦸","cat":"🐱","old-man":"🧔","chicken":"🐔","traffic-controller":"🚦","mummy":"🧻"};
 let generation=0;
 function markup(){return '<section class="qq-wardrobe card" aria-label="Гардероб Облачка"><div class="qq-wardrobe-head"><div><span class="qq-companion-eyebrow">КОЛЛЕКЦИЯ</span><h2>Гардероб</h2><p class="muted">Собирай образы и открывай новые детали для своего Облачка.</p></div><span class="qq-wardrobe-mark" aria-hidden="true">✦</span></div><div class="qq-wardrobe-status" id="qqWardrobeStatus" role="status" aria-live="polite">Загружаем коллекцию…</div><div class="qq-wardrobe-grid" id="qqWardrobeGrid"></div></section>'}
 function bind(context={}){
  const root=$(".qq-wardrobe");if(!root)return;
  const supabase=context.supabase||null,userId=String(context.userId||""),isCloud=!!supabase&&!!userId&&!userId.startsWith("local-");
  const status=$("#qqWardrobeStatus"),grid=$("#qqWardrobeGrid"),ticket=++generation;
  if(!isCloud){status.textContent="Гардероб и покупки будут доступны после входа в аккаунт.";return}
  const refresh=async()=>{
   status.textContent="Загружаем наборы…";grid.replaceChildren();
   try{
    const [bundles,catalog,inventory]=await Promise.all([
     supabase.from("companion_bundles").select("id,title,price_coins,sort_order").eq("is_active",true).order("sort_order"),
     supabase.from("companion_catalog_items").select("id,bundle_id,title,category,layer_order").order("layer_order"),
     supabase.from("companion_inventory").select("item_id").eq("user_id",userId)
    ]);
    if(ticket!==generation||!root.isConnected)return;
    const failure=[bundles,catalog,inventory].find(x=>x.error);
    if(failure)throw failure.error;
    const owned=new Set((inventory.data||[]).map(x=>x.item_id));
    const itemsByBundle=new Map();
    (catalog.data||[]).forEach(item=>{if(!itemsByBundle.has(item.bundle_id))itemsByBundle.set(item.bundle_id,[]);itemsByBundle.get(item.bundle_id).push(item)});
    const rows=bundles.data||[];
    if(!rows.length){status.textContent="Каталог пока пуст.";return}
    status.textContent="10 тематических образов · 1000 монет за набор";
    grid.innerHTML=rows.map(bundle=>{
     const items=itemsByBundle.get(bundle.id)||[],has=items.length>0&&items.every(item=>owned.has(item.id));
     return '<article class="qq-wardrobe-item"><div class="qq-wardrobe-item__art"><span>'+esc(symbols[bundle.id]||"☁")+'</span><small>'+items.length+' детали</small></div><div class="qq-wardrobe-item__copy"><h3>'+esc(bundle.title)+'</h3><ul>'+items.map(item=>'<li>'+esc(item.title)+'</li>').join("")+'</ul><div class="qq-wardrobe-item__foot"><b>🪙 '+Number(bundle.price_coins||1000)+'</b><button class="btn '+(has?"":"primary")+'" type="button" data-wardrobe-buy="'+esc(bundle.id)+'" '+(has?"disabled":"")+'>'+(has?"В коллекции":"Купить")+'</button></div></div></article>';
    }).join("");
    grid.querySelectorAll("[data-wardrobe-buy]").forEach(button=>button.addEventListener("click",async()=>{
     const id=button.dataset.wardrobeBuy;button.disabled=true;button.textContent="Покупаем…";
     try{
      const {data,error}=await supabase.rpc("purchase_companion_bundle",{p_bundle_id:id});
      if(error)throw error;
      if(data?.balance!==undefined&&typeof context.onBalance==="function")context.onBalance(data.balance);
      status.textContent=data?.already_owned?"Этот набор уже есть в коллекции.":"Набор добавлен в коллекцию.";
      await refresh();
     }catch(error){
      status.textContent=/function|schema cache|does not exist|could not find/i.test(String(error?.message||""))
       ?"Магазин подготовлен, но серверная миграция ещё не применена."
       :String(error?.message||"Не удалось купить набор.");
      button.disabled=false;button.textContent="Повторить";
     }
    }));
   }catch(error){
    if(ticket!==generation||!root.isConnected)return;
    status.textContent=/relation|schema cache|does not exist|could not find/i.test(String(error?.message||""))
     ?"Каталог появится после применения миграции гардероба на сервере."
     :"Не удалось загрузить гардероб. Проверь подключение и повтори позже.";
   }
  };
  refresh();
 }
 window.QQCompanionWardrobe={markup,bind};
})();