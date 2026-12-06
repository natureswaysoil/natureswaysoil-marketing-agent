import test from 'node:test'
import assert from 'node:assert/strict'
import {rotationProduct,rotationDraft,slotFor} from '../src/rotation.js'
import {PRODUCTS} from '../src/catalog.js'
import {validateCampaignPolicy} from '../src/policy.js'
test('all 14 products rotate, with bone meal in 7 of every 20 slots (35%)',()=>{
 const selected=Array.from({length:20},(_,i)=>rotationProduct(i))
 assert.equal(PRODUCTS.length,14);assert.equal(new Set(selected.map(p=>p.id)).size,14);assert.equal(selected.filter(p=>p.id==='NWS_012').length,7)
 // the 13 other products each appear exactly once per 20-slot cycle
 const others=selected.filter(p=>p.id!=='NWS_012').map(p=>p.id);assert.equal(others.length,13);assert.equal(new Set(others).size,13)
 for(let i=0;i<20;i++){const draft=rotationDraft(selected[i],'a6e12e0e-95b2-4c29-a99d-3af8cedb6ef4',i,new Date().toISOString());assert.equal(validateCampaignPolicy(draft,selected[i]).ok,true);assert.equal(draft.websiteUrl,selected[i].url);assert.equal(draft.schemaVersion,1);assert(!JSON.stringify(draft.posts).includes('$'));assert(draft.productImageUrl?.includes(selected[i].id))}
})
test('bone meal share holds at 35% over any long run and is evenly spread',()=>{
 const ids=Array.from({length:1000},(_,i)=>rotationProduct(i).id)
 assert.equal(ids.filter(id=>id==='NWS_012').length,350)
 // never back-to-back, and never more than two other posts between features
 let gap=0;for(let i=0;i<ids.length;i++){if(ids[i]==='NWS_012'){assert(i===0||ids[i-1]!=='NWS_012');assert(gap<=2);gap=0}else gap++}
 // any window of 20 consecutive slots holds exactly 7 features
 for(let start=0;start<=980;start+=7)assert.equal(ids.slice(start,start+20).filter(id=>id==='NWS_012').length,7)
 // every other product gets equal airtime
 const counts=new Map<string,number>();for(const id of ids)if(id!=='NWS_012')counts.set(id,(counts.get(id)||0)+1)
 assert.equal(counts.size,13);assert(Math.max(...counts.values())-Math.min(...counts.values())<=1)
 assert.equal(rotationProduct(0).id,'NWS_012');assert.notEqual(rotationProduct(1).id,'NWS_012');assert.throws(()=>rotationProduct(-1))
})
test('bone meal hooks vary between consecutive bone meal posts',()=>{
 const hooks=[0,3,6].map(i=>rotationDraft(rotationProduct(i),'a6e12e0e-95b2-4c29-a99d-3af8cedb6ef4',i,new Date().toISOString()).hook)
 assert.equal(new Set(hooks).size,3)
})
test('out-of-stock products are skipped and an empty catalog fails closed',()=>{
 const products=PRODUCTS.map(p=>({...p,inStock:p.id!=='NWS_012'}));assert(!Array.from({length:30},(_,i)=>rotationProduct(i,products)).some(p=>p.id==='NWS_012'));assert.throws(()=>rotationProduct(0,[]))
})
test('Eastern-time slots follow daylight saving and block off-hour schedules',()=>{
 assert.equal(slotFor('schedule','1',new Date('2026-10-17T12:01:00Z')),'2026-10-17-08');assert.equal(slotFor('schedule','2',new Date('2026-12-17T13:01:00Z')),'2026-12-17-08');assert.equal(slotFor('schedule','1',new Date('2026-10-17T13:01:00Z')),null);assert.equal(slotFor('push','1'),'activation-v1');assert.equal(slotFor('push','2'),'activation-v1')
})
