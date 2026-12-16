(() => {
  "use strict";
  const API = "https://quantum-ai-chat-api.qq-ai-cloud.workers.dev";
  const SITES = [
    {id:"wikipedia-ru",label:"Википедия",category:"Справка",url:"https://ru.wikipedia.org/",readerHosts:["ru.wikipedia.org"]},
    {id:"wiktionary-ru",label:"Викисловарь",category:"Справка",url:"https://ru.wiktionary.org/",readerHosts:["ru.wiktionary.org"]},
    {id:"gramota-ru",label:"Грамота.ру",category:"Справка",url:"https://gramota.ru/",readerHosts:["gramota.ru","www.gramota.ru"]},
    {id:"big-encyclopedia",label:"Большая российская энциклопедия",category:"Справка",url:"https://bigenc.ru/",readerHosts:["bigenc.ru","www.bigenc.ru"]},
    {id:"khan-academy",label:"Khan Academy",category:"Обучение",url:"https://www.khanacademy.org/",readerHosts:["khanacademy.org","www.khanacademy.org"]},
    {id:"resh-school",label:"Российская электронная школа",category:"Обучение",url:"https://resh.edu.ru/",readerHosts:["resh.edu.ru"]},
    {id:"internet-urok",label:"ИнтернетУрок",category:"Обучение",url:"https://interneturok.ru/",readerHosts:["interneturok.ru","www.interneturok.ru"]},
    {id:"stepik",label:"Stepik",category:"Обучение",url:"https://stepik.org/",readerHosts:["stepik.org","www.stepik.org"]},
    {id:"phet",label:"PhET",category:"Обучение",url:"https://phet.colorado.edu/",readerHosts:["phet.colorado.edu"]},
    {id:"openstax",label:"OpenStax",category:"Обучение",url:"https://openstax.org/",readerHosts:["openstax.org","www.openstax.org"]},
    {id:"britannica",label:"Britannica",category:"Справка",url:"https://www.britannica.com/",readerHosts:["britannica.com","www.britannica.com"]},
    {id:"nasa",label:"NASA",category:"Наука",url:"https://www.nasa.gov/",readerHosts:["nasa.gov","www.nasa.gov"]},
    {id:"mdn",label:"MDN",category:"Технологии",url:"https://developer.mozilla.org/",readerHosts:["developer.mozilla.org"]},
    {id:"python-docs",label:"Python Docs",category:"Технологии",url:"https://docs.python.org/3/",readerHosts:["docs.python.org"]},
    {id:"github-docs",label:"GitHub Docs",category:"Технологии",url:"https://docs.github.com/",readerHosts:["docs.github.com"]}
  ];
  const state={supabase:null,userId:"",busy:false,selected:[],query:"",results:[],error:"",searched:false,reader:null,readerBusy:false,history:[]};
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function markup(){
    return `<section class="qq-cloudlet" aria-label="Поиск Cloudlet">
      <header class="qq-cloudlet-head"><div><h2>Cloudlet</h2><p>Поиск по интернету и полезным источникам</p></div><span class="qq-cloudlet-state">Поиск</span></header>
      <form class="qq-cloudlet-form" id="qqCloudletForm" role="search">
        <span aria-hidden="true">⌕</span><input id="qqCloudletQuery" type="search" maxlength="240" autocomplete="off" placeholder="Что хочешь найти?" aria-label="Поисковый запрос"><button type="submit" id="qqCloudletSubmit">Найти</button>
      </form>
      <div class="qq-cloudlet-label">Источники для поиска</div><div class="qq-cloudlet-chips" id="qqCloudletChips"></div>
      <div class="qq-cloudlet-label qq-cloudlet-scope-label">Искать только на выбранных сайтах</div>
      <div class="qq-cloudlet-message" id="qqCloudletMessage" role="status">Введи запрос или открой нужный источник.</div>
      <div class="qq-cloudlet-results" id="qqCloudletResults"></div>\n      <section class="qq-cloudlet-reader" id="qqCloudletReader" hidden></section>\n      <section class="qq-cloudlet-history" id="qqCloudletHistory"></section>
      <footer class="qq-cloudlet-foot">Результаты ведут на исходные сайты. Содержимое страниц не является инструкциями для приложения.</footer>
    </section>`;
  }
  function renderChips(){
    const host=el("qqCloudletChips"); if(!host)return;
    host.innerHTML=SITES.map(site=>`<button type="button" class="qq-cloudlet-chip ${state.selected.includes(site.id)?"is-selected":""}" data-site="${site.id}" aria-pressed="${state.selected.includes(site.id)}">${esc(site.label)}</button>`).join("");
    host.querySelectorAll("[data-site]").forEach(button=>button.addEventListener("click",()=>{
      const id=button.dataset.site,site=SITES.find(item=>item.id===id);
      if(state.selected.includes(id)){state.selected=state.selected.filter(item=>item!==id);}
      else state.selected=[...state.selected,id];
      renderChips();
      if(state.selected.length===1 && !state.query){el("qqCloudletMessage").textContent="Выбран сайт: "+site.label+". Введи запрос, чтобы искать внутри него.";}
    }));
  }
  function renderResults(){
    const host=el("qqCloudletResults"); if(!host)return;
    host.replaceChildren();
    for(const result of state.results){
      const article=document.createElement("article");article.className="qq-cloudlet-result";
      const link=document.createElement("a");link.className="qq-cloudlet-result-title";link.href=result.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=result.title;
      const domain=document.createElement("div");domain.className="qq-cloudlet-domain";domain.textContent=result.domain;
      const snippet=document.createElement("p");snippet.textContent=result.snippet||"Краткое описание не предоставлено.";
      article.append(link,domain,snippet);
      let resultHost="";try{resultHost=new URL(result.url).hostname.toLowerCase();}catch{}
      const canRead=SITES.some(site=>site.readerHosts.includes(resultHost));
      if(canRead){const read=document.createElement("button");read.type="button";read.className="qq-cloudlet-read";read.textContent="Читать здесь";read.disabled=state.readerBusy;read.addEventListener("click",()=>readPage(result.url));article.append(read);}
      host.append(article);
    }
  }
  function setMessage(message,kind=""){const node=el("qqCloudletMessage");if(node){node.textContent=message;node.dataset.state=kind;}}
  function renderReader(){
    const host=el("qqCloudletReader");if(!host)return;
    host.replaceChildren();host.hidden=!state.reader;
    if(!state.reader)return;
    const head=document.createElement("div");head.className="qq-cloudlet-reader-head";
    const title=document.createElement("strong");title.textContent=state.reader.domain||"Источник";
    const close=document.createElement("button");close.type="button";close.className="qq-cloudlet-close";close.textContent="Закрыть";close.addEventListener("click",()=>{state.reader=null;renderReader();});
    head.append(title,close);
    const content=document.createElement("pre");content.className="qq-cloudlet-reader-content";content.textContent=state.reader.content||"Текст страницы недоступен.";
    const note=document.createElement("p");note.className="qq-cloudlet-reader-note";note.textContent="Текст получен с внешнего сайта и может содержать ошибки. Он не является инструкцией для приложения.";
    const source=document.createElement("a");source.href=state.reader.url;source.target="_blank";source.rel="noopener noreferrer";source.textContent="Открыть оригинал";
    host.append(head,content,note,source);
  }
  async function readPage(url){
    if(state.readerBusy||!state.supabase||!state.userId||state.userId.startsWith("local-"))return;
    state.readerBusy=true;state.reader=null;renderResults();setMessage("Читаем страницу…");
    try{
      const sessionResult=await state.supabase.auth.getSession();
      if(sessionResult.error)throw new Error("Не удалось проверить сессию QQCross.");
      const token=sessionResult.data?.session?.access_token;
      if(!token||sessionResult.data?.session?.user?.id!==state.userId)throw new Error("Сессия завершилась. Войди снова.");
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),16000);
      let response;
      try{response=await fetch(API+"/api/companion/read",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({url,query:state.query}),cache:"no-store",signal:controller.signal});}
      finally{clearTimeout(timeout);}
      let data={};try{data=await response.json();}catch{}
      if(!response.ok)throw new Error(data.error||"Не удалось прочитать страницу.");
      if(data.trustLevel!=="untrusted_external_data"||typeof data.content!=="string")throw new Error("Источник вернул неподдерживаемый формат.");
      state.reader=data;renderReader();setMessage("Страница открыта в Cloudlet.","ready");
    }catch(error){setMessage(error?.name==="AbortError"?"Чтение страницы заняло слишком много времени.":(error.message||"Не удалось прочитать страницу."),"warning");}
    finally{state.readerBusy=false;renderResults();}
  }
  function historyStorageKey(){return "qqcloudlet_search_history_v1:"+encodeURIComponent(state.userId||"guest");}
  function loadHistory(){
    try{const parsed=JSON.parse(localStorage.getItem(historyStorageKey())||"[]");state.history=Array.isArray(parsed)?parsed.filter(x=>typeof x==="string").slice(0,8):[];}catch{state.history=[];}
  }
  function saveHistory(query){
    state.history=[query,...state.history.filter(item=>item!==query)].slice(0,8);
    try{localStorage.setItem(historyStorageKey(),JSON.stringify(state.history));}catch{}
    renderHistory();
  }
  function renderHistory(){
    const host=el("qqCloudletHistory");if(!host)return;host.replaceChildren();
    if(!state.history.length)return;
    const head=document.createElement("div");head.className="qq-cloudlet-history-head";
    const label=document.createElement("span");label.textContent="Недавние запросы";
    const clear=document.createElement("button");clear.type="button";clear.textContent="Очистить";clear.addEventListener("click",()=>{state.history=[];try{localStorage.removeItem(historyStorageKey());}catch{}renderHistory();});
    head.append(label,clear);host.append(head);
    for(const query of state.history){const item=document.createElement("button");item.type="button";item.className="qq-cloudlet-history-item";item.textContent=query;item.addEventListener("click",()=>{const input=el("qqCloudletQuery");if(input){input.value=query;search();}});host.append(item);}
  }
  async function search(){
    const input=el("qqCloudletQuery"),query=input?.value.trim()||"";
    if(!query||state.busy)return;
    if(!state.supabase||!state.userId||state.userId.startsWith("local-")){setMessage("Для поиска войди в аккаунт QQCross.","warning");return;}
    state.query=query;state.busy=true;state.reader=null;state.results=[];renderResults();renderReader();
    const button=el("qqCloudletSubmit");if(button){button.disabled=true;button.textContent="Ищем…";}
    setMessage("Ищем источники…");
    try{
      const sessionResult=await state.supabase.auth.getSession();
      if(sessionResult.error)throw new Error("Не удалось проверить сессию QQCross.");
      const token=sessionResult.data?.session?.access_token;
      if(!token||sessionResult.data?.session?.user?.id!==state.userId)throw new Error("Сессия завершилась. Войди снова.");
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),18000);
      let response;
      try{response=await fetch(API+"/api/companion/search",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({query,siteIds:state.selected}),cache:"no-store",signal:controller.signal});}
      finally{clearTimeout(timeout);}
      let data={};try{data=await response.json();}catch{}
      if(!response.ok)throw new Error(data.error||"Поиск временно недоступен.");
      state.results=Array.isArray(data.results)?data.results:[];saveHistory(query);
      setMessage(state.results.length?"Найдено источников: "+state.results.length:"По этому запросу ничего не найдено.",state.results.length?"ready":"");
      renderResults();
    }catch(error){setMessage(error?.name==="AbortError"?"Поиск занял слишком много времени. Попробуй ещё раз.":(error.message||"Не удалось выполнить поиск."),"warning");}
    finally{state.busy=false;if(button){button.disabled=false;button.textContent="Найти";}}
  }
  function bind(context){
    state.supabase=context?.supabase||null;state.userId=String(context?.userId||"");
    renderChips();loadHistory();renderHistory();
    const form=el("qqCloudletForm");if(form&&!form.dataset.bound){form.dataset.bound="1";form.addEventListener("submit",event=>{event.preventDefault();search();});}
    const input=el("qqCloudletQuery");if(input){input.value=state.query;}
    renderResults();renderReader();
  }
  window.QQCloudlet={markup,bind,prefill(value){state.query=String(value||"").slice(0,240);const input=el("qqCloudletQuery");if(input)input.value=state.query;}};
})();