export function installSearchlightUI(lighting,notify) {
  const byId=id=>document.getElementById(id);
  const world=byId('world');
  const stylesheet=document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href=new URL('./searchlight.css',import.meta.url).href;
  document.head.append(stylesheet);

  const menu=document.createElement('button');
  menu.id='searchlight-choice';menu.type='button';
  const heading=document.createElement('strong'),rating=document.createElement('small'),key=document.createElement('kbd');
  rating.textContent='1,000 lm · 2,000 cd';key.textContent='L';
  menu.append(heading,rating,key);
  byId('torch-output').after(menu);
  const hud=document.createElement('button');
  hud.id='flight-searchlight';hud.type='button';hud.hidden=true;
  const label=document.createElement('span');
  hud.append(label,key.cloneNode(true));
  document.querySelector('nav[aria-label="Movement mode"]').before(hud);

  function sync() {
    const flying=world.dataset.mode==='fly',enabled=lighting.searchlightEnabled;
    const state=enabled?'on':'off';
    menu.disabled=!flying;
    menu.setAttribute('aria-pressed',String(flying&&enabled));
    heading.textContent=flying?'Flight searchlight · '+state:'Flight searchlight · Fly only';
    hud.hidden=!flying;hud.setAttribute('aria-pressed',String(enabled));
    hud.setAttribute('aria-label','Flight searchlight');
    label.textContent='Searchlight '+state;
    menu.title=hud.title=flying?'Toggle flight searchlight (L)':'Available in Fly mode';
  }
  function toggle() {
    if(world.dataset.mode!=='fly')return;
    const on=lighting.toggleSearchlight();
    sync();
    notify?.(on?'Flight searchlight on · 1,000 lm':'Flight searchlight off');
  }
  menu.addEventListener('click',toggle);hud.addEventListener('click',toggle);
  window.addEventListener('keydown',event=>{
    if(event.code!=='KeyL'||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||
      document.querySelector('dialog[open]')||world.dataset.mode!=='fly'||
      event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    event.preventDefault();
    if(!event.repeat)toggle();
  });
  new MutationObserver(sync).observe(world,{attributes:true,attributeFilter:['data-mode']});
  sync();
}
