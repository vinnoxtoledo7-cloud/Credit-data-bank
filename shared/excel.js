// XLSX with explicit inline strings (including strings starting with '='); no macros or formulas.
import {download} from './receipts.js';
const encode=s=>new TextEncoder().encode(s);
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function crc(data){
 let c=-1;
 for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}
 return ~c;
}
const n16=n=>Uint8Array.of(n,n>>>8),n32=n=>Uint8Array.of(n,n>>>8,n>>>16,n>>>24);
function zip(files){
 const entries=[],directory=[];
 let offset=0,size=0;
 for(const [name,body] of Object.entries(files)){
  const key=encode(name),data=encode(body);
  const fields=[n16(20),n16(0),n16(0),n16(0),n16(33),n32(crc(data)),n32(data.length),n32(data.length),n16(key.length),n16(0)];
  entries.push(n32(0x04034b50),...fields,key,data);
  directory.push(n32(0x02014b50),n16(20),...fields,n16(0),n16(0),n16(0),n32(0),n32(offset),key);
  size+=46+key.length;offset+=30+key.length+data.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...entries,...directory,n32(0x06054b50),n32(0),n16(count),n16(count),n32(size),n32(offset),n16(0)]);
}
export function book(rows){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships';
 const relationships=(type,target)=>`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`;
 const content=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>typeof v==='number'&&Number.isFinite(v)?'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="n"><v>'+v+'</v></c>':'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
 return zip({
  '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  '_rels/.rels':relationships('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':`<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="Credit" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':relationships('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetData>${content}</sheetData></worksheet>`
 });
}
export function excel(rows,name){
 download(book(rows),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',name+'.xlsx');
}
