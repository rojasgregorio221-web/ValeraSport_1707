(()=>{
'use strict';
const active = new WeakMap();
const reduceEffects = window.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (prefers-reduced-motion: reduce), (forced-colors: active)');

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function capsule(ctx, x, y, width, height) {
  const radius = Math.min(width, height) / 2;
  ctx.fillRect(x + radius, y, width - 2 * radius, height);
  ellipse(ctx, x + radius, y + height / 2, radius, height / 2);
  ellipse(ctx, x + width - radius, y + height / 2, radius, height / 2);
}

function bridge(ctx, from, to, y, left, right, neck) {
  const pull = (to - from) * .49;
  ctx.beginPath();
  ctx.moveTo(from, y - left);
  ctx.bezierCurveTo(from + pull, y - neck, to - pull, y - neck, to, y - right);
  ctx.lineTo(to, y + right);
  ctx.bezierCurveTo(to - pull, y + neck, from + pull, y + neck, from, y + left);
  ctx.closePath();
  ctx.fill();
}

function finishDockDrop(nav) {
  active.get(nav)?.();
}

function drawDockDrop(nav, marker, from, to, slide, duration) {
  if (reduceEffects?.matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'dock-drop';
  canvas.setAttribute('aria-hidden', 'true');
  const mask = document.createElement('canvas');
  const surface = canvas.getContext('2d');
  const ctx = mask.getContext('2d');
  if (!surface || !ctx || typeof ctx.ellipse !== 'function') return;
  const width = nav.clientWidth;
  const height = nav.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = mask.width = Math.ceil(width * ratio);
  canvas.height = mask.height = Math.ceil(height * ratio);
  ctx.scale(canvas.width / width, canvas.height / height);
  surface.scale(canvas.width / width, canvas.height / height);

  const style = getComputedStyle(marker);
  const glass = ctx.createLinearGradient(0, 0, 0, height);
  const rim = style.getPropertyValue('--dock-drop-rim').trim();
  glass.addColorStop(0, '#fffefdc9');
  glass.addColorStop(.45, '#aee7ff66');
  glass.addColorStop(1, '#52b7ec8f');
  const origin = from.left + from.width / 2;
  const direction = Math.sign(to.left + to.width / 2 - origin) || 1;
  let frame;
  const finish = () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    marker.classList.remove('tab-indicator-moving');
    if (active.get(nav) === finish) active.delete(nav);
  };

  function paint() {
    if (!canvas.isConnected) return finish();
    const progress = Math.max(0, Math.min(1, Number(slide.currentTime || 0) / duration));
    if (progress >= 1 || reduceEffects?.matches) return finish();
    const box = canvas.getBoundingClientRect();
    const body = marker.getBoundingClientRect();
    const x = body.left - box.left;
    const y = body.top - box.top;
    const centerY = y + body.height / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff';
    capsule(ctx, x, y, body.width, body.height);

    // La gota anterior se contrae mientras se estrecha la unión con la pastilla.
    if (progress < .74) {
      const pull = Math.abs(body.left + body.width / 2 - origin);
      const radius = from.height / 2 * Math.pow(1 - progress / .74, .85);
      const tail = origin - box.left + direction * Math.min(pull * .12, 12);
      ellipse(ctx, tail, centerY, radius, radius);
      const start = tail + direction * radius * .6;
      const end = direction > 0 ? x + body.height * .18 : x + body.width - body.height * .18;
      const span = (end - start) * direction;
      const neck = 6 * (1 - progress / .48);
      if (span > 0 && span < 70 && neck > 0) {
        bridge(ctx, start, end, centerY, radius * .68, body.height * .28, neck);
      }
    }

    // Un solo borde para toda la silueta evita líneas internas donde el vidrio se une.
    surface.globalCompositeOperation = 'source-over';
    surface.clearRect(0, 0, width, height);
    for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      surface.drawImage(mask, dx, dy, width, height);
    }
    surface.globalCompositeOperation = 'destination-out';
    surface.drawImage(mask, 0, 0, width, height);
    surface.globalCompositeOperation = 'source-in';
    surface.fillStyle = rim;
    surface.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, width, height);
    surface.globalCompositeOperation = 'source-over';
    surface.drawImage(mask, 0, 0, width, height);
    frame = requestAnimationFrame(paint);
  }

  active.set(nav, finish);
  nav.prepend(canvas);
  marker.classList.add('tab-indicator-moving');
  paint();
  slide.finished.then(() => {
    if (active.get(nav) === finish) finish();
  }, () => {
    if (active.get(nav) === finish) finish();
  });
}

