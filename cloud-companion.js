/* QQ Cloud Companion — lightweight client-side shell.
   Server-backed hints/search are intentionally delegated to their existing APIs in later modules. */
(function(){
  "use strict";
  if(window.QQCloud && window.QQCloud.version) return;

  const VERSION="0.1.0";
  const KEY="qqcross_cloud_companion_v1";
  const SESSION_KEY="qqcross_cloud_greeted_session_v1";
  const greetings=["С возвращением!","Рад снова тебя видеть!","Готов к новой игре?","Привет! Чем займёмся сегодня?"];
  const tabs=[
    {name:"Главная",selector:'[data-tab="Главная"]',text:"Здесь собраны основные игровые режимы и ежедневные испытания."},
    {name:"ИИ",selector:'[data-tab="ИИ"]',text:"Здесь находится отдельный ИИ-помощник QQCross."},
    {name:"История",selector:'[data-tab="История"]',text:"Здесь можно продолжить незавершённые партии и посмотреть историю."},
    {name:"Друзья",selector:'[data-tab="Друзья"]',text:"Ищи игроков, отправляй заявки и смотри список друзей."},
    {name:"Магазин",selector:'[data-tab="Магазин"]',text:"Здесь доступны игровые предметы и оформление."},
    {name:"Профиль",selector:'[data-tab="Профиль"]',text:"Здесь находятся профиль, статистика, титулы и достижения."},
    {name:"Настройки",selector:"#qqSettingsGear",text:"Здесь можно настроить звук, оформление, фон и удобство интерфейса."}
  ];
  const reduced=()=>document.documentElement.dataset.qqReduceMotion==="true"||!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const readProfile=()=>{try{return window.QQCrossPlayerProfile||JSON.parse(localStorage.getItem("qqcross_profile_v2")||"null")}catch{return null}};
  const identity=()=>{const p=readProfile();return p&&p.id&&!String(p.id).startsWith("local-")?"user:"+p.id:"guest"};
  const defaults=()=>({visible:true,animations:true,autoGreeting:true,contextTips:true,position:null,tutorialIndex:-1,tutorialDone:false,lastGreeting:0,greetingCount:0,seenTips:{}});
  let settings=defaults(), root=null, bubble=null, panel=null, greetingTimer=0, drag=null, tutorialIndex=-1, draggedRecently=false, activeIdentity="", tutorialWaiting=false;
  const storageKey=()=>KEY+":"+identity();
  function load(){try{settings={...defaults(),...JSON.parse(localStorage.getItem(storageKey())||"{}")}}catch{settings=defaults()}}
  function save(){try{localStorage.setItem(storageKey(),JSON.stringify(settings))}catch{}}
  function emotion(name){if(!bubble)return;bubble.dataset.emotion=name||"idle";bubble.classList.toggle("is-animated",settings.animations&&!reduced()&&settings.visible)}
  function showMessage(message,kind="idle",duration=0){
    if(!panel)return;
    panel.hidden=false;panel.innerHTML='<div class="qq-cloud-message"><span class="qq-cloud-message__text"></span><button type="button" class="qq-cloud-close" aria-label="Закрыть сообщение">×</button></div>';
    panel.querySelector(".qq-cloud-message__text").textContent=message;
    panel.querySelector(".qq-cloud-close").addEventListener("click",()=>{panel.hidden=true;emotion("idle")});
    placePanel();
    emotion(kind);
    if(duration){clearTimeout(greetingTimer);greetingTimer=setTimeout(()=>{if(panel&&!panel.hidden){panel.hidden=true;emotion("idle")}},duration)}
  }
  function position(){
    if(!bubble)return;
    const rect=bubble.getBoundingClientRect(),pad=8;
    const x=Math.max(pad,Math.min(innerWidth-rect.width-pad,settings.position?.x??(innerWidth-rect.width-14)));
    const y=Math.max(pad,Math.min(innerHeight-rect.height-pad,settings.position?.y??(innerHeight-rect.height-112)));
    bubble.style.left=x+"px";bubble.style.top=y+"px";bubble.style.right="auto";bubble.style.bottom="auto";
    settings.position={x,y};save();
  }
  function makePanel(){
    panel=document.createElement("div");panel.className="qq-cloud-panel";panel.hidden=true;
    bubble.appendChild(panel);
  }
  function placePanel(){
    if(!panel||panel.hidden||!bubble)return;
    const bubbleRect=bubble.getBoundingClientRect(),panelRect=panel.getBoundingClientRect(),pad=8,gap=9;
    const left=Math.max(pad,Math.min(innerWidth-panelRect.width-pad,bubbleRect.left+bubbleRect.width-panelRect.width));
    let top=bubbleRect.top-panelRect.height-gap;
    if(top<pad)top=bubbleRect.bottom+gap;
    top=Math.max(pad,Math.min(innerHeight-panelRect.height-pad,top));
    panel.style.left=(left-bubbleRect.left)+"px";
    panel.style.right="auto";
    panel.style.top=(top-bubbleRect.top)+"px";
    panel.style.bottom="auto";
  }
  function menu(){
    if(!panel)return;
    panel.hidden=false;panel.innerHTML="";
    const wrap=document.createElement("div");wrap.className="qq-cloud-menu";
    const title=document.createElement("div");title.className="qq-cloud-menu__title";title.textContent="Помощник QQCross";wrap.appendChild(title);
    const actions=[
      [settings.tutorialIndex>=0?"Продолжить обучение":(settings.tutorialDone?"Повторить обучение":"Обучение по вкладкам"),()=>{if(settings.tutorialIndex>=0){tutorialIndex=settings.tutorialIndex;showTutorialStep()}else startTutorial()}],
      ["Настройки облачка",()=>showSettings()],
      ["Спрятать облачко",()=>{settings.visible=false;save();bubble.hidden=true;panel.hidden=true;ensureRestoreButton()}]
    ];
    if(document.querySelector(".game-screen")&&document.querySelector("#bulb"))actions.splice(1,0,["Подсказать одну букву · из инвентаря",()=>{const control=document.querySelector(".game-screen #bulb");if(control){panel.hidden=true;control.click();emotion("helping")}}]);
    actions.forEach(([label,fn])=>{const b=document.createElement("button");b.type="button";b.className="qq-cloud-menu__action";b.textContent=label;b.addEventListener("click",fn);wrap.appendChild(b)});
    const close=document.createElement("button");close.type="button";close.className="qq-cloud-menu__close";close.textContent="Закрыть";close.onclick=()=>panel.hidden=true;wrap.appendChild(close);
    panel.appendChild(wrap);placePanel();emotion("curious");
  }
  function showSettings(){
    panel.hidden=false;panel.innerHTML="";
    const wrap=document.createElement("div");wrap.className="qq-cloud-menu";
    const title=document.createElement("div");title.className="qq-cloud-menu__title";title.textContent="Настройки облачка";wrap.appendChild(title);
    const fields=[
      ["Показывать облачко","visible"],
      ["Анимации","animations"],
      ["Автоматические приветствия","autoGreeting"],
      ["Контекстные подсказки","contextTips"]
    ];
    fields.forEach(([label,key])=>{
      const row=document.createElement("label");row.className="qq-cloud-setting";
      const text=document.createElement("span");text.textContent=label;
      const input=document.createElement("input");input.type="checkbox";input.checked=!!settings[key];
      input.addEventListener("change",()=>{settings[key]=input.checked;save();if(key==="visible"){bubble.hidden=!input.checked;ensureRestoreButton()}if(key==="animations")emotion("idle")});
      row.append(text,input);wrap.appendChild(row);
    });
    const reset=document.createElement("button");reset.type="button";reset.className="qq-cloud-menu__action";reset.textContent="Вернуть стандартное положение";reset.onclick=()=>{settings.position=null;save();position()};wrap.appendChild(reset);
    const close=document.createElement("button");close.type="button";close.className="qq-cloud-menu__close";close.textContent="Готово";close.onclick=()=>panel.hidden=true;wrap.appendChild(close);
    panel.appendChild(wrap);placePanel();emotion("thinking");
  }
  function ensureRestoreButton(){
    let btn=document.querySelector(".qq-cloud-restore");
    if(settings.visible){btn?.remove();return}
    if(!btn){btn=document.createElement("button");btn.type="button";btn.className="qq-cloud-restore";btn.textContent="☁";btn.setAttribute("aria-label","Показать облачко");btn.addEventListener("click",()=>{settings.visible=true;save();bubble.hidden=false;btn.remove();position();showMessage("Я снова здесь. Нажми на меня, если понадобится помощь.","happy",3500)});document.body.appendChild(btn)}
  }
  function startTutorial(){
    tutorialIndex=0;settings.tutorialIndex=0;save();showTutorialStep();
  }
  function showTutorialStep(){
    const available=tabs.filter(t=>document.querySelector(t.selector));
    if(!available.length){tutorialWaiting=true;showMessage("Обучение начнётся, когда откроется игровое меню.","thinking");return}
    tutorialWaiting=false;
    if(tutorialIndex>=available.length){
      document.querySelectorAll(".qq-cloud-highlight").forEach(el=>el.classList.remove("qq-cloud-highlight"));
      settings.tutorialDone=true;settings.tutorialIndex=-1;save();
      showMessage("Экскурсия завершена! Если понадобится, её можно повторить через меня.","celebrating",6500);return;
    }
    const item=available[tutorialIndex];
    document.querySelectorAll(".qq-cloud-highlight").forEach(el=>el.classList.remove("qq-cloud-highlight"));
    let targetSelector=item.selector;
    let target=document.querySelector(targetSelector);
    if(target && item.name!=="Настройки" && target.matches("[data-tab]") && !target.classList.contains("active")){target.click();target=null}
    if(item.name==="Настройки" && target && !document.querySelector("#qqAppearanceMode")){target.click();target=null;targetSelector="#qqAppearanceMode"}
    else if(item.name==="Настройки" && document.querySelector("#qqAppearanceMode"))targetSelector="#qqAppearanceMode";
    const highlight=()=>{target=document.querySelector(targetSelector);if(item.name==="Настройки"){const comfortToggle=document.querySelector("[data-settings-toggle=comfort]");if(comfortToggle&&comfortToggle.getAttribute("aria-expanded")==="false")comfortToggle.click()}if(target){target.classList.add("qq-cloud-highlight");target.scrollIntoView?.({behavior:reduced()?"auto":"smooth",block:"nearest",inline:"nearest"})}};
    if(target)highlight();else setTimeout(highlight,80);
    panel.hidden=false;panel.innerHTML="";
    const card=document.createElement("div");card.className="qq-cloud-menu";
    const head=document.createElement("div");head.className="qq-cloud-menu__title";head.textContent=item.name+" · "+(tutorialIndex+1)+"/"+available.length;card.appendChild(head);
    const copy=document.createElement("p");copy.className="qq-cloud-tutorial-copy";copy.textContent=item.text;card.appendChild(copy);
    const controls=document.createElement("div");controls.className="qq-cloud-tutorial-controls";
    const back=document.createElement("button");back.type="button";back.textContent="Назад";back.disabled=tutorialIndex===0;back.onclick=()=>{tutorialIndex=Math.max(0,tutorialIndex-1);settings.tutorialIndex=tutorialIndex;save();showTutorialStep()};
    const next=document.createElement("button");next.type="button";next.className="is-primary";next.textContent=tutorialIndex===available.length-1?"Завершить":"Далее";next.onclick=()=>{tutorialIndex++;settings.tutorialIndex=tutorialIndex;save();showTutorialStep()};
    const exit=document.createElement("button");exit.type="button";exit.textContent="Закрыть";exit.onclick=()=>{document.querySelectorAll(".qq-cloud-highlight").forEach(el=>el.classList.remove("qq-cloud-highlight"));panel.hidden=true;settings.tutorialIndex=tutorialIndex;save()};
    controls.append(back,next,exit);card.appendChild(controls);panel.appendChild(card);placePanel();emotion("teaching");
  }
  let contextTipTimer=0, lastContextTab="";
  const contextTips={
    "Главная":"Выбирай режим игры и начинай новый сканворд. Здесь же находятся основные игровые активности.",
    "ИИ":"Здесь открыт отдельный ИИ-раздел QQCross. Облачко остаётся рядом, если понадобится короткая подсказка.",
    "История":"В этом разделе можно вернуться к сохранённым партиям и посмотреть предыдущие результаты.",
    "Друзья":"Здесь находятся социальные функции: поиск игроков, заявки и список друзей.",
    "Магазин":"В магазине можно посмотреть игровые предметы и оформление профиля.",
    "Профиль":"Здесь собраны твоя статистика, достижения, титулы и настройки профиля."
  };
  function checkContextTip(){
    if(!settings.contextTips||!bubble||bubble.hidden||!document.querySelector(".nav"))return;
    if(panel&&!panel.hidden)return;
    if(document.querySelector(".game-screen,.qq-party-game-screen,.lobby-screen,.daily-screen"))return;
    const active=document.querySelector('.nav [data-tab].active');
    const tab=active?.getAttribute("data-tab");
    if(!tab||!contextTips[tab]||lastContextTab===tab||settings.seenTips?.[tab])return;
    lastContextTab=tab;
    clearTimeout(contextTipTimer);
    contextTipTimer=setTimeout(()=>{
      if(!settings.contextTips||!bubble||bubble.hidden||!document.querySelector('.nav [data-tab].active')){lastContextTab="";return}
      if(panel&&!panel.hidden){lastContextTab="";return}
      if(document.querySelector(".game-screen,.qq-party-game-screen,.lobby-screen,.daily-screen")){lastContextTab="";return}
      if(document.querySelector('.nav [data-tab].active')?.getAttribute("data-tab")!==tab)return;
      settings.seenTips=settings.seenTips||{};
      settings.seenTips[tab]=true;save();
      showMessage(contextTips[tab],"helping",6500);
    },650);
  }
  function searchHistoryKey(){return KEY+":search:"+identity()}
  function readSearchHistory(){try{const data=JSON.parse(localStorage.getItem(searchHistoryKey())||"[]");return Array.isArray(data)?data.filter(x=>typeof x==="string").slice(0,6):[]}catch{return []}}
  function renderSearchHistory(host){
    const history=readSearchHistory();if(!history.length)return;
    const row=document.createElement("div");row.className="qq-cloud-search__history";
    const caption=document.createElement("span");caption.textContent="Недавние запросы";row.appendChild(caption);
    history.forEach(query=>{const b=document.createElement("button");b.type="button";b.textContent=query;b.addEventListener("click",()=>{const input=document.querySelector("#qqCloudSearchInput");if(input){input.value=query;runCloudSearch(query)}});row.appendChild(b)});
    host.appendChild(row);
  }
  let searchRequest=0;
  async function runCloudSearch(raw){
    const requestId=++searchRequest;
    const input=document.querySelector("#qqCloudSearchInput"),button=document.querySelector("#qqCloudSearchButton"),out=document.querySelector("#qqCloudSearchResults");
    if(!out)return;
    const query=String(raw??input?.value??"").trim().replace(/\s+/g," ").slice(0,100);
    out.replaceChildren();
    if(query.length<2){const p=document.createElement("p");p.className="small muted";p.textContent="Введи не менее двух символов.";out.appendChild(p);renderSearchHistory(out);return}
    const history=readSearchHistory().filter(x=>x.toLowerCase()!==query.toLowerCase());history.unshift(query);
    try{localStorage.setItem(searchHistoryKey(),JSON.stringify(history.slice(0,6)))}catch{}
    if(button){button.disabled=true;button.textContent="Ищем…"}
    const status=document.createElement("p");status.className="small muted";status.textContent="Ищем статьи в русской энциклопедии…";out.appendChild(status);
    try{
      const url="https://ru.wikipedia.org/w/api.php?"+new URLSearchParams({action:"query",list:"search",srsearch:query,format:"json",origin:"*",srlimit:"5",utf8:"1"});
      const response=await fetch(url,{headers:{Accept:"application/json"}});
      if(!response.ok)throw new Error("Сервис поиска ответил с ошибкой "+response.status);
      const data=await response.json();if(requestId!==searchRequest)return;if(data?.error)throw new Error(data.error.info||"Сервис поиска вернул ошибку.");const items=data?.query?.search||[];
      out.replaceChildren();
      if(!items.length){const p=document.createElement("p");p.className="small muted";p.textContent="По этому запросу ничего не найдено. Попробуй другие слова.";out.appendChild(p);renderSearchHistory(out);return}
      items.forEach(item=>{
        const card=document.createElement("article");card.className="qq-cloud-search__result";
        const title=document.createElement("a");title.textContent=String(item.title||"Статья");title.href="https://ru.wikipedia.org/?curid="+encodeURIComponent(String(Number(item.pageid)||0));title.target="_blank";title.rel="noopener noreferrer";
        const snippet=document.createElement("p");const decoder=document.createElement("textarea");decoder.innerHTML=String(item.snippet||"").replace(/<[^>]*>/g," ");snippet.textContent=decoder.value.replace(/\s+/g," ").trim()||"Открой статью, чтобы прочитать подробности.";
        card.append(title,snippet);out.appendChild(card);
      });
      const note=document.createElement("p");note.className="qq-cloud-search__source";note.textContent="Источник: русская Википедия. Это поиск по энциклопедии, а не по всему интернету.";out.appendChild(note);
      renderSearchHistory(out);
    }catch(error){if(requestId!==searchRequest)return;out.replaceChildren();const p=document.createElement("p");p.className="small muted";p.textContent=error?.message||"Не удалось выполнить поиск. Проверь подключение к интернету.";out.appendChild(p);renderSearchHistory(out)}
    finally{if(requestId===searchRequest&&button){button.disabled=false;button.textContent="Найти"}}
  }
  function bindSearch(){
    const input=document.querySelector("#qqCloudSearchInput"),button=document.querySelector("#qqCloudSearchButton"),out=document.querySelector("#qqCloudSearchResults");
    if(!input||!button||!out||button.dataset.qqBound==="1")return;
    button.dataset.qqBound="1";
    button.addEventListener("click",()=>runCloudSearch(input.value));
    input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();runCloudSearch(input.value)}});
    renderSearchHistory(out);
  }
  let lastGameSnapshot=null;
  function onGameRender(next){
    if(!next||typeof next!=="object")return;
    const prev=lastGameSnapshot;
    lastGameSnapshot=next;
    if(!prev||prev.matchId!==next.matchId){
      showMessage("Новая партия началась. Я рядом, если понадобится подсказка.","happy",3800);
      return;
    }
    if(next.totalWords>0&&next.completed>=next.totalWords&&prev.completed<next.totalWords){
      showMessage("Все слова собраны! Отличная работа.","celebrating",6500);
      return;
    }
    if(next.completed>prev.completed){
      showMessage("Слово найдено! Продолжай в том же духе.","excited",3200);
      return;
    }
    if(next.aiTurn!==prev.aiTurn&&next.aiTurn){
      showMessage("Теперь ход ИИ. Посмотрим, что он придумает.","thinking",3200);
      return;
    }
    if(next.turn!==prev.turn||next.round!==prev.round){
      showMessage("Твой ход. Проверь набор букв и выбери подходящее слово.","helping",3200);
      return;
    }
    if(next.filled-prev.filled>=4){
      showMessage("Поле постепенно заполняется. Хороший темп!","happy",2800);
    }
  }
  function welcome(){
    let greeted=false;try{greeted=sessionStorage.getItem(SESSION_KEY)==="1"}catch{}
    if(!settings.autoGreeting||greeted)return;
    const first=!settings.lastGreeting;
    const now=Date.now(),eligible=first||now-settings.lastGreeting>7*86400000;
    if(!eligible)return;
    try{sessionStorage.setItem(SESSION_KEY,"1")}catch{}settings.lastGreeting=now;settings.greetingCount++;save();
    const message=first?"Привет! Я твоё облачко QQCross. Буду помогать тебе разобраться в приложении и подсказывать во время игры. Рад знакомству!":greetings[(settings.greetingCount-1)%greetings.length];
    showMessage(message,"happy",first?8500:5000);
    if(first){
      const start=document.createElement("button");start.type="button";start.className="qq-cloud-welcome-tour";start.textContent="Показать приложение";
      start.addEventListener("click",startTutorial);panel.querySelector(".qq-cloud-message")?.appendChild(start);placePanel();
    }
  }
  function attachDrag(){
    bubble.addEventListener("pointerdown",e=>{
      if(e.target.closest("button,.qq-cloud-panel"))return;
      const r=bubble.getBoundingClientRect();drag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top,moved:false};
      bubble.setPointerCapture?.(e.pointerId);bubble.classList.add("is-dragging");e.preventDefault();
    });
    bubble.addEventListener("pointermove",e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const x=Math.max(6,Math.min(innerWidth-bubble.offsetWidth-6,e.clientX-drag.dx));
      const y=Math.max(6,Math.min(innerHeight-bubble.offsetHeight-6,e.clientY-drag.dy));
      bubble.style.left=x+"px";bubble.style.top=y+"px";drag.moved=true;placePanel();
    });
    const end=e=>{if(!drag||drag.id!==e.pointerId)return;draggedRecently=drag.moved;drag=null;bubble.classList.remove("is-dragging");const r=bubble.getBoundingClientRect();settings.position={x:r.left,y:r.top};save()};
    bubble.addEventListener("pointerup",end);bubble.addEventListener("pointercancel",end);
  }
  function mount(){
    if(document.querySelector(".qq-cloud-bubble"))return;
    const host=document.createElement("div");host.className="qq-cloud-host";
    bubble=document.createElement("div");bubble.className="qq-cloud-bubble";bubble.setAttribute("role","button");bubble.setAttribute("tabindex","0");bubble.setAttribute("aria-label","Открыть помощника QQCross");bubble.innerHTML='<svg viewBox="0 0 84 68" aria-hidden="true"><defs><linearGradient id="qqCloudFill" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".58" stop-color="#e9ddff"/><stop offset="1" stop-color="#bda6e8"/></linearGradient></defs><path class="qq-cloud-shape" d="M20 53C9 53 3 46 3 36c0-9 7-16 17-17C24 7 34 3 45 7c7 2 12 8 14 15 11-2 22 6 22 17 0 9-7 15-17 15H20Z"/><ellipse cx="32" cy="34" rx="2.7" ry="3.6" class="qq-cloud-eye"/><ellipse cx="54" cy="34" rx="2.7" ry="3.6" class="qq-cloud-eye"/><path d="M39 43q4 4 8 0" class="qq-cloud-mouth"/></svg><span class="qq-cloud-spark qq-cloud-spark-a">✦</span><span class="qq-cloud-spark qq-cloud-spark-b">·</span>';
    host.appendChild(bubble);document.body.appendChild(host);makePanel();activeIdentity=identity();
    bubble.addEventListener("click",e=>{if(e.target.closest(".qq-cloud-panel"))return;if(draggedRecently){draggedRecently=false;return}menu()});
    bubble.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&!e.target.closest(".qq-cloud-panel")){e.preventDefault();menu()}});
    attachDrag();load();bubble.hidden=!settings.visible;
    if(settings.position)position();else position();
    ensureRestoreButton();
    bindSearch();
    if(settings.animations&&!reduced())bubble.classList.add("is-animated");
    setTimeout(welcome,450);
  }
  function appReady(){
    return !!(document.querySelector(".nav")||document.querySelector(".game-screen")||document.querySelector("#guestPlay"));
  }
  function boot(){
    if(!appReady())return;
    mount();
  }
  const observer=new MutationObserver(()=>{if(!bubble&&appReady())boot();else if(bubble&&activeIdentity!==identity()){activeIdentity=identity();load();tutorialIndex=settings.tutorialIndex;tutorialWaiting=false;clearTimeout(contextTipTimer);lastContextTab="";document.querySelectorAll(".qq-cloud-highlight").forEach(el=>el.classList.remove("qq-cloud-highlight"));if(panel)panel.hidden=true;bubble.hidden=!settings.visible;position();ensureRestoreButton()}if(bubble&&tutorialWaiting&&document.querySelector(".nav")){tutorialWaiting=false;showTutorialStep()}if(bubble)checkContextTip()});
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"){clearTimeout(greetingTimer);if(panel)panel.hidden=true}});
  window.addEventListener("resize",()=>{if(bubble){position();placePanel()}});
  window.addEventListener("storage",e=>{if(e.key===storageKey()){load();tutorialIndex=settings.tutorialIndex;if(bubble){bubble.hidden=!settings.visible;position();ensureRestoreButton();if(panel)panel.hidden=true}}});
  window.QQCloud={
    version:VERSION,
    setEmotion:emotion,
    onGameRender,
    bindSearch,
    showMessage,
    moveTo(x,y){if(!bubble)return;const rect=bubble.getBoundingClientRect();settings.position={x:Math.max(6,Math.min(innerWidth-rect.width-6,x)),y:Math.max(6,Math.min(innerHeight-rect.height-6,y))};position()},
    startTutorial,
    resetTutorial(){tutorialIndex=0;settings.tutorialDone=false;settings.tutorialIndex=0;save();startTutorial()},
    greet(){welcome()},
    getSettings(){return {...settings}}
  };
  if(document.readyState!=="loading"&&appReady())boot();
})();