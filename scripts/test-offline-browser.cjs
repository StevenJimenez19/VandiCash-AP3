const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, mkdir } = require('node:fs/promises');
const { join, extname } = require('node:path');
const { chromium } = require('playwright-core');

const lender = '10000000-0000-0000-0000-000000000001';
const client = '20000000-0000-0000-0000-000000000001';
const loan = '30000000-0000-0000-0000-000000000001';
const date = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo'}).format(new Date());
const profiles = [
  {id:lender,role:'lender',active:true,full_name:'Prestamista de ensayo',phone:'',identification:'',address:''},
  {id:client,role:'client',active:true,full_name:'Cliente de ensayo',phone:'',identification:'',address:''},
];
const portfolio = {
  profiles, relationships:[{id:lender,lender_id:lender,client_id:client,active:true}], requests:[],
  loans:[{id:loan,lender_id:lender,client_id:client,principal:100,rate:0,months:2,frequency:'Mensual',start_date:date,total:100,status:'active',created_at:date}],
  installments:[1,2].map(number=>({id:`40000000-0000-0000-0000-00000000000${number}`,loan_id:loan,number,due_date:date,principal:50,interest:0,paid_principal:0,paid_interest:0})),
  payments:[], allocations:[],
};
let notices = [];
let refuseNextNoticeRead = false;
const receipts = new Map();
let unavailable = false;
let loseFirstResponse = true;
let rpcAttempts = 0;
const registrations = [];
const clientItems = new Map();
// Coordinates below are isolated browser fixtures and are never used by the shipped application.
const routePoint = {id:'point-fixture',client_id:client,lender_id:lender,latitude:18.48,longitude:-69.93,
  address:'Punto de ensayo',radius_m:100,updated_at:date};
const startup = createServer(async (request,response)=>{
  const path = new URL(request.url,'http://localhost').pathname;
  const file = extname(path) ? path : '/index.html';
  const mime = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'};
  try {
    const content = await readFile(join('www',file));
    response.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-cache'});
    response.end(content);
  } catch { response.writeHead(404).end(); }
});

