const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
;(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true})
 console.log('Launched browser')
 const errors=[], writes=[]
 const context = await browser.newContext()
 const user={id:2,tenantId:1,email:'staff@example.test',isActive:true,roles:['USER']}
 await context.addInitScript(user=>{
  localStorage.setItem('jwtToken','test-token');localStorage.setItem('user',JSON.stringify(user))
  const fake={endpoint:'https://fcm.googleapis.com/fcm/send/browser-test',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'test-key',auth:'test-auth'}}},async unsubscribe(){localStorage.removeItem('test-push');return true}}
  const registration={pushManager:{async getSubscription(){return localStorage.getItem('test-push')?fake:null},async subscribe(){localStorage.setItem('test-push','true');return fake}}}
  Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>registration,ready:Promise.resolve(registration),getRegistration:async()=>registration}})
  window.PushManager=function(){}
  Object.defineProperty(window,'Notification',{value:{permission:'granted',requestPermission:async()=>window.testDeny?'denied':'granted'}})
 },user)
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(url.origin==='http://127.0.0.1:5198') return route.continue()
  if(!url.pathname.startsWith('/api/')) return route.abort()
  const p=url.pathname.slice(4),method=request.method(); let data=[]
  if(method!=='GET') writes.push({p,method})
  if(p==='/auth/validate') data={valid:true}
  else if(p==='/user/2') data=user
  else if(p==='/push/config') data={enabled:true,publicKey:'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'}
  else if(p==='/notification/') data={items:[],unreadCount:0}
  else if(p==='/assignment/7') data={id:7,name:'Push linked shift',isActive:true,assignedEmployeeId:2,startTime:'2027-01-01T10:00:00'}
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)})
 })
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message))
 console.log('Opening employee')
 await page.goto('http://127.0.0.1:5198/employee?assignment=7')
 await page.getByRole('heading',{name:'Push linked shift',exact:true}).waitFor()
 await page.getByRole('button',{name:'Close assignment details'}).click()
 await page.getByRole('button',{name:'Open settings',exact:true}).click()
 await page.getByRole('button',{name:'Notifications',exact:true}).click()
 assert.equal(await page.getByRole('dialog',{name:'Notifications',exact:true}).getByRole('button',{name:'Enable push notifications'}).count(),0)
 await page.getByRole('button',{name:'Close notifications',exact:true}).click()
 console.log('Enabling push in Settings')
 await page.getByRole('button',{name:'Enable push notifications',exact:true}).click()
 await page.getByRole('button',{name:'Disable push on this device',exact:true}).waitFor()
 assert(writes.some(w=>w.p==='/push/subscription'&&w.method==='POST'))
 console.log('Reloading')
 await page.reload()
 await page.getByRole('button',{name:'Open settings',exact:true}).click()
 await page.getByRole('button',{name:'Disable push on this device',exact:true}).click()
 await page.getByRole('button',{name:'Enable push notifications',exact:true}).waitFor()
 assert(writes.some(w=>w.p==='/push/subscription'&&w.method==='DELETE'))
 await page.evaluate(()=>window.testDeny=true)
 await page.getByRole('button',{name:'Enable push notifications',exact:true}).click()
 await page.getByRole('alert').filter({hasText:'Notifications are blocked'}).waitFor()
 assert.deepEqual(errors,[])
 await browser.close()
 console.log(JSON.stringify({passed:true,checks:['assignment deep link','enable','persistence','disable','permission denied'],pageErrors:errors}))
})().catch(error=>{console.error(error);process.exit(1)})