const vista = document.currentScript.dataset.vista;
const panel = vista === 'admin';
if(panel && !window.VS) return;
const $ = id => document.getElementById(id);
const icon = name => '<i aria-hidden="true" class="vico i-'+name+'"></i>';
const choices = panel ? [
 ['inicio','Inicio','house'],['fisica','Vender','shopping-bag'],['ventas','Ventas','receipt'],
 ['cobros','Cashea','credit-card'],['menu','Menú','layout-grid']
] : [
 ['index','Inicio','house'],['catalogo','Catálogo','shirt'],['carrito','Carrito','shopping-bag'],
 ['pedido','Mi pedido','package'],['cuenta','Mi cuenta','user-round']
];
const dock = document.createElement('nav');
dock.className='bottom-nav';
dock.setAttribute('aria-label',panel?'Navegación del panel':'Tienda');
dock.innerHTML='<div class="nav-inner">'+choices.map(([k,name,glyph])=>
  '<button type="button" data-go="'+k+'"><span class="tab-icon">'+icon(glyph)+'</span><span>'+name+'</span></button>').join('')+'</div>';
document.body.append(dock);
const nav=dock.firstChild, marker=document.createElement('span');
marker.className='tab-indicator';
marker.setAttribute('aria-hidden','true');
function select(k){
  const button=nav.querySelector('[data-go="'+k+'"]');
  if(!button || button===marker.parentNode) return;
  finishDockDrop(nav);
  const from=marker.getBoundingClientRect();
  marker.getAnimations?.().forEach(a=>a.cancel());
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
  button.setAttribute('aria-current','page');
  button.prepend(marker);
  const to=marker.getBoundingClientRect();
  if(!from.width || !to.width || reduceEffects?.matches || !marker.animate) return;
  const motion=marker.animate([{transform:'translateX('+(from.left-to.left)+'px)'},{transform:'none'}],
    {duration:420,easing:'cubic-bezier(.22,.8,.19,1)'});
  drawDockDrop(nav,marker,from,to,motion,420);
}
dock.addEventListener('click',e=>{
  const key=e.target.closest('button')?.dataset.go;
  if(!key) return;
  if(!panel){
    if(key===vista) window.scrollTo({top:0,behavior:reduceEffects?.matches?'instant':'smooth'});
    else if(key==='cuenta' && typeof window.clicBotonCuenta==='function') window.clicBotonCuenta();
    else location.assign(key==='index'?'/':'/'+key);
  } else if(key==='menu') VS.lateral(true);
  else if(key===pantallaAccionAbierta) $(PANELES_ACCION[key].form).scrollTo(0,0);
  else VS.ir(key);
});
if(!panel){
  select(vista);
  const icons={'fa-bag-shopping':'shopping-bag','fa-receipt':'receipt','fa-user':'user-round','fa-qrcode':'qr','fa-whatsapp':'mail','fa-lock':'lock-keyhole'};
  for(const i of document.querySelectorAll('.barra .boton-icono i,#pantallaSinSesion i.fa-lock, #heroContenido i.fa-qrcode')){
    const cls=Object.keys(icons).find(k=>i.classList.contains(k));
    if(cls && cls!=='fa-whatsapp')i.classList.add('vico','i-'+icons[cls]);
  }
  return;
}

// Inicio. Conserva el resumen completo dentro de Ventas.
const root=$('panelPrincipal'), header=root.querySelector('header');
const daily=root.querySelector('section.panel');
$('vistaVentas').append(daily);
daily.classList.remove('entra');
daily.id='vsDiario';
const summary=document.createElement('details');
summary.className='vs-summary';
summary.innerHTML='<summary>Vendido hoy · Sin Cashea</summary>';
daily.before(summary);
summary.append(daily);
daily.querySelector('.rotulo').hidden=true;
const main=document.createElement('main');
main.id='vsInicio';
main.innerHTML='<div class="vs-date">'+icon('calendar-days')+'<span id="vsFecha"></span></div>'+
 '<div class="vs-heading"><h1>Inicio</h1><button data-ir="escanear" class="vs-scan">'+icon('scan-line')+'Escanear</button></div>'+
 '<div class="vs-grid"><div class="vs-hero"><div class="vs-orbit" aria-hidden="true"><b>'+icon('sparkles')+'</b></div></div>'+
 '<section class="vs-quick"><span class="vs-bag">'+icon('shopping-bag')+'</span><div><h2>Vender en la tienda</h2><p>Agrega prendas y registra el pago.</p></div>'+
 '<button class="btn-marca" data-ir="fisica">'+icon('plus')+' Nueva venta</button></section></div>'+
 '<h2 class="vs-label">Accesos rápidos</h2><div class="vs-links">'+
 [['pedidos','Pedidos','package'],['inventario','Inventario','shirt'],['fiados','Fiado','users'],['gastos','Gastos','wallet']].map(([key,name,glyph])=>
 '<button data-ir="'+key+'"><span>'+icon(glyph)+'</span>'+name+'<small id="vs-count-'+key+'"></small>'+icon('chevron-right')+'</button>').join('')+'</div>';
