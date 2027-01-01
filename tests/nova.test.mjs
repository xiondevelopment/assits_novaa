import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sample,validBackup,clearSamples,complete,today,shift,newTask,uid,key,monday} from '../dist/model.mjs'
import {parseDate,answer,timeBlocks,applicable,classify,generate} from '../dist/brain.mjs'
import {readFileSync,existsSync} from 'node:fs'
test('on-device intent classification',()=>{
 for(const [q,intent] of [['what should i focus on','next'],['how did I do today','summary'],['organize my day','plan'],['what do you remember','memory'],['aaj ka plan banao','plan'],['show pending tasks','list'],['start a pomodoro','focus']])assert.equal(classify(q),intent)
})
test('parse dates, time, priorities and recurrence',()=>{
 const now=new Date('2027-01-01T23:55:00'),read=q=>parseDate(q,now)
 assert.equal(read('on January 14 at 4pm').date,'2027-01-14')
 assert.equal(read('in 12 minutes').time,'00:07')
 assert.equal(read('in 12 minutes').date,'2027-01-02')
 assert.equal(read('on Tuesday').date,'2027-01-05')
 assert.equal(read('Friday at 12am').time,'00:00')
 assert.equal(read('call tomorrow at 3PM high priority').priority,1)
 assert.equal(read('every friday at noon').repeat,'weekly')
 assert.equal(read('every day at 8:30 am for 2 hours').duration,120)
 assert.ok(read('at 11:79 pm').error)
 assert.ok(read('on 2027-02-29').error)
 assert.equal(monday('2027-01-03'),'2026-12-28')
})
test('confirmation for overlapping tasks, duplicate detection, rescheduling and pronouns',()=>{
 const s=sample();clearSamples(s)
 const ask=q=>answer(q,s)
 const t=ask('Remind me to call a client tomorrow at 3 PM high priority').task
 assert.equal(t.title,'Call a client');assert.equal(t.time,'15:00');assert.equal(t.date,shift(today(),1));assert.equal(t.priority,1)
 s.tasks.push(t);s.chat.push({role:'nova',taskId:t.id,text:'added'})
 assert.equal(ask('mark it done').complete,t.id)
 assert.equal(ask('move it to tomorrow at 6 pm').edit.time,'18:00')
 assert.equal(ask('Update task call a client to tomorrow at 4pm').edit.time,'16:00')
 assert.equal(ask('Add call a client tomorrow').edit.title,t.title)
 assert.equal(ask('Add meeting tomorrow at 3:15 PM').edit.title,'Meeting')
 assert.equal(ask('Add meeting tomorrow at 4 PM').task.title,'Meeting')
 assert.equal(ask('Add a task').edit.title,'')
 assert.equal(ask('Add meeting tomorrow at 33:00').task,undefined)
})
test('local schedule respects saved hours, existing tasks and breaks',()=>{
 const s=sample();clearSamples(s)
 const d=shift(today(),1)
 const fixed=newTask({date:d,title:'Appointment',time:'10:30'}),a=newTask({date:d,title:'One'}),b=newTask({date:d,title:'Two',duration:15})
 s.tasks.push(fixed,a,b);s.memory.push({id:uid(),text:'I start work at 10 am'})
 const result=answer('Plan tomorrow',s)
 assert.deepEqual(timeBlocks([a,{...b,duration:30}],s).map(x=>x.time),['11:05','11:40'])
 assert.deepEqual(result.slots.map(x=>x.time),['11:05','10:00'])
 assert.equal(applicable(result.slots,s),true)
 fixed.time='11:00';assert.equal(applicable(result.slots,s),false)
 assert.equal(timeBlocks([a],s,new Date(d+'T22:10:00')).length,0)
})
test('daily and weekly recurrence, undo, date boundaries',()=>{
 for(const [repeat,days] of [['daily',1],['weekly',7]]){
  const s=sample();clearSamples(s);const t=newTask({date:'2026-12-31',repeat,steps:[{title:'first step',done:true}]})
  s.tasks.push(t);complete(s,t);const copy=s.tasks[1]
  assert.ok(t.done);assert.equal(copy.steps[0].done,false);assert.equal(copy.date,shift(t.date,days));assert.notEqual(copy.id,t.id)
  complete(s,t);assert.equal(s.tasks.length,1)
 }
})
test('examples can be removed while retaining new tasks and their projects',()=>{
 const s=sample();s.tasks.push(newTask({title:'Keep this',project:'work'}));s.notes[0].sample=false;clearSamples(s)
 assert.equal(s.tasks.length,1);assert.equal(s.notes.length,1);assert.equal(s.projects.length,2);assert.equal(s.updates.length,0)
 assert.equal(validBackup(JSON.parse(JSON.stringify(s))),true)
 assert.ok(!validBackup({...s,tasks:[{id:1}]}))
 assert.ok(!validBackup({...s,projects:[{id:'bad',name:'bad',color:'invalid'}]}))
})
test('memory, reports, search, date and notes stay local',()=>{
 const s=sample(),ask=q=>answer(q,s)
 assert.equal(ask('Remember that I start work at 11 am').memory,'I start work at 11 am')
 assert.ok(ask('Show my notes').text.includes('Homepage checklist'))
 assert.match(ask('What is the time?').text,/\d+:\d\d/)
 assert.equal(ask('Log: Sent report').update,'Sent report')
 assert.equal(ask('Note: Sent report').note,'Sent report')
 assert.match(ask('What do I need to do today?').text,/4 open tasks/)
 assert.match(ask('Daily summary').text,/2 completed · 4 pending/)
 assert.match(ask('What do I have tomorrow?').text,/Test the new homepage/)
 assert.match(ask('What time is my workout?').text,/6:00 PM/)
 assert.equal(ask('Start a 40 minute focus timer').focus,40)
 assert.ok(ask('What’s next?').next)
 assert.equal(ask('Write a letter to a client').generative,true)
})
test('optional browser model adapter passes context and disposes session (mock)',async()=>{
 let destroyed=false
 globalThis.LanguageModel={availability:async()=>'available',create:async()=>({prompt:async input=>input.includes('Follow up on client requests')?'context received':'missing',destroy:()=>{destroyed=true}})}
 try{assert.equal(await generate('help draft a letter',sample(),new AbortController().signal),'context received');assert.ok(destroyed)}finally{delete globalThis.LanguageModel}
})
test('offline asset paths all exist',()=>{
 const text=readFileSync('dist/sw.js','utf8')
 const paths=[...text.matchAll(/'(\.\/[^']+)'/g)].map(m=>m[1])
 assert.ok(paths.length>=12)
 for(const path of paths)assert.ok(existsSync('dist/'+path),path)
})

