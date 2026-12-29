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
