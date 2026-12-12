// Template only. Read one worksheet locally, never evaluate formulas or follow external links.
export async function employeeSheet(file){
 const fail=()=>{throw Error('XLSX inválido. Use uma única aba simples, sem fórmulas, ou exporte em CSV UTF-8.')};
 if(file.size>1048576)fail();
 const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let end=bytes.length-22;
 while(end>=0 && u32(end)!==0x06054b50)end--;
 if(end<0||u16(end+10)>200)fail();
 const entries=new Map();
 let offset=u32(end+16);
 for(let n=0;n<u16(end+10);n++){
   if(u32(offset)!==0x02014b50 || u16(offset+8)&1)fail();
   const length=u16(offset+28),name=decoder.decode(bytes.slice(offset+46,offset+46+length));
   if(entries.has(name))fail();
   entries.set(name,offset);
   offset+=46+length+u16(offset+30)+u16(offset+32);
 }
 async function xml(name){
   const c=entries.get(name);
   if(c===undefined)fail();
   const local=u32(c+42),size=u32(c+24),method=u16(c+10);
   if(u32(local)!==0x04034b50||size>2097152||![0,8].includes(method))fail();
   const start=local+30+u16(local+26)+u16(local+28);
   let stream=new Blob([bytes.slice(start,start+u32(c+20))]).stream();
   if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
   const buffer=new Uint8Array(size),reader=stream.getReader();
   let pos=0,crc=-1;
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     if(pos+value.length>size){await reader.cancel();fail()}
     buffer.set(value,pos);pos+=value.length;
     for(const byte of value){
       crc^=byte;
       for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
     }
   }
   if(pos!==size||((~crc)>>>0)!==u32(c+16))fail();
   const source=decoder.decode(buffer);
   if(/<!DOCTYPE|<!ENTITY/i.test(source))fail();
   const doc=new DOMParser().parseFromString(source,'application/xml');
   if(doc.querySelector('parsererror, f'))fail();
   return doc;
 }
 const sheets=[...entries.keys()].filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n));
 if(sheets.length!==1)fail();
 const string=node=>Array.from(node.querySelectorAll('t'),t=>t.textContent).join('');
 const shared=entries.has('xl/sharedStrings.xml')?Array.from((await xml('xl/sharedStrings.xml')).querySelectorAll('si'),string):[];
 const rows=[];
 for(const row of (await xml(sheets[0])).querySelectorAll('sheetData > row')){
   const values=[];
   for(const cell of row.querySelectorAll('c')){
     const ref=cell.getAttribute('r')?.match(/^([A-Z])[0-9]+$/);
     if(!ref)fail();
     const i=ref[1].charCodeAt(0)-65,type=cell.getAttribute('t')||'n';
     const raw=cell.querySelector('v')?.textContent??'';
     if(!['s','inlineStr','n','str'].includes(type)||values[i]!==undefined)fail();
     const value=type==='s'?shared[raw]:type==='inlineStr'?string(cell):raw;
     if(typeof value!=='string'||value.length>200)fail();
     values[i]=value;
   }
   if(values.some(v=>v.trim()))rows.push(values);
   if(rows.length>301)fail();
 }
 return rows;
}
