/* QQCross Cloud Companion — lightweight, self-contained mascot */
(()=>{
 "use strict";
 const boot=()=>{
  if(document.getElementById("qq-cloud-companion"))return;
  const el=document.createElement("button");
  el.id="qq-cloud-companion";el.type="button";el.className="qq-cloud-mascot is-awake";
  el.setAttribute("aria-label","Облачко — коснись, чтобы поиграть");
  el.innerHTML='<span class="qq-cloud-aura" aria-hidden="true"></span>'+
   '<svg class="qq-cloud-svg" viewBox="0 0 180 142" aria-hidden="true">'+
   '<defs><linearGradient id="qqCloudBody" x1="0" y1="0" x2=".82" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".48" stop-color="#f8f2ff"/><stop offset="1" stop-color="#d9c9ed"/></linearGradient><linearGradient id="qqCloudShade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#b99bd5" stop-opacity=".4"/></linearGradient><radialGradient id="qqCloudCheek"><stop stop-color="#ef9dbd" stop-opacity=".85"/><stop offset="1" stop-color="#ef9dbd" stop-opacity="0"/></radialGradient><filter id="qqCloudShadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="5"/></filter></defs>'+
   '<ellipse cx="91" cy="126" rx="54" ry="8" fill="#100817" opacity=".22" filter="url(#qqCloudShadow)"/>'+
   '<g class="qq-cloud-body"><path d="M37 105C20 101 13 88 17 73c3-12 13-20 27-21 1-19 17-33 37-31 13-18 40-18 53-1 18-1 32 13 31 30 14 5 21 17 18 31-3 15-15 24-31 24H43c-2 0-4 0-6 0Z" fill="url(#qqCloudBody)" stroke="#d8c6e8" stroke-width="2.4"/><path d="M25 79c2-10 10-17 22-18m38-37c10-7 24-7 34 1m40 29c7 4 11 11 10 19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/><path d="M32 95c13 14 33 17 58 16 26 0 47-5 60-18-8 19-28 27-58 27-28 0-49-7-60-25Z" fill="url(#qqCloudShade)" opacity=".55"/><ellipse cx="54" cy="87" rx="17" ry="10" fill="url(#qqCloudCheek)"/><ellipse cx="126" cy="87" rx="17" ry="10" fill="url(#qqCloudCheek)"/><g class="qq-cloud-face"><path class="qq-cloud-brows" d="M62 64q7-5 14 0m26 0q7-5 14 0" fill="none" stroke="#9c7aa9" stroke-width="2.2" stroke-linecap="round"/><g class="qq-cloud-eyes"><ellipse cx="69" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><ellipse cx="111" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><circle cx="71" cy="73" r="2" fill="#fff"/><circle cx="113" cy="73" r="2" fill="#fff"/></g><path class="qq-cloud-mouth" d="M83 88q7 8 14 0" fill="none" stroke="#9b607e" stroke-width="2.8" stroke-linecap="round"/><path class="qq-cloud-love-mark" d="M90 84c-2-2-10-7-10-12 0-7 9-9 10-2 2-7 10-5 10 2 0 5-8 10-10 12Z" fill="#df83ad" stroke="#fff0f8" stroke-width="1.2" stroke-linejoin="round"/></g><path d="M90 10c3-5 8-5 11-1" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>'+
   '<g class="qq-cloud-arms" fill="none" stroke="#d8c6e8" stroke-width="4" stroke-linecap="round"><path class="qq-cloud-arm-left" d="M35 91q-13 3-13 15q1 5 6 4"/><path class="qq-cloud-arm-right" d="M147 91q13 3 13 15q-1 5-6 4"/></g><g class="qq-cloud-feet"><path d="M62 112q-3 10 4 11 7 0 8-8M108 114q0 9 7 9 7-1 5-10" fill="#d9c6eb" stroke="#c6afd9" stroke-width="1.5"/></g>'+
   '<g class="qq-cloud-sparkles" fill="#f5d5a5"><path d="M20 34l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M155 17l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><circle cx="151" cy="104" r="2.5"/><path d="M132 37c-5-7-13-1 0 9 13-10 5-16 0-9Z" fill="#e9a9c8"/><path d="M44 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f3d9a8"/></g></svg>'+
   '<g class="qq-cloud-extra-details" pointer-events="none"><path d="M47 48c7-13 18-18 29-17" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".72"/><path d="M108 28c10-4 21 0 27 8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".55"/><circle cx="57" cy="90" r="1.7" fill="#d78eae" opacity=".8"/><circle cx="64" cy="94" r="1.2" fill="#d78eae" opacity=".7"/><circle cx="120" cy="94" r="1.7" fill="#d78eae" opacity=".8"/><circle cx="127" cy="90" r="1.2" fill="#d78eae" opacity=".7"/><path d="M88 18c-2-5 1-8 5-9" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/><circle class="qq-cloud-orbit-dot" cx="15" cy="64" r="3" fill="#e9c9f5"/><circle class="qq-cloud-orbit-dot qq-cloud-orbit-dot-two" cx="164" cy="62" r="2.3" fill="#f3d9a8"/></g></svg>'+
   '<svg class="qq-cloud-storm-svg" viewBox="0 0 180 142" aria-hidden="true"><defs><linearGradient id="qqStormBody" x1="0" y1="0" x2=".2" y2="1"><stop stop-color="#77778f"/><stop offset=".52" stop-color="#49445f"/><stop offset="1" stop-color="#29283d"/></linearGradient><linearGradient id="qqStormShade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#aaa8bd" stop-opacity=".55"/><stop offset="1" stop-color="#25243a" stop-opacity=".2"/></linearGradient><filter id="qqStormGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3"/></filter></defs><path class="qq-storm-shadow" d="M37 110c-17-2-26-14-23-29 2-12 12-20 27-21 1-19 17-32 37-30 13-17 39-17 52 0 18-1 32 12 31 30 14 4 21 17 18 31-3 13-15 21-31 21H43z" fill="#171526" opacity=".32" transform="translate(0 7)"/><path class="qq-storm-cloud-body" d="M37 105C20 101 13 88 17 73c3-12 13-20 27-21 1-19 17-33 37-31 13-18 40-18 53-1 18-1 32 13 31 30 14 5 21 17 18 31-3 15-15 24-31 24H43c-2 0-4 0-6 0Z" fill="url(#qqStormBody)" stroke="#aaa4c1" stroke-width="2.4"/><path d="M27 77c3-11 11-17 21-18m38-37c10-7 24-7 34 1m40 29c7 4 11 11 10 19" fill="none" stroke="#c6c3d5" stroke-width="5" stroke-linecap="round" opacity=".55"/><path d="M34 95c13 14 33 17 58 16 26 0 47-5 60-18-8 19-28 27-58 27-28 0-49-7-60-25Z" fill="url(#qqStormShade)"/><g class="qq-storm-face"><path d="M59 66q10 7 19 2m24-2q10 5 19-2" fill="none" stroke="#241e34" stroke-width="5" stroke-linecap="round"/><path d="M64 76q6-8 12 0m28 0q6-8 12 0" fill="none" stroke="#f7e9ff" stroke-width="3.5" stroke-linecap="round"/><path d="M81 93q9-9 18 0" fill="none" stroke="#241e34" stroke-width="3.5" stroke-linecap="round"/></g><path class="qq-storm-bolt qq-storm-bolt-left" d="M50 111l-8 17h10l-5 13 18-21H54l6-9z" fill="#ffe36b" stroke="#fff4b1" stroke-width="1.5" stroke-linejoin="round"/><path class="qq-storm-bolt qq-storm-bolt-right" d="M128 108l-7 16h10l-4 13 17-20h-11l6-9z" fill="#ffe36b" stroke="#fff4b1" stroke-width="1.5" stroke-linejoin="round"/></svg><span class="qq-cloud-hearts" aria-hidden="true">♥ ♥ ♥</span><span class="qq-cloud-caption" aria-hidden="true"></span>';
  document.body.appendChild(el);
  let context=window.__QQCloudContext||{supabase:null,userId:""};
  let affection=0;
  const affectionKey=()=> "qqcross.cloud.affection.v1."+(context.userId||"guest");
  const presenceKey=()=> "qqcross.cloud.presence.v1."+(context.userId||"guest");
  let awayGreeting="",moodState="awake",ambientMood="",activePose="",lastGameEvent="",gameEventCount=0,anger=0,stormCloudUntil=0,petCount=0,stormTimer=0,stormStrikeTimer=0,angerDecayTimer=0;
  const loadPresence=()=>{
   try{
    const key=presenceKey(),previous=Number(localStorage.getItem(key))||0,away=previous?Date.now()-previous:0;
    awayGreeting=away>=86400000?"Давно не виделись! Я скучал ☁":away>=18000000?"С возвращением! ☁":away>=300000?"Рад снова тебя видеть! ☁":"";
    localStorage.setItem(key,String(Date.now()));
   }catch{awayGreeting=""}
  };
  const savePresence=()=>{try{localStorage.setItem(presenceKey(),String(Date.now()))}catch{}};
  const syncBond=()=>{
   ["bond-new","bond-familiar","bond-close","bond-best"].forEach(name=>el.classList.remove(name));
   const level=affection>=80?"best":affection>=55?"close":affection>=25?"familiar":"new";
   el.classList.add("bond-"+level);el.dataset.affection=String(affection);
  };
  const loadAffection=()=>{try{affection=Math.max(0,Math.min(100,Number(localStorage.getItem(affectionKey()))||0))}catch{affection=0}syncBond()};
  const changeAffection=delta=>{affection=Math.max(0,Math.min(100,affection+delta));try{localStorage.setItem(affectionKey(),String(affection))}catch{}syncBond()};

  const panel=document.createElement("div");
  panel.className="qq-cloud-chat-overlay";
  panel.hidden=true;
  panel.setAttribute("aria-hidden","true");
  panel.innerHTML='<div class="qq-cloud-chat-backdrop" data-cloud-close></div><section class="qq-cloud-chat-panel" role="dialog" aria-modal="true" aria-label="Чат с Облачком"><header class="qq-cloud-chat-top"><span>☁ Облачко</span><button type="button" class="qq-cloud-chat-close" aria-label="Закрыть чат" data-cloud-close>×</button></header><div class="qq-cloud-chat-content"></div></section>';
  document.body.appendChild(panel);
  const replyBubble=document.createElement("section");
  replyBubble.id="qq-cloud-reply";
  replyBubble.className="qq-cloud-reply";
  replyBubble.hidden=true;
  replyBubble.setAttribute("role","status");
  replyBubble.setAttribute("aria-live","polite");
  replyBubble.innerHTML='<span class="qq-cloud-reply-tail" aria-hidden="true"></span><p class="qq-cloud-reply-text"></p><div class="qq-cloud-reply-sources"></div><button type="button" class="qq-cloud-reply-next">Спросить ещё</button>';
  document.body.appendChild(replyBubble);
  const positionReplyBubble=()=>{if(replyBubble.hidden)return;const r=el.getBoundingClientRect(),w=Math.min(292,innerWidth-20),h=replyBubble.offsetHeight||100,x=clamp(r.left+r.width/2,w/2+10,innerWidth-w/2-10),above=r.top>h+24;replyBubble.classList.toggle("is-below",!above);replyBubble.style.left=x+"px";replyBubble.style.top=(above?Math.max(8,r.top-12):Math.min(innerHeight-h-8,r.bottom+12))+"px";};
  replyBubble.querySelector(".qq-cloud-reply-next").addEventListener("click",()=>openPanel());
  let replyTimer=0;
  const showReply=(message,sources=[])=>{
   clearTimeout(replyTimer);
   panel.hidden=true;panel.setAttribute("aria-hidden","true");
   if(panel.contains(document.activeElement))document.activeElement.blur();
   replyBubble.hidden=false;
   el.classList.add("is-speaking");positionReplyBubble();
   const body=replyBubble.querySelector(".qq-cloud-reply-text");
   const links=replyBubble.querySelector(".qq-cloud-reply-sources");
   body.textContent="";links.replaceChildren();
   const chars=Array.from(String(message||""));
   let index=0;
   const finish=()=>{
    for(const source of (Array.isArray(sources)?sources:[]).slice(0,5)){
     if(!source||!/^https?:\/\//i.test(source.url||""))continue;
     const link=document.createElement("a");
     link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";
     link.textContent=source.title||source.url;links.append(link);
    }
   };
   const typeNext=()=>{
    if(index>=chars.length){finish();return}
    body.textContent+=chars[index++];
    replyBubble.scrollTop=replyBubble.scrollHeight;
    replyTimer=setTimeout(typeNext,18);
   };
   typeNext();
  };
  const hideInput=()=>{if(panel.contains(document.activeElement))document.activeElement.blur();panel.hidden=true;panel.setAttribute("aria-hidden","true");};
  const closePanel=()=>{panel.hidden=true;panel.setAttribute("aria-hidden","true");const content=panel.querySelector(".qq-cloud-chat-content");if(content){content.replaceChildren();delete content.dataset.ready;}el.focus({preventScroll:true});resetIdle();};
  const openPanel=(prefillText="")=>{
   resetCursorTracking();
   clearTimeout(replyTimer);replyBubble.hidden=true;el.classList.remove("is-speaking");
   const content=panel.querySelector(".qq-cloud-chat-content");
   if(content&&content.dataset.ready!=="true"){content.innerHTML=window.QQQuantumAI?.markup?.()||'<p class="qq-cloud-chat-unavailable">Не удалось загрузить чат. Обнови игру.</p>';content.dataset.ready="true";}
   panel.hidden=false;panel.setAttribute("aria-hidden","false");
   relocateSafely();
   if(window.QQQuantumAI){window.QQQuantumAI.bind(context);setTimeout(()=>window.QQQuantumAI.focus?.(),0);if(prefillText)setTimeout(()=>window.QQQuantumAI.prefill(prefillText),0);}
   else{const host=panel.querySelector(".qq-cloud-chat-unavailable");if(host)host.textContent="Не удалось загрузить чат. Обнови игру.";}
   resetIdle();
  };
  panel.querySelectorAll("[data-cloud-close]").forEach(node=>node.addEventListener("click",closePanel));
  panel.addEventListener("pointerdown",resetIdle,{passive:true});
  panel.addEventListener("input",resetIdle);
  panel.addEventListener("keydown",resetIdle);
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!panel.hidden)closePanel();});
  el.addEventListener("click",event=>{if(event.detail===0&&panel.hidden)openPanel();});
  window.QQCloudCompanion={open:openPanel,close:closePanel,hideInput,showReply,getBond(){return{score:affection,level:affection>=80?"best":affection>=55?"close":affection>=25?"familiar":"new"}},getState(){return{mood:moodState,expression:ambientMood,pose:activePose,lastGameEvent,gameEventCount,awayGreeting,anger,stormCloudUntil,petCount,affection,ambientReplyCount:ambientReplies.length,poseCount:14,position:{x:positionX,y:positionY},velocity:{x:velocityX,y:velocityY},cursorFollowing,animationActive:Boolean(raf),reducedMotion:Boolean(motionQuery?.matches)}},setPosition(x,y){const px=clamp(Number(x)||0,8,Math.max(8,innerWidth-cloudWidth-8)),py=clamp(Number(y)||0,65,Math.max(65,innerHeight-cloudHeight-70));setCloudPosition(px,py);targetX=px;targetY=py;velocityX=velocityY=0;positionReplyBubble();},setContext(next){const updated={supabase:next?.supabase||null,userId:String(next?.userId||"")};const changed=updated.supabase!==context.supabase||updated.userId!==context.userId;context=updated;if(changed){loadAffection();loadPresence();if(!panel.hidden&&window.QQQuantumAI)window.QQQuantumAI.bind(context);}}};
  let idleTimer=0,moveTimer=0,captionTimer=0,poseTimer=0,drag=null,lastTap=null,spinTimer=0,suppressClick=false,raf=0,lastFrame=0,velocityX=0,velocityY=0,targetX=0,targetY=0,positionX=0,positionY=0,cloudWidth=88,cloudHeight=76,wallCooldown=0,emotionTimer=0,ambientTimer=0,cursorX=0,cursorY=0,cursorFollowing=false,cursorDirty=false,cursorLastMoved=0,cursorIdleTimer=0,lastGazeX=0,lastGazeY=0,lastHeadTilt=0;
  const motionQuery=window.matchMedia?.("(prefers-reduced-motion: reduce)")||null;
  const pointerQuery=window.matchMedia?.("(any-hover: hover) and (any-pointer: fine)")||null;
  const paused=()=>document.hidden||Boolean(motionQuery?.matches);
  const say=s=>{const c=el.querySelector(".qq-cloud-caption");c.textContent=s;c.classList.add("show");clearTimeout(captionTimer);captionTimer=setTimeout(()=>c.classList.remove("show"),3600)};
  let moodTimer=0;
  const setMood=mood=>{
   moodState=mood;ambientMood="";activePose="";
   clearTimeout(moodTimer);
   ["is-curious","is-surprised","is-playful","is-love","is-blink","is-shy","is-giggly","is-bored","is-excited","is-stretching","is-dancing","is-peeking","is-hovering","is-spinning","is-sneezing","is-bouncy","is-wobbling","is-zooming","is-curled","is-orbiting","is-long-stretch","is-side-stretch","is-puffing"].forEach(name=>el.classList.remove(name));
   el.classList.remove("is-awake","is-happy","is-thinking","is-worried","is-sleepy","is-sleeping");
   if(mood==="thinking"){el.classList.add("is-thinking");say("Думаю…");}
   else if(mood==="happy"){el.classList.add("is-happy");say("Готово! ☁");moodTimer=setTimeout(()=>setMood("awake"),1500);}
   else if(mood==="worried"){el.classList.add("is-worried");say("Что-то не получилось");moodTimer=setTimeout(()=>setMood("awake"),2400);}
   else el.classList.add("is-awake");
  };
  window.QQCloudCompanion.setMood=setMood;
  const lastGameReaction={interaction:0};let lastInteractionBondAt=0;
  window.addEventListener("qqcross:cloud-event",event=>{
   const type=event.detail?.type,now=Date.now();
   lastGameEvent=String(type||"");gameEventCount++;
   if(type==="game-interaction"){if(now-lastGameReaction.interaction<6500)return;lastGameReaction.interaction=now;if(now-lastInteractionBondAt>60000){changeAffection(1);lastInteractionBondAt=now}el.classList.add("is-curious");say("Ищем буквы?");setTimeout(()=>el.classList.remove("is-curious"),1100);return}
   if(!["correct","wrong","word-completed","scanword-completed"].includes(type))return;
   if(now-(lastGameReaction[type]||0)<250)return;lastGameReaction[type]=now;
   if(type==="correct"){changeAffection(Math.min(4,Math.max(1,Number(event.detail?.count)||1)));setMood("happy");say("Получилось! ☁")}
   else if(type==="wrong"){setMood("worried");say("Ничего, попробуем ещё")}
   else if(type==="word-completed"){changeAffection(5);setMood("happy");say("Слово собрано!")}
   else{changeAffection(12);setMood("happy");say("Мы справились! ☁")}
  });
  loadAffection();loadPresence();
  window.addEventListener("pagehide",savePresence);

  const sleepy=()=>{if(Date.now()<stormCloudUntil||!panel.hidden){resetIdle();return}moodState="sleepy";ambientMood="";activePose="";el.classList.remove("is-awake","is-happy","is-thinking","is-worried");el.classList.add("is-sleepy");say("Пора отдохнуть…");clearTimeout(window.__qqCloudSleepTimer);window.__qqCloudSleepTimer=setTimeout(()=>{el.classList.remove("is-sleepy");el.classList.add("is-sleeping");el.setAttribute("aria-label","Облачко спит")},18000)};
  const wake=(talk=true)=>{moodState="awake";ambientMood="";el.classList.remove("is-sleeping","is-sleepy","is-thinking","is-worried");el.classList.add("is-awake");el.setAttribute("aria-label","Облачко — двойное нажатие, чтобы задать вопрос");if(talk)say("Привет! ☁");resetIdle()};
  function resetIdle(){clearTimeout(idleTimer);clearTimeout(window.__qqCloudSleepTimer);idleTimer=setTimeout(sleepy,42000)}
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function setCloudPosition(x,y){positionX=x;positionY=y;if("translate"in el.style)el.style.translate=x+"px "+y+"px";else el.style.transform="translate3d("+x+"px,"+y+"px,0)";}
  function measureCloud(){cloudWidth=el.offsetWidth||88;cloudHeight=el.offsetHeight||76;}
  const SAFE_BLOCKERS=".scanword-board,.nav,.clue-popup,.keyboard,.modal,.modal-content,.qq-cloud-chat-panel,.qq-cloud-reply,.btn,button:not(#qq-cloud-companion),a,input,textarea,select,[role=button]";
  let safeBlockerCache=[],safeBlockerCacheAt=0;
  function getSafeBlockers(force=false){
   const now=performance.now();
   if(force||!safeBlockerCacheAt||now-safeBlockerCacheAt>80){
    safeBlockerCache=Array.from(document.querySelectorAll(SAFE_BLOCKERS),node=>node.getBoundingClientRect()).filter(r=>r.width&&r.height);
    safeBlockerCacheAt=now;
   }
   return safeBlockerCache;
  }
  function safeSpot(x,y,w,h,blockers=getSafeBlockers()){for(const r of blockers){if(x<r.right+8&&x+w>r.left-8&&y<r.bottom+8&&y+h>r.top-8)return false}return true}
  function findSafeSpot(blockers=getSafeBlockers()){const w=cloudWidth,h=cloudHeight;for(let y=Math.max(72,innerHeight-h-82);y>=72;y-=18){for(let x=Math.max(12,innerWidth-w-12);x>=12;x-=18){if(safeSpot(x,y,w,h,blockers))return{x,y}}}return null}
  function relocateSafely(){const spot=findSafeSpot();if(!spot)return;setCloudPosition(spot.x,spot.y);targetX=spot.x;targetY=spot.y;velocityX=velocityY=0;positionReplyBubble();}
  function ensureSafePlacement(){
   const x=positionX,y=positionY,w=cloudWidth,h=cloudHeight,blockers=getSafeBlockers(),svg=el.querySelector(".qq-cloud-svg");
   if(safeSpot(x,y,w,h,blockers)){el.style.pointerEvents="auto";svg.style.pointerEvents="auto";el.classList.remove("is-obstructed");return true}
   const safe=findSafeSpot(blockers);
   if(safe){setCloudPosition(safe.x,safe.y);targetX=safe.x;targetY=safe.y;velocityX=velocityY=0;el.style.pointerEvents="auto";svg.style.pointerEvents="auto";el.classList.remove("is-obstructed");positionReplyBubble();return true}
   // The mascot root is itself a button; disabling only the SVG still lets
   // the transparent button box intercept clicks meant for controls below.
   el.style.pointerEvents="none";svg.style.pointerEvents="none";el.classList.add("is-obstructed");return false;
  }
  // Also protect static/reduced-motion mode and screen transitions that happen
  // while the animation loop is paused.
  const placementObserver=new MutationObserver(records=>{
   // Ignore the mascot's own animation/style mutations; react to screen
   // structure and visibility changes that can reveal an interactive control.
   if(!records.some(record=>!el.contains(record.target))){
    return;
   }
   safeBlockerCacheAt=0;ensureSafePlacement();
  });
  placementObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","hidden","style","aria-hidden"]});
  function chooseDestination(blockers=getSafeBlockers()){
   if(paused()||drag||cursorFollowing||el.classList.contains("is-sleeping")||el.classList.contains("is-sleepy")||Date.now()<stormCloudUntil)return;
   const w=cloudWidth,h=cloudHeight,pad=14,maxX=Math.max(pad,innerWidth-w-pad),maxY=Math.max(72,innerHeight-h-84);
   for(let i=0;i<42;i++){let nx=pad+Math.random()*(maxX-pad),ny=72+Math.random()*(maxY-72);const edge=Math.random();if(edge<.12)nx=pad+2;else if(edge<.24)nx=maxX-2;else if(edge<.32)ny=74;else if(edge<.40)ny=maxY-2;if(safeSpot(nx,ny,w,h,blockers)){targetX=nx;targetY=ny;el.classList.add("is-gliding");startAnimation();return}}
  }
  function hitWall(side){
   if(performance.now()-wallCooldown<320)return;wallCooldown=performance.now();
   el.classList.remove("wall-hit-left","wall-hit-right","wall-hit-top","wall-hit-bottom");
   void el.offsetWidth;el.classList.add("wall-hit-"+side);
   el.classList.add("is-surprised");clearTimeout(emotionTimer);emotionTimer=setTimeout(()=>el.classList.remove("is-surprised"),850);
   setTimeout(()=>el.classList.remove("wall-hit-left","wall-hit-right","wall-hit-top","wall-hit-bottom"),520);
  }
  function getCursorSpot(blockers){
   const w=cloudWidth,h=cloudHeight,pad=10,maxX=Math.max(pad,innerWidth-w-pad),maxY=Math.max(65,innerHeight-h-70);
   const cx=cursorX,cy=cursorY;
   const candidates=[
    {x:cx+24,y:cy-h/2-18},
    {x:cx-w-24,y:cy-h/2-18},
    {x:cx+22,y:cy+18},
    {x:cx-w-22,y:cy+18},
    {x:cx-w/2,y:cy-h-24},
    {x:cx-w/2,y:cy+24},
    {x:cx-w/2-42,y:cy-h/2},
    {x:cx-w/2+42,y:cy-h/2}
   ];
   for(const candidate of candidates){
    const x=clamp(candidate.x,pad,maxX),y=clamp(candidate.y,65,maxY);
    const centerX=x+w/2,centerY=y+h/2;
    if(Math.hypot(centerX-cx,centerY-cy)<Math.min(w,h)*.48||!safeSpot(x,y,w,h,blockers))continue;
    const steps=Math.max(1,Math.ceil(Math.hypot(x-positionX,y-positionY)/18));
    let pathIsSafe=true;
    for(let i=1;i<=steps;i++){const t=i/steps;if(!safeSpot(positionX+(x-positionX)*t,positionY+(y-positionY)*t,w,h,blockers)){pathIsSafe=false;break;}}
    if(pathIsSafe)return{x,y};
   }
   return null;
  }
  function updateCursorGaze(){
   if(!cursorFollowing)return;
   const dx=cursorX-(positionX+cloudWidth/2),dy=cursorY-(positionY+cloudHeight/2);
   const screenBiasX=(cursorX-innerWidth/2)*.28,screenBiasY=(cursorY-innerHeight/2)*.28;
   const gazeX=dx+screenBiasX,gazeY=dy+screenBiasY;
   const gx=clamp(gazeX/95,-2.8,2.8),gy=clamp(gazeY/80,-2.2,2.2),tilt=clamp(gazeX/150,-3.2,3.2);
   if(Math.abs(gx-lastGazeX)>.06){lastGazeX=gx;el.style.setProperty("--cloud-gaze-x",gx.toFixed(2)+"px");}
   if(Math.abs(gy-lastGazeY)>.06){lastGazeY=gy;el.style.setProperty("--cloud-gaze-y",gy.toFixed(2)+"px");}
   if(Math.abs(tilt-lastHeadTilt)>.08){lastHeadTilt=tilt;el.style.setProperty("--cloud-head-tilt",tilt.toFixed(2)+"deg");}
  }
  function resetCursorTracking(){
   if(cursorIdleTimer){clearTimeout(cursorIdleTimer);cursorIdleTimer=0;}
   if(!cursorFollowing)return;
   cursorFollowing=false;cursorDirty=false;
   lastGazeX=lastGazeY=lastHeadTilt=0;
   el.style.setProperty("--cloud-gaze-x","0px");
   el.style.setProperty("--cloud-gaze-y","0px");
   el.style.setProperty("--cloud-head-tilt","0deg");
   targetX=positionX;targetY=positionY;
   startAnimation();
  }
  function checkCursorIdle(){
   const remaining=1120-(performance.now()-cursorLastMoved);
   if(remaining>0){cursorIdleTimer=setTimeout(checkCursorIdle,remaining);return;}
   cursorIdleTimer=0;resetCursorTracking();
  }
  function handleDesktopPointerMove(event){
   if(!pointerQuery?.matches||event.pointerType!=="mouse"||paused()||drag||Date.now()<stormCloudUntil)return;
   if(!panel.hidden||el.contains(event.target)||replyBubble.contains(event.target)){resetCursorTracking();return;}
   cursorX=event.clientX;cursorY=event.clientY;cursorLastMoved=performance.now();cursorFollowing=true;cursorDirty=true;
   if(!cursorIdleTimer)cursorIdleTimer=setTimeout(checkCursorIdle,1120);
   startAnimation(true);
  }
  document.addEventListener("pointermove",handleDesktopPointerMove,{passive:true});
  document.addEventListener("mouseleave",resetCursorTracking,{passive:true});
  window.addEventListener("blur",resetCursorTracking);
  function animate(now){
   raf=0;
   if(paused()){lastFrame=0;el.classList.remove("is-moving");return;}
   if(drag||el.classList.contains("is-sleeping")||el.classList.contains("is-sleepy")||Date.now()<stormCloudUntil){lastFrame=0;el.classList.remove("is-moving");return;}
   if(!lastFrame)lastFrame=now;
   const dt=Math.min(.034,Math.max(.001,(now-lastFrame)/1000));lastFrame=now;
   const blockers=getSafeBlockers(),cloudW=cloudWidth,cloudH=cloudHeight;
   let x=positionX,y=positionY;
   if(cursorFollowing){
    updateCursorGaze();
    if(cursorDirty){cursorDirty=false;const spot=getCursorSpot(blockers);if(spot){targetX=spot.x;targetY=spot.y;el.classList.add("is-gliding");}}
   }
   if(!safeSpot(x,y,cloudW,cloudH,blockers)){
    const safe=findSafeSpot(blockers);velocityX=velocityY=0;
    if(safe){x=safe.x;y=safe.y;setCloudPosition(x,y);targetX=x;targetY=y;el.style.pointerEvents="auto";el.querySelector(".qq-cloud-svg").style.pointerEvents="auto";el.classList.remove("is-obstructed");}
    else{el.style.pointerEvents="none";el.querySelector(".qq-cloud-svg").style.pointerEvents="none";el.classList.add("is-obstructed");el.classList.remove("is-moving");lastFrame=0;return;}
   }
   if(el.classList.contains("is-obstructed")){el.style.pointerEvents="auto";el.querySelector(".qq-cloud-svg").style.pointerEvents="auto";el.classList.remove("is-obstructed");}
   const dx=targetX-x,dy=targetY-y;
   const spring=5.6,damping=2*spring;
   velocityX=clamp(velocityX+(spring*spring*dx-damping*velocityX)*dt,-1200,1200);
   velocityY=clamp(velocityY+(spring*spring*dy-damping*velocityY)*dt,-1200,1200);
   let nx=x+velocityX*dt,ny=y+velocityY*dt;
   const maxX=Math.max(8,innerWidth-cloudW-8),maxY=Math.max(65,innerHeight-cloudH-70);
   if(!safeSpot(nx,ny,cloudW,cloudH,blockers)){
    velocityX=velocityY=0;el.querySelector(".qq-cloud-svg").style.pointerEvents="auto";el.classList.remove("is-obstructed");
    if(cursorFollowing){targetX=positionX;targetY=positionY;el.classList.remove("is-gliding","is-moving");lastFrame=0;return;}
    chooseDestination(blockers);
    if(!raf)raf=requestAnimationFrame(animate);
    return;
   }
   if(nx<8){nx=8;velocityX=Math.abs(velocityX)*.58;hitWall("left")}
   else if(nx<=16&&velocityX<-.45){velocityX=Math.abs(velocityX)*.56;targetX=Math.max(34,targetX+24);hitWall("left")}
   if(nx>maxX){nx=maxX;velocityX=-Math.abs(velocityX)*.58;hitWall("right")}
   else if(nx>=maxX-8&&velocityX>.45){velocityX=-Math.abs(velocityX)*.56;targetX=Math.min(maxX-34,targetX-24);hitWall("right")}
   if(ny<65){ny=65;velocityY=Math.abs(velocityY)*.58;hitWall("top")}
   else if(ny<=73&&velocityY<-.45){velocityY=Math.abs(velocityY)*.56;targetY=Math.max(88,targetY+24);hitWall("top")}
   if(ny>maxY){ny=maxY;velocityY=-Math.abs(velocityY)*.58;hitWall("bottom")}
   else if(ny>=maxY-8&&velocityY>.45){velocityY=-Math.abs(velocityY)*.56;targetY=Math.min(maxY-34,targetY-24);hitWall("bottom")}
   setCloudPosition(nx,ny);
   el.style.setProperty("--flight-lean",clamp(velocityX*.045,-8,8)+"deg");
   el.style.setProperty("--flight-squash",String(clamp(1-Math.abs(velocityY)*.00018,.94,1.02)));
   if(!replyBubble.hidden)positionReplyBubble();
   const settled=Math.abs(targetX-nx)<.35&&Math.abs(targetY-ny)<.35&&Math.abs(velocityX)<1.5&&Math.abs(velocityY)<1.5;
   if(settled){
    setCloudPosition(targetX,targetY);velocityX=velocityY=0;lastFrame=0;
    el.classList.remove("is-gliding","is-moving");
    if(!replyBubble.hidden)positionReplyBubble();
    return;
   }
   raf=requestAnimationFrame(animate);
  }
  function startAnimation(force=false){
   const moving=Math.abs(targetX-positionX)>.25||Math.abs(targetY-positionY)>.25||Math.abs(velocityX)>1.5||Math.abs(velocityY)>1.5;
   if(!paused()&&!raf&&(force||moving)){lastFrame=0;el.classList.add("is-moving");raf=requestAnimationFrame(animate);}
  }
  function stopAnimation(){if(raf){cancelAnimationFrame(raf);raf=0}lastFrame=0;el.classList.remove("is-moving")}
  const onMotionPreferenceChange=()=>{if(paused()){resetCursorTracking();stopAnimation();clearInterval(moveTimer);clearTimeout(ambientTimer);clearTimeout(poseTimer)}else{startAnimation();schedule();resetIdle()}};
  if(motionQuery?.addEventListener)motionQuery.addEventListener("change",onMotionPreferenceChange);else motionQuery?.addListener?.(onMotionPreferenceChange);
  let previousAmbientExpression="",previousAmbientPose="";
  const chooseVaried=(items,previous)=>{const choices=items.filter(item=>item!==previous);return choices[Math.floor(Math.random()*choices.length)]||items[0]};
  const ambientReplies=[
   "Хм, кажется, я что-то понял.",
   "А если посмотреть с другой стороны?",
   "Сейчас разберёмся.",
   "Я слушаю!",
   "У меня пушистая мысль!",
   "Вот это поворот!",
   "Давай проверим.",
   "Мне нравится эта задачка.",
   "Поймал облачную волну!",
   "Не теряйся, я тут.",
   "Сейчас соберусь с мыслями.",
   "Кажется, я немного перезарядился.",
   "Ух ты, интересно получилось!",
   "Проверим, что говорят источники.",
   "Маленький шаг — и готово!",
   "Осторожно, мысль летит!",
   "Я уже почти всё понял.",
   "Пух-пух, продолжаем!"
  ];
  let previousAmbientReply="";
  function ambientExpression(){
   clearTimeout(ambientTimer);
   if(paused()){ambientTimer=0;return}
   if(!panel.hidden||drag||el.classList.contains("is-sleeping")||el.classList.contains("is-sleepy")){ambientTimer=setTimeout(ambientExpression,4500);return}
   const moods=["is-curious","is-surprised","is-playful","is-love","is-blink","is-shy","is-giggly","is-bored","is-excited"];
   const mood=chooseVaried(moods,previousAmbientExpression);previousAmbientExpression=mood;ambientMood=mood;moodState=mood.replace("is-","");
   moods.forEach(name=>el.classList.remove(name));
   el.classList.add(mood);
   if(mood==="is-curious")say(["Ой, что это?","Интересно…","Я тут!"][Math.floor(Math.random()*3)]);else if(mood==="is-shy")say("Ой… я смущаюсь ☁");else if(mood==="is-giggly")say("Хи-хи-хи!");else if(mood==="is-bored")say("Мне немножко скучно…");else if(mood==="is-excited")say("Уиии! ☁");else if(mood==="is-love")say("Ты мне нравишься! ♥");
   if(Math.random()<.72){const reply=chooseVaried(ambientReplies,previousAmbientReply);previousAmbientReply=reply;say(reply)}
   setTimeout(()=>{el.classList.remove(mood);if(ambientMood===mood){ambientMood="";moodState="awake"}},mood==="is-playful"?1500:1050);
   ambientTimer=setTimeout(ambientExpression,3800+Math.random()*2600);
  }
  function ambientPose(){
   clearTimeout(poseTimer);
   if(paused()){poseTimer=0;return}
   if(panel.hidden&&!drag&&!paused()&&!el.classList.contains("is-sleeping")&&!el.classList.contains("is-sleepy")){
    const poses=["is-stretching","is-dancing","is-peeking","is-hovering","is-spinning","is-sneezing","is-bouncy","is-wobbling","is-zooming","is-curled","is-orbiting","is-long-stretch","is-side-stretch","is-puffing"];
    const pose=chooseVaried(poses,previousAmbientPose);previousAmbientPose=pose;activePose=pose;
    poses.forEach(name=>el.classList.remove(name));
    el.classList.add(pose);
    setTimeout(()=>{el.classList.remove(pose);if(activePose===pose)activePose=""},pose==="is-dancing"?1450:1150);
   }
   poseTimer=setTimeout(ambientPose,11000+Math.random()*8000);
  }
  function schedule(){clearInterval(moveTimer);clearTimeout(ambientTimer);clearTimeout(poseTimer);if(paused())return;moveTimer=setInterval(chooseDestination,15000);setTimeout(chooseDestination,1800);ambientTimer=setTimeout(ambientExpression,2800);poseTimer=setTimeout(ambientPose,5600)}

  const petCloud=()=>{
   petCount++;moodState="happy";ambientMood="is-love";activePose="";changeAffection(1);el.classList.remove("is-purring","is-love","is-shy");void el.offsetWidth;el.classList.add("is-purring","is-love","is-shy");
   moodState="happy";say(["Мр-р-р…","Как приятно! ☁","Ещё немного…","*довольно жмурится*","Мне щекотно!"][Math.floor(Math.random()*5)]);
   setTimeout(()=>{el.classList.remove("is-purring","is-love","is-shy");if(ambientMood==="is-love"){ambientMood="";moodState="awake"}},1800);
  };
  const refreshAnger=()=>{
   el.dataset.rage=String(anger);el.classList.toggle("is-irritated",anger>=18);el.classList.toggle("is-angry",anger>=55);
   if(anger<18)el.classList.remove("is-irritated","is-angry");
  };
  const calmAnger=()=>{
   clearTimeout(angerDecayTimer);
   angerDecayTimer=setTimeout(()=>{if(Date.now()<stormCloudUntil)return;anger=Math.max(0,anger-12);refreshAnger();if(anger>0)calmAnger()},18000);
  };
  const startStormCloud=()=>{
   if(Date.now()<stormCloudUntil)return;
   anger=100;stormCloudUntil=Date.now()+18000;clearTimeout(angerDecayTimer);
   el.classList.add("is-storm-cloud","is-furious");el.classList.remove("is-irritated","is-angry","is-happy","is-love");
   moodState="furious";ambientMood="furious";activePose="";say("ГР-Р-Р! ГРОЗА! ⚡");document.body.classList.add("qq-cloud-storming");
   velocityX=velocityY=0;targetX=positionX;targetY=positionY;
   clearInterval(stormStrikeTimer);strikeLightning();stormStrikeTimer=setInterval(strikeLightning,1650);
   clearTimeout(stormTimer);
   stormTimer=setTimeout(()=>{
    clearInterval(stormStrikeTimer);document.body.classList.remove("qq-cloud-shake","qq-cloud-lightning-flash");el.classList.remove("is-storm-cloud","is-furious");document.body.classList.remove("qq-cloud-storming");
    anger=0;stormCloudUntil=0;moodState="awake";ambientMood="";activePose="";refreshAnger();
    say("Фух… я снова облачко ☁");chooseDestination();
   },18000);
  };
  const strikeLightning=()=>{if(Date.now()>=stormCloudUntil)return;const r=el.getBoundingClientRect(),left=clamp(r.left+r.width*.5-90,4,innerWidth-184),top=Math.max(0,r.top+r.height*.58),bolt=document.createElement("div");bolt.className="qq-cloud-lightning-strike";bolt.style.left=left+"px";bolt.style.top=top+"px";bolt.style.height=Math.max(180,innerHeight-top)+"px";bolt.innerHTML='<svg viewBox="0 0 180 620" preserveAspectRatio="none" aria-hidden="true"><path class="qq-lightning-glow" d="M104 0L72 142 111 128 43 306 91 284 52 486 143 248 101 263 137 0Z"/><path class="qq-lightning-core" d="M104 0L72 142 111 128 43 306 91 284 52 486 143 248 101 263 137 0Z"/></svg>';document.body.appendChild(bolt);document.body.classList.add("qq-cloud-lightning-flash","qq-cloud-shake");setTimeout(()=>{bolt.remove();document.body.classList.remove("qq-cloud-lightning-flash","qq-cloud-shake")},460);};
  const roughHandle=info=>{
   if(!info||info.distance<130||info.reversals<2)return false;
   anger=Math.min(100,anger+36+Math.min(18,info.reversals*3));refreshAnger();
   say(anger>=55?"Эй! Я уже сержусь!":"Полегче, пожалуйста!");
   el.classList.add("is-shaken");setTimeout(()=>el.classList.remove("is-shaken"),700);
   if(anger>=100)startStormCloud();else calmAnger();
   return true;
  };
  el.addEventListener("pointerdown",e=>{
   if(Date.now()<stormCloudUntil)return;
   if(e.button!==0&&e.pointerType==="mouse")return;
   resetCursorTracking();drag={x:e.clientX,y:e.clientY,left:positionX,top:positionY,moved:false,distance:0,reversals:0,lastX:0,lastY:0};
   velocityX=velocityY=0;try{el.setPointerCapture?.(e.pointerId)}catch{}
   wake(false);el.classList.add("is-squished","is-touched");
  });
  el.addEventListener("pointermove",e=>{
   if(!drag||Date.now()<stormCloudUntil)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.abs(dx)+Math.abs(dy)>7)drag.moved=true;
   if(drag.moved){
    const stepX=e.clientX-(drag.x+drag.lastX),stepY=e.clientY-(drag.y+drag.lastY);
    drag.distance+=Math.hypot(stepX,stepY);
    const axis=Math.abs(stepX)>Math.abs(stepY)?"x":"y",step=axis==="x"?stepX:stepY,prev=axis==="x"?drag.lastX:drag.lastY;
    if(Math.abs(step)>5&&Math.abs(prev)>5&&Math.sign(step)!==Math.sign(prev))drag.reversals++;
    drag.lastX=stepX;drag.lastY=stepY;
    const nextLeft=clamp(drag.left+dx,8,innerWidth-cloudWidth-8);
    const nextTop=clamp(drag.top+dy,65,innerHeight-cloudHeight-70);
    const blockers=getSafeBlockers(true),steps=Math.max(1,Math.ceil(Math.hypot(nextLeft-positionX,nextTop-positionY)/12));
    let pathIsSafe=true;
    for(let i=1;i<=steps;i++){
     const progress=i/steps,checkX=positionX+(nextLeft-positionX)*progress,checkY=positionY+(nextTop-positionY)*progress;
     if(!safeSpot(checkX,checkY,cloudWidth,cloudHeight,blockers)){pathIsSafe=false;break;}
    }
    // A drag must not sweep across a control, even when pointer events arrive
    // in large jumps. Keep the last safe position until the path is clear.
    if(!pathIsSafe)return;
    setCloudPosition(nextLeft,nextTop);
    targetX=positionX;targetY=positionY;
    el.classList.add("is-dragging");
    const pullX=Math.abs(dx),pullY=Math.abs(dy),stretch=clamp(Math.max(pullX,pullY)*.0022,0,.46),horizontal=pullX>=pullY;
     el.style.setProperty("--cloud-squash-x",String(horizontal?1+stretch:1-stretch*.48));
     el.style.setProperty("--cloud-squash-y",String(horizontal?1-stretch*.48:1+stretch));
    el.style.setProperty("--drag-x",clamp(dx*.16,-12,12)+"deg");
    el.style.setProperty("--drag-y",clamp(dy*.08,-7,7)+"deg");
   }
  });
  el.addEventListener("pointerup",e=>{
   if(!drag)return;
   const info={moved:drag.moved,distance:drag.distance,reversals:drag.reversals};drag=null;
   ensureSafePlacement();
   el.classList.remove("is-touched","is-dragging");el.classList.add("is-release");
   setTimeout(()=>{el.classList.remove("is-squished","is-release");el.style.setProperty("--cloud-squash-x","1");el.style.setProperty("--cloud-squash-y","1");},740);
   el.style.setProperty("--drag-x","0deg");el.style.setProperty("--drag-y","0deg");
   if(!info.moved){
    const now=Date.now();
    if(lastTap&&now-lastTap.time<=360&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<=52){
     lastTap=null;openPanel();
    }else{
     lastTap={time:now,x:e.clientX,y:e.clientY};
     petCloud();
     const greeting=awayGreeting;awayGreeting="";
     if(greeting)say(greeting);
    }
   }else if(!roughHandle(info)&&info.distance>=28&&info.distance<=190&&info.reversals<=1){
    lastTap=null;petCloud();
   }else if(info.distance>190){
    lastTap=null;
    velocityX=(Math.random()-.5)*2;velocityY=-1.8;
    targetX=positionX+(Math.random()-.5)*90;targetY=positionY-25;
   }
   if(info.moved){if(info.distance>=40){clearTimeout(spinTimer);el.classList.add("is-spun");spinTimer=setTimeout(()=>el.classList.remove("is-spun"),800)}suppressClick=true;setTimeout(()=>{suppressClick=false},0)}
   startAnimation();
   resetIdle();
  });
  el.addEventListener("pointercancel",()=>{drag=null;ensureSafePlacement();lastTap=null;clearTimeout(spinTimer);el.classList.remove("is-spun","is-touched","is-squished","is-dragging");el.style.setProperty("--cloud-squash-x","1");el.style.setProperty("--cloud-squash-y","1");el.style.setProperty("--drag-x","0deg");el.style.setProperty("--drag-y","0deg");resetIdle()});
  document.addEventListener("visibilitychange",()=>{el.classList.toggle("is-paused",document.hidden);if(!document.hidden){startAnimation();schedule();resetIdle()}else{resetCursorTracking();stopAnimation();clearInterval(moveTimer)}});
  window.addEventListener("resize",()=>{measureCloud();resetCursorTracking();setCloudPosition(clamp(positionX,8,innerWidth-cloudWidth-8),clamp(positionY,65,innerHeight-cloudHeight-70));velocityX=velocityY=0;safeBlockerCacheAt=0;relocateSafely();targetX=positionX;targetY=positionY;positionReplyBubble()});
  measureCloud();
  setCloudPosition(Math.max(10,innerWidth-cloudWidth-22),Math.max(76,innerHeight-cloudHeight-120));
  targetX=positionX;targetY=positionY;relocateSafely();targetX=positionX;targetY=positionY;
  const appRoot=document.getElementById("app");
  if(appRoot&&window.MutationObserver){let layoutTimer=0;const layoutObserver=new MutationObserver(()=>{clearTimeout(layoutTimer);layoutTimer=setTimeout(relocateSafely,180)});layoutObserver.observe(appRoot,{childList:true,subtree:true,attributes:true,attributeFilter:["class","style","hidden","aria-hidden"]})}
  resetIdle();schedule();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();