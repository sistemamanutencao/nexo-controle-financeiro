export const money = value => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(value)||0);
export const todayISO = () => {
  const d=new Date(), offset=d.getTimezoneOffset()*60000;
  return new Date(d.getTime()-offset).toISOString().slice(0,10);
};
export const monthKey = date => String(date||"").slice(0,7);
export const uid = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
export const safeNumber = value => {
  const n=Number(String(value??"").replace(",","."));
  if(!Number.isFinite(n) || n<0) throw new Error("Informe um valor válido.");
  return Math.round((n+Number.EPSILON)*100)/100;
};
export function accountBalance(data,accountId){
  const account=data.accounts.find(a=>a.id===accountId); if(!account) return 0;
  let balance=Number(account.initialBalance)||0;
  for(const t of data.transactions){
    if(t.status!=="paid") continue;
    if(t.type==="income" && t.accountId===accountId) balance+=Number(t.amount)||0;
    if(t.type==="expense" && t.paymentMethod!=="credit" && t.accountId===accountId) balance-=Number(t.amount)||0;
    if(t.type==="transfer" && t.accountId===accountId) balance-=Number(t.amount)||0;
    if(t.type==="transfer" && t.destinationAccountId===accountId) balance+=Number(t.amount)||0;
  }
  return Math.round(balance*100)/100;
}
export function accountPendingExpenses(data,accountId,month=monthKey(todayISO())){
  const total=(data.transactions||[]).filter(t=>
    t.type==="expense" && t.status==="pending" && t.accountId===accountId &&
    t.paymentMethod!=="credit" && monthKey(t.date)===month
  ).reduce((sum,t)=>sum+(Number(t.amount)||0),0);
  return Math.round((total+Number.EPSILON)*100)/100;
}
export function cardOutstanding(data,cardId){
  return Math.round(data.transactions.filter(t=>t.type==="expense"&&t.paymentMethod==="credit"&&t.cardId===cardId&&t.status!=="cancelled").reduce((s,t)=>s+Number(t.amount||0),0)*100)/100;
}
export function removeCard(data,cardId){
  data.cards=data.cards.filter(card=>card.id!==cardId);
  return data;
}

export function deleteTransaction(data,transactionId){
  const transaction=(data.transactions||[]).find(item=>item.id===transactionId);
  if(!transaction)return false;
  if(transaction.recurringId&&transaction.recurringMonth){
    const rule=(data.recurring||[]).find(item=>item.id===transaction.recurringId);
    if(rule){
      const deleted=new Set(Array.isArray(rule.deletedMonths)?rule.deletedMonths:[]);
      deleted.add(transaction.recurringMonth);
      rule.deletedMonths=[...deleted].sort();
    }
  }
  data.transactions=data.transactions.filter(item=>item.id!==transactionId);
  return true;
}

