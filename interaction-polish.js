/* QQCross touch feedback and restrained interface sounds. */
(function(){
  "use strict";
  if(window.__QQ_INTERACTION_POLISH__)return;
  window.__QQ_INTERACTION_POLISH__=true;
  const selector='button:not(:disabled),[role="button"],.scan-cell,.wordle-key,.letter-key';
  document.addEventListener("click",function(event){
    const target=event.target instanceof Element?event.target.closest(selector):null;
    if(!target||target.closest("[data-qq-sound='off']"))return;
    if(target.matches("button:disabled,[aria-disabled='true'],.wordle-key,.letter-key,.scan-cell.cell"))return;
    const kind=target.matches("[data-tab]")?"navigate":target.matches(".scan-cell")?"select":target.matches(".wordle-key,.letter-key")?"letter":"tap";
    window.QQAudio?.play(kind);
  },{passive:true});
})();