function user(id) { return {id,email:id === lender ? 'lender@example.test':'client@example.test',aud:'authenticated',user_metadata:{},app_metadata:{},created_at:date}; }
function token(id) {
  const encoded = Buffer.from(JSON.stringify({sub:id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
  return `eyJhbGciOiJIUzI1NiJ9.${encoded}.test`;
}
function actor(headers) {
  const payload = headers.authorization?.split('.')[1];
  if (!payload) return null;
  try { return JSON.parse(Buffer.from(payload,'base64url').toString()).sub; } catch { return null; }
}

async function intercept(route) {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const finish = (json,status=200) => route.fulfill({status,json,headers:{'access-control-allow-origin':'*'}});
  if (unavailable) return finish({code:'PGRST000',message:'Database unavailable'},503);
  if (path === '/auth/v1/health') return finish({status:'ok'});
  if (path === '/auth/v1/token') {
    const id = request.postDataJSON().email === 'lender@example.test' ? lender : client;
    return finish({access_token:token(id),refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user:user(id)});
  }
  const id = actor(request.headers());
  if (!id) return finish({code:'session_not_found',message:'No session'},401);
  if (path === '/auth/v1/user') return finish(user(id));
  if (path === '/auth/v1/logout') return finish({});
  if (path.endsWith('/rpc/refresh_due_notifications')) return finish(null);
  if (path.endsWith('/rpc/lender_portfolio_snapshot')) return finish(portfolio);
  if (path.endsWith('/rpc/sync_client_item')) {
    const item = request.postDataJSON();
    assert.equal(item.p_actor,client);
    clientItems.set(item.p_id,item);
    return finish(item.p_id);
  }
  if (path.endsWith('/rpc/sync_lender_operation')) {
    rpcAttempts++;
    const {p_kind:kind,p_payload:payload,p_id:operation,p_expected:expected,p_actor:claimedActor} = request.postDataJSON();
    assert.equal(claimedActor,lender);
    if (receipts.has(operation)) return finish(receipts.get(operation));
    if (kind === 'registration') {
      const saved = {id:operation,...payload};
      registrations.push(saved);
      const receipt = {operation,entity:saved.id};
      receipts.set(operation,receipt);
      return finish(receipt);
    }
    assert.equal(kind,'payment');
    const quota = portfolio.installments.find(item=>item.id===payload.installment);
    if (quota.principal-quota.paid_principal !== expected.balance) return finish({code:'PT409',message:'El saldo cambió en Supabase'},409);
    quota.paid_principal += payload.amount;
    portfolio.payments.push({id:operation,loan_id:loan,amount:payload.amount,method:payload.method,
      reference:payload.reference,paid_at:payload.paidAt,recorded_by:lender,idempotency_key:operation});
    portfolio.allocations.push({payment_id:operation,installment_id:quota.id,principal:payload.amount,interest:0});
    notices.push({id:operation,title:'Pago registrado',body:'Pago confirmado',created_at:new Date().toISOString(),read_at:null});
    const receipt = {operation,entity:operation};
    receipts.set(operation,receipt);
    if (loseFirstResponse) { loseFirstResponse=false; return route.abort('failed'); }
    return finish(receipt);
  }
  const table = path.split('/').at(-1);
  if (table === 'profiles' && url.searchParams.has('id')) return finish(profiles.find(item=>item.id===id));
  if (table === 'lender_clients') return finish(portfolio.relationships);
  if (table === 'payment_allocations') return finish(portfolio.allocations);
  if (table === 'loan_requests') return finish([]);
  if (table === 'notifications') {
    const noticeId = url.searchParams.get('id')?.slice(3);
    const notice = notices.find(item => item.id === noticeId);
    if (request.method() === 'PATCH') {
      assert.equal(id, client);
      if (request.postDataJSON().deleted_at) {
        if (!notice) return finish([]);
        notice.deleted_at=request.postDataJSON().deleted_at;
        return finish([{id:notice.id}]);
      }
      assert.equal(url.searchParams.get('read_at'), 'is.null');
      if (refuseNextNoticeRead) {
        refuseNextNoticeRead = false;
        return finish({code:'42501',message:'Lectura no confirmada'},403);
      }
      if (!notice || notice.read_at) return finish([]);
      notice.read_at = request.postDataJSON().read_at;
      return finish([{read_at:notice.read_at}]);
    }
    return finish(noticeId ? notices.filter(item => item.id === noticeId) : notices);
  }
  if (table === 'client_registration_drafts') return finish(registrations);
  if (table === 'collection_locations') return finish([routePoint]);
  return finish(portfolio[table] ?? []);
}

async function login(page, url, email) {
  await page.goto(url+'/login');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill('test-account-only');
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
}

async function pay(page, number, amount) {
  await page.getByRole('button',{name:'Registrar un cobro',exact:false}).first().click();
  await page.locator('select[name=installment]').selectOption(portfolio.installments[number-1].id);
  await page.locator('input[name=amount]').fill(String(amount));
  await page.getByRole('button',{name:'Revisar y confirmar cobro'}).click();
  await page.getByRole('button',{name:'Confirmar',exact:true}).click();
  await page.getByRole('heading',{name:'Sincronización',exact:true}).waitFor();
}

async function touch(page, frames, frameDelay = 0) {
  const cdp = await page.context().newCDPSession(page);
  try {
    for (const [index, points] of frames.entries()) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: index === 0 ? 'touchStart' : 'touchMove',
        touchPoints: points.map(([x,y],id)=>({x,y,id})),
      });
      if (frameDelay) await new Promise(resolve=>setTimeout(resolve,frameDelay));
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } finally { await cdp.detach(); }
}

async function testCollectionRoute(page, context, base) {
  const testTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5/B9sAAAAASUVORK5CYII=', 'base64');
  await context.route('https://tile.openstreetmap.org/**', route=>route.fulfill({contentType:'image/png',body:testTile}));
  await page.goto(base+'/admin?view=collections');
  await page.getByRole('heading',{name:'Mapa de cobros'}).waitFor();
  await page.locator('.leaflet-tile-loaded').first().waitFor();
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Browser.setPermission',{permission:{name:'geolocation'},setting:'denied',origin:base});
    await page.getByRole('button',{name:'Obtener mi ubicación'}).click();
    await page.getByText(/Permiso de ubicación denegado/).waitFor();
    await context.grantPermissions(['geolocation'],{origin:base});
    await context.setGeolocation({latitude:18.48,longitude:-69.93,accuracy:10});
    await page.getByRole('button',{name:'Obtener mi ubicación'}).click();
    await page.getByText('18.480000',{exact:true}).waitFor();
    await page.locator('.route-stop').filter({hasText:'Cliente de ensayo'}).click();
    await page.getByText(/Te encuentras cerca del punto de cobro/).waitFor();
    await page.getByRole('button',{name:'Iniciar rastreo'}).click();
    await page.getByRole('button',{name:'Detener rastreo'}).waitFor();
    await context.setGeolocation({latitude:18.49,longitude:-69.93,accuracy:10});
    await page.getByText(/Has salido de la zona de cobro/).waitFor();
    await page.getByRole('button',{name:'Detener rastreo'}).click();
    await page.getByRole('button',{name:'Iniciar rastreo'}).waitFor();
    await page.getByRole('button',{name:'Elegir referencia en el mapa'}).click();
    await page.getByRole('button',{name:'Usar el centro del mapa'}).click();
    await page.getByText('Referencia manual',{exact:true}).waitFor();
    await page.evaluate(()=>{
      // Only this isolated context grants permission for synthetic readings.
      const EventType = window.DeviceMotionEvent ?? Event;
      Object.defineProperty(window,'DeviceMotionEvent',{value:EventType,configurable:true});
      Object.defineProperty(EventType,'requestPermission',{value:async()=> 'granted',configurable:true});
    });
    await page.getByRole('button',{name:'Activar sensor'}).click();
    await page.evaluate(()=>{
      const samples=setInterval(()=>{
        const reading=new Event('devicemotion');
        Object.defineProperty(reading,'acceleration',{value:{x:3,y:0,z:0}});
        window.dispatchEvent(reading);
      },100);
      setTimeout(()=>clearInterval(samples),1250);
    });
    await page.getByText(/Sensor activo/).waitFor().catch(async error=>{
      console.error('Motion state:', await page.locator('.route-motion').innerText());
      throw error;
    });
    await page.getByRole('button',{name:'Desactivar sensor'}).click();
    await page.getByText('Sensor desactivado.',{exact:true}).waitFor();
    await context.setOffline(true);
    await page.getByText(/Sin conexión para descargar el mapa/).waitFor();
    await page.getByText(/Distancia en línea recta/).waitFor();
    await context.setOffline(false);
    await page.locator('.leaflet-tile-loaded').first().waitFor();
    console.log('Route: permission denial, position, tracking, geofence transition, motion and offline/reconnection passed with isolated browser fixtures.');
  } finally { await cdp.detach(); }
}

