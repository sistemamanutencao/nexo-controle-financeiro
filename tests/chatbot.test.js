import test from "node:test";
import assert from "node:assert/strict";
import {NexoChat} from "../js/chatbot.js";
const data={accounts:[{id:"a",name:"Conta A"},{id:"b",name:"Conta B"}],cards:[],categories:[]};
test("chatbot pergunta origem e destino corretamente em transferência",()=>{
 const chat=new NexoChat(data,{save:()=>"saved",query:()=>"query"});
 assert.match(chat.respond("transferi R$ 100"),/De qual conta saiu/i);
 assert.match(chat.respond("Conta A"),/Para qual conta foi/i);
 assert.match(chat.respond("Conta B"),/Confira antes de salvar/i);
});

test("chatbot confirma o valor unitário e o total de compra parcelada",()=>{
 const chatData={accounts:[],cards:[{id:"c",name:"Cartao"}],categories:[{id:"cat",name:"Compras"}]};
 const chat=new NexoChat(chatData,{save:()=>"saved",query:()=>"query"});
 const first=chat.respond("gastei R$ 28,79 no crédito 5x Cartao");
 assert.match(first,/categoria/i);
 const confirm=chat.respond("Compras");
 assert.match(confirm,/R\$ 28,79 por parcela/);
 assert.match(confirm,/total R\$ 143,95/);
});
