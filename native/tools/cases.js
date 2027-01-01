/* Figures the web app works out, for the native one to match: node cases.js <out.json> [backup.json] */
const fs=require('fs');const R=require('path').join(__dirname,'../../js/');
global.localStorage={getItem:()=>null,setItem(){}};
require(R+'model.js');require(R+'i18n.js');global.MonthI18n=require(R+'i18n.js');require(R+'store.js');
const M=global.MonthModel,S=global.MonthStore;
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};const int=(a,b)=>a+Math.floor(rnd()*(b-a+1)),pick=(a)=>a[int(0,a.length-1)];
const iso=(d)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function made(){
  const names=['Rent','Food','Bus','Water','Power','Phone','Gym','Gifts'],plan=(year)=>{const lines=[];
    lines.push({id:'s'+year,group:'income',name:'Pay',kind:'fixed',salary:rnd()<.7,v:Array.from({length:12},()=>int(1,9)*1e6)});
    if(rnd()<.5)lines.push({id:'b'+year,group:'income',name:'Bonus',kind:'fixed',v:Array.from({length:12},()=>rnd()<.3?int(1,9)*1e5:0)});
    names.forEach((n,i)=>{if(rnd()<.2)return;const k=pick(['fixed','fixed','weekly','link']);const l={id:n+year,group:i<6?'expense':pick(['expense','debt']),name:n,kind:k,v:Array.from({length:12},()=>int(0,20)*12345)};if(k==='weekly'){l.price=int(1,90)*850;l.times=int(1,7);l.round=rnd()<.5}if(k==='link')l.link=pick(['s'+year,'Rent'+year,'Food'+year,'Bus'+year]);if(rnd()<.35){l.every=pick([2,3]);l.due=int(0,2)}lines.push(l)});
    lines.push({id:'e'+year,group:'saving',name:'Fund',kind:'fixed',v:Array.from({length:12},()=>int(0,9)*1e5)});return {id:'p'+year,year,lines}};
  const periods={};for(let m=1;m<=12;m++)if(rnd()<.6)periods[`2026-${String(m).padStart(2,'0')}`]={budgets:rnd()<.5?{Food:int(1,9)*1e5}:{},paid:{[pick(names)]:true,[pick(names)]:true},entries:Array.from({length:int(0,5)},(_,i)=>({id:'x'+m+i,envelope:pick(['Food','bus ','Gone']),note:'n',amount:int(1,300)*1000,date:'2026-01-02'}))};
  return {app:'monthwise',version:1,settings:{payday:int(1,31),shift:pick(['before','after','none']),capacity:pick([.35,.3,.5])},plans:rnd()<.7?[plan(2026),plan(2027)]:[plan(2026)],activePlan:'p2026',
    spending:{tracked:rnd()<.8?['Food','Bus']:['Food'],withNext:rnd()<.5?`2026-${String(int(1,12)).padStart(2,'0')}`:undefined,periods},
    balance:{accounts:['spending','savings','credit','investment'].map((kind,i)=>({id:'a'+i,name:kind,kind,amount:int(-5,90)*1e5})),funds:[{id:'f1',name:'F',kind:'pension',amount:int(1,90)*1e5}],
      pots:[{id:'t1',name:'Home',saved:int(0,90)*1e4,line:'fund ',extras:[{kind:'account',ref:'a3'},{kind:'fund',ref:'f1'},{kind:'salary'},{kind:'amount',amount:5e4,name:'z'},{kind:'fund',ref:'none'}]}],
      salaries:[{id:'1',company:'A',date:'2020-02-01',amount:int(1,9)*1e6},{id:'3',company:'B',date:'2027-02-01',amount:0,est:true,growth:.15},{id:'2',company:'B',date:'2024-05-01',amount:int(1,9)*1e6}]}};
}
const nul=(x)=>x==null||!isFinite(x)?null:x;
function figures(state,dates){const s=M, out={plans:[],spend:[],balance:[]};
  for(const p of state.plans){const c=M.computePlan(p,state.settings);out.plans.push({weeks:c.weeks,start:c.periods.map(x=>iso(x.start)),next:c.periods.map(x=>iso(x.next)),values:p.lines.map(l=>c.values[l.id]),months:c.months.map(m=>[m.income,m.expense,m.saving,m.debt,m.surplus,m.salary,m.capacity,nul(m.expensePct),nul(m.savingPct),nul(m.debtPct),nul(m.capacityPct)]),total:[c.total.income,c.total.expense,c.total.saving,c.total.debt,c.total.surplus,c.total.salary,c.total.capacity,c.total.weeks]})}
  for(const y of [2026,2027])for(let m=1;m<=12;m++){const k=`${y}-${String(m).padStart(2,'0')}`,c=M.computeSpending(state,k);out.spend.push({key:k,env:c.envelopes.map(e=>[e.name,e.budget,e.spent,e.left,e.share,nul(e.planned),e.entries.length]),bills:c.bills.map(b=>[b.name,b.amount,b.paid,b.due,b.every,(b.months||[]).join(),b.next||0]),sums:[c.budget,c.spent,c.left,c.unpaid,c.aside,c.over]})}
  for(const d of dates){const c=M.computeBalance(state,new Date(d+'T12:00:00'));out.balance.push({day:d,key:c.spending.key,nextKey:c.nextKey,next:!!c.next,prev:c.prev?c.prev.unpaid:null,until:iso(c.until),v:[c.have,c.owed,c.invested,c.everyday,c.potsSaved,c.spendable,c.saved,c.setAside,c.free,c.needs,c.fundsTotal,c.latestSalary,c.currentSalary?c.currentSalary.amount:0],pots:c.pots.map(p=>[p.saved,p.toCome,p.estimate]),sal:c.salaries.map(r=>[r.amount,nul(r.rise)]),planYear:c.planYear})}
  return out}
const [,,to,backup]=process.argv,states=backup?[JSON.parse(fs.readFileSync(backup,'utf8'))]:Array.from({length:12},made),dates=['2026-01-03','2026-01-30','2026-04-24','2026-07-15','2026-10-25','2026-12-26','2026-12-31','2027-01-01','2027-02-24'];
const sums=['1,250,000','3 x 4','=ROUNDUP((6570*2)*5,-3)','MAX(1,2)','12%','1/0','2+','(1+2)*3%','1.5.2','-3-4','SUM(1,2;3)','ROUND(2.5,0)','.5','1,894,000+1','','abc','ROUNDDOWN(-1999,-3)','5÷2','MIN()','1,23'];
fs.writeFileSync(to,JSON.stringify({sums:sums.map(x=>[x,nul(M.calc(x)),M.isFormula(x)]),cases:states.map(s=>{const st=S.peek(JSON.stringify(s)).state;return {state:s,figures:figures(st,dates)}})},null,backup?0:0));
