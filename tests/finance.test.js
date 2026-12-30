// Testes manuais automatizáveis com Node: node --test tests/finance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {installmentDates,createTransaction,updateInstallmentTransactions,accountBalance,accountPendingExpenses,cardOutstanding,removeCard,removeLoan} from "../js/finance.js";
test("parcelas ajustam dias 29-31 para o último dia do mês",()=>{
 assert.deepEqual(installmentDates("2026-01-31",3),["2026-01-31","2026-02-28","2026-03-31"]);
});
test("valor informado no crédito é o valor individual de cada parcela",()=>{
 const tx=createTransaction({}, {type:"expense",amount:"28.79",description:"Compra",date:"2026-01-31",categoryId:"x",paymentMethod:"credit",cardId:"c",installments:5});
 assert.equal(tx.length,5);
 assert.ok(tx.every(t=>t.amount===28.79));
 assert.equal(tx.reduce((sum,t)=>sum+t.amount,0),143.95);
 assert.equal(new Set(tx.map(t=>t.installmentGroup)).size,1);
 assert.deepEqual(tx.map(t=>t.installmentNumber),[1,2,3,4,5]);
});
test("edição de parcela altera somente a selecionada por padrão",()=>{
 const data={transactions:createTransaction({}, {type:"expense",amount:28.79,description:"Compra",date:"2026-01-31",paymentMethod:"credit",cardId:"c",installments:4})};
 const [selected]=data.transactions;
 const ids=data.transactions.map(t=>t.id);
 const result=updateInstallmentTransactions(data,selected,{type:"expense",amount:35,description:"Compra ajustada",date:"2026-01-31",paymentMethod:"credit",cardId:"c"},1);
 assert.equal(result.updated,1);
 assert.equal(data.transactions[0].amount,35);
 assert.equal(data.transactions[1].amount,28.79);
 assert.deepEqual(data.transactions.map(t=>t.id),ids);
});
test("edição espelhada altera a quantidade selecionada e preserva pagamento",()=>{
 const data={transactions:createTransaction({}, {type:"expense",amount:28.79,description:"Compra",date:"2026-01-31",paymentMethod:"credit",cardId:"c",installments:5})};
 const selected=data.transactions[1];
 data.transactions[1].status="paid";data.transactions[1].paidAt="2026-02-20";
 const result=updateInstallmentTransactions(data,selected,{type:"expense",amount:30,description:"Compra",date:"2026-02-28",paymentMethod:"credit",cardId:"c"},3);
 assert.equal(result.updated,3);
 assert.deepEqual(data.transactions.slice(1,4).map(t=>t.amount),[30,30,30]);
 assert.deepEqual(data.transactions.slice(1,4).map(t=>t.date),["2026-02-28","2026-03-28","2026-04-28"]);
 assert.equal(data.transactions[1].status,"paid");
 assert.equal(data.transactions[1].paidAt,"2026-02-20");
 assert.equal(data.transactions[0].amount,28.79);
 assert.equal(data.transactions[4].amount,28.79);
});
test("parcelamento legado sem grupo completo limita edição à parcela selecionada",()=>{
 const data={transactions:[
  {id:"a",installmentGroup:"g1",installmentNumber:1,installmentCount:2,amount:10,status:"pending"},
  {id:"b",installmentGroup:"g2",installmentNumber:2,installmentCount:2,amount:10,status:"pending"}
 ]};
 const result=updateInstallmentTransactions(data,data.transactions[0],{amount:12,description:"Compra",date:"2026-01-01",type:"expense",paymentMethod:"credit",cardId:"c"},2);
 assert.equal(result.grouped,false);assert.equal(result.updated,1);
 assert.equal(data.transactions[1].amount,10);
});
test("saldo considera apenas movimentações pagas",()=>{
 const d={accounts:[{id:"a",initialBalance:100}],transactions:[
 {type:"income",amount:50,accountId:"a",status:"paid"},
 {type:"expense",amount:20,accountId:"a",paymentMethod:"account",status:"paid"},
 {type:"expense",amount:40,accountId:"a",paymentMethod:"account",status:"pending"}
 ]};
 assert.equal(accountBalance(d,"a"),130);
});
test("compras no crédito compõem compromisso do cartão",()=>{
 const d={transactions:[{type:"expense",amount:20,cardId:"c",paymentMethod:"credit",status:"pending"},{type:"expense",amount:5,cardId:"c",paymentMethod:"credit",status:"cancelled"}]};
 assert.equal(cardOutstanding(d,"c"),20);
});

