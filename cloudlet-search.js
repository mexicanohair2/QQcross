(() => {
  "use strict";
  const API = "https://quantum-ai-chat-api.qq-ai-cloud.workers.dev";
  const SITES = [
    {id:"wikipedia-ru",label:"Википедия",category:"Справка",url:"https://ru.wikipedia.org/"},
    {id:"wiktionary-ru",label:"Викисловарь",category:"Справка",url:"https://ru.wiktionary.org/"},
    {id:"khan-academy",label:"Khan Academy",category:"Обучение",url:"https://www.khanacademy.org/"},
    {id:"phet",label:"PhET",category:"Обучение",url:"https://phet.colorado.edu/"},
    {id:"openstax",label:"OpenStax",category:"Обучение",url:"https://openstax.org/"},
    {id:"mdn",label:"MDN",category:"Технологии",url:"https://developer.mozilla.org/"},
    {id:"github-docs",label:"GitHub Docs",category:"Технологии",url:"https://docs.github.com/"}
  ];
  const state={supabase:null,userId:"",busy:false,selected:[],query:"",results:[],error:"",searched:false};
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function markup(){
    return `<section class="qq-cloudlet" aria-label="Поиск Cloudlet">
      <header class="qq-cloudlet-head"><div><h2>Cloudlet</h2><p>Поиск по интернету и полезным источникам</p></div><span class="qq-cloudlet-state">Поиск</span></header>
      <form class="qq-cloudlet-form" id="qqCloudletForm" role="search">
        <span aria-hidden="true">⌕</span><input id="qqCloudletQuery" type="search" maxlength="240" autocomplete="off" placeholder="Что хочешь найти?" aria-label="Поисковый запрос"><button type="submit" id="qqCloudletSubmit">Найти</button>
      </form>
      <div class="qq-cloudlet-label">Быстрый доступ</div><div class="qq-cloudlet-chips" id="qqCloudletChips"></div>
      <div class="qq-cloudlet-label qq-cloudlet-scope-label">Искать только на выбранных сайтах</div>
      <div class="qq-cloudlet-message" id="qqCloudletMessage" role="status">Введи запрос или открой нужный источник.</div>
      <div class="qq-cloudlet-results" id="qqCloudletResults"></div>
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
      article.append(link,domain,snippet);host.append(article);
    }
  }
  function setMessage(message,kind=""){const node=el("qqCloudletMessage");if(node){node.textContent=message;node.dataset.state=kind;}}
  async function search(){
    const input=el("qqCloudletQuery"),query=input?.value.trim()||"";
    if(!query||state.busy)return;
    if(!state.supabase||!state.userId||state.userId.startsWith("local-")){setMessage("Для поиска войди в аккаунт QQCross.","warning");return;}
    state.query=query;state.busy=true;state.results=[];renderResults();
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
      state.results=Array.isArray(data.results)?data.results:[];
      setMessage(state.results.length?"Найдено источников: "+state.results.length:"По этому запросу ничего не найдено.",state.results.length?"ready":"");
      renderResults();
    }catch(error){setMessage(error?.name==="AbortError"?"Поиск занял слишком много времени. Попробуй ещё раз.":(error.message||"Не удалось выполнить поиск."),"warning");}
    finally{state.busy=false;if(button){button.disabled=false;button.textContent="Найти";}}
  }
  function bind(context){
    state.supabase=context?.supabase||null;state.userId=String(context?.userId||"");
    renderChips();
    const form=el("qqCloudletForm");if(form&&!form.dataset.bound){form.dataset.bound="1";form.addEventListener("submit",event=>{event.preventDefault();search();});}
    const input=el("qqCloudletQuery");if(input){input.value=state.query;}
    renderResults();
  }
  window.QQCloudlet={markup,bind,prefill(value){state.query=String(value||"").slice(0,240);const input=el("qqCloudletQuery");if(input)input.value=state.query;}};
})();