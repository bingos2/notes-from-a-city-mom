import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';

const ORIGIN='https://www.citymomnotes.com';
const NS='ncfm:tools:comments:v1:';
const TOOLS=new Set(['bedtime-routine','little-words-big-connections','my-toddlers-little-wins-15-months','baby-memory-book']);
const TTL=90*86400;
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const HEX=/^[a-f0-9]{64}$/;
const unavailable='Comments are temporarily unavailable. Please try again later.';
const hash=x=>createHash('sha256').update(x).digest('hex');
const clean=x=>x.normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g,'').trim();

const SUBMIT=`
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[5])
if redis.call('ZCARD',KEYS[1]) >= 250 then return 0 end
if tonumber(redis.call('GET',KEYS[3]) or '0') >= 5 or tonumber(redis.call('GET',KEYS[4]) or '0') >= 75 then return 0 end
if redis.call('INCR',KEYS[3]) == 1 then redis.call('EXPIRE',KEYS[3],86400) end
if redis.call('INCR',KEYS[4]) == 1 then redis.call('EXPIRE',KEYS[4],3600) end
redis.call('SET',KEYS[2],ARGV[3],'EX',ARGV[4])
redis.call('ZADD',KEYS[1],ARGV[2],ARGV[1])
return 1`;
const MODERATE=`
if ARGV[1] == 'remove' then
 local n=redis.call('HDEL',KEYS[3],ARGV[2]); redis.call('ZREM',KEYS[4],ARGV[2]); return n
end
local row=redis.call('GET',KEYS[2])
if not row then redis.call('ZREM',KEYS[1],ARGV[2]); return 0 end
if ARGV[1] == 'publish' then
 if redis.call('ZCARD',KEYS[4]) >= 500 then return -1 end
 redis.call('HSET',KEYS[3],ARGV[2],row)
 redis.call('ZADD',KEYS[4],ARGV[3],ARGV[2])
end
redis.call('DEL',KEYS[2]); redis.call('ZREM',KEYS[1],ARGV[2])
return 1`;
const LIST_PUBLIC=`
local ids=redis.call('ZREVRANGE',KEYS[1],0,ARGV[1])
local rows={}
for _,id in ipairs(ids) do
 local row=redis.call('HGET',KEYS[2],id)
 if row then table.insert(rows,row) end
end
return rows`;

function config(){
 const e=process.env;
 const url=new URL(e.JOURNAL_REDIS_URL||e.UPSTASH_REDIS_REST_KV_REST_API_URL);
 const token=e.JOURNAL_REDIS_TOKEN||e.UPSTASH_REDIS_REST_KV_REST_API_TOKEN;
 const digest=e.JOURNAL_REVIEW_ADMIN_HASH;
 if(url.protocol!=='https:'||url.username||url.password||!token||!HEX.test(digest||''))throw Error();
 return {url,token,digest};
}
async function redis(c,cmd){
 const r=await fetch(c.url,{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify(cmd)});
 const j=await r.json();
 if(!r.ok||j.error||!Object.hasOwn(j,'result'))throw Error();
 return j.result;
}
function parseRows(result,tool){
 return (Array.isArray(result)?result:[]).flatMap(raw=>{
  if(typeof raw!=='string')return [];
  try{
   const {id,comment,createdAt,tool:storedTool}=JSON.parse(raw);
   return ID.test(id)&&storedTool===tool&&typeof comment==='string'&&comment.length>=5&&comment.length<=800&&typeof createdAt==='string'&&Number.isFinite(Date.parse(createdAt))
    ?[{id,comment,createdAt}]:[];
  }catch{return []}
 });
}
function authorized(req,c){
 const v=req.headers.authorization;
 if(typeof v!=='string'||!/^Bearer [a-zA-Z0-9_-]{32}$/.test(v))return false;
 return timingSafeEqual(Buffer.from(hash(v.slice(7)),'hex'),Buffer.from(c.digest,'hex'));
}
const hasContactDetails=text=>/\b[^\s@]+@[^\s@]+\.[^\s@]+\b|https?:\/\/|\bwww\./i.test(text);

