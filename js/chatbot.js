import {money,todayISO,uid,createTransaction} from "./finance.js";
const parseAmount = text => {
  const match=text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)/i);
  if(!match) return null;
  return Number(match[1].replace(/\./g,"").replace(",","."));
};
const categoryHints = [
  ["alimentação",["mercado","supermercado","restaurante","lanche","comida","padaria"]],
  ["transporte",["combustível","gasolina","uber","ônibus","estacionamento"]],
  ["moradia",["aluguel","condomínio","reparo","manutenção"]],
  ["saúde",["farmácia","médico","consulta","dentista"]],
  ["contas e serviços",["água","luz","energia","internet","telefone"]],
  ["lazer",["cinema","viagem","passeio","streaming"]],
  ["compras",["roupa","calçado","loja"]]
];
export function interpret(text,data){
  const raw=text.trim(), lower=raw.toLowerCase(), amount=parseAmount(lower);
  const type=/recebi|salário|salario|ganhei|entrada|renda/.test(lower)?"income":/transferi|transferência|transferencia|enviei para/.test(lower)?"transfer":/gastei|paguei|comprei|despesa|conta/.test(lower)?"expense":null;
  let category=null;
  for(const [name,words] of categoryHints) if(words.some(w=>lower.includes(w))){category=data.categories.find(c=>c.name.toLowerCase()===name);break;}
  const account=data.accounts.find(a=>lower.includes(a.name.toLowerCase()));
  const card=data.cards.find(c=>lower.includes(c.name.toLowerCase()));
  const credit=/crédito|credito|cartão|cartao/.test(lower), installments=lower.match(/(\d{1,2})\s*x|(\d{1,2})\s*parcel/);
  const date=(()=>{const d=new Date();if(/ontem/.test(lower))d.setDate(d.getDate()-1);const offset=d.getTimezoneOffset()*60000;return new Date(d.getTime()-offset).toISOString().slice(0,10);})();
  return {raw,type,amount,categoryId:category?.id||null,accountId:account?.id||null,cardId:card?.id||null,paymentMethod:credit?"credit":"account",installments:installments?Number(installments[1]||installments[2]):1,date,description:raw.replace(/r\$\s*[\d.,]+/i,"").trim()||raw};
}
export class NexoChat {
  constructor(data,callbacks){this.data=data;this.callbacks=callbacks;this.pending=null;this.history=[];}
  respond(text){
    const p=this.pending;
    if(p) return this.continuePending(text,p);
    const intent=interpret(text,this.data);
    if(/saldo|quanto tenho|disponível/.test(text.toLowerCase())) return this.callbacks.query("balance");
    if(/quanto gastei|gastos do mês|despesas do mês/.test(text.toLowerCase())) return this.callbacks.query("month");
    if(/vencimentos|contas vencem/.test(text.toLowerCase())) return this.callbacks.query("due");
    if(!intent.type) return "Posso registrar receitas, despesas e transferências, ou consultar saldos e gastos. Exemplo: “Gastei R$ 85 no supermercado no débito”.";
    this.pending={...intent,step:!intent.amount?"amount":!intent.description?"description":intent.type==="transfer"?"account":!intent.categoryId&&intent.type!=="transfer"?"category":intent.paymentMethod==="credit"&&!intent.cardId?"card":intent.paymentMethod!=="credit"&&!intent.accountId?"account":"confirm"};
    return this.askNext(this.pending);
  }
  continuePending(answer,p){
    if(p.step==="amount"){const n=parseAmount(answer);if(!n)return "Não consegui identificar o valor. Informe, por exemplo, R$ 85,90.";p.amount=n;}
    else if(p.step==="description")p.description=answer.trim();
    else if(p.step==="category"){const c=this.data.categories.find(x=>x.name.toLowerCase()===answer.toLowerCase())||this.data.categories.find(x=>x.name.toLowerCase().includes(answer.toLowerCase()));if(!c)return "Não encontrei essa categoria. Informe uma categoria cadastrada.";p.categoryId=c.id;}
    else if(p.step==="account"){const a=this.data.accounts.find(x=>x.name.toLowerCase()===answer.toLowerCase())||this.data.accounts.find(x=>x.name.toLowerCase().includes(answer.toLowerCase()));if(!a)return "Não encontrei essa conta. Confira o nome no módulo Contas.";if(p.type==="transfer"&&p.accountStep==="source")p.accountId=a.id;else if(p.type==="transfer")p.destinationAccountId=a.id;else p.accountId=a.id;}
    else if(p.step==="card"){const c=this.data.cards.find(x=>x.name.toLowerCase()===answer.toLowerCase())||this.data.cards.find(x=>x.name.toLowerCase().includes(answer.toLowerCase()));if(!c)return "Não encontrei esse cartão. Confira o nome no módulo Cartões.";p.cardId=c.id;}
    else if(p.step==="installments"){const n=Number(answer);if(!Number.isInteger(n)||n<1||n>48)return "Informe um número de parcelas entre 1 e 48.";p.installments=n;}
    else if(p.step==="confirm"){
      if(/^sim|confirm|salvar$/i.test(answer.trim())){this.pending=null;return this.callbacks.save(p);}
      if(/^não|nao|cancel/i.test(answer.trim())){this.pending=null;return "Lançamento cancelado. Nenhum dado foi salvo.";}
      return "Responda “sim” para salvar ou “não” para cancelar.";
    }
    this.pending=p;return this.askNext(p);
  }
  askNext(p){
    if(!p.amount){p.step="amount";return "Qual foi o valor da movimentação?";}
    if(!p.description){p.step="description";return "Qual é a descrição da movimentação?";}
    if(p.type==="transfer"&&!p.accountId){p.step="account";p.accountStep="source";return "De qual conta saiu o dinheiro? Informe o nome cadastrado.";}
    if(p.type==="transfer"&&!p.destinationAccountId){p.step="account";p.accountStep="destination";return "Para qual conta foi o dinheiro? Informe o nome cadastrado.";}
    if(p.type!=="transfer"&&!p.categoryId){p.step="category";return "Qual categoria devo usar? Ex.: Alimentação, Moradia, Transporte.";}
    if(p.paymentMethod==="credit"&&!p.cardId){p.step="card";return "Qual cartão foi utilizado? Informe o nome cadastrado.";}
    if(p.paymentMethod!=="credit"&&!p.accountId){p.step="account";return "Em qual conta ocorreu a movimentação? Informe o nome cadastrado.";}
    if(p.paymentMethod==="credit"&&p.installments===1&&!p.installmentAsked){p.installmentAsked=true;p.step="installments";return "Foi à vista ou parcelado? Informe 1 para à vista ou a quantidade de parcelas.";}
    p.step="confirm";
    return `Confira antes de salvar:\n${p.type==="income"?"Receita":p.type==="transfer"?"Transferência":"Despesa"}: ${money(p.amount)}${p.paymentMethod==="credit"&&Number(p.installments)>1?` por parcela (total ${money(p.amount*Number(p.installments))})`:""}\nDescrição: ${p.description}\n${p.categoryId?"Categoria: "+(this.data.categories.find(c=>c.id===p.categoryId)?.name||"")+"\n":""}${p.cardId?"Cartão: "+(this.data.cards.find(c=>c.id===p.cardId)?.name||"")+"\n":""}${p.accountId?"Conta: "+(this.data.accounts.find(a=>a.id===p.accountId)?.name||"")+"\n":""}Data: ${p.date}\nParcelas: ${p.installments||1}\n${p.paymentMethod==="credit"?"O valor informado é o valor de cada parcela.":""}\nResponda “sim” para salvar ou “não” para cancelar.`;
  }
}
