const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
initializeApp();
const db=getFirestore();
const OPENAI_API_KEY=defineSecret("OPENAI_API_KEY");

// Endpoint reservado para interpretação por IA. O segredo fica no servidor.
// A gravação financeira continua sendo validada pelo aplicativo/motor financeiro.
exports.interpretFinancialMessage=onCall({secrets:[OPENAI_API_KEY],region:"southamerica-east1"},async request=>{
  if(!request.auth) throw new HttpsError("unauthenticated","Autenticação necessária.");
  const text=String(request.data?.text||"").trim();
  if(!text||text.length>1500) throw new HttpsError("invalid-argument","Mensagem inválida.");
  const key=OPENAI_API_KEY.value();
  if(!key) throw new HttpsError("failed-precondition","Integração de IA não configurada.");
  const response=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",
    headers:{"Authorization":`Bearer ${key}`,"Content-Type":"application/json"},
    body:JSON.stringify({
      model:"gpt-4.1-mini",
      input:[
        {role:"system",content:"Interprete a mensagem como uma intenção de movimentação financeira pessoal. Não execute operações. Retorne somente JSON com type (income|expense|transfer|query|unknown), amount (number|null), description, category (string|null), date (YYYY-MM-DD|null), paymentMethod (account|credit|null), installments (integer|null), missingFields (array). Não invente dados. Se for consulta, type=query."},
        {role:"user",content:text}
      ],
      text:{format:{type:"json_object"}}
    })
  });
  if(!response.ok) throw new HttpsError("unavailable","Serviço de interpretação indisponível.");
  const payload=await response.json();
  const output=(payload.output||[]).flatMap(x=>x.content||[]).find(x=>x.type==="output_text")?.text;
  if(!output) throw new HttpsError("internal","A IA não retornou uma interpretação válida.");
  let parsed;try{parsed=JSON.parse(output);}catch{throw new HttpsError("internal","Resposta da IA inválida.");}
  const allowed=["income","expense","transfer","query","unknown"];
  if(!allowed.includes(parsed.type)) parsed.type="unknown";
  if(parsed.amount!==null&&parsed.amount!==undefined&&(!Number.isFinite(Number(parsed.amount))||Number(parsed.amount)<0)) parsed.amount=null;
  return parsed;
});
