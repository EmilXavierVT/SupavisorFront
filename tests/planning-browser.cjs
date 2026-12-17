const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
;(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true})
 const errors=[]; const writes=[]
 const now=new Date(); const pad=n=>String(n).padStart(2,'0'); const date=`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`
 const employee={id:2,tenantId:1,email:'staff@example.test',name:'Test Staff',isActive:true,roles:['USER'],qualifications:[{id:1,name:'Food safety'}]}
 let assignment={id:1,version:3,tenantId:1,name:'Kitchen shift',address:'Harbour 1',venueId:1,venueName:'Main hall',startTime:`${date}T09:00:00`,estimatedEndTime:`${date}T11:00:00`,estimatedMinutes:120,cost:100,assignedEmployeeId:2,assignedEmployeeName:'Test Staff',assignedEmployeeQualifications:employee.qualifications,assignedToCurrentUser:true,assignedEmployees:[],productIds:[],resourceRequirements:[],state:'PLANNED',isActive:true}
 let notifications=[{id:1,assignmentId:1,assignmentName:"Kitchen shift",message:"Shift updated: time.",createdAt:new Date().toISOString(),readAt:null}]
 let venues=[{id:1,name:'Main hall',address:'Harbour 1',active:true,notes:''}], requests=[]
 for(const role of ['admin','employee','review']) {
  const context=await browser.newContext({viewport:{width:1440,height:1000}})
  const page=await context.newPage(); page.setDefaultTimeout(10000); console.log('Testing', role); page.on('pageerror',e=>errors.push(e.message))
  await context.addInitScript(user=>{localStorage.setItem('jwtToken','test-token');localStorage.setItem('user',JSON.stringify(user))},role!=='employee'?{...employee,id:1,roles:['ADMIN']}:employee)
  await context.route('**/*',async route=>{
   const request=route.request(), url=new URL(request.url())
   if(url.origin==='http://127.0.0.1:5198') return route.continue()
   if(!url.pathname.startsWith('/api/')) return route.abort()
   // Intercept all external requests, including existing dashboard integration reads.
   const p=url.pathname.slice(4),method=request.method(); let data=[]; let status=200
   if(method!=='GET') writes.push({p,method,body:request.postDataJSON()})
   if(p==='/notification/' && method==='GET') data={items:notifications.slice().reverse(),unreadCount:notifications.filter(n=>!n.readAt).length}
   else if(p==='/notification/clear-all') {notifications=notifications.filter(n=>n.id>request.postDataJSON().throughId);data=null}
   else if(p==='/notification/read-all') {notifications.filter(n=>n.id<=request.postDataJSON().throughId).forEach(n=>n.readAt=new Date().toISOString());data=null}
   else if(p.startsWith('/notification/') && method==='PUT') {notifications.find(n=>n.id===Number(p.split('/')[2])).readAt=new Date().toISOString();data=null}
   else if(p==='/address/search' && url.searchParams.get('q')==='Unavailable') {status=503;data={message:'The address registry is unavailable. Please try again.'}}
   else if(p==='/address/search' && url.searchParams.get('q')==='No matches') data=[]
   else if(p==='/address/search' && url.searchParams.get('q')==='Old search') {await new Promise(resolve=>setTimeout(resolve,700));data=[{id:'00000000-0000-0000-0000-000000000001',label:'Stale result',selectable:false}]}
   else if(p==='/address/search') data=[{id:'197b47fd-050a-40cb-85a9-11418e009374',label:'Garden Road 2, 2100 Copenhagen',selectable:true}]
   else if(p==='/address/197b47fd-050a-40cb-85a9-11418e009374') data={id:'197b47fd-050a-40cb-85a9-11418e009374',label:'Garden Road 2, 2100 Copenhagen'}
   else if(p==='/user/2') data=employee
   else if(p==='/user/tenant/1') data=[employee,{id:1,name:'Admin',email:'admin@example.test',roles:['ADMIN'],isActive:true}]
   else if(p==='/assignment/all') data=[assignment]
   else if(p==='/assignment/1' && method==='GET') data=assignment
   else if(p==='/assignment/1' && method==='PUT') {const body=request.postDataJSON(); assert.equal(body.version,assignment.version); assignment={...assignment,...body,version:assignment.version+1};data=assignment}
   else if(p==='/qualification/all') data=employee.qualifications
   else if(p==='/venue/all') data=venues
   else if(p==='/venue/' && method==='POST') {data={...request.postDataJSON(),id:2};venues.push(data);status=201}
   else if(p.startsWith('/staff-request/') && method==='PUT') {const id=Number(p.split('/').pop()); data=requests.find(r=>r.id===id);Object.assign(data,request.postDataJSON());data.version++}
   else if(p==='/staff-request/' && method==='GET') data=requests
   else if(p==='/staff-request/' && method==='POST') {data={...request.postDataJSON(),id:requests.length+1,employeeId:2,version:0,status:'PENDING'};requests.push(data);status=201}
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
  })
  await page.goto(`http://127.0.0.1:5198/${role!=='employee'?'admin':'employee'}`)
  if(role==='review') {
   await page.getByRole('button',{name:'Staff requests',exact:true}).click()
   await page.getByRole('button',{name:'Approve',exact:true}).first().click()
   await page.getByText('Request shift change · approved',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Reject',exact:true}).first().click()
   await page.getByText('Report sick · rejected',{exact:true}).waitFor()
  } else if(role==='admin') {
   const event=page.locator('.admin-calendar-event').filter({hasText:'Kitchen shift'}); await event.waitFor(); await event.click()
   await page.getByLabel('Schedule controls').getByText('Responsible qualifications: Food safety',{exact:true}).waitFor()
   const target=page.locator('.admin-calendar-day').filter({has:page.locator('.admin-calendar-date span',{hasText:/^20$/})}).first()
   console.log('Dragging'); await event.dragTo(target); console.log('Dragged')
   await page.getByText('Assignment moved on the calendar.',{exact:true}).waitFor()
   await page.locator('.admin-calendar-event').filter({hasText:'Kitchen shift'}).waitFor()
   assert.equal(writes.filter(w=>w.p==='/assignment/1').length,1)
   await page.getByRole('button',{name:'Venues',exact:true}).click()
   await page.getByRole('button',{name:'Create venue',exact:true}).click()
   await page.getByLabel('Name',{exact:true}).fill('Garden')
   await page.getByLabel('Address',{exact:true}).fill('Unavailable')
   await page.getByRole('button',{name:'Retry address search',exact:true}).waitFor()
   assert.equal(await page.getByRole('button',{name:'Save venue',exact:true}).isEnabled(),false)
   await page.getByLabel('Address',{exact:true}).fill('No matches')
   await page.getByText('No addresses found. Include a house number and postcode.',{exact:true}).waitFor()
   const oldSearch = page.waitForRequest(request => request.url().includes('q=Old%20search'))
   await page.getByLabel('Address',{exact:true}).fill('Old search')
   await oldSearch
   await page.getByLabel('Address',{exact:true}).fill('New search')
   await page.getByRole('button',{name:'Garden Road 2, 2100 Copenhagen',exact:true}).waitFor()
   await page.waitForTimeout(800)
   assert.equal(await page.getByText('Stale result',{exact:true}).count(),0)
   await page.getByLabel('Address',{exact:true}).fill('Garden Road 2')
   assert.equal(await page.getByRole('button',{name:'Save venue',exact:true}).isEnabled(),false)
   await page.getByRole('button',{name:'Garden Road 2, 2100 Copenhagen',exact:true}).click()
   await page.getByText('Verified Danish address',{exact:true}).waitFor()
   await page.getByLabel('Address',{exact:true}).fill('Invented address')
   assert.equal(await page.getByRole('button',{name:'Save venue',exact:true}).isEnabled(),false)
   await page.getByLabel('Address',{exact:true}).fill('Garden Road 2')
   await page.getByRole('button',{name:'Garden Road 2, 2100 Copenhagen',exact:true}).click()
   await page.getByText('Verified Danish address',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Save venue',exact:true}).click()
   await page.getByText('Garden',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Assignments',exact:true}).click()
   await page.getByRole('button',{name:'Edit',exact:true}).first().click()
   await page.getByLabel('Venue',{exact:true}).selectOption('2')
   await page.getByRole('button',{name:'Save assignment',exact:true}).click()
   await page.getByText('Assignment updated.',{exact:true}).waitFor()
   await page.screenshot({path:'/private/tmp/supavisor-admin-planning.png',fullPage:true})
  } else {
   await page.getByRole('button',{name:'Notifications, 1 unread',exact:true}).click()
   await page.getByRole('dialog',{name:'Notifications',exact:true}).getByText('Shift updated: time.',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Mark all as read',exact:true}).click()
   await page.getByText('0 unread',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Close notifications',exact:true}).click()
   notifications.push({id:2,assignmentId:1,assignmentName:'Kitchen shift',message:'Shift updated: notes.',createdAt:new Date().toISOString(),readAt:null})
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
   await page.getByRole('button',{name:'Notifications, 1 unread',exact:true}).click()
   await page.getByRole('dialog',{name:'Notifications',exact:true}).getByText('Shift updated: notes.',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Mark as read',exact:true}).click()
   await page.getByText('0 unread',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Close notifications',exact:true}).click()
   await page.reload()
   await page.getByRole('button',{name:'Notifications',exact:true}).click()
   await page.getByText('0 unread',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Clear notifications',exact:true}).click()
   await page.getByRole('heading',{name:'No notifications yet',exact:true}).waitFor()
   assert.equal(await page.getByRole('button',{name:'Clear notifications',exact:true}).isDisabled(),true)
   await page.reload()
   await page.getByRole('button',{name:'Notifications',exact:true}).click()
   await page.getByRole('heading',{name:'No notifications yet',exact:true}).waitFor()
   await page.getByRole('button',{name:'Close notifications',exact:true}).click()
   await page.getByRole('button',{name:'Request shift change',exact:true}).click()
   await page.getByLabel('Assignment',{exact:true}).selectOption('1')
   await page.getByLabel('Proposed start',{exact:true}).fill('2027-01-03T09:00')
   await page.getByLabel('Proposed end',{exact:true}).fill('2027-01-03T17:00')
   await page.getByRole('button',{name:'Submit request',exact:true}).click()
   await page.getByText('Submitted to your administrator.',{exact:true}).waitFor().catch(async error => { console.log('DEBUG',requests,await page.locator('.planning-panel').innerText()); await page.screenshot({path:'/private/tmp/supavisor-failed.png',fullPage:true}); throw error })
   for(const action of ['Report sick','Request time off']) {
    await page.getByRole('button',{name:action,exact:true}).click()
    await page.getByLabel('From',{exact:true}).fill('2027-01-03T09:00')
    await page.getByLabel('Until',{exact:true}).fill('2027-01-03T17:00')
    await page.getByRole('button',{name:'Submit request',exact:true}).click()
    await page.getByText('Submitted to your administrator.',{exact:true}).waitFor().catch(async error => { console.log('DEBUG',requests,await page.locator('.planning-panel').innerText()); await page.screenshot({path:'/private/tmp/supavisor-failed.png',fullPage:true}); throw error })
   }
   await page.getByRole('button',{name:'My Schedule',exact:true}).first().click()
   await page.getByRole('button',{name:'day',exact:true}).click()
   assert.equal(await page.locator('.employee-calendar-day').count(),1)
   await page.getByRole('button',{name:'week',exact:true}).click()
   assert.equal(await page.locator('.employee-calendar-day').count(),7)
   await page.getByRole('button',{name:'Next period',exact:true}).click()
   await page.getByRole('button',{name:'Today',exact:true}).click()
   await page.getByRole('button',{name:'month',exact:true}).click()
   await page.screenshot({path:'/private/tmp/supavisor-calendar-desktop.png',fullPage:true}); await page.setViewportSize({width:390,height:844}); await page.screenshot({path:'/private/tmp/supavisor-calendar-mobile.png',fullPage:true}); await page.locator('.employee-calendar-event').first().click()
   await page.getByRole('dialog',{name:'Kitchen shift'}).waitFor()
   await page.getByText('Food safety',{exact:true}).waitFor()
   await page.screenshot({path:'/private/tmp/supavisor-staff-calendar.png',fullPage:true})
   await page.setViewportSize({width:390,height:844})
   await page.screenshot({path:'/private/tmp/supavisor-staff-mobile.png',fullPage:true})
  }
  await context.close()
 }
 assert.deepEqual(errors,[])
 assert.equal(requests.length,3)
 console.log(JSON.stringify({passed:true,requests:requests.map(r=>r.type),assignmentUpdates:writes.filter(w=>w.p==='/assignment/1').length,pageErrors:errors}))
 await browser.close()
})().catch(error=>{console.error(error);process.exit(1)})
