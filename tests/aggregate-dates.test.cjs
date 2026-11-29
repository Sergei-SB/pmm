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
 for(const name of ['aggregateReceiptDayMonth','aggregateReceiptDate','updateAggregateReceiptDates','aggregateScheduleStart','includeAggregateMonthEndDay'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 return {c,fields};
}
test('Six days from 11.11 end on 16.11; next ten days start 17.11 then 27.11',()=>{
 const {c,fields}=fixture([[6,'11.11'],[10,'16.11',true],[0,'26.11',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'16.11');assert.equal(fields['b-receipt-date-3'].value,'26.11');
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'16.11');
});
test('Final interval 27.11 through 30.11 counts both endpoints and renders four dates',()=>{
 const {c,fields}=fixture([[3,'27.11'],[0,'30.11',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-days-1'].value,'4');assert.equal(fields['b-receipt-date-2'].value,'30.11');
 const dates=Array.from({length:Number(fields['b-days-1'].value)},(_,i)=>new Date(c.aggregateReceiptDate(1)+i*86400000).toISOString().slice(5,10));
 assert.deepEqual(dates,['11-27','11-28','11-29','11-30']);
 c.updateAggregateReceiptDates();assert.equal(fields['b-days-1'].value,'4');
});
test('Inclusive month-end correction leaves shorter periods and earlier blocks unchanged',()=>{
 const {c,fields}=fixture([[3,'27.11'],[2,'02.12']]);c.updateAggregateReceiptDates();
 assert.equal(fields['b-days-1'].value,'3');assert.equal(fields['b-days-2'].value,'2');
 const feb=fixture([[1,'27.02']]);feb.c.updateAggregateReceiptDates();assert.equal(feb.fields['b-days-1'].value,'2');
});
test('Saved overlapping receipts 11.11, 20.11, 28.11 produce 27 unique days through 07.12',()=>{
 const {c,fields}=fixture([[9,'11.11'],[10,'20.11'],[8,'28.11'],[0,'',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-4'].value,'07.12');
 let next=NaN;const dates=[];
 for(let row=1;row<=3;row++){
  next=c.aggregateScheduleStart(next,c.aggregateReceiptDate(row));
  for(let d=0;d<Number(fields[`b-days-${row}`].value);d++){dates.push(new Date(next).toISOString().slice(5,10));next+=86400000;}
 }
 assert.equal(dates.length,27);assert.equal(new Set(dates).size,27);
 assert.deepEqual(dates.slice(17,22),['11-28','11-29','11-30','12-01','12-02']);
 assert.equal(dates.at(-1),'12-07');assert.equal(fields['b-receipt-date-3'].value,'28.11');
});
test('Schedule respects later receipt gaps, missing dates and the year boundary',()=>{
 const {c}=fixture([]);const date=s=>Date.parse(s+'T00:00:00Z');
 assert.equal(c.aggregateScheduleStart(date('2026-11-20'),date('2026-11-23')),date('2026-11-23'));
 assert.equal(c.aggregateScheduleStart(date('2026-11-20'),NaN),date('2026-11-20'));
 assert.equal(c.aggregateScheduleStart(date('2027-01-01'),date('2026-01-01')),date('2027-01-01'));
 const source=fs.readFileSync(path.join(__dirname,'../aggregates_calc.js'),'utf8');
 assert.match(source,/dayDate = aggregateScheduleStart\(dayDate, receiptDate\)/);
});
test('Automatic dates advance across months and preserve manually entered receipt dates',()=>{
 const {c,fields}=fixture([[2,'29.11'],[3,'',true],[1,'10.12'],[1,'',true]]);
 c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'30.11');assert.equal(fields['b-receipt-date-3'].value,'10.12');assert.equal(fields['b-receipt-date-4'].value,'10.12');
 fields['b-days-1'].value='3';c.updateAggregateReceiptDates();assert.equal(fields['b-receipt-date-2'].value,'01.12');
});