async function waitForAppearance(page,selector='app-admin') {
  await page.locator(selector).waitFor();
  await page.locator('app-connectivity-indicator [data-state=online]').first().waitFor();
  await page.waitForTimeout(150);
  await page.waitForFunction(selector=>{
    const element=document.querySelector(selector);
    return element && getComputedStyle(element).opacity === '1' && !element.classList.contains('ion-page-invisible') && !element.classList.contains('ion-page-hidden');
  },selector);
  await page.locator('ion-toast').waitFor({state:'hidden'});
  await page.waitForTimeout(400);
}
async function testAppearance(page, base) {
  await mkdir('entrega/documentacion/evidencias',{recursive:true});
  assert.deepEqual(await page.locator('.admin-footer nav a span').allTextContents(),['Inicio','Cartera','Ruta','Avisos','Perfil']);
  assert.equal(await page.locator('.admin-header ion-icon[name="notifications-outline"]').count(),0);
  assert.equal(await page.locator('.workspace-sync').count(),0);
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.admin-footer ion-icon')).every(icon=>icon.shadowRoot?.querySelector('svg')));
  assert.equal(await page.locator('ion-menu').evaluate(menu=>menu.classList.contains('md')),true);
  await page.locator('.admin-header ion-menu-button').click();
  await page.waitForFunction(()=>document.querySelector('ion-menu')?.classList.contains('show-menu'));
  await page.locator('ion-menu ion-item').filter({hasText:'Clientes'}).click();
  await page.waitForURL('**/admin?view=clients');
  await page.waitForFunction(()=>!document.querySelector('ion-menu')?.classList.contains('show-menu'));
  await page.goto(base+'/admin?view=settings');
  const appearance=page.getByRole('combobox',{name:'Apariencia',exact:true});
  await appearance.selectOption('dark');
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'dark');
  assert.equal(await page.evaluate(()=>localStorage.getItem('vandicash-appearance')),'dark');
  await page.reload();
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'dark');
  await waitForAppearance(page);
  await page.screenshot({path:'entrega/documentacion/evidencias/admin-dark.png',fullPage:true});
  const text=await page.locator('app-admin .heading h1').evaluate(el=>getComputedStyle(el).color);
  assert.equal(text,'rgb(237, 245, 239)');
  await page.goto(base+'/admin?view=home');
  await page.getByRole('heading',{name:/Buen día/}).waitFor();
  await waitForAppearance(page);
  await page.screenshot({path:'entrega/documentacion/evidencias/home-dark.png'});
  await page.locator('app-admin ion-content').evaluate(content=>content.scrollToBottom(0));
  const headerBounds=await page.locator('app-admin > ion-header').boundingBox();
  const footerBounds=await page.locator('.admin-footer').boundingBox();
  assert.ok(headerBounds && headerBounds.y >= 0 && headerBounds.y < 10);
  assert.ok(footerBounds && footerBounds.y + footerBounds.height <= 845);
  await page.locator('app-admin ion-content').evaluate(content=>content.scrollToTop(0));
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth <= innerWidth));
    assert.ok(await page.locator('.admin-footer').isVisible());
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/login');
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'dark');
  await waitForAppearance(page,'app-login');
  await page.screenshot({path:'entrega/documentacion/evidencias/login-dark.png'});
  assert.ok(await page.locator('app-connectivity-indicator').isVisible());
  await page.goto(base+'/admin?view=settings');
  await appearance.selectOption('system');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'dark');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'light');
  await appearance.selectOption('light');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme === 'light');
  await waitForAppearance(page);
  await page.screenshot({path:'entrega/documentacion/evidencias/admin-light.png',fullPage:true});
  await appearance.selectOption('dark');
  await page.goto(base+'/admin?view=home');
  await page.locator('app-admin app-connectivity-indicator .connection-pill').click();
  await page.getByRole('heading',{name:'En línea',exact:true}).waitFor();
  await page.getByText('Internet y Supabase accesibles.',{exact:false}).waitFor();
  await page.locator('ion-popover').getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.locator('ion-popover').waitFor({state:'hidden'});
  console.log('Appearance: persistent light/dark/system themes, login, five-tab navigation and responsive headers passed.');
}

