import { assertSameOrigin, isAdmin } from '../../src/auth.js';
const H={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:H});
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const rootSecret=env=>String(env.ANKOO_SESSION_SECRET||env.ANKOO_LIST_CODE||'');
const kvName='ankoo:x:sorsa-key:v1';
function trustedMedia(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((u.hostname==='video.twimg.com'&&u.pathname.endsWith('.mp4'))||u.hostname==='pbs.twimg.com')}catch{return false}}
function postId(value){try{const u=new URL(value);return u.protocol==='https:'&&['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(u.hostname)&&!u.username&&!u.password&&u.pathname.match(/\/status\/(\d{1,25})(?:\/|$)/)?.[1]}catch{return null}}
async function hmac(env){return crypto.subtle.importKey('raw',enc.encode('ankoo-x-ticket:'+rootSecret(env)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function ticket(env,url){if(!trustedMedia(url)||!rootSecret(env))return '';const claim=b64(enc.encode(JSON.stringify({url,exp:Date.now()+3600000})));return claim+'.'+b64(await crypto.subtle.sign('HMAC',await hmac(env),enc.encode(claim)))}
async function verify(env,t){try{if(!rootSecret(env)||t.length>4096)return null;const [claim,sig,extra]=t.split('.');if(extra||!claim||!sig||!await crypto.subtle.verify('HMAC',await hmac(env),unb64(sig),enc.encode(claim)))return null;const obj=JSON.parse(dec.decode(unb64(claim)));return obj.exp>Date.now()&&trustedMedia(obj.url)?obj.url:null}catch{return null}}
async function encryptionKey(env){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode('ankoo-x-key-v1:'+rootSecret(env))),{name:'AES-GCM'},false,['encrypt','decrypt'])}
async function storedKey(env){if(env.SORSA_API_KEY)return String(env.SORSA_API_KEY);try{const raw=await env.LIST?.get(kvName);if(!raw)return '';const data=JSON.parse(raw);return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(data.iv)},await encryptionKey(env),unb64(data.value)))}catch{return ''}}
async function saveKey(env,key){const iv=crypto.getRandomValues(new Uint8Array(12));const value=await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(env),enc.encode(key));await env.LIST.put(kvName,JSON.stringify({iv:b64(iv),value:b64(value)}))}
export async function onRequestGet({request,env}){
 const url=new URL(request.url),t=url.searchParams.get('media');
 if(t){const media=await verify(env,t);if(!media)return reply({error:'Prévia expirada; consulte o post novamente.'},403);
  try{const headers={};const range=request.headers.get('range');if(range&&/^bytes=\d*-\d*$/.test(range))headers.Range=range;
  const res=await fetch(media,{headers,redirect:'manual'});if(![200,206].includes(res.status))return reply({error:'Mídia indisponível.'},502);
  const out=new Headers({'cache-control':'private, max-age=300','x-content-type-options':'nosniff'});
  for(const name of ['content-type','content-length','content-range','accept-ranges'])if(res.headers.has(name))out.set(name,res.headers.get(name));
  return new Response(res.body,{status:res.status,headers:out})}catch{return reply({error:'Não foi possível abrir a mídia.'},502)}
 }
 const admin=await isAdmin(request,env);return reply({admin,default_key:Boolean(await storedKey(env)),can_save:admin&&!!env.LIST&&!!rootSecret(env)});
}
export async function onRequestPost({request,env}){
 if(!assertSameOrigin(request))return reply({error:'Origem inválida.'},403);
 let data;try{const body=await request.text();if(body.length>4096)return reply({error:'Requisição inválida.'},413);data=JSON.parse(body)}catch{return reply({error:'JSON inválido.'},400)}
 const admin=await isAdmin(request,env);let key=typeof data.key==='string'?data.key.trim():'';
 if(data.action==='provision-default'){
   const supplied=typeof data.token==='string'?data.token:'';
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(supplied))),v=>v.toString(16).padStart(2,'0')).join('');
   if(digest!=='956cd00f171125381038eaaf32e98f0f04c77c1be7b7fe3fb420c841c0c0d6dc'||!env.LIST||!rootSecret(env))return reply({error:'Não autorizado.'},403);
   if(await env.LIST.get('ankoo:x:provision-used:v1'))return reply({error:'Configuração inicial já utilizada.'},409);
   if(!/^[\w-]{16,160}$/.test(key))return reply({error:'Chave inválida.'},400);
   await saveKey(env,key);
   await env.LIST.put('ankoo:x:provision-used:v1','1');
   return reply({saved:true});
 }
 if(data.action==='save'){if(!admin||!env.LIST||!rootSecret(env))return reply({error:'Entre como administrador no Ankoo.'},403);if(env.SORSA_API_KEY)return reply({error:'A chave de produção já é configurada na Cloudflare.'},409);if(!/^[\w-]{16,160}$/.test(key))return reply({error:'Chave inválida.'},400);await saveKey(env,key);return reply({saved:true})}
 if(data.action!=='lookup')return reply({error:'Ação inválida.'},400);
 if(!key){
  key=await storedKey(env);
  // Limita apenas rajadas de consultas públicas na chave compartilhada.
  // Administradores e chaves próprias não ficam sujeitos a esse limite.
  if(key&&!admin&&env.LIST){
    const ip=request.headers.get('CF-Connecting-IP')||'unknown';
    const hash=b64(await crypto.subtle.digest('SHA-256',enc.encode(ip)));
    const slot=Math.floor(Date.now()/60000),rk='ankoo:x:rate:'+slot+':'+hash;
    const count=Number(await env.LIST.get(rk)||0);
    if(count>=10)return reply({error:'Muitas consultas com a chave padrão. Aguarde um minuto ou use sua chave própria.'},429);
    await env.LIST.put(rk,String(count+1),{expirationTtl:120});
  }
 }
 if(!/^[\w-]{16,160}$/.test(key))return reply({error:'Informe uma chave Sorsa válida.'},400);
 const id=postId(data.link);if(!id)return reply({error:'Informe um link público do X.'},400);
 if(!rootSecret(env))return reply({error:'O serviço de mídia precisa da configuração do Ankoo.'},503);
 try{
 const response=await fetch('https://api.sorsa.io/v3/tweet-info-bulk',{method:'POST',headers:{ApiKey:key,'Content-Type':'application/json'},body:JSON.stringify({tweet_links:[id]}),redirect:'manual'});
 if(!response.ok)return reply({error:'Sorsa retornou HTTP '+response.status+'. Confira a chave e o saldo.'},502);
 const json=await response.json(),results=[],seen=new Set();
 for(const tweet of json.tweets||[]){for(const e of tweet.entities||[]){if(!['video','gif','animated_gif'].includes(e.type)||!trustedMedia(e.link)||new URL(e.link).hostname!=='video.twimg.com'||seen.has(e.link))continue;seen.add(e.link);
 const ref=await ticket(env,e.link),thumb=await ticket(env,e.preview);
 results.push({id:String(tweet.id),ref,kind:e.link.includes('/tweet_video/')||e.type!=='video'?'gif':'video',thumbnail:thumb, text:String(tweet.full_text||'').slice(0,500)})}}
 return reply({results,requests:1,missing:results.length?[]:[id]})
 }catch{return reply({error:'Falha ao consultar a Sorsa.'},502)}
}