test("excluir cartão não apaga compras nem dívidas do histórico",()=>{
 const d={cards:[{id:"c",name:"Cartão"},{id:"other",name:"Outro"}],transactions:[{id:"tx1",type:"expense",amount:120,cardId:"c",paymentMethod:"credit",status:"pending"},{id:"tx2",type:"expense",amount:40,cardId:"c",paymentMethod:"credit",status:"paid"}]};
 removeCard(d,"c");
 assert.deepEqual(d.cards.map(c=>c.id),["other"]);
 assert.equal(d.transactions.length,2);
 assert.equal(d.transactions[0].cardId,"c");
 assert.equal(cardOutstanding(d,"c"),160);
});

test("excluir empréstimo remove somente o cadastro e preserva movimentações",()=>{
 const d={loans:[{id:"l1",name:"Empréstimo"},{id:"l2",name:"Outro"}],transactions:[{id:"tx1",type:"expense",amount:250,status:"pending",description:"Parcela empréstimo"}]};
 removeLoan(d,"l1");
 assert.deepEqual(d.loans.map(l=>l.id),["l2"]);
 assert.equal(d.transactions.length,1);
 assert.equal(d.transactions[0].amount,250);
});

test("receitas e despesas em conta começam pendentes por padrão",()=>{
 const income=createTransaction({}, {type:"income",amount:"100",description:"Salário",date:"2026-12-05",accountId:"a",paymentMethod:"account"})[0];
 const expense=createTransaction({}, {type:"expense",amount:"40",description:"Conta de luz",date:"2026-12-10",accountId:"a",paymentMethod:"account"})[0];
 assert.equal(income.status,"pending");
 assert.equal(expense.status,"pending");
});
test("permite marcar manualmente receita recebida ou despesa paga",()=>{
 const income=createTransaction({}, {type:"income",amount:"100",description:"Salário",date:"2026-12-05",accountId:"a",paymentMethod:"account",status:"paid"})[0];
 const expense=createTransaction({}, {type:"expense",amount:"40",description:"Conta de luz",date:"2026-12-10",accountId:"a",paymentMethod:"account",status:"paid"})[0];
 assert.equal(income.status,"paid");
 assert.equal(expense.status,"paid");
});
test("compra no cartão permanece pendente mesmo se receber status pago por engano",()=>{
 const tx=createTransaction({}, {type:"expense",amount:"80",description:"Compra no cartão",date:"2026-12-10",paymentMethod:"credit",cardId:"c",status:"paid"})[0];
 assert.equal(tx.status,"pending");
});
test("saldo só muda após receita ou despesa ser marcada como paga",()=>{
 const data={accounts:[{id:"a",initialBalance:200}],transactions:[]};
 data.transactions.push(...createTransaction(data,{type:"income",amount:"100",description:"Salário",date:"2026-12-05",accountId:"a",paymentMethod:"account"}));
 data.transactions.push(...createTransaction(data,{type:"expense",amount:"50",description:"Aluguel",date:"2026-12-10",accountId:"a",paymentMethod:"account"}));
 assert.equal(accountBalance(data,"a"),200);
 data.transactions[0].status="paid";
 data.transactions[1].status="paid";
 assert.equal(accountBalance(data,"a"),250);
});


