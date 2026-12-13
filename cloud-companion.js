/* QQCross Cloud Companion — lightweight, self-contained mascot */
(()=>{
 "use strict";
 const boot=()=>{
  if(document.getElementById("qq-cloud-companion"))return;
  const el=document.createElement("button");
  el.id="qq-cloud-companion";el.type="button";el.className="qq-cloud-mascot is-awake";
  el.setAttribute("aria-label","Облачко — двойное нажатие, чтобы задать вопрос");
  el.innerHTML='<span class="qq-cloud-aura" aria-hidden="true"></span>'+
   '<svg class="qq-cloud-svg" viewBox="0 0 180 142" aria-hidden="true">'+
   '<defs><linearGradient id="qqCloudBody" x1="0" y1="0" x2=".82" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".48" stop-color="#f8f2ff"/><stop offset="1" stop-color="#d9c9ed"/></linearGradient><linearGradient id="qqCloudShade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#b99bd5" stop-opacity=".4"/></linearGradient><radialGradient id="qqCloudCheek"><stop stop-color="#ef9dbd" stop-opacity=".85"/><stop offset="1" stop-color="#ef9dbd" stop-opacity="0"/></radialGradient><filter id="qqCloudShadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="5"/></filter></defs>'+
   '<ellipse cx="91" cy="126" rx="54" ry="8" fill="#100817" opacity=".22" filter="url(#qqCloudShadow)"/>'+
   '<g class="qq-cloud-body"><path d="M37 105C20 101 13 88 17 73c3-12 13-20 27-21 1-19 17-33 37-31 13-18 40-18 53-1 18-1 32 13 31 30 14 5 21 17 18 31-3 15-15 24-31 24H43c-2 0-4 0-6 0Z" fill="url(#qqCloudBody)" stroke="#d8c6e8" stroke-width="2.4"/><path d="M25 79c2-10 10-17 22-18m38-37c10-7 24-7 34 1m40 29c7 4 11 11 10 19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/><path d="M32 95c13 14 33 17 58 16 26 0 47-5 60-18-8 19-28 27-58 27-28 0-49-7-60-25Z" fill="url(#qqCloudShade)" opacity=".55"/><ellipse cx="54" cy="87" rx="17" ry="10" fill="url(#qqCloudCheek)"/><ellipse cx="126" cy="87" rx="17" ry="10" fill="url(#qqCloudCheek)"/><g class="qq-cloud-face"><path class="qq-cloud-brows" d="M62 64q7-5 14 0m26 0q7-5 14 0" fill="none" stroke="#9c7aa9" stroke-width="2.2" stroke-linecap="round"/><g class="qq-cloud-eyes"><ellipse cx="69" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><ellipse cx="111" cy="76" rx="5.7" ry="8.2" fill="#49344f"/><circle cx="71" cy="73" r="2" fill="#fff"/><circle cx="113" cy="73" r="2" fill="#fff"/></g><path class="qq-cloud-mouth" d="M83 88q7 8 14 0" fill="none" stroke="#9b607e" stroke-width="2.8" stroke-linecap="round"/></g><path d="M90 10c3-5 8-5 11-1" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>'+
   '<g class="qq-cloud-arms" fill="none" stroke="#d8c6e8" stroke-width="4" stroke-linecap="round"><path class="qq-cloud-arm-left" d="M35 91q-13 3-13 15q1 5 6 4"/><path class="qq-cloud-arm-right" d="M147 91q13 3 13 15q-1 5-6 4"/></g><g class="qq-cloud-feet"><path d="M62 112q-3 10 4 11 7 0 8-8M108 114q0 9 7 9 7-1 5-10" fill="#d9c6eb" stroke="#c6afd9" stroke-width="1.5"/></g>'+
   '<g class="qq-cloud-sparkles" fill="#f5d5a5"><path d="M20 34l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M155 17l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><circle cx="151" cy="104" r="2.5"/><path d="M132 37c-5-7-13-1 0 9 13-10 5-16 0-9Z" fill="#e9a9c8"/><path d="M44 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f3d9a8"/></g></svg>'+
   '<span class="qq-cloud-caption" aria-hidden="true"></span>';
  document.body.appendChild(el);
  let context=window.__QQCloudContext||{supabase:null,userId:""};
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
  replyBubble.innerHTML='<span class="qq-cloud-reply-label">☁ Облачко</span><p class="qq-cloud-reply-text"></p><div class="qq-cloud-reply-sources"></div>';
  document.body.appendChild(replyBubble);
  let replyTimer=0;
  const showReply=(message,sources=[])=>{
   clearTimeout(replyTimer);
   panel.hidden=true;panel.setAttribute("aria-hidden","true");
   replyBubble.hidden=false;
   relocateSafely();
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
   clearTimeout(replyTimer);replyBubble.hidden=true;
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
  el.addEventListener("click",event=>{if(event.detail===0)openPanel();});
  window.QQCloudCompanion={open:openPanel,close:closePanel,hideInput,showReply,setContext(next){const updated={supabase:next?.supabase||null,userId:String(next?.userId||"")};const changed=updated.supabase!==context.supabase||updated.userId!==context.userId;context=updated;if(changed&&!panel.hidden&&window.QQQuantumAI)window.QQQuantumAI.bind(context);}};
  let idleTimer=0,moveTimer=0,captionTimer=0,drag=null,lastTap=null,petTimer=0,spinTimer=0;
  const touchReactions=["Хи-хи! Щекотно!","Пух-пух! ☁","Ой, приятно!","Хорошее настроение!","Привет-привет!"];
  function reactToPet(spun=false){
   clearTimeout(petTimer);clearTimeout(spinTimer);
   if(spun){el.classList.add("is-spun");spinTimer=setTimeout(()=>el.classList.remove("is-spun"),800)}else el.classList.remove("is-spun");
   el.classList.remove("is-sleeping","is-sleepy","is-thinking","is-worried");
   el.classList.add("is-awake","is-happy","is-petted");
   el.setAttribute("aria-label","Облачко — двойное нажатие, чтобы задать вопрос");
   say(touchReactions[Math.floor(Math.random()*touchReactions.length)]);
   petTimer=setTimeout(()=>el.classList.remove("is-happy","is-petted"),1150);
   resetIdle();
  }
  function registerTap(x,y){
   const now=Date.now();
   if(lastTap&&now-lastTap.time<=360&&Math.hypot(x-lastTap.x,y-lastTap.y)<=52){
    lastTap=null;
    openPanel();
    return;
   }
   lastTap={time:now,x,y};
   reactToPet();
  }
  const paused=()=>document.hidden||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const say=s=>{const c=el.querySelector(".qq-cloud-caption");c.textContent=s;c.classList.add("show");clearTimeout(captionTimer);captionTimer=setTimeout(()=>c.classList.remove("show"),1900)};
  let moodTimer=0;
  const setMood=mood=>{
   clearTimeout(moodTimer);
   el.classList.remove("is-awake","is-happy","is-thinking","is-worried","is-sleepy","is-sleeping");
   if(mood==="thinking"){el.classList.add("is-thinking");say("Думаю…");}
   else if(mood==="happy"){el.classList.add("is-happy");say("Готово! ☁");moodTimer=setTimeout(()=>setMood("awake"),1500);}
   else if(mood==="worried"){el.classList.add("is-worried");say("Что-то не получилось");moodTimer=setTimeout(()=>setMood("awake"),2400);}
   else el.classList.add("is-awake");
  };
  window.QQCloudCompanion.setMood=setMood;
  const sleepy=()=>{if(!panel.hidden){resetIdle();return}el.classList.remove("is-awake","is-happy","is-thinking","is-worried");el.classList.add("is-sleepy");say("Пора отдохнуть…");clearTimeout(window.__qqCloudSleepTimer);window.__qqCloudSleepTimer=setTimeout(()=>{el.classList.remove("is-sleepy");el.classList.add("is-sleeping");el.setAttribute("aria-label","Облачко спит")},18000)};
  const wake=(talk=true)=>{el.classList.remove("is-sleeping","is-sleepy","is-thinking","is-worried");el.classList.add("is-awake");el.setAttribute("aria-label","Облачко — коснись, чтобы поиграть");if(talk)say("Привет! ☁");resetIdle()};
  function resetIdle(){clearTimeout(idleTimer);clearTimeout(window.__qqCloudSleepTimer);idleTimer=setTimeout(sleepy,42000)}
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function safeSpot(x,y,w,h){const blockers=document.querySelectorAll(".scanword-board,.nav,.clue-popup,.keyboard,.modal,.modal-content,.qq-cloud-chat-panel,.qq-cloud-reply,.btn,button:not(#qq-cloud-companion),a,input,textarea,select,[role=button]");for(const node of blockers){const r=node.getBoundingClientRect();if(r.width&&r.height&&x<r.right+8&&x+w>r.left-8&&y<r.bottom+8&&y+h>r.top-8)return false}return true}
  function findSafeSpot(){const w=el.offsetWidth||88,h=el.offsetHeight||76;for(let y=Math.max(72,innerHeight-h-82);y>=72;y-=18){for(let x=Math.max(12,innerWidth-w-12);x>=12;x-=18){if(safeSpot(x,y,w,h))return{x,y}}}return null}
  function relocateSafely(){const spot=findSafeSpot();if(!spot)return;el.style.left=spot.x+"px";el.style.top=spot.y+"px"}
  function wander(){
   if(paused()||drag||el.classList.contains("is-sleeping")||el.classList.contains("is-sleepy"))return;
   const pad=14,w=el.offsetWidth||88,h=el.offsetHeight||76,maxX=Math.max(pad,innerWidth-w-pad),maxY=Math.max(72,innerHeight-h-84);
   const x=clamp(Number.parseFloat(el.style.left)||maxX,pad,maxX),y=clamp(Number.parseFloat(el.style.top)||maxY,72,maxY);
   for(let i=0;i<12;i++){const nx=clamp(x+(Math.random()-.5)*Math.min(170,innerWidth*.3),pad,maxX),ny=clamp(y+(Math.random()-.5)*Math.min(110,innerHeight*.2),72,maxY);if(safeSpot(nx,ny,w,h)){el.style.left=nx+"px";el.style.top=ny+"px";return}}
  }
  function schedule(){clearInterval(moveTimer);moveTimer=setInterval(wander,11000)}
  el.addEventListener("pointerdown",e=>{if(e.button!==0&&e.pointerType==="mouse")return;drag={x:e.clientX,y:e.clientY,left:el.offsetLeft,top:el.offsetTop,moved:false,dragged:false};el.setPointerCapture?.(e.pointerId);wake(false)});
  el.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y,distance=Math.hypot(dx,dy);if(distance>9)drag.moved=true;if(distance>42)drag.dragged=true;if(drag.dragged){el.style.left=clamp(drag.left+dx,8,innerWidth-el.offsetWidth-8)+"px";el.style.top=clamp(drag.top+dy,65,innerHeight-el.offsetHeight-70)+"px"}});
  el.addEventListener("pointerup",e=>{if(!drag)return;const gesture=drag;drag=null;if(gesture.dragged){reactToPet(true);resetIdle();return}if(gesture.moved){reactToPet();return}registerTap(e.clientX,e.clientY);resetIdle()});
  el.addEventListener("pointercancel",()=>{drag=null;lastTap=null;resetIdle()});
  document.addEventListener("visibilitychange",()=>{el.classList.toggle("is-paused",document.hidden);if(!document.hidden){schedule();resetIdle()}else clearInterval(moveTimer)});
  window.addEventListener("resize",()=>{el.style.left=clamp(el.offsetLeft,8,innerWidth-el.offsetWidth-8)+"px";el.style.top=clamp(el.offsetTop,65,innerHeight-el.offsetHeight-70)+"px"});
  el.style.left=Math.max(10,innerWidth-(el.offsetWidth||90)-22)+"px";el.style.top=Math.max(76,innerHeight-(el.offsetHeight||76)-120)+"px";
  relocateSafely();
  const appRoot=document.getElementById("app");
  if(appRoot&&window.MutationObserver){let layoutTimer=0;const layoutObserver=new MutationObserver(()=>{clearTimeout(layoutTimer);layoutTimer=setTimeout(relocateSafely,180)});layoutObserver.observe(appRoot,{childList:true,subtree:true,attributes:true,attributeFilter:["class","style","hidden","aria-hidden"]})}
  resetIdle();schedule();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();