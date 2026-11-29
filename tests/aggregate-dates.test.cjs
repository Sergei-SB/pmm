const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
function fixture(rows){
 const fields={};rows.forEach(([days,date,auto],i)=>{fields[`b-days-${i+1}`]={value:String(days)};fields[`b-receipt-date-${i+1}`]={value:date,dataset:auto?{auto:'true'}:{}};});
 const c={document:{getElementById:id=>fields[id]},Intl,Date};vm.createContext(c);
 const ast=ts.createSourceFile('aggregates_calc.js',fs.readFileSync(path.join(__dirname,'../aggregates_calc.js'),'utf8'),ts.ScriptTarget.Latest,true);
 for(const name of ['aggregateReceiptDayMonth','aggregateReceiptDate','updateAggregateReceiptDates'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 return {c,fields};
}
test('Six days from 11.11 end on 16.11; next ten days start 17.11 then 27.11',()=>{
 const {c,fields}=fixture([[6,'11.11'],[10,'16.11',true],[0,'26.11',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'17.11');assert.equal(fields['b-receipt-date-3'].value,'27.11');
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'17.11');
});
test('Automatic dates advance across months and preserve manually entered receipt dates',()=>{
 const {c,fields}=fixture([[2,'29.11'],[3,'',true],[1,'10.12'],[1,'',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'01.12');assert.equal(fields['b-receipt-date-3'].value,'10.12');assert.equal(fields['b-receipt-date-4'].value,'11.12');
 fields['b-days-1'].value='1';c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'30.11');
});
