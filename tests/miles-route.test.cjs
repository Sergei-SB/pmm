const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function fixture(){const c={console};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../formulas.js'),'utf8'),c);return c;}
const find=(r,type)=>r.calculatedResults.find(item=>item.type===type);
test('Miles are retained in the breakdown and multiplied by exactly 1.6 for fuel',()=>{
 const c=fixture(),r=c.calculateRouteFuel([{name:'Харків – Київ',km:198}],10,[1,2,3,4],true);
 assert.equal(find(r,'kharkivKyivCity').km,23.76);
 assert.equal(find(r,'kharkivKyivHighway').km,174.24);
 assert.equal(find(r,'kharkivKyivCity').distanceMultiplier,1.6);
 assert.ok(Math.abs(find(r,'kharkivKyivCity').resVal-23.76*1.6*10/100*1.05)<1e-9);
 assert.equal(r.totalFuel,27.69);
});
test('The supplied 198-mile example retains highway 156, BZ 42 and rounds total to 95 litres',()=>{
 const c=fixture(),source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 const fn=source.match(/function calculateHmmwvFuel\([\s\S]*?\n\}/)[0];vm.runInContext(fn,c);
 const r=c.calculateHmmwvFuel(198,30);
 assert.equal(r.highwayMiles,156);assert.equal(r.bzMiles,42);
 assert.ok(Math.abs(r.highwayFuel-71.136)<1e-9);
 assert.ok(Math.abs(r.bzFuel-24.192)<1e-9);
 assert.ok(Math.abs(r.totalFuel-95.328)<1e-9);
 assert.equal(Math.round(r.totalFuel),95);assert.equal(50+100-Math.round(r.totalFuel),55);
});
test('Cargo tonne-kilometres are not converted twice and AdBlue uses the converted fuel total',()=>{
 const c=fixture(),r=c.calculateRouteFuel([{name:'Харків – Київ',km:198,tkm:1000}],20,[5,1,2,3,6,7],true);
 assert.equal(find(r,'work').resVal,1000);assert.equal(find(r,'cargoTransport').resVal,9);
 const fuel=23.76*1.6*20/100*1.1+174.24*1.6*20/100*.95+9;
 assert.ok(Math.abs(find(r,'adblue').resVal-fuel*.05)<1e-9);
});
test('Daily mode retains mil and matches the same single-day fuel calculation',()=>{
 const c=fixture();c.document={addEventListener(){},getElementById(){return null;}};c.sessionStorage={getItem(){return null;}};c.evaluateExpression=Number;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../daily_routes.js'),'utf8'),c);
 const row={dataset:{routeDay:'1'},querySelector:s=>({value:s==='input[type="text"]'?'Харків – Київ':s==='.total-col'?'198':'0'})};
 const r=c.calculateDailyRoutes([row],10,[1,2,3,4],true);
 assert.equal(r.groups[0].distance,198);assert.equal(r.groups[0].isMiles,true);assert.equal(r.totalFuel,27.69);
});

test('NOVATOR retains HMMWV percentages with kilometres and no 1.6 conversion',()=>{
 const c=fixture(),source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 vm.runInContext(source.match(/function calculateHmmwvFuel\([\s\S]*?\n\}/)[0],c);
 const r=c.calculateHmmwvFuel(100,18,false);
 assert.equal(r.highwayMiles,79);assert.equal(r.bzMiles,21);
 assert.ok(Math.abs(r.highwayFuel-13.509)<1e-9);assert.ok(Math.abs(r.bzFuel-4.536)<1e-9);
 assert.ok(Math.abs(r.totalFuel-18.045)<1e-9);assert.equal(Math.round(r.totalFuel),18);
 assert.ok(Math.abs(c.calculateHmmwvFuel(100,18).totalFuel-r.totalFuel*1.6)<1e-9);
 assert.equal(c.calculateHmmwvFuel(0,18,false).totalFuel,0);
 assert.ok(source.includes("['hmmwv','новатор'].includes(group) ? calculateHmmwvFuel(totalKm, baseConsumption, !armoredKm, window._armoredBzDistance)"));
});
