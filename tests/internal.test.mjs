import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {book} from '../shared/excel.js';
import {receiptLines} from '../shared/receipts.js';
test('Credit branding and shared idle control on authenticated screens',()=>{
 for(const file of readdirSync('.').filter(f=>/\.(html|js)$/.test(f))){
  const src=readFileSync(file,'utf8');
  assert.doesNotMatch(src,/data\s*bank/i,file);
  if(src.includes('createClient(')){
   assert.match(src,/import \{watchSession\}/,file);
   assert.match(src,/watchSession\(db.auth\)/,file);
   assert.match(src,/returnForVerification|secondStep|getAuthenticatorAssuranceLevel/,file);
  }
 }
 assert.equal(receiptLines({})[0],'CREDIT');
 assert.doesNotMatch(readFileSync('solicitacoes.html','utf8'),/id="token"/);
});
test('Excel archive integrity and literal text cells',async()=>{
 const data=await book([['=1+1','Útil & <teste>',19.95]]).arrayBuffer();
 execFileSync('python3',['-c',`
import io,sys,zipfile,xml.etree.ElementTree as ET
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert z.testzip() is None
for name in z.namelist(): ET.fromstring(z.read(name))
s=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
assert [x.text for x in s.findall('.//{*}t')]==['=1+1','Útil & <teste>']
assert s.find('.//{*}v').text=='19.95' and s.find('.//{*}f') is None
`],{input:Buffer.from(data)});
});
