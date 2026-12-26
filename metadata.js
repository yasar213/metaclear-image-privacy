// Bounded container and TIFF reader. Unknown blocks remain visible as block summaries.
function readC2PA(data,add,warnings){
 let budget=10000;
 function cbor(bytes){let pos=0;const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  function read(depth=0){if(depth>20||--budget<0||pos>=bytes.length)throw Error();const first=bytes[pos++],major=first>>5,ai=first&31;let n=ai;if(ai===24)n=view.getUint8(pos++);else if(ai===25){n=view.getUint16(pos);pos+=2}else if(ai===26){n=view.getUint32(pos);pos+=4}else if(ai===27){n=Number(view.getBigUint64(pos));pos+=8}else if(ai>=28)throw Error();if(n>1000000)throw Error();
   if(major===0)return n;if(major===1)return -1-n;if(major===2||major===3){if(pos+n>bytes.length)throw Error();const part=bytes.slice(pos,pos+n);pos+=n;return major===3?new TextDecoder().decode(part):'[binary data]'}
   if(major===4){const a=[];for(let i=0;i<n;i++)a.push(read(depth+1));return a}if(major===5){const obj=Object.create(null);for(let i=0;i<n;i++){const key=read(depth+1);obj[String(key)]=read(depth+1)}return obj}if(major===6)return read(depth+1);return ai===20?false:ai===21?true:null;
  }return read();
 }
 function fields(value,path,depth=0){if(depth>12)return;if(value&&typeof value==='object'){for(const [k,v] of Object.entries(value))fields(v,path+'.'+k,depth+1)}else add('C2PA '+path,value)}
 function boxes(start,end,depth=0){if(depth>12)throw Error();for(let p=start;p+8<=end;){const view=new DataView(data.buffer,data.byteOffset+p,end-p),len=view.getUint32(0),type=new TextDecoder().decode(data.slice(p+4,p+8));if(len<8||p+len>end)throw Error();if(type==='jumb')boxes(p+8,p+len,depth+1);else if(type==='cbor'){try{const obj=cbor(data.slice(p+8,p+len));if(obj&&typeof obj==='object'){if(obj.actions)fields(obj.actions,'actions');if(obj.claim_generator_info)fields(obj.claim_generator_info,'claim_generator_info');if(obj['dc:title'])fields(obj['dc:title'],'title')}}catch{warnings.push('A Content Credentials record could not be decoded.')}}p+=len;}}
 add('Content Credentials','C2PA manifest present; signature and trust chain have not been verified.');try{boxes(0,data.length)}catch{warnings.push('Some Content Credentials boxes could not be decoded.')}
}
const ascii=b=>new TextDecoder().decode(b).replace(/\0+$/,'');
const creationTools=[
 ['Claude / Anthropic',/\bclaude\b|\banthropic\b/i],['Adobe Firefly',/\bfirefly\b/i],
 ['Adobe Photoshop',/\bphotoshop\b/i],['Adobe Illustrator',/\billustrator\b/i],['Adobe Express',/\badobe express\b/i],['Adobe',/\badobe\b/i],
 ['Google Generative AI',/google generative ai/i],['Gemini',/\bgemini\b/i],['Imagen',/\bimagen\b/i],
 ['ChatGPT',/\bchatgpt\b/i],['GPT Image',/\bgpt[-_ ]?image\b/i],['OpenAI',/\bopenai\b/i],['DALL·E',/\bdall[· -]?e\b/i],
 ['Canva',/\bcanva\b/i],['Midjourney',/\bmidjourney\b/i],['Stable Diffusion',/stable[ _-]?diffusion/i],['Stability AI',/\bstability[ .]ai\b/i],
 ['FLUX',/\bflux(?:[. -]?[12])?\b/i],['Black Forest Labs',/black forest labs/i],['ComfyUI',/\bcomfyui\b/i],['AUTOMATIC1111',/automatic1111/i],
 ['Fooocus',/\bfooocus\b/i],['InvokeAI',/\binvokeai\b/i],['NovelAI',/\bnovelai\b/i],['Leonardo AI',/\bleonardo[ ._-]?ai\b/i],
 ['Ideogram',/\bideogram\b/i],['Recraft',/\brecraft\b/i],['Runway',/\brunway(?:ml)?\b/i],['Krea',/\bkrea\b/i],
 ['Microsoft Designer',/microsoft designer/i],['Microsoft Copilot',/\bcopilot\b/i],['Bing Image Creator',/bing image creator/i],['Grok / xAI',/\bgrok\b|\bxai\b/i],
 ['DreamStudio',/\bdreamstudio\b/i],['Playground AI',/\bplayground[ ._-]?ai\b/i],['Freepik',/\bfreepik\b/i]
];
async function inflateMetadata(bytes){const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();let length=0;const parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2*1024*1024)throw Error('Metadata decompression limit exceeded');parts.push(value)}}finally{await reader.cancel()}const output=new Uint8Array(length);let at=0;for(const part of parts){output.set(part,at);at+=part.length}return output;}
async function scanMetadata(buffer){
 const b=new Uint8Array(buffer),v=new DataView(buffer),rows=[],warnings=[];
 const add=(name,value)=>rows.push([name,String(value).slice(0,16000)]);
 const tags={270:'Description',271:'Camera make',272:'Camera model',274:'Orientation',282:'X resolution',283:'Y resolution',305:'Software',306:'Modified date',315:'Artist',33432:'Copyright',33434:'Exposure time',33437:'F-number',34855:'ISO',36867:'Date taken',36868:'Date digitized',37386:'Focal length',37510:'User comment',42036:'Lens model',40962:'Pixel width',40963:'Pixel height'};
 function exif(data){try{let start=ascii(data.slice(0,4))==='Exif'?6:0;const d=new DataView(data.buffer,data.byteOffset+start,data.length-start),le=d.getUint16(0)===0x4949;if(!le&&d.getUint16(0)!==0x4d4d)throw Error();const u16=o=>d.getUint16(o,le),u32=o=>d.getUint32(o,le),seen=new Set();
 function ifd(off,gps=false,depth=0){if(depth>4||seen.has(off))return;seen.add(off);const count=Math.min(u16(off),256);for(let i=0;i<count;i++){const p=off+2+i*12,t=u16(p),type=u16(p+2),n=u32(p+4),sz=({1:1,2:1,3:2,4:4,5:8,7:1,9:4,10:8})[type];if(!sz||n>16000)continue;const at=sz*n<=4?p+8:u32(p+8);if(at+sz*n>d.byteLength)continue;if(t===34665||t===34853){ifd(u32(p+8),t===34853,depth+1);continue}let value;if(type===2||type===7)value=ascii(new Uint8Array(d.buffer,d.byteOffset+at,sz*n));else{const a=[];for(let j=0;j<Math.min(n,32);j++){const o=at+j*sz;a.push(type===3?u16(o):type===5||type===10?(u32(o+4)?u32(o)/u32(o+4):'undefined'):type===4?u32(o):type===9?d.getInt32(o,le):d.getUint8(o))}value=a.join(', ')}add(gps?({1:'GPS latitude reference',2:'GPS latitude (degrees, minutes, seconds)',3:'GPS longitude reference',4:'GPS longitude (degrees, minutes, seconds)',6:'GPS altitude'})[t]||'GPS tag '+t:tags[t]||'EXIF tag 0x'+t.toString(16),value)}}ifd(u32(4));}catch{warnings.push('Some EXIF data could not be decoded.')}}
 async function textChunk(type,data){try{let z=data.indexOf(0);if(z<0)return;const key=ascii(data.slice(0,z));let content=data.slice(z+1);if(type==='zTXt'){content=content.slice(1);content=await inflateMetadata(content)}if(type==='iTXt'){const compressed=content[0];content=content.slice(2);for(let i=0;i<2;i++){const end=content.indexOf(0);if(end<0)return;content=content.slice(end+1)}if(compressed)content=await inflateMetadata(content)}add(key,ascii(content))}catch{warnings.push('A compressed text field could not be decoded.')}}
 try{if(b[0]===137&&ascii(b.slice(1,4))==='PNG'){for(let p=8;p+12<=b.length;){const len=v.getUint32(p),type=ascii(b.slice(p+4,p+8));if(p+12+len>b.length)throw Error();const data=b.slice(p+8,p+8+len);if(['tEXt','zTXt','iTXt'].includes(type))await textChunk(type,data);else if(type==='eXIf')exif(data);else if(type==='caBX')readC2PA(data,add,warnings);else if(!['IHDR','IDAT','IEND'].includes(type))add('PNG '+type+' block',len+' bytes');p+=len+12;}}
 else if(b[0]===255&&b[1]===216){for(let p=2;p+4<=b.length;){if(b[p]!==255)break;const marker=b[p+1];if(marker===218||marker===217)break;const len=v.getUint16(p+2);if(len<2||p+2+len>b.length)throw Error();const data=b.slice(p+4,p+2+len),head=ascii(data.slice(0,40));if(marker===225&&head.startsWith('Exif'))exif(data);else if(marker===225&&head.startsWith('http://ns.adobe.com'))add('XMP',ascii(data.slice(data.indexOf(0)+1)));else if(marker===254)add('JPEG comment',ascii(data));else if(marker>=224&&marker<=239)add('JPEG APP'+(marker-224)+' block',len-2+' bytes'+(marker===237?' · IPTC / Photoshop data may be present':''));p+=len+2;}}
 else if(ascii(b.slice(0,4))==='RIFF'&&ascii(b.slice(8,12))==='WEBP'){for(let p=12;p+8<=b.length;){const type=ascii(b.slice(p,p+4)),len=v.getUint32(p+4,true);if(p+8+len>b.length)throw Error();const data=b.slice(p+8,p+8+len);if(type==='EXIF')exif(data);else if(type==='XMP ')add('XMP',ascii(data));else if(type==='ICCP')add('Color profile',len+' bytes');p+=8+len+(len%2);}}
 else warnings.push('Unrecognized image container.');}catch{warnings.push('Some metadata could not be read; the file may contain malformed blocks.')}
 const clues=[];for(const [key,value] of rows){for(const [label,pattern] of creationTools)if(pattern.test(value)||pattern.test(key))clues.push({label,key});}
 return {rows,warnings,clues:[...new Map(clues.map(c=>[c.label,c])).values()]};
}