test("despesas pendentes do mês são somadas por conta, sem incluir pagas, outros meses ou crédito",()=>{
 const d={transactions:[
  {type:"expense",amount:30,accountId:"a",paymentMethod:"account",status:"pending",date:"2026-12-03"},
  {type:"expense",amount:20,accountId:"a",paymentMethod:"account",status:"pending",date:"2026-12-20"},
  {type:"expense",amount:90,accountId:"a",paymentMethod:"account",status:"paid",date:"2026-12-05"},
  {type:"expense",amount:70,accountId:"a",paymentMethod:"account",status:"pending",date:"2026-11-30"},
  {type:"expense",amount:50,accountId:"b",paymentMethod:"account",status:"pending",date:"2026-12-10"},
  {type:"expense",amount:40,accountId:"a",paymentMethod:"credit",status:"pending",date:"2026-12-10"},
  {type:"expense",amount:10,accountId:"a",paymentMethod:"account",status:"cancelled",date:"2026-12-10"}
 ]};
 assert.equal(accountPendingExpenses(d,"a","2026-12"),50);
 assert.equal(accountPendingExpenses(d,"b","2026-12"),50);
 assert.equal(accountPendingExpenses(d,"a","2026-11"),70);
});


import {dashboardYears,dashboardMonths} from "../js/finance.js";
test("seletor mensal inclui o ano atual e somente anos com lançamentos não cancelados",()=>{
 const years=dashboardYears({transactions:[{date:"2025-12-30",status:"paid"},{date:"2027-01-02",status:"pending"},{date:"2028-03-01",status:"cancelled"},{date:"invalid",status:"paid"}]},2026);
 assert.deepEqual(years,[2025,2026,2027]);
});
test("seletor mensal disponibiliza os doze meses do ano selecionado",()=>{
 const months=dashboardMonths(2027);
 assert.equal(months.length,12);
 assert.equal(months[0].key,"2027-01");
 assert.equal(months[11].key,"2027-12");
});


import {groupTransactionsByMonth,generateRecurringTransactions} from "../js/finance.js";
test("histórico agrupa movimentações por ano e mês em ordem decrescente",()=>{
 const grouped=groupTransactionsByMonth([
  {id:"old",date:"2025-12-01",status:"paid"},
  {id:"newer",date:"2026-02-03",status:"pending"},
  {id:"newest",date:"2026-12-20",status:"paid"},
  {id:"same-month",date:"2026-12-02",status:"pending"},
  {id:"cancelled",date:"2026-11-01",status:"cancelled"},
  {id:"invalid",date:"data-invalida",status:"paid"}
 ]);
 assert.deepEqual(grouped.map(g=>g.year),["2026","2025"]);
 assert.deepEqual(grouped[0].months.map(m=>m.key),["2026-12","2026-02"]);
 assert.deepEqual(grouped[0].months[0].items.map(t=>t.id),["newest","same-month"]);
 assert.equal(grouped[1].months[0].items[0].id,"old");
});


test("recorrência gera despesa mensal pendente e não duplica ocorrências",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r1",name:"Aluguel",amount:1200,day:10,categoryId:"cat-moradia",startMonth:"2026-10",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),3);
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),0);
 assert.deepEqual(d.transactions.map(t=>t.date),["2026-10-10","2026-11-10","2026-12-10"]);
 assert.ok(d.transactions.every(t=>t.status==="pending"&&t.type==="expense"&&t.recurringId==="r1"));
});

test("recorrência ajusta vencimento para o último dia de fevereiro",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r2",name:"Condomínio",amount:500,day:31,startMonth:"2026-02",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-02-28"),1);
 assert.equal(d.transactions[0].date,"2026-02-28");
});

