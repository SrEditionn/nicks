const GIF_LIMIT=20000000;
const mediaURL=ref=>'/api/x?media='+encodeURIComponent(ref);
function waitMedia(video,event,signal,timeout=20000){return new Promise((resolve,reject)=>{let timer;const clean=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',bad);signal?.removeEventListener('abort',cancel)};const ok=()=>{clean();resolve()};const bad=()=>{clean();reject(Error('Não foi possível abrir o vídeo. Consulte o post novamente.'))};const cancel=()=>{clean();reject(new DOMException('Cancelado','AbortError'))};if(signal?.aborted)return cancel();video.addEventListener(event,ok,{once:true});video.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',cancel,{once:true});timer=setTimeout(bad,timeout)})}
async function captureGif(ref,cfg,{sample=false,signal,progress=()=>{}}={}){
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';let worker;
 try{
  const loaded=waitMedia(v,'loadeddata',signal);v.src=mediaURL(ref);v.load();await loaded;
  const a=Number(cfg.start)||0,b=Math.min(v.duration,Number(cfg.end)||Math.min(15,v.duration));
  if(!(b>a)||b-a>25.001)throw Error('Selecione um trecho válido de até 25 s.');
  const fps=cfg.fps==='original'?25:Number(cfg.fps)||15; // browsers do not expose source frame rate reliably
  const width=Math.max(2,Math.floor((cfg.width==='original'?v.videoWidth:Math.min(v.videoWidth,Number(cfg.width)||640))/2)*2);
  const height=Math.max(2,Math.round(v.videoHeight*width/v.videoWidth/2)*2);
  if(width*height>2073600)throw Error('A mídia original é muito grande para conversão no navegador. Escolha uma largura menor.');
  const n=Math.max(1,Math.round((b-a)*fps)),c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Canvas indisponível.');
  async function frame(t){if(signal?.aborted)throw new DOMException('Cancelado','AbortError');t=Math.min(v.duration-.001,Math.max(0,t));if(Math.abs(v.currentTime-t)>.0001){const done=waitMedia(v,'seeked',signal);v.currentTime=t;await done}ctx.drawImage(v,0,0,width,height);return ctx.getImageData(0,0,width,height).data.buffer}
  const samples=[];for(let i=0;i<Math.min(8,n);i++)samples.push(await frame(a+Math.min(n-1,Math.floor(i*(n-1)/Math.max(1,Math.min(8,n)-1)))/fps));
  worker=new Worker('/x/gif-worker.js');let pending;
  function send(data,transfer=[]){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(new DOMException('Cancelado','AbortError'));const cancel=()=>{worker.terminate();reject(new DOMException('Cancelado','AbortError'))};signal?.addEventListener('abort',cancel,{once:true});worker.onmessage=e=>{signal?.removeEventListener('abort',cancel);if(e.data.type==='error')reject(Error(e.data.message));else resolve(e.data)};worker.onerror=e=>{signal?.removeEventListener('abort',cancel);reject(Error(e.message||'Falha no conversor.'))};worker.postMessage(data,transfer)})}
  await send({type:'init',width,height,fps,frames:n,samples},samples);
  for(let i=0;i<n;i++){const rgba=await frame(a+i/fps);await send({type:'frame',rgba},[rgba]);if(i%5===0||i===n-1)progress((i+1)/n)}
  const {blob}=await send({type:'finish'});if(!sample&&blob.size>=GIF_LIMIT)throw Error('O GIF ficou com '+(blob.size/1e6).toFixed(2)+' MB. Reduza a duração ou aplique uma recomendação; nenhuma qualidade foi alterada.');
  return {blob,seconds:b-a,bytes_per_second:blob.size/(b-a),width,height,fps}
 }finally{worker?.terminate();v.removeAttribute('src');v.load()}
}
function zipFiles(files){let chunks=[],central=[],offset=0;const enc=new TextEncoder(),table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});const crc=u=>{let c=0xffffffff;for(const b of u)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0};function header(size){let b=new Uint8Array(size),d=new DataView(b.buffer);return {b,u16:(o,v)=>d.setUint16(o,v,true),u32:(o,v)=>d.setUint32(o,v,true)}}return(async()=>{for(const file of files){const name=enc.encode(file.name),data=new Uint8Array(await file.blob.arrayBuffer()),c=crc(data),l=header(30),h=header(46);l.u32(0,0x04034b50);l.u16(4,20);l.u32(14,c);l.u32(18,data.length);l.u32(22,data.length);l.u16(26,name.length);h.u32(0,0x02014b50);h.u16(4,20);h.u16(6,20);h.u32(16,c);h.u32(20,data.length);h.u32(24,data.length);h.u16(28,name.length);h.u32(42,offset);chunks.push(l.b,name,data);central.push(h.b,name);offset+=30+name.length+data.length}const size=central.reduce((n,x)=>n+x.length,0),end=header(22);end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,size);end.u32(16,offset);return new Blob([...chunks,...central,end.b],{type:'application/zip'})})()}
