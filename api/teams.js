import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

const json = (res, status, data) => { res.statusCode=status; res.setHeader('Content-Type','application/json; charset=utf-8'); res.setHeader('Cache-Control','no-store'); res.end(JSON.stringify(data)); };
const validTeam=(x)=>typeof x==='string' && /^(?:[1-9]|1[0-2])팀$/.test(x);
const constantEqual=(a,b)=> {const aa=Buffer.from(String(a)),bb=Buffer.from(String(b));return aa.length===bb.length&&timingSafeEqual(aa,bb);};
const sha=(s)=>createHash('sha256').update(s).digest('hex');
const getEnv=()=>({url:process.env.UPSTASH_REDIS_REST_URL,token:process.env.UPSTASH_REDIS_REST_TOKEN,teacher:process.env.TEACHER_DASHBOARD_PASSWORD,join:process.env.CLASSROOM_JOIN_CODE});
async function redis(env,cmd) {const response=await fetch(env.url,{method:'POST',headers:{Authorization:`Bearer ${env.token}`,'Content-Type':'application/json'},body:JSON.stringify(cmd)});if(!response.ok)throw Error('storage unavailable');const body=await response.json();if(body.error)throw Error('storage error');return body.result;}
const key=(team)=>`cheongram:v4:${team}`;
const sanitize=(body)=>{
 const allowed=new Set(['circle','necklace','code','arrange','choose','inclusion','partition','pigeon']);
 const raw=body?.snapshot||{};
 const step=Number.isInteger(raw.step)?Math.min(8,Math.max(0,raw.step)):0;
 const events=Array.isArray(raw.events)?raw.events.slice(-500).filter(e=>e&&typeof e==='object'&&allowed.has(e.key)&&e.kind==='attempt').map(e=>({key:e.key,correct:e.correct===true,misconception:String(e.misconception||'').slice(0,140),reason:String(e.reason||'').slice(0,180),explanation:String(e.explanation||'').slice(0,500)})):[];
 const hints={};if(raw.hints&&typeof raw.hints==='object') for(const [name,num] of Object.entries(raw.hints))if(allowed.has(name)&&Number.isFinite(num))hints[name]=Math.min(999,Math.max(0,Math.trunc(num)));
 return {step,done:raw.done===true,events,hints};
};
export default async function handler(req,res){
 if(req.method!=='POST')return json(res,405,{error:'POST only'});
 const env=getEnv();if(!env.url||!env.token||!env.teacher||!env.join)return json(res,503,{error:'서버 설정이 완료되지 않았습니다. 교사에게 문의해 주세요.'});
 let body=req.body||{};if(typeof body==='string'){try{body=JSON.parse(body)}catch{return json(res,400,{error:'invalid JSON'})}}
 const action=body?.action;
 try{
  if(action==='join'){
   if(!validTeam(body.team)||!constantEqual(body.pin,env.join))return json(res,403,{error:'팀 번호 또는 수업 입장 코드가 올바르지 않습니다.'});
   const entryKey=key(body.team);
   const token=randomBytes(24).toString('hex');
   const existing=await redis(env,['GET',`${entryKey}:auth`]);
   if(existing)return json(res,409,{error:'이 팀은 이미 등록되어 있습니다. 기존 팀 컴퓨터에서 진행해 주세요.'});
   const didCreate=await redis(env,['SET',`${entryKey}:auth`,sha(token),'NX']);
   if(didCreate!=='OK')return json(res,409,{error:'이미 등록된 팀입니다.'});
   await redis(env,['SADD','cheongram:v4:teams',body.team]);
   return json(res,200,{team:body.team,token});
  }
  if(action==='save'){
   if(!validTeam(body.team)||typeof body.token!=='string'||body.token.length!==48)return json(res,403,{error:'팀 인증이 필요합니다.'});
   const entryKey=key(body.team);const expected=await redis(env,['GET',`${entryKey}:auth`]);
   if(!expected||!constantEqual(expected,sha(body.token)))return json(res,403,{error:'팀 인증 정보가 일치하지 않습니다.'});
   const prior=await redis(env,['GET',`${entryKey}:state`]);const previous=prior?JSON.parse(prior):null;
   const now=Date.now();const snapshot=sanitize(body);
   const startedAt=previous?.startedAt||now;
   const result={team:body.team,...snapshot,startedAt,updatedAt:now,finishedAt:snapshot.done?(previous?.finishedAt||now):null};
   await redis(env,['SET',`${entryKey}:state`,JSON.stringify(result)]);
   return json(res,200,{ok:true});
  }
  if(action==='dashboard'){
   if(!constantEqual(body.password,env.teacher))return json(res,403,{error:'교사 비밀번호가 올바르지 않습니다.'});
   const teams=await redis(env,['SMEMBERS','cheongram:v4:teams']);
   const names=(Array.isArray(teams)?teams:[]).filter(validTeam).sort((a,b)=>parseInt(a)-parseInt(b));
   const results=[];for(const name of names){const raw=await redis(env,['GET',`${key(name)}:state`]);if(raw){try{results.push(JSON.parse(raw))}catch{}}else results.push({team:name,step:0,done:false,events:[],hints:{},startedAt:null,updatedAt:null,finishedAt:null});}
   return json(res,200,{teams:results});
  }
  return json(res,400,{error:'unknown action'});
 }catch(e){return json(res,500,{error:'저장소 통신에 실패했습니다. 잠시 후 다시 시도해 주세요.'})}
}