export default async function toolCommentsHandler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 // A preview must never access or change the production comments database.
 if(process.env.VERCEL_ENV!=='production')return res.status(403).json({error:'Comments are available on the live site.'});
 if(req.method!=='GET'&&req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
 const tool=req.query?.tool;
 if(!TOOLS.has(tool))return res.status(400).json({error:'Choose one of the free tools.'});
 if(req.method==='POST'&&req.headers.origin!==ORIGIN)return res.status(403).json({error:'Open the form on City Mom Notes to continue.'});
 const prefix=NS+tool+':';
 const pending=prefix+'pending',published=prefix+'published',publishedIndex=prefix+'published-index';
 const itemKey=id=>prefix+'item:'+id;
 try{
  const c=config();
  if(req.method==='GET'){
   const rows=parseRows(await redis(c,['EVAL',LIST_PUBLIC,2,publishedIndex,published,29]),tool);
   return res.status(200).json({comments:rows.map(({comment})=>({comment}))});
  }
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return res.status(415).json({error:'Send your comment from the form.'});
  const b=req.body;
  if(!b||typeof b!=='object'||Array.isArray(b))return res.status(400).json({error:'The comment request is incomplete.'});
  if(b.action==='submit'){
   if(typeof b.website!=='string'||b.website!==''||typeof b.comment!=='string'||b.comment.length>1600||b.consent!==true)
    return res.status(400).json({error:'Write a short comment and confirm that it may be published.'});
   const comment=clean(b.comment);
   if(comment.length<5||comment.length>800)return res.status(400).json({error:'Use 5–800 characters for your comment.'});
   if(hasContactDetails(comment))return res.status(400).json({error:'Please remove email addresses and links from your comment.'});
   const id=randomUUID(),now=Date.now();
   const src=typeof req.headers['x-vercel-forwarded-for']==='string'?req.headers['x-vercel-forwarded-for'].trim():'';
   const ip=isIP(src)?src:'unknown';
   const network=createHmac('sha256',c.token).update('tool-comments/v1:'+ip).digest('hex');
   const row=JSON.stringify({id,tool,comment,createdAt:new Date(now).toISOString()});
   const count=await redis(c,['EVAL',SUBMIT,4,pending,itemKey(id),NS+'rate:'+network,NS+'rate:site',id,now,row,TTL,now-TTL*1000]);
   if(Number(count)!==1)return res.status(429).json({error:'The comment form has reached its submission limit. Please try again later.'});
   return res.status(201).json({received:true});
  }
  if(!['commentQueue','publish','reject','remove'].includes(b.action))return res.status(400).json({error:'Unknown comment action.'});
  if(!authorized(req,c))return res.status(401).json({error:'The moderation key is not correct.'});
  if(b.action==='commentQueue'){
   await redis(c,['ZREMRANGEBYSCORE',pending,'-inf',Date.now()-TTL*1000]);
   const ids=(await redis(c,['ZREVRANGE',pending,0,249])||[]).filter(x=>typeof x==='string'&&ID.test(x));
   const [waiting,live]=await Promise.all([
    ids.length?redis(c,['MGET',...ids.map(itemKey)]):Promise.resolve([]),
    redis(c,['EVAL',LIST_PUBLIC,2,publishedIndex,published,499])
   ]);
   return res.status(200).json({pending:parseRows(waiting,tool),published:parseRows(live,tool)});
  }
  if(typeof b.id!=='string'||!ID.test(b.id))return res.status(400).json({error:'Select a comment first.'});
  const result=Number(await redis(c,['EVAL',MODERATE,4,pending,itemKey(b.id),published,publishedIndex,b.action,b.id,Date.now()]));
  if(result!==1)return res.status(409).json({error:result===-1?'The published list is full.':'That comment is no longer in this list.'});
  return res.status(200).json({updated:true});
 }catch{return res.status(503).json({error:unavailable});}
}
