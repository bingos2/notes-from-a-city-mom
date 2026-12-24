// Offline-only integration test: actual Vercel handler, synthetic Redis transport/Lua behavior.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import handler from '../api/journal-checkout.js';
export const TEST_KEY='abcdefghijklmnopqrstuvwx01234567';
export const TOOL_SLUGS=['bedtime-routine','little-words-big-connections','my-toddlers-little-wins-15-months'];
export const TEST_ORIGIN='https://www.citymomnotes.com';

export function createMockRedis(){
 const items=new Map(),sets=new Map(),hashes=new Map(),rates=new Map();
 const map=(all,key)=>{if(!all.has(key))all.set(key,new Map());return all.get(key)};
 const sorted=(key)=>[...map(sets,key)].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
 const expire=(key,cutoff)=>{const set=map(sets,key);for(const [id,t]of set)if(t<=cutoff)set.delete(id)};
 const stats={calls:0};
 const fetch=async(url,options)=>{
  assert.equal(String(url),'https://mock-redis.invalid/');
  assert.equal(options.headers.Authorization,'Bearer fake-token');
  const cmd=JSON.parse(options.body);stats.calls++;
  for(const key of cmd.filter(x=>typeof x==='string'&&x.startsWith('ncfm:')))assert(key.startsWith('ncfm:tools:comments:v1:'));
  let result;
  if(cmd[0]==='EVAL'){
   const [,script,n,...other]=cmd,keys=other.slice(0,n),arg=other.slice(n);
   if(script.includes('return rows')){
    result=sorted(keys[0]).slice(0,arg[0]+1).map(id=>map(hashes,keys[1]).get(id)).filter(Boolean);
   }else if(script.includes("redis.call('INCR'")){
    const [pend,item,network,site]=keys,[id,now,row,ttl,cutoff]=arg;
    expire(pend,cutoff);
    if(map(sets,pend).size>=250||(rates.get(network)||0)>=5||(rates.get(site)||0)>=75)result=0;
    else {rates.set(network,(rates.get(network)||0)+1);rates.set(site,(rates.get(site)||0)+1);items.set(item,row);map(sets,pend).set(id,now);assert.equal(ttl,90*86400);result=1;}
   }else if(script.includes("ARGV[1] == 'remove'")){
    const [pend,item,pub,index]=keys,[action,id,now]=arg;
    if(action==='remove'){result=Number(map(hashes,pub).delete(id));map(sets,index).delete(id)}
    else if(!items.has(item)){map(sets,pend).delete(id);result=0}
    else if(action==='publish'&&map(sets,index).size>=500)result=-1;
    else {if(action==='publish'){map(hashes,pub).set(id,items.get(item));map(sets,index).set(id,now)}items.delete(item);map(sets,pend).delete(id);result=1}
   }else throw Error('Unexpected Redis script');
  }else if(cmd[0]==='ZREMRANGEBYSCORE'){expire(cmd[1],cmd[3]);result=1;}
  else if(cmd[0]==='ZREVRANGE')result=sorted(cmd[1]).slice(cmd[2],cmd[3]+1);
  else if(cmd[0]==='MGET')result=cmd.slice(1).map(k=>items.get(k)||null);
  else throw Error('Unexpected Redis command '+cmd[0]);
  return {ok:true,json:async()=>({result})};
 };
 return {fetch,stats,items};
}
export function configureMock(){
 process.env.VERCEL_ENV='production';
 process.env.JOURNAL_REDIS_URL='https://mock-redis.invalid/';
 process.env.JOURNAL_REDIS_TOKEN='fake-token';
 process.env.JOURNAL_REVIEW_ADMIN_HASH=createHash('sha256').update(TEST_KEY).digest('hex');
 const redis=createMockRedis();globalThis.fetch=redis.fetch;return redis;
}
export async function invoke(tool,{method='GET',body,origin=TEST_ORIGIN,key,ip='203.0.113.1',type='application/json'}={}){
 const r={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data;return this}};
 await handler({method,query:{journalRoute:'tool-comments',tool},headers:{origin,'content-type':type,'x-vercel-forwarded-for':ip,...(key?{authorization:'Bearer '+key}:{})},body},r);
 return {code:r.code,data:r.data,headers:r.headers};
}
async function test(){
 const redis=configureMock(),a=TOOL_SLUGS[0],b=TOOL_SLUGS[1],c=TOOL_SLUGS[2];
 const submit=(tool,comment,over={})=>invoke(tool,{method:'POST',body:{action:'submit',comment,consent:true,website:'',...over}});
 const admin=(tool,action,id,key=TEST_KEY)=>invoke(tool,{method:'POST',body:{action,id},key});
 const queue=tool=>admin(tool,'commentQueue');
 let r,checks=0;const same=(actual,expected)=>{assert.deepEqual(actual,expected);checks++};
 process.env.VERCEL_ENV='preview';same((await invoke(a)).code,403);same(redis.stats.calls,0);
 process.env.VERCEL_ENV='production';
 same((await invoke('fake-tool')).code,400);same((await invoke(a,{method:'DELETE'})).code,405);
 same((await invoke(a,{method:'POST',origin:'https://bad.invalid',body:{action:'submit'}})).code,403);
 same((await invoke(a,{method:'POST',type:'text/plain',body:{action:'submit'}})).code,415);
 same((await submit(a,'Useful tool!',{consent:false})).code,400);
 same((await submit(a,'Useful tool!',{website:'bot'})).code,400);
 same((await submit(a,'  ')).code,400);
 same((await submit(a,'x'.repeat(801))).code,400);
 same((await submit(a,'email me at foo@example.invalid')).code,400);
 same((await submit(a,'visit https://example.invalid')).code,400);
 same((await invoke(a)).data,{comments:[]});
 // Plain text only; extra supplied fields never stored or made public.
 same((await submit(a,'Worked for us! <img src=x onerror=alert(1)>',{rating:5,email:'ignore@example.invalid',name:'ignore'})).code,201);
 same((await invoke(a)).data,{comments:[]});
 same((await invoke(b)).data,{comments:[]});
 same((await admin(a,'commentQueue',undefined,'bad')).code,401);
 r=await queue(a);same(r.code,200);same(r.data.pending.length,1);same(Object.keys(r.data.pending[0]).sort(),['comment','createdAt','id']);
 const id=r.data.pending[0].id;
 const stored=JSON.parse([...redis.items.values()][0]);same(Object.keys(stored).sort(),['comment','createdAt','id','tool']);
 same((await queue(b)).data.pending,[]);
 same((await admin(b,'publish',id)).code,409);
 same((await admin(a,'publish',id)).code,200);
 same((await invoke(a)).data,{comments:[{comment:'Worked for us! <img src=x onerror=alert(1)>'}]});
 same((await invoke(b)).data,{comments:[]});
 same((await queue(a)).data.pending,[]);
 same((await admin(a,'remove',id)).code,200);
 same((await invoke(a)).data,{comments:[]});
 same((await submit(b,'Easy to use!')).code,201);
 r=await queue(b);same((await admin(b,'reject',r.data.pending[0].id)).code,200);
 same((await queue(b)).data.pending,[]);
 same((await submit(c,'Clear guide!')).code,201);
 same((await submit(a,'Another comment')).code,201);
 same((await submit(b,'One more comment')).code,201);
 same((await submit(c,'Rate limited')).code,429);
 r=await invoke(c);same(r.headers['Cache-Control'],'no-store');
 console.log('PASS '+checks+' assertions — mock Redis only; no production access');
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url)await test();