header.after(main);
main.querySelector('.vs-hero').prepend($('vsMensaje'));
main.addEventListener('click',e=>{const b=e.target.closest('[data-ir]');if(b) VS.ir(b.dataset.ir)});
header.querySelector('.marca').insertAdjacentHTML('beforebegin','<span class="vs-sign" aria-hidden="true"></span>');
const exit=header.querySelector('[onclick*="cerrarSesion"]');
exit.setAttribute('aria-label','Salir del sistema');exit.title='Salir del sistema';
exit.innerHTML=icon('log-out');
$('btnVerClave').addEventListener('click',()=>{
  const field=$('inputPassword'),show=field.type==='password';
  field.type=show?'text':'password';
  $('iconoVerClave').className='fa-solid '+(show?'fa-eye-slash':'fa-eye');
  $('btnVerClave').title=show?'Ocultar la clave':'Mostrar la clave';
});
function updateHome(){
  const d=new Intl.DateTimeFormat('es-VE',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Caracas'}).format(new Date());
  $('vsFecha').textContent=d[0].toUpperCase()+d.slice(1);
  for(const [key,id] of [['pedidos','vsBadgePed'],['fiados','vsBadgeFia']]){
    const n=Number($(id).textContent);$('vs-count-'+key).textContent=n>0?String(n):'';
  }
}
updateHome();document.addEventListener('vs:inicio',updateHome);
const side=$('vsLateral');
side.inert=true;
let lastFocus;
const oldMenu=VS.lateral;
VS.lateral=function(open){
  if(open)lastFocus=document.activeElement;
  if(!open && side.contains(document.activeElement))lastFocus?.focus({preventScroll:true});
  side.inert=!open;
  oldMenu(open);
  if(open){$('vsCerrar').focus({preventScroll:true});select('menu')}
  else sync();
};
side.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const buttons=Array.from(side.querySelectorAll('button')).filter(b=>b.offsetWidth);
  const edge=e.shiftKey?buttons[0]:buttons.at(-1);
  if(document.activeElement===edge){e.preventDefault();(e.shiftKey?buttons.at(-1):buttons[0]).focus();}
});
function sync(){
  const key=pantallaAccionAbierta||'inicio';
  select(['precios','cobros'].includes(key)?'cobros':choices.some(c=>c[0]===key)?key:'menu');
  side.querySelectorAll('[data-k]').forEach(b=>{
    if(b.dataset.k===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  
}
document.addEventListener('vs:vista',sync);
sync();
new MutationObserver(()=>{
  const off=root.classList.contains('hidden');
  dock.hidden=off;
  if(off){VS.lateral(false);$('vsConfirm')?.close();$('avisoNovedad')?.remove();}
  else sync();
}).observe(root,{attributes:true,attributeFilter:['class']});
dock.hidden=root.classList.contains('hidden');
for(const key of ['cobros','precios']){
  const body=$('vs-'+key).querySelector('.pantalla-cuerpo');
  const tabs=document.createElement('nav');tabs.className='vs-tabs';tabs.setAttribute('aria-label','Cashea');
  for(const [k,name,glyph] of [['cobros','Cobros Cashea','wallet'],['precios','Lista de precios','tag']]){
    const b=document.createElement('button');b.type='button';b.innerHTML=icon(glyph)+name;
    if(k===key)b.setAttribute('aria-current','page');else b.onclick=()=>VS.ir(k);
    tabs.append(b);
  }
  body.prepend(tabs);
}
const sale=$('formularioFisica').querySelector('.pantalla-cuerpo');
sale.querySelector('details.group').open=true;
const left=document.createElement('div'),right=document.createElement('div');
left.className='vs-add';right.className='vs-pay';
for(const n of [...sale.children]){
  (n.matches('[onclick*="abrirScannerVenta"],details.group,.vsv-hint,#carritoFisicaContenedor')?left:right).append(n);
}
sale.append(left,right);
const pricing=$('vs-precios').querySelector('.pantalla-cuerpo');
const [calc,list,pdf]=pricing.querySelectorAll(':scope > .panel');
calc.classList.add('vs-calc');list.classList.add('vs-list');pdf.classList.add('vs-pdf');
const config=document.createElement('div');config.className='vs-config';config.append(calc,pdf);
pricing.append(config);
$('csPct').addEventListener('blur',()=>{if(!$('csPct').checkValidity() || !$('csPct').value)VS.restaurarPct()});
$('csModo').options[0].text='Cubrir el descuento';
$('csModo').options[1].text='Sumar al precio';
})();