test("recorrência no cartão gera despesa pendente vinculada ao cartão",()=>{
 const d={accounts:[],cards:[{id:"c"}],transactions:[],recurring:[{id:"r3",name:"Streaming",amount:39.9,day:5,startMonth:"2026-12",paymentMethod:"credit",cardId:"c",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),1);
 assert.equal(d.transactions[0].paymentMethod,"credit");
 assert.equal(d.transactions[0].cardId,"c");
 assert.equal(d.transactions[0].accountId,null);
 assert.equal(d.transactions[0].status,"pending");
});

test("recorrência pausada, encerrada ou sem conta/cartão válido não gera despesa",()=>{
 const d={accounts:[],cards:[],transactions:[],recurring:[
  {id:"paused",name:"Pausada",amount:10,day:1,startMonth:"2026-01",paymentMethod:"account",accountId:"missing",active:false},
  {id:"missing",name:"Sem conta",amount:10,day:1,startMonth:"2026-01",paymentMethod:"account",accountId:"missing",active:true},
  {id:"future",name:"Futura",amount:10,day:1,startMonth:"2027-01",paymentMethod:"credit",cardId:"missing",active:true}
 ]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),0);
 assert.equal(d.transactions.length,0);
});


test("ocorrência cancelada continua bloqueando duplicação no mesmo mês",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[{id:"old",type:"expense",status:"cancelled",recurringId:"r4",recurringMonth:"2026-12"}],recurring:[{id:"r4",name:"Internet",amount:100,day:15,startMonth:"2026-12",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),0);
 assert.equal(d.transactions.length,1);
});

test("limite de geração é respeitado e os meses restantes podem ser recuperados depois",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r5",name:"Mensalidade",amount:10,day:2,startMonth:"2026-01",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28",5),5);
 assert.equal(generateRecurringTransactions(d,"2026-12-28",20),7);
 assert.equal(d.transactions.length,12);
});


test("recorrência respeita mês final inclusive e não gera depois dele",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r6",name:"Curso",amount:250,day:8,startMonth:"2026-10",endMonth:"2026-11",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-28"),2);
 assert.deepEqual(d.transactions.map(t=>t.recurringMonth),["2026-10","2026-11"]);
 assert.equal(generateRecurringTransactions(d,"2027-03-01"),0);
 assert.equal(d.transactions.length,2);
});

test("recorrência sem mês final continua gerando até o mês atual",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r7",name:"Internet",amount:100,day:12,startMonth:"2026-11",paymentMethod:"account",accountId:"a",active:true}]};
 assert.equal(generateRecurringTransactions(d,"2027-01-05"),3);
 assert.deepEqual(d.transactions.map(t=>t.recurringMonth),["2026-11","2026-12","2027-01"]);
});

import {recurringForecast} from "../js/finance.js";
test("previsão recorrente mostra meses futuros sem criar lançamentos efetivos",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[
  {id:"future-rent",name:"Aluguel",amount:1200,day:31,startMonth:"2026-12",paymentMethod:"account",accountId:"a",active:true}
 ]};
 const forecast=recurringForecast(d,"2027-02","2026-12-29");
 assert.equal(forecast.length,1);
 assert.equal(forecast[0].date,"2027-02-28");
 assert.equal(forecast[0].status,"forecast");
 assert.equal(forecast[0].amount,1200);
 assert.equal(d.transactions.length,0);
});
test("previsão não duplica mês com ocorrência já registrada e respeita pausa e mês final",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[{recurringId:"existing",recurringMonth:"2027-01",status:"cancelled"}],recurring:[
  {id:"existing",name:"Internet",amount:100,day:10,startMonth:"2026-12",paymentMethod:"account",accountId:"a",active:true},
  {id:"paused",name:"Pausada",amount:50,day:10,startMonth:"2026-12",paymentMethod:"account",accountId:"a",active:false},
  {id:"ended",name:"Curso",amount:200,day:10,startMonth:"2026-12",endMonth:"2027-01",paymentMethod:"account",accountId:"a",active:true}
 ]};
 assert.deepEqual(recurringForecast(d,"2027-01","2026-12-29").map(x=>x.recurringId),["ended"]);
 assert.deepEqual(recurringForecast(d,"2027-02","2026-12-29").map(x=>x.recurringId),["existing"]);
 assert.equal(d.transactions.length,1);
});
test("seletor de anos inclui horizonte de recorrências futuras e mês final definido",()=>{
 const d={transactions:[],recurring:[
  {active:true,startMonth:"2026-12",endMonth:null},
  {active:true,startMonth:"2026-12",endMonth:"2028-03"},
  {active:false,startMonth:"2026-12",endMonth:"2030-01"}
 ]};
 assert.deepEqual(dashboardYears(d,2026,"2026-12"),[2026,2027,2028]);
});


