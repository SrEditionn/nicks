
const $=id=>document.getElementById(id);
let items=[],usage=0,canGIF=false,busy=false,defaultKey=false,saving=false;
const trims=new Map(), selected=new Set(), refreshers=new Map();
const LIMIT=20000000, MAX_DURATION=25;
const links=()=>[...new Set($('links').value.trim().split(/\s+/).filter(Boolean))];
const fmtTime=n=>{n=Math.max(0,n);let m=Math.floor(n/60),s=n-m*60;return m?m+':'+s.toFixed(1).padStart(4,'0'):s.toFixed(1)+' s'};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function message(text,error=false){$('msg').textContent=text;$('msg').className=text?'msg'+(error?' error':''):'msg hidden'}
function update(){let n=links().length;$('count').textContent=n>1?'Cole um único link por vez.':'1 consulta por link';$('search').disabled=busy||saving||n!==1}
$('links').addEventListener('input',update);$('links').addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('search').disabled)$('search').click()});$('show').onclick=()=>{let k=$('key');k.type=k.type==='password'?'text':'password';$('show').textContent=k.type==='password'?'Mostrar':'Ocultar'};
$('paste').onclick=async()=>{try{$('links').value=(await navigator.clipboard.readText()).trim();update()}catch{message('Use Ctrl+V no campo de links.',true)}}
async function request(body){const opt={credentials:'same-origin',headers:{}};if(body){opt.method='POST';opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}const res=await fetch('/api/x',opt);const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'Erro '+res.status);return data}
async function status(){try{const d=await request();canGIF=!!window.Worker;defaultKey=d.default_key;$('key').placeholder=defaultKey?'Usar chave padrão':'Cole sua chave de API';$('keyNote').textContent=defaultKey?'A chave padrão é usada se este campo estiver vazio.':'Chave padrão ainda não configurada. Informe a sua.';$('saveKey').hidden=!d.can_save;$('loginHint').hidden=d.admin;$('status').textContent='Online • '+usage+' consulta(s)';$('notice').textContent=canGIF?'':'Este navegador não suporta conversão GIF.';$('notice').classList.toggle('hidden',canGIF);selectionUI()}catch{$('status').textContent='Servidor indisponível'}}
$('clearKey').onclick=()=>{$('key').value='';document.querySelector('.api-settings').open=false;message('Chave padrão selecionada.')};
$('saveKey').onclick=async()=>{try{await request({action:'save',key:$('key').value});$('key').value='';message('Chave padrão salva no servidor.');await status()}catch(e){message(e.message,true)}};
function options(ref){const t=trims.get(ref)||{};return {width:$('resolution').value,fps:$('fps').value,start:t.start??0,end:t.start!==undefined?+(t.start+t.duration).toFixed(3):undefined}}
function refreshAll(){for(const fn of refreshers.values())fn()}
$('resolution').onchange=refreshAll;$('fps').onchange=refreshAll;
$('reset').onclick=()=>{$('resolution').value='640';$('fps').value='15';refreshAll()}
function selectionUI(){const n=selected.size,ready=[...selected].every(ref=>trims.has(ref));$('selectionCount').textContent=items.length>1?(n?n+' de '+items.length+' selecionados':'Escolha quais GIFs deseja baixar.'):(n?'1 GIF selecionado':'Selecione o GIF.');$('allgif').textContent=saving?'Preparando…':n>1?'Baixar '+n+' GIFs (ZIP)':'Baixar GIF';$('allgif').disabled=saving||!canGIF||!n||!ready}
function render(){let grid=$('grid');grid.replaceChildren();refreshers.clear();$('results').classList.remove('hidden');$('title').textContent=items.length+' mídia(s) encontrada(s)';grid.classList.toggle('single',items.length===1);selectionUI();
for(const item of items){
 let card=document.createElement('article');card.className='card';
 let v=document.createElement('video');v.className='preview';v.src=mediaURL(item.ref);if(item.thumbnail)v.poster=mediaURL(item.thumbnail);
 v.controls=true;v.loop=true;v.muted=true;v.playsInline=true;v.preload='auto';card.append(v);
 let b=document.createElement('div');b.className='card-body';let pick=document.createElement('label');pick.className='pick';
 let chk=document.createElement('input');chk.type='checkbox';chk.checked=selected.has(item.ref);chk.onchange=()=>{if(chk.checked)selected.add(item.ref);else selected.delete(item.ref);card.classList.toggle('selected',chk.checked);selectionUI()};
 let tag=document.createElement('span');tag.className='tag';tag.textContent=item.kind==='gif'?'GIF DO X':'VÍDEO → GIF';pick.append(chk,tag);b.append(pick);card.classList.toggle('selected',chk.checked);
 let meta=document.createElement('div');meta.className='metadata';meta.textContent='Carregando duração original…';b.append(meta);
 let p=document.createElement('p');p.textContent=item.text||('Post '+item.id);b.append(p);
 let controls=document.createElement('div');controls.className='clip-controls';controls.hidden=true;
 let fields={};for(const [name,title] of [['start','Início'],['duration','Duração']]){
  let wrap=document.createElement('div');wrap.className='slider-wrap';let label=document.createElement('label');let readout=document.createElement('strong');let text=document.createElement('span');text.textContent=title;label.append(text,readout);
  let input=document.createElement('input');input.type='range';input.step='.1';input.min='0';input.value='0';input.setAttribute('aria-label',title);fields[name]={input,readout};wrap.append(label,input);controls.append(wrap)
 }
 let summary=document.createElement('div');summary.className='clip-summary';controls.append(summary);
 let play=document.createElement('button');play.textContent='Reproduzir trecho';play.className='clip-play';controls.append(play);
 let estimation=document.createElement('div');estimation.className='estimate';
 let stat=document.createElement('div');stat.className='estimate-heading';
 let value=document.createElement('strong');value.textContent='— MB';let note=document.createElement('span');note.textContent='Estimativa / 20 MB';stat.append(value,note);
 let track=document.createElement('div');track.className='size-track';let fill=document.createElement('div');track.append(fill);
 let detail=document.createElement('div');detail.className='metadata';
 let recommendation=document.createElement('div');recommendation.className='recommendation';
 let recText=document.createElement('div');let apply=document.createElement('button');apply.textContent='Usar duração recomendada';let applyQuality=document.createElement('button');applyQuality.hidden=true;recommendation.append(recText,apply,applyQuality);
 estimation.append(stat,track,detail,recommendation);controls.append(estimation);b.append(controls);card.append(b);grid.append(card);
 let sample=null,timer=null,pending=false,lastKey='',generation=0,clipStop=null,abort=null;
 const live=()=>card.isConnected&&trims.has(item.ref);
 const dimensions=()=>{const w=$('resolution').value==='original'?v.videoWidth:Math.min(v.videoWidth,Number($('resolution').value));return [Math.max(2,Math.floor(w/2)*2),Math.max(2,Math.round(v.videoHeight*w/v.videoWidth/2)*2)]};
 function estimateView(){
  if(!live())return;const t=trims.get(item.ref),[w,h]=dimensions(),fps=$('fps').value==='original'?null:Number($('fps').value);
  let bytesPerSecond=sample?.rate??(w*h*(fps||25)*0.58),size=bytesPerSecond*t.duration;
  const safe=Math.min(MAX_DURATION,v.duration-t.start,LIMIT/bytesPerSecond*.9);
  value.textContent='~ '+(size/1000000).toFixed(2)+' MB';fill.style.width=Math.min(100,size/LIMIT*100)+'%';estimation.classList.toggle('over',size>=LIMIT);
  detail.textContent=w+' × '+h+' · '+(fps?fps+' FPS · ':'FPS original · ')+(fps?Math.round(t.duration*fps)+' quadros · ':'')+(pending?'Verificando amostra…':sample?'Estimativa por amostra':'Estimativa inicial');
  if(size>=LIMIT){let rec=Math.max(.1,Math.floor(safe*10)/10);recText.textContent='Recomendado nesta qualidade: até '+rec.toFixed(1)+' s, sem reduzir a resolução ou o FPS.';apply.onclick=()=>{t.duration=clamp(rec,.1,Math.min(MAX_DURATION,v.duration-t.start));sync(false)};recommendation.hidden=false}
  else{recText.textContent='Dentro do limite estimado. Tempo sugerido nesta qualidade: até '+Math.max(.1,safe).toFixed(1)+' s.';apply.onclick=null;recommendation.hidden=false;apply.hidden=true}
  if(size>=LIMIT){apply.hidden=false;let possible=[];const currentFps=fps||25;for(const width of [1280,960,720,640,480,320])for(const rate of [30,25,24,20,15,12,10]){if(width>w||rate>currentFps)continue;const predicted=size*(width/w)**2*(rate/currentFps);if(predicted<LIMIT*.9)possible.push({width,rate,predicted,score:(width/w)*.65+(rate/currentFps)*.35})}possible.sort((a,b)=>b.score-a.score);const choice=possible[0];applyQuality.hidden=!choice;if(choice){applyQuality.textContent='Manter duração: '+choice.width+' px / '+choice.rate+' FPS (~ '+(choice.predicted/1000000).toFixed(1)+' MB)';applyQuality.onclick=()=>{$('resolution').value=String(choice.width);$('fps').value=String(choice.rate);refreshAll()}}}else applyQuality.hidden=true;
 }
 function schedule(){
  if(!live())return;let t=trims.get(item.ref),cfg=options(item.ref),sampleLength=Math.min(3,t.duration),key=[cfg.width,cfg.fps,t.start.toFixed(1),sampleLength.toFixed(1)].join('|');
  if(key===lastKey){estimateView();return}lastKey=key;sample=null;pending=canGIF;clearTimeout(timer);abort?.abort();abort=new AbortController();const signal=abort.signal;let gen=++generation;estimateView();
  if(!canGIF)return;
  timer=setTimeout(async()=>{try{const d=await captureGif(item.ref,{...cfg,start:t.start,end:+(t.start+sampleLength).toFixed(3)},{sample:true,signal});if(gen!==generation||!live())return;sample={rate:d.bytes_per_second};pending=false;estimateView()}catch(e){if(gen!==generation||!live())return;pending=false;estimateView();detail.textContent+=' · amostra indisponível'}},750)
 }
 function sync(seek){
  if(!live())return;let t=trims.get(item.ref);let duration=v.duration;
  t.start=clamp(t.start,0,Math.max(0,duration-.1));t.duration=clamp(t.duration,Math.min(.1,duration-t.start),Math.min(MAX_DURATION,duration-t.start));
  fields.start.input.max=String(Math.max(0,duration-.1));fields.start.input.value=t.start;fields.start.readout.textContent=fmtTime(t.start);
  fields.duration.input.min=String(Math.min(.1,duration-t.start));fields.duration.input.max=String(Math.min(MAX_DURATION,duration-t.start));fields.duration.input.value=t.duration;fields.duration.readout.textContent=fmtTime(t.duration);
  summary.textContent='Trecho '+fmtTime(t.start)+' → '+fmtTime(t.start+t.duration)+' de '+fmtTime(duration);
  if(seek){v.pause();if(clipStop)v.removeEventListener('timeupdate',clipStop);v.currentTime=t.start;v.loop=false}schedule();selectionUI()
 }
 fields.start.input.oninput=()=>{trims.get(item.ref).start=Number(fields.start.input.value);sync(true)};
 fields.duration.input.oninput=()=>{trims.get(item.ref).duration=Number(fields.duration.input.value);sync(false)};
 play.onclick=()=>{let t=trims.get(item.ref);if(!t)return;if(clipStop)v.removeEventListener('timeupdate',clipStop);v.currentTime=t.start;v.loop=false;v.play().catch(()=>{});clipStop=()=>{if(v.currentTime>=t.start+t.duration){v.pause();v.removeEventListener('timeupdate',clipStop)}};v.addEventListener('timeupdate',clipStop)};
 v.onloadedmetadata=()=>{if(!Number.isFinite(v.duration)||v.duration<=0)return;meta.textContent=v.videoWidth+' × '+v.videoHeight+' · '+fmtTime(v.duration);if(!trims.has(item.ref))trims.set(item.ref,{start:0,duration:Math.min(15,v.duration)});controls.hidden=false;sync(false)};
 v.onerror=()=>{meta.textContent='Prévia indisponível; tente buscar o post novamente.'};
 refreshers.set(item.ref,schedule);
}}
$('search').onclick=async()=>{let key=$('key').value.trim();if(!key&&!defaultKey){message('Informe sua chave de API nas configurações.',true);document.querySelector('.api-settings').open=true;$('key').focus();return}busy=true;update();message('Buscando pela Sorsa…');try{let d=await request({action:'lookup',key,link:links()[0]});usage+=d.requests;items=d.results;trims.clear();selected.clear();if(items.length===1)selected.add(items[0].ref);message(d.missing.length?'Post sem mídia disponível.':'Consulta concluída.');await status();render()}catch(e){message(e.message,true)}finally{busy=false;update()}};
async function save(refs){saving=true;selectionUI();update();const files=[];try{for(let i=0;i<refs.length;i++){const ref=refs[i],item=items.find(x=>x.ref===ref);const result=await captureGif(ref,options(ref),{progress:p=>message('Convertendo GIF '+(i+1)+' de '+refs.length+' · '+Math.round(p*100)+'%')});files.push({name:(item?.id||'gif')+'_'+(i+1)+'.gif',blob:result.blob})}const blob=files.length===1?files[0].blob:await zipFiles(files);const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=files.length===1?files[0].name:'gifs.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);message('Arquivo pronto: '+(blob.size/1e6).toFixed(2)+' MB.')}catch(e){message(e.message,true);$('msg').scrollIntoView({block:'nearest'})}finally{saving=false;selectionUI();update()}}
$('allgif').onclick=()=>{save([...selected])};update();status();
