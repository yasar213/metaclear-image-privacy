const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const c=vm.createContext({Uint8Array,DataView,TextDecoder,Map,Set});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','metadata.js'),'utf8')+';this.scan=scanMetadata;',c);
test('rejects unsupported container with warning',async()=>{
 const r=await c.scan(new Uint8Array([1,2,3,4]).buffer);assert.ok(r.warnings.length>0);
});
test('reads PNG text metadata',async()=>{
 const data=Buffer.from('Description\0Synthetic test image');
 const len=Buffer.alloc(4);len.writeUInt32BE(data.length);
 const buf=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),len,Buffer.from('tEXt'),data,Buffer.alloc(4)]);
 const r=await c.scan(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
 assert.ok(r.rows.some(([key,value])=>String(value).includes('Synthetic test image')));
});
