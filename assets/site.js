document.querySelectorAll('.mobilemenu a').forEach(a=>a.addEventListener('click',()=>a.closest('details')?.removeAttribute('open')));

/* Pure informational state: promotional and launch banners removed. */
(()=>{
  document.querySelectorAll("[data-launch-offer]").forEach(el => el.remove());
})();

/* Informational preview: no account or payment scripts. */
/* Keep native disclosure state and keyboard focus consistent with Commander. */
(function(){
  const selector='details.mobilemenu,details.lang-picker';
  document.querySelectorAll(selector).forEach(p=>{
    const summary=p.querySelector('summary');
    const sync=()=>summary?.setAttribute('aria-expanded',String(p.open));
    sync();
    p.addEventListener('toggle',sync);
  });
  document.addEventListener('click',e=>{
    document.querySelectorAll('details.mobilemenu[open],details.lang-picker[open]').forEach(p=>{
      if(!p.contains(e.target))p.removeAttribute('open');
    });
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    const open=[...document.querySelectorAll('details.mobilemenu[open],details.lang-picker[open]')];
    const p=open.find(el=>el.contains(document.activeElement));
    if(!p)return;
    e.preventDefault();
    p.removeAttribute('open');
    p.querySelector('summary')?.focus();
  });
})();
