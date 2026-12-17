document.querySelectorAll('.mobilemenu a').forEach(a=>a.addEventListener('click',()=>a.closest('details')?.removeAttribute('open')));
document.querySelectorAll('.lang-picker,.mobilemenu').forEach(p=>{const s=p.querySelector('summary');const sync=()=>s?.setAttribute('aria-expanded',String(p.open));sync();p.addEventListener('toggle',sync);});
document.addEventListener('click',e=>{document.querySelectorAll('.lang-picker[open],.mobilemenu[open]').forEach(p=>{if(!p.contains(e.target))p.removeAttribute('open');});});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented)return;
  const open=[...document.querySelectorAll('details.lang-picker[open],details.mobilemenu[open]')];
  const p=open.find(el=>el.contains(document.activeElement));
  if(!p)return;
  e.preventDefault();
  p.removeAttribute('open');
  p.querySelector('summary')?.focus();
});