(async()=>{
  // The browser suite serves production files locally and intercepts every Supabase call.
  await new Promise(resolve=>startup.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${startup.address().port}`;
  const executablePath = process.env.VANDICASH_TEST_BROWSER ??
    (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined);
  let browser;
  try {
    browser = await chromium.launch({executablePath,headless:true});
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await context.route('https://*.supabase.co/**',intercept);
    let page = await context.newPage();
    page.setDefaultTimeout(18000);
    page.on('pageerror',error=>console.log('Page error',error.message));
    if (!process.env.VANDICASH_NOTICE_ONLY) {
    await login(page,base,'lender@example.test');
    await page.waitForURL('**/admin');
    await page.locator('app-admin app-connectivity-indicator [data-state=online]').waitFor();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:25000});
    console.log('Production app cached and lender signed in.');

    await testAppearance(page,base);
    await testCollectionRoute(page,context,base);

    await page.goto(base+'/admin?view=clients');
    const clientButton = page.getByRole('button',{name:/Cliente de ensayo/});
    await clientButton.waitFor();
    await clientButton.scrollIntoViewIfNeeded();
    const bounds = await clientButton.boundingBox();
    const rowY = Math.round(bounds.y + bounds.height/2);
    const rowX = Math.round(bounds.x + bounds.width*.85);
    await touch(page,Array.from({length:10},(_,i)=>[[rowX-i*13,rowY]]));
    await page.waitForFunction(async()=>await document.querySelector('.swipe-row')?.getOpenAmount() > 0);
    console.log('Swipe exposes the quick action.');
    await page.locator('ion-item-option').getByText('Opciones',{exact:true}).click();
    await page.getByRole('button',{name:'Ver pagos',exact:true}).waitFor();
    await page.getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.locator('ion-alert').waitFor({state:'detached'});
    await page.waitForFunction(async()=>await document.querySelector('.swipe-row')?.getOpenAmount() === 0);
    const clientRow = page.locator('app-admin .swipe-row .row').first();
    await clientRow.dispatchEvent('pointerdown',{button:0,clientX:20,clientY:20,pointerType:'touch'});
    await page.getByRole('button',{name:'Ver pagos',exact:true}).waitFor();
    await clientRow.dispatchEvent('pointerup',{button:0,clientX:20,clientY:20,pointerType:'touch'});
    await page.getByRole('button',{name:'Cerrar',exact:true}).click();
    await page.locator('ion-alert').waitFor({state:'detached'});
    await clientButton.click();
    await page.getByRole('heading',{name:'Cliente de ensayo',exact:true,level:1}).waitFor();
    assert.equal(await page.evaluate(()=>document.body.scrollWidth),390);
    console.log('Tap, swipe and long press open client actions on mobile layout.');

    await page.locator('app-admin ion-content').evaluate(content=>content.scrollToTop(0));
    const pulled = page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/rpc/lender_portfolio_snapshot'));
    await touch(page,Array.from({length:24},(_,i)=>[[175,170+i*13]]),16);
    await pulled;
    console.log('Pull-to-refresh requests a new portfolio snapshot.');

    unavailable=true;
    await page.getByRole('button',{name:'Actualizar información'}).click();
    await page.getByText(/Supabase no responde/).waitFor();
    unavailable=false;
    await page.getByRole('button',{name:'Actualizar información'}).click();
    await page.locator('app-admin app-connectivity-indicator [data-state=online]').waitFor();
    console.log('Supabase outage distinguished from loss of Wi-Fi.');

    await context.setOffline(true);
    await page.locator('app-admin app-connectivity-indicator [data-state=offline]').waitFor();
    await page.goto(base+'/admin?view=loan&loan='+loan);
    await page.getByText(/Calendario de cuotas/).waitFor();
    await pay(page,2,10);
    assert.equal(portfolio.payments.length,0);
    await page.close();
    page=await context.newPage();
    page.setDefaultTimeout(18000);
    await page.goto(base+'/admin?view=sync');
    await page.locator('app-admin').getByRole('heading',{name:/Cobro de/}).waitFor();
    await page.getByText('Pendiente',{exact:true}).waitFor();
    await page.goto(base+'/admin?view=loan&loan='+loan);
    await pay(page,1,15);
    await page.goto(base+'/admin?view=register');
    await page.locator('input[name=name]').fill('Registro de ensayo');
    await page.locator('input[name=email]').fill('new@example.test');
    await page.getByRole('button',{name:'Preparar registro'}).click();
    await page.getByRole('heading',{name:'Registro de Registro de ensayo'}).waitFor();
    console.log('Read cached loan and persisted two queued payments and a registration.');
    await context.setOffline(false);
    await page.locator('app-admin app-connectivity-indicator [data-state=error]').waitFor();
    await page.getByRole('heading',{name:'Sincronización',exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('app-admin')?.innerText.includes('Tienes 0 operaciones pendientes'),undefined,{timeout:30000});
    assert.equal(portfolio.payments.length,2);
    assert.equal(registrations.length,1);
    assert.equal(rpcAttempts,4);
    assert.deepEqual(portfolio.installments.map(item=>item.paid_principal),[15,10]);
    console.log('Online replay: lost response retried with same ID; two installments paid once each.');

    await page.getByRole('button',{name:'Ver comprobante',exact:true}).first().click();
    const receipt = page.locator('.zoom-pane');
    await receipt.waitFor();
    await page.getByRole('button',{name:'Ampliar',exact:true}).click();
    assert.equal(await receipt.evaluate(el=>el.style.fontSize),'1.25em');
    await page.getByRole('button',{name:'Restablecer',exact:true}).click();
    const rect = await receipt.boundingBox();
    const mid = Math.round(rect.x + rect.width / 2);
    const receiptY = Math.round(rect.y + 55);
    await touch(page,Array.from({length:8},(_,i)=>[[mid-22-i*7,receiptY],[mid+22+i*7,receiptY]]));
    assert.ok(await receipt.evaluate(el=>parseFloat(el.style.fontSize)>1));
    await receipt.scrollIntoViewIfNeeded();
    const panRect = await receipt.boundingBox();
    const panY = Math.round(panRect.y + Math.min(panRect.height/2,200));
    await touch(page,Array.from({length:8},(_,i)=>[[mid,panY-i*12]]));
    assert.ok(await receipt.evaluate(el=>el.scrollTop>0));
    console.log('Receipt: accessible zoom, two-finger pinch and touch pan.');

    await context.setOffline(true);
    await page.goto(base+'/admin?view=loan&loan='+loan);
    await pay(page,2,5);
    portfolio.installments[1].paid_principal += 1;
    await context.setOffline(false);
    await page.getByText('Conflicto',{exact:true}).waitFor();
    assert.equal(portfolio.payments.length,2);
    await page.getByRole('button',{name:'Revisar y continuar'}).click();
    await page.getByRole('button',{name:'Continuar cola'}).click();
    await page.getByText(/Revisada\. Puedes preparar/).waitFor();
    console.log('Concurrent balance change stops the conflicting payment without creating it.');

    } else {
      notices=[1,2].map(index=>({id:'notice-'+index,title:'Pago registrado',body:'Pago confirmado',created_at:new Date().toISOString(),read_at:null}));
    }
    const clientContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await clientContext.route('https://*.supabase.co/**',intercept);
    const clientPage=await clientContext.newPage();
    await login(clientPage,base,'client@example.test');
    await clientPage.waitForURL('**/prestamo');
    await clientPage.getByRole('heading',{name:'Mis préstamos',exact:true}).waitFor();
    await clientPage.goto(base+'/perfil');
    await clientPage.getByRole('combobox',{name:'Apariencia',exact:true}).selectOption('dark');
    await clientPage.reload();
    await clientPage.waitForFunction(()=>document.documentElement.dataset.theme === 'dark');
    await clientPage.goto(base+'/avisos');
    await clientPage.getByText('2 avisos nuevos',{exact:true}).waitFor();
    refuseNextNoticeRead = true;
    await clientPage.getByRole('heading',{name:'Pago registrado',exact:true}).first().click();
    const detail = clientPage.locator('ion-modal');
    await detail.getByRole('heading',{name:'Pago registrado',exact:true}).waitFor();
    await detail.getByText('Pago confirmado',{exact:true}).waitFor();
    assert.ok(await detail.locator('time').getAttribute('datetime'));
    const readAlert = detail.getByRole('alert');
    await readAlert.waitFor();
    assert.match(await readAlert.textContent(),/No se pudo confirmar la lectura/);
    await detail.getByText('Nuevo',{exact:true}).waitFor();
    assert.ok(notices.every(notice => !notice.read_at));
    await detail.getByRole('button',{name:'Reintentar',exact:true}).click();
    await detail.getByText('Leído',{exact:true}).waitFor();
    await detail.getByRole('button',{name:'Cerrar',exact:true}).click();
    await clientPage.getByText('1 aviso nuevo',{exact:true}).waitFor({timeout:45000});

    const unread = clientPage.locator('ion-item-sliding').filter({has:clientPage.getByText('Nuevo',{exact:true})});
    await unread.evaluate(el=>el.scrollIntoView({block:"center"}));
    await clientPage.waitForTimeout(300);
    const noticeBounds = await unread.boundingBox();
    const noticeX = Math.round(noticeBounds.x + noticeBounds.width * .85);
    const noticeY = Math.round(noticeBounds.y + noticeBounds.height / 2);
    await touch(clientPage,Array.from({length:22},(_,i)=>[[noticeX-i*14,noticeY]]),25);

    await clientPage.getByText('Sin avisos nuevos',{exact:true}).waitFor();
    assert.equal(await clientPage.locator('ion-item-sliding').count(),2);
    assert.ok(notices.every(notice => notice.read_at));

    await clientPage.reload();
    await clientPage.getByText('Sin avisos nuevos',{exact:true}).waitFor();
    const newNotice = {id:'10000000-0000-0000-0000-000000000002',title:'Nuevo aviso de cuota',body:'Revisa la fecha de tu próxima cuota.',created_at:new Date().toISOString(),read_at:null};
    await clientContext.setOffline(true);
    notices.push(newNotice);
    await clientContext.setOffline(false);
    await clientPage.getByText('1 aviso nuevo',{exact:true}).waitFor();
    await clientPage.getByRole('button',{name:'Nuevos',exact:true}).click();
    await clientPage.getByRole('heading',{name:newNotice.title,exact:true}).waitFor();
    await clientPage.waitForFunction(()=>document.querySelectorAll('app-avisos ion-item-sliding').length===1);
    assert.equal(await clientPage.locator('ion-item-sliding').count(),1);
    await clientPage.getByRole('button',{name:'Marcar todas como leídas',exact:true}).click();
    await clientPage.getByText('Sin avisos nuevos',{exact:true}).waitFor();
    assert.equal(await clientPage.locator('app-client-navigation ion-badge').count(),0);
    await clientPage.getByRole('button',{name:'Todos',exact:true}).click();
    const archivedRow=clientPage.locator('ion-item-sliding').filter({has:clientPage.getByRole('heading',{name:newNotice.title,exact:true})});
    await archivedRow.evaluate(el=>el.scrollIntoView({block:'center'}));
    await clientPage.waitForTimeout(300);
    const archiveRect=await archivedRow.boundingBox();
    await touch(clientPage,Array.from({length:10},(_,i)=>[[Math.round(archiveRect.x+20+i*10),Math.round(archiveRect.y+archiveRect.height/2)]]),25);
    await archivedRow.getByText('Eliminar',{exact:true}).click();
    await clientPage.getByRole('button',{name:'Cancelar',exact:true}).click();
    await clientPage.locator('ion-alert').waitFor({state:'detached'});
    assert.ok(!newNotice.deleted_at);
    await archivedRow.getByText('Eliminar',{exact:true}).click();
    await clientPage.locator('ion-alert').getByRole('button',{name:'Eliminar',exact:true}).click();
    await archivedRow.waitFor({state:'detached'});
    assert.ok(newNotice.deleted_at);
    await clientContext.setOffline(true);
    await clientPage.reload();
    await clientPage.getByText('Sin avisos nuevos',{exact:true}).waitFor();
    assert.equal(await clientPage.locator('ion-item-sliding').count(),2);
    await clientContext.setOffline(false);
    console.log('Client notices: both swipe directions, confirmation/cancel, details, read-all, badge and offline restart passed.');
    await clientPage.goto(base+'/simulador');
    await clientPage.getByRole('heading',{name:'Solicitar este plan'}).waitFor();
    await clientPage.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await clientContext.setOffline(true);
    await clientPage.locator('app-connectivity-indicator [data-state=offline]').first().waitFor();
    await clientPage.getByRole('button',{name:'Guardar simulación',exact:true}).click();
    await clientPage.getByText(/Pendientes 1 · Sincronizadas 0/).waitFor();
    await clientPage.locator('ion-select').filter({hasText:''}).last().evaluate((select,id)=>{
      select.value=id;
      select.dispatchEvent(new CustomEvent('ionChange',{bubbles:true,detail:{value:id}}));
    },lender);
    await clientPage.getByRole('button',{name:'Enviar solicitud real'}).click();
    await clientPage.getByText(/Pendientes 2 · Sincronizadas 0/).waitFor();
    await clientPage.close();
    const restored = await clientContext.newPage();
    await restored.goto(base+'/simulador');
    await restored.getByText(/Pendientes 2 · Sincronizadas 0/).waitFor();
    await clientContext.setOffline(false);
    await restored.getByText(/Pendientes 0 · Sincronizadas 2/).waitFor();
    assert.deepEqual([...clientItems.values()].map(item=>item.p_kind),['simulation','request']);
    console.log('The simulation and deliberate request survived an offline restart and synchronized in order.');
  } catch(error) {
    if(browser)for(const context of browser.contexts())for(const page of context.pages()) {
      console.error('Browser failure at',page.url());
      await mkdir('tmp/pruebas',{recursive:true});
      await page.screenshot({path:'tmp/pruebas/fallo-avisos.png',fullPage:true}).catch(()=>{});
      console.error(await page.locator('ion-item-sliding').evaluateAll(async rows=>Promise.all(rows.map(async row=>({id:row.textContent,amount:await row.getOpenAmount(),rect:row.getBoundingClientRect().toJSON()})))));
      console.error((await page.locator('app-admin, app-avisos').innerText().catch(()=>'' )).slice(-5000));
    }
    throw error;
  } finally {
    await browser?.close();
    startup.close();
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
