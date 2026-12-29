import test from "node:test";
import assert from "node:assert/strict";
import {DATA_COLLECTIONS,diffRecords,sameValue} from "../js/storage-model.js";

test("o modelo separa os dados em coleções independentes",()=>{
  assert.deepEqual(DATA_COLLECTIONS,["accounts","cards","transactions","categories","recurring","loans","budgets","chat"]);
});

test("a comparação ignora a ordem das propriedades",()=>{
  assert.equal(sameValue({id:"a",amount:10},{amount:10,id:"a"}),true);
});

test("a diferença identifica inclusão, alteração e exclusão sem regravar registros intactos",()=>{
  const before=[{id:"a",name:"Conta"},{id:"b",name:"Cartão"},{id:"c",name:"Categoria"}];
  const after=[{id:"a",name:"Conta"},{id:"b",name:"Cartão atualizado"},{id:"d",name:"Nova conta"}];
  const changes=diffRecords(before,after);
  assert.deepEqual(changes,[
    {id:"c",kind:"delete"},
    {id:"b",kind:"set",data:{id:"b",name:"Cartão atualizado"}},
    {id:"d",kind:"set",data:{id:"d",name:"Nova conta"}}
  ]);
});