export function monthlyTotals(data,month=monthKey(todayISO())){
  const items=data.transactions.filter(t=>monthKey(t.date)===month&&t.status!=="cancelled");
  return {
    income:items.filter(t=>t.type==="income"&&t.status==="paid").reduce((s,t)=>s+t.amount,0),
    expense:items.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0),
    pending:items.filter(t=>t.type==="expense"&&t.status==="pending").reduce((s,t)=>s+t.amount,0),
    paidExpense:items.filter(t=>t.type==="expense"&&t.status==="paid").reduce((s,t)=>s+t.amount,0)
  };
}
export function monthLabel(key){const [y,m]=key.split("-").map(Number);return new Date(y,m-1,1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"});}

export function groupTransactionsByMonth(transactions){
  const groups=new Map();
  const items=[...(transactions||[])].filter(t=>t.status!=="cancelled"&&/^\d{4}-\d{2}-\d{2}$/.test(t.date||"")).sort((a,b)=>b.date.localeCompare(a.date));
  for(const item of items){
    const key=monthKey(item.date),year=key.slice(0,4);
    if(!groups.has(year))groups.set(year,new Map());
    const months=groups.get(year);
    if(!months.has(key))months.set(key,[]);
    months.get(key).push(item);
  }
  return [...groups.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([year,months])=>({
    year,
    months:[...months.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([key,items])=>({
      key,label:new Date(Number(year),Number(key.slice(5,7))-1,1).toLocaleDateString("pt-BR",{month:"long"}),items
    }))
  }));
}

export function dashboardYears(data,currentYear,currentMonth=`${currentYear}-01`){
  const years=new Set([Number(currentYear)]);
  for(const t of data.transactions||[]){
    if(t.status!=="cancelled"&&/^\d{4}-\d{2}-\d{2}$/.test(t.date||""))years.add(Number(t.date.slice(0,4)));
  }
  const [baseYear,baseMonth]=String(currentMonth).split("-").map(Number);
  const horizonDate=new Date(baseYear,baseMonth-1+11,1);
  const horizonMonth=`${horizonDate.getFullYear()}-${String(horizonDate.getMonth()+1).padStart(2,"0")}`;
  for(const rule of data.recurring||[]){
    if(!rule||rule.active!==true||!/^\d{4}-\d{2}$/.test(rule.startMonth||""))continue;
    const end=String(rule.endMonth||"");
    const last=end&&/^\d{4}-\d{2}$/.test(end)?end:horizonMonth;
    const first=rule.startMonth>currentMonth?rule.startMonth:currentMonth;
    if(first>last)continue;
    for(let y=Number(first.slice(0,4));y<=Number(last.slice(0,4));y++)years.add(y);
  }
  return [...years].sort((a,b)=>a-b);
}
export function dashboardMonths(year){
  return Array.from({length:12},(_,i)=>({key:`${year}-${String(i+1).padStart(2,"0")}`,label:new Date(year,i,1).toLocaleDateString("pt-BR",{month:"long"})}));
}
export function installmentDates(firstDate,count){
  const [y,m,d]=firstDate.split("-").map(Number), out=[];
  for(let i=0;i<count;i++){
    const targetMonth=m-1+i, first=new Date(y,targetMonth,1);
    const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    const date=new Date(first.getFullYear(),first.getMonth(),Math.min(d,last));
    out.push(`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`);
  }
  return out;
}
export function createTransaction(data,input){
  const amount=safeNumber(input.amount);
  if(amount<=0) throw new Error("O valor deve ser maior que zero.");
  if(!input.description?.trim()) throw new Error("Informe uma descrição.");
  if(!input.date) throw new Error("Informe a data.");
  if(input.type==="transfer"){
    if(!input.accountId||!input.destinationAccountId||input.accountId===input.destinationAccountId) throw new Error("Selecione duas contas diferentes.");
    return [{id:uid("tx"),type:"transfer",amount,description:input.description.trim(),date:input.date,accountId:input.accountId,destinationAccountId:input.destinationAccountId,status:"paid",createdAt:new Date().toISOString(),notes:input.notes||""}];
  }
  if(input.paymentMethod==="credit" && (!input.cardId || input.type!=="expense")) throw new Error("Selecione um cartão de crédito válido.");
  if(input.paymentMethod!=="credit" && !input.accountId) throw new Error("Selecione uma conta.");
  const count=input.paymentMethod==="credit"?Math.max(1,Math.min(48,Number(input.installments)||1)):1;
  const dates=installmentDates(input.date,count), groupId=count>1?(input.groupId||uid("grp")):null;
  return dates.map((date,index)=>{
    return {id:uid("tx"),type:input.type,amount,description:count>1?`${input.description.trim()} (${index+1}/${count})`:input.description.trim(),originalDescription:input.description.trim(),categoryId:input.categoryId||null,date,accountId:input.paymentMethod==="credit"?null:input.accountId,cardId:input.paymentMethod==="credit"?input.cardId:null,paymentMethod:input.paymentMethod||"account",installmentGroup:groupId,installmentNumber:index+1,installmentCount:count,status:input.paymentMethod==="credit"?"pending":(input.status==="paid"?"paid":"pending"),createdAt:new Date().toISOString(),notes:input.notes||""};
  });
}


export function updateInstallmentTransactions(data,old,input,scope=1){
  const amount=safeNumber(input.amount);
  if(amount<=0) throw new Error("O valor deve ser maior que zero.");
  if(!input.description?.trim()) throw new Error("Informe uma descrição.");
  if(!input.date) throw new Error("Informe a data.");
  const count=Number(old.installmentCount)||1;
  const number=Number(old.installmentNumber)||1;
  const group=old.installmentGroup&&count>1?data.transactions.filter(t=>t.installmentGroup===old.installmentGroup):[];
  const complete=group.length===count&&group.every(t=>Number(t.installmentCount)===count)&&
    Array.from({length:count},(_,i)=>group.some(t=>Number(t.installmentNumber)===i+1));
  const targets=complete?group.filter(t=>Number(t.installmentNumber)>=number).sort((a,b)=>a.installmentNumber-b.installmentNumber).slice(0,Math.max(1,Math.min(Number(scope)||1,count-number+1))):[old];
  const dates=installmentDates(input.date,targets.length), ids=new Set(targets.map(t=>t.id));
  data.transactions=data.transactions.map(t=>{
    if(!ids.has(t.id))return t;
    const idx=targets.findIndex(x=>x.id===t.id);
    const updated={...t,type:input.type,amount,description:count>1?`${input.description.trim()} (${t.installmentNumber}/${count})`:input.description.trim(),
      originalDescription:input.description.trim(),categoryId:input.categoryId||null,date:dates[idx],
      accountId:input.paymentMethod==="credit"?null:input.accountId,cardId:input.paymentMethod==="credit"?input.cardId:null,
      paymentMethod:input.paymentMethod||"account",notes:input.notes||""};
    if(t.status==="paid")updated.status="paid";
    else updated.status=input.paymentMethod==="credit"?"pending":(input.status==="paid"?"paid":"pending");
    return updated;
  });
  return {updated:targets.length,grouped:complete};
}
export function generateRecurringTransactions(data,today=todayISO(),limit=300){
  if(!Array.isArray(data.recurring))data.recurring=[];
  if(!Array.isArray(data.transactions))data.transactions=[];
  const currentMonth=monthKey(today);
  let created=0;
  for(const rule of data.recurring){
    if(!rule||rule.active!==true||created>=limit)continue;
    const start=String(rule.startMonth||"");
    const day=Number(rule.day),amount=Number(rule.amount);
    if(!/^\d{4}-\d{2}$/.test(start)||start>currentMonth||!Number.isInteger(day)||day<1||day>31||!Number.isFinite(amount)||amount<=0)continue;
    const method=rule.paymentMethod;
    if(method==="account"&&!data.accounts.some(a=>a.id===rule.accountId))continue;
    if(method==="credit"&&!data.cards.some(c=>c.id===rule.cardId))continue;
    if(method!=="account"&&method!=="credit")continue;
    const [startYear,startMonth]=start.split("-").map(Number);
    const finalMonth=String(rule.endMonth||"");
    if(finalMonth&&!/^\d{4}-\d{2}$/.test(finalMonth))continue;
    if(finalMonth&&finalMonth<start)continue;
    const generationThrough=finalMonth&&finalMonth<currentMonth?finalMonth:currentMonth;
    const [endYear,endMonth]=generationThrough.split("-").map(Number);
    let year=startYear,month=startMonth;
    while((year<endYear||(year===endYear&&month<=endMonth))&&created<limit){
      const key=`${year}-${String(month).padStart(2,"0")}`;
      const exists=data.transactions.some(t=>t.recurringId===rule.id&&t.recurringMonth===key) || (Array.isArray(rule.deletedMonths)&&rule.deletedMonths.includes(key));
      if(!exists){
        const lastDay=new Date(year,month,0).getDate();
        const date=`${key}-${String(Math.min(day,lastDay)).padStart(2,"0")}`;
        const generated=createTransaction(data,{
          type:"expense",amount,description:rule.name,date,categoryId:rule.categoryId,
          paymentMethod:method,accountId:method==="account"?rule.accountId:null,
          cardId:method==="credit"?rule.cardId:null,status:"pending",installments:1
        })[0];
        generated.id=`rec-${rule.id}-${key}`;
        generated.recurringId=rule.id;
        generated.recurringMonth=key;
        data.transactions.push(generated);
        created++;
      }
      month++;if(month>12){month=1;year++;}
    }
  }
  return created;
}


export function recurringForecast(data,month,today=todayISO()){
  if(!/^\d{4}-\d{2}$/.test(String(month||""))||month<=monthKey(today))return [];
  const items=[];
  for(const rule of data.recurring||[]){
    if(!rule||rule.active!==true)continue;
    const start=String(rule.startMonth||""),end=String(rule.endMonth||"");
    const day=Number(rule.day),amount=Number(rule.amount);
    if(!/^\d{4}-\d{2}$/.test(start)||month<start)continue;
    if(end&&(!/^\d{4}-\d{2}$/.test(end)||end<start||month>end))continue;
    if(!Number.isInteger(day)||day<1||day>31||!Number.isFinite(amount)||amount<=0)continue;
    const validPayment=rule.paymentMethod==="account"
      ?(data.accounts||[]).some(x=>x.id===rule.accountId)
      :rule.paymentMethod==="credit"
        ?(data.cards||[]).some(x=>x.id===rule.cardId):false;
    if(!validPayment)continue;
    if((data.transactions||[]).some(t=>t.recurringId===rule.id&&t.recurringMonth===month))continue;
    if(Array.isArray(rule.deletedMonths)&&rule.deletedMonths.includes(month))continue;
    const [year,monthNumber]=month.split("-").map(Number);
    const lastDay=new Date(year,monthNumber,0).getDate();
    items.push({id:`forecast-${rule.id}-${month}`,type:"expense",amount:Math.round(amount*100)/100,
      description:rule.name,categoryId:rule.categoryId||null,
      date:`${month}-${String(Math.min(day,lastDay)).padStart(2,"0")}`,status:"forecast",
      paymentMethod:rule.paymentMethod,accountId:rule.paymentMethod==="account"?rule.accountId:null,
      cardId:rule.paymentMethod==="credit"?rule.cardId:null,recurringId:rule.id,recurringMonth:month});
  }
  return items.sort((x,y)=>x.date.localeCompare(y.date));
}

export function categoryName(data,id){return data.categories.find(c=>c.id===id)?.name||"Sem categoria";}


export function removeRecordWithDependencies(data,type,id){
  const collections={account:"accounts",card:"cards",loan:"loans",budget:"budgets",category:"categories",recurring:"recurring"};
  const collection=collections[type];
  if(!collection||!Array.isArray(data[collection]))return {removed:false,blocked:false,transactions:0,recurring:0};
  const record=data[collection].find(item=>item.id===id);
  if(!record)return {removed:false,blocked:false,transactions:0,recurring:0};
  if(type==="category"&&(data.transactions||[]).some(t=>t.categoryId===id)||(type==="category"&&(data.budgets||[]).some(b=>b.categoryId===id)))return {removed:false,blocked:true,reason:"Categoria vinculada a movimentações ou orçamento.",transactions:0,recurring:0};
  let relatedTransactions=[],relatedRules=[];
  if(type==="account"){
    relatedTransactions=(data.transactions||[]).filter(t=>t.accountId===id||t.destinationAccountId===id);
    relatedRules=(data.recurring||[]).filter(r=>r.paymentMethod==="account"&&r.accountId===id);
  }
  if(type==="card"){
    relatedTransactions=(data.transactions||[]).filter(t=>t.cardId===id);
    relatedRules=(data.recurring||[]).filter(r=>r.paymentMethod==="credit"&&r.cardId===id);
  }
  if(type==="recurring")relatedTransactions=(data.transactions||[]).filter(t=>t.recurringId===id);
  const txIds=new Set(relatedTransactions.map(t=>t.id));
  const ruleIds=new Set(relatedRules.map(r=>r.id));
  if(txIds.size)data.transactions=data.transactions.filter(t=>!txIds.has(t.id));
  if(ruleIds.size)data.recurring=data.recurring.filter(r=>!ruleIds.has(r.id));
  data[collection]=data[collection].filter(item=>item.id!==id);
  return {removed:true,blocked:false,transactions:txIds.size,recurring:ruleIds.size};
}

export function removeLoan(data,loanId){
  data.loans=data.loans.filter(loan=>loan.id!==loanId);
  return data;
}
