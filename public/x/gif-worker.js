/* Browser GIF89a encoder: weighted median-cut palette, lookup table, LZW. */
let width,height,fps,palette,lut,out,frameCount,frameNo,bytes;
const byte=n=>bytes.push(n&255);
const word=n=>{byte(n);byte(n>>8)};
const ascii=s=>{for(const c of s)byte(c.charCodeAt(0))};
function buildPalette(samples){
 const h=new Uint32Array(32768);
 for(const rgba of samples)for(let i=0;i<rgba.length;i+=16)h[((rgba[i]>>3)<<10)|((rgba[i+1]>>3)<<5)|(rgba[i+2]>>3)]++;
 let colors=[];for(let k=0;k<h.length;k++)if(h[k])colors.push({r:(k>>10)*8+4,g:((k>>5)&31)*8+4,b:(k&31)*8+4,n:h[k]});
 if(!colors.length)colors=[{r:0,g:0,b:0,n:1}];
 function box(a){let min=[255,255,255],max=[0,0,0],n=0;for(const c of a){const v=[c.r,c.g,c.b];for(let i=0;i<3;i++){min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i])}n+=c.n}let span=max.map((v,i)=>v-min[i]),axis=span.indexOf(Math.max(...span));return {a,n,axis,score:span[axis]*Math.sqrt(n)}}
 let boxes=[box(colors)];while(boxes.length<256){boxes.sort((a,b)=>b.score-a.score);let x=boxes.shift();if(x.a.length<2){boxes.unshift(x);break}let axis=['r','g','b'][x.axis];x.a.sort((a,b)=>a[axis]-b[axis]);let n=0,i=0;while(i<x.a.length-1&&n<x.n/2)n+=x.a[i++].n;i=Math.max(1,Math.min(i,x.a.length-1));boxes.push(box(x.a.slice(0,i)),box(x.a.slice(i)))}
 palette=new Uint8Array(768);for(let i=0;i<boxes.length;i++){let x=boxes[i],r=0,g=0,b=0;for(let c of x.a){r+=c.r*c.n;g+=c.g*c.n;b+=c.b*c.n}palette.set([Math.round(r/x.n),Math.round(g/x.n),Math.round(b/x.n)],i*3)}
 lut=new Uint8Array(32768);for(let i=0;i<lut.length;i++){let r=(i>>10)*8+4,g=((i>>5)&31)*8+4,b=(i&31)*8+4,dist=Infinity,j0=0;for(let j=0;j<boxes.length;j++){let k=j*3,d=(r-palette[k])**2+(g-palette[k+1])**2+(b-palette[k+2])**2;if(d<dist){dist=d;j0=j}}lut[i]=j0}
}
function init(w,h,f,n,samples){width=w;height=h;fps=f;frameCount=n;frameNo=0;out=[];bytes=[];buildPalette(samples);
 ascii('GIF89a');word(w);word(h);byte(0xf7);byte(0);byte(0);for(const c of palette)byte(c);
 byte(0x21);byte(0xff);byte(11);ascii('NETSCAPE2.0');byte(3);byte(1);word(0);byte(0);flush()
}
function flush(){out.push(Uint8Array.from(bytes));bytes=[]}
function compress(indices){
 const clear=256,end=257,dict=new Map();let size=9,next=258,acc=0,bits=0,data=[];
 function emit(code){acc|=code<<bits;bits+=size;while(bits>=8){data.push(acc&255);acc>>>=8;bits-=8}}
 emit(clear);let prefix=indices[0];
 for(let i=1;i<indices.length;i++){const c=indices[i],key=(prefix<<8)|c,v=dict.get(key);
 if(v!==undefined){prefix=v;continue}emit(prefix);
 if(next<4096){dict.set(key,next++);if(next>(1<<size)&&size<12)size++}
 else{emit(clear);dict.clear();size=9;next=258}
 prefix=c}
 emit(prefix);if(next===(1<<size)&&size<12)size++;emit(end);if(bits)data.push(acc&255);
 byte(8);for(let i=0;i<data.length;i+=255){const n=Math.min(255,data.length-i);byte(n);for(let j=0;j<n;j++)byte(data[i+j])}byte(0)
}
function frame(rgba){
 const indices=new Uint8Array(width*height);for(let i=0,j=0;i<rgba.length;i+=4,j++)indices[j]=lut[((rgba[i]>>3)<<10)|((rgba[i+1]>>3)<<5)|(rgba[i+2]>>3)];
 let delay=Math.max(1,Math.round((frameNo+1)*100/fps)-Math.round(frameNo*100/fps));frameNo++;
 byte(0x21);byte(0xf9);byte(4);byte(4);word(delay);byte(0);byte(0);byte(0x2c);word(0);word(0);word(width);word(height);byte(0);compress(indices);flush()
}
self.onmessage=e=>{try{const d=e.data;if(d.type==='init'){init(d.width,d.height,d.fps,d.frames,d.samples.map(a=>new Uint8Array(a)));self.postMessage({type:'ready'})}
else if(d.type==='frame'){frame(new Uint8Array(d.rgba));self.postMessage({type:'frame',done:frameNo});}
else if(d.type==='finish'){byte(0x3b);flush();const blob=new Blob(out,{type:'image/gif'});self.postMessage({type:'done',blob})}}catch(err){self.postMessage({type:'error',message:String(err.message||err)})}};