import {deleteTransaction} from "../js/finance.js";
test("exclusão definitiva remove movimentação da coleção em memória",()=>{
 const d={transactions:[{id:"tx1",type:"expense",amount:25,status:"pending"},{id:"tx2",type:"income",amount:50,status:"paid"}],recurring:[]};
 assert.equal(deleteTransaction(d,"tx1"),true);
 assert.deepEqual(d.transactions.map(t=>t.id),["tx2"]);
 assert.equal(deleteTransaction(d,"inexistente"),false);
});
test("exclusão de ocorrência recorrente registra mês ignorado para não recriar documento",()=>{
 const d={transactions:[{id:"rec-r1-2026-12",recurringId:"r1",recurringMonth:"2026-12"}],recurring:[{id:"r1",active:true,deletedMonths:[]}]};
 assert.equal(deleteTransaction(d,"rec-r1-2026-12"),true);
 assert.deepEqual(d.transactions,[]);
 assert.deepEqual(d.recurring[0].deletedMonths,["2026-12"]);
});

test("gerador não recria mês de ocorrência recorrente excluída definitivamente",()=>{
 const d={accounts:[{id:"a"}],cards:[],transactions:[],recurring:[{id:"r1",name:"Aluguel",amount:900,day:10,startMonth:"2026-12",paymentMethod:"account",accountId:"a",active:true,deletedMonths:["2026-12"]}]};
 assert.equal(generateRecurringTransactions(d,"2026-12-29"),0);
 assert.equal(d.transactions.length,0);
});


test("excluir conta remove definitivamente a conta, transações vinculadas e recorrências dependentes",async()=>{
 const {removeRecordWithDependencies}=await import("../js/finance.js");
 const data={accounts:[{id:"a1"},{id:"a2"}],cards:[],transactions:[{id:"t1",accountId:"a1"},{id:"t2",accountId:"a2"}],recurring:[{id:"r1",paymentMethod:"account",accountId:"a1"}],loans:[],budgets:[],categories:[],chat:[]};
 const result=removeRecordWithDependencies(data,"account","a1");
 assert.equal(result.removed,true);assert.equal(result.transactions,1);assert.equal(result.recurring,1);
 assert.deepEqual(data.accounts.map(x=>x.id),["a2"]);assert.deepEqual(data.transactions.map(x=>x.id),["t2"]);assert.equal(data.recurring.length,0);
});

test("excluir categoria vinculada é bloqueado para não deixar dados órfãos",async()=>{
 const {removeRecordWithDependencies}=await import("../js/finance.js");
 const data={categories:[{id:"c1"}],transactions:[{id:"t1",categoryId:"c1"}],budgets:[],accounts:[],cards:[],recurring:[],loans:[],chat:[]};
 const result=removeRecordWithDependencies(data,"category","c1");
 assert.equal(result.removed,false);assert.equal(result.blocked,true);assert.equal(data.categories.length,1);
});

test("excluir recorrência apaga suas ocorrências e o cadastro da regra",async()=>{
 const {removeRecordWithDependencies}=await import("../js/finance.js");
 const data={recurring:[{id:"r1"}],transactions:[{id:"t1",recurringId:"r1"},{id:"t2",recurringId:"r2"}],accounts:[],cards:[],loans:[],budgets:[],categories:[],chat:[]};
 const result=removeRecordWithDependencies(data,"recurring","r1");
 assert.equal(result.removed,true);assert.equal(result.transactions,1);assert.deepEqual(data.transactions.map(x=>x.id),["t2"]);assert.equal(data.recurring.length,0);
});
