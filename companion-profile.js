/* QQCross — per-account companion identity. Keeps the shared mascot unnamed globally. */
(()=>{
 "use strict";
 const KEY="qqcross.companion.name.v1.";
 let bindGeneration=0;
 const $=s=>document.querySelector(s);
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const userKey=id=>KEY+(id||"guest");
 const readLocal=id=>{try{return localStorage.getItem(userKey(id))||""}catch{return""}};
 const writeLocal=(id,name)=>{try{localStorage.setItem(userKey(id),name)}catch{}};
 function markup(){
  return '<section class="qq-companion-identity card" aria-label="Имя персонального компаньона">'+
   '<div class="qq-companion-identity__visual" aria-hidden="true"><span>☁</span><i></i><i></i><i></i></div>'+
   '<div class="qq-companion-identity__body"><span class="qq-companion-eyebrow">ТВОЙ ПЕРСОНАЛЬНЫЙ КОМПАНЬОН</span>'+
   '<h2 id="qqCompanionGreeting">Твоё Облачко</h2>'+
   '<p class="muted" id="qqCompanionNameNote">У каждого игрока своё имя для Облачка. Его видишь только ты.</p>'+
   '<form id="qqCompanionNameForm" class="qq-companion-name-form">'+
   '<label for="qqCompanionName">Имя компаньона</label>'+
   '<div class="qq-companion-name-row"><input class="input" id="qqCompanionName" name="name" maxlength="24" minlength="1" autocomplete="off" placeholder="Например, Пуфи" required>'+
   '<button class="btn primary" id="qqCompanionNameSave" type="submit">Сохранить</button></div>'+
   '<p class="qq-companion-name-status" id="qqCompanionNameStatus" role="status" aria-live="polite"></p>'+
   '</form></div></section>';
 }
 function bind(context={}){
  const userId=String(context.userId||"");
  window.QQCloudCompanion?.setName?.(readLocal(userId));
  const root=$(".qq-companion-identity");
  if(!root){window.QQCloudCompanion?.setName?.(readLocal(userId));return;}
  const supabase=context.supabase||null;
  const isCloud=!!supabase&&!!userId&&!userId.startsWith("local-");
  const input=$("#qqCompanionName"),form=$("#qqCompanionNameForm"),save=$("#qqCompanionNameSave");
  const heading=$("#qqCompanionGreeting"),note=$("#qqCompanionNameNote"),status=$("#qqCompanionNameStatus");
  if(!input||!form)return;
  save.disabled=false;save.textContent="Сохранить";
  let current=readLocal(userId);
  const paint=(name,source)=>{
   const value=String(name||"").trim();
   window.QQCloudCompanion?.setName?.(value);
   if(value){input.value=value;heading.textContent=value;note.textContent="Облачко будет откликаться на это имя в твоём аккаунте."}
   else{input.value="";heading.textContent="Твоё Облачко";note.textContent="У каждого игрока своё имя для Облачка. Его видишь только ты."}
   if(source==="local")status.textContent="Имя сохранено на этом устройстве.";
   else if(source==="cloud")status.textContent="Имя синхронизировано с аккаунтом.";
  };
  paint(current);
  const ticket=++bindGeneration;
  if(isCloud){
   supabase.from("companion_profiles").select("companion_name").eq("user_id",userId).maybeSingle().then(({data,error})=>{
    if(ticket!==bindGeneration||!root.isConnected)return;
    if(error){status.textContent="Облачная настройка имени станет доступна после обновления сервера.";return}
    const cloudName=String(data?.companion_name||"").trim();
    if(cloudName){current=cloudName;writeLocal(userId,cloudName);paint(cloudName,"cloud")}
    else if(current)paint(current,"local");
   }).catch(()=>{if(ticket!==bindGeneration||!root.isConnected)return;status.textContent="Не удалось загрузить имя из аккаунта. Можно сохранить его локально."});
  }else if(!isCloud&&current){paint(current,"local")}
  form.onsubmit=async event=>{
   event.preventDefault();
   const name=String(input.value||"").trim();
   if(!name||name.length>24){status.textContent="Имя должно содержать от 1 до 24 символов.";return}
   save.disabled=true;save.textContent="Сохраняем…";status.textContent="";
   if(isCloud){
    try{
     const {data,error}=await supabase.rpc("set_companion_name",{p_name:name});
     if(error)throw error;
     if(ticket!==bindGeneration||!root.isConnected)return;
     current=String(data||name);writeLocal(userId,current);paint(current,"cloud");
    }catch(error){
     if(ticket!==bindGeneration||!root.isConnected)return;
     current=name;writeLocal(userId,name);paint(name,"local");
     status.textContent=/function|schema cache|does not exist|could not find/i.test(String(error?.message||""))
      ?"Имя сохранено на устройстве. Для облачной синхронизации ещё нужно применить миграцию."
      :"Не удалось синхронизировать имя. Оно сохранено на устройстве.";
    }
   }else{
    current=name;writeLocal(userId,name);paint(name,"local");
    status.textContent="Имя сохранено на этом устройстве. Войди в аккаунт для облачной синхронизации.";
   }
   save.disabled=false;save.textContent="Сохранить";
  };
 }
 window.QQCompanionProfile={markup,bind};
})();