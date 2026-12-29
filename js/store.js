import { firebaseEnabled, firebaseConfig } from "./firebase-config.js";
import { DATA_COLLECTIONS, sameValue, diffRecords } from "./storage-model.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, getDocs, setDoc, writeBatch, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const DB_KEY = "nexo-v1-data";
const DEMO_KEY = "nexo-v1-demo";
const SCHEMA_VERSION = 2;
const uidKey = uid => `${DB_KEY}:${uid}`;
const defaultData = () => ({
  version: 2, accounts: [], cards: [], transactions: [], categories: defaultCategories(),
  recurring: [], loans: [], budgets: [], chat: [], settings: { currency: "BRL", name: "Minha conta" }
});

export function defaultCategories() {
  return [
    {id:"cat-salario",name:"Salário",type:"income",color:"#16845e"},
    {id:"cat-extra",name:"Renda extra",type:"income",color:"#149b8b"},
    {id:"cat-alimentacao",name:"Alimentação",type:"expense",color:"#d58a39"},
    {id:"cat-moradia",name:"Moradia",type:"expense",color:"#3978d7"},
    {id:"cat-transporte",name:"Transporte",type:"expense",color:"#8b69c7"},
    {id:"cat-saude",name:"Saúde",type:"expense",color:"#c64d55"},
    {id:"cat-lazer",name:"Lazer",type:"expense",color:"#d16b91"},
    {id:"cat-compras",name:"Compras",type:"expense",color:"#6b849d"},
    {id:"cat-educacao",name:"Educação",type:"expense",color:"#299a9a"},
    {id:"cat-contas",name:"Contas e serviços",type:"expense",color:"#8a9560"},
    {id:"cat-dividas",name:"Dívidas",type:"expense",color:"#b45c45"},
    {id:"cat-outros",name:"Outros",type:"expense",color:"#8792a3"}
  ];
}

let app, auth, db, mode = "local";
const baselines = new Map();
if (firebaseEnabled) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  mode = "firebase";
}
export const storageMode = () => mode;

export const authApi = {
  onChange(callback) {
    if (!firebaseEnabled) { callback(null); return () => {}; }
    return onAuthStateChanged(auth, user => {
      if (user) mode = "firebase";
      callback(user);
    });
  },
  async login(email,password) {
    if (!firebaseEnabled) throw new Error("Configure o Firebase para usar login real.");
    mode = "firebase";
    return signInWithEmailAndPassword(auth,email,password);
  },
  async register(email,password) {
    if (!firebaseEnabled) throw new Error("Configure o Firebase para criar uma conta real.");
    mode = "firebase";
    return createUserWithEmailAndPassword(auth,email,password);
  },
  async reset(email) {
    if (!firebaseEnabled) throw new Error("Configure o Firebase para recuperar senha.");
    return sendPasswordResetEmail(auth,email);
  },
  async logout() {
    if (firebaseEnabled) await signOut(auth);
    mode = firebaseEnabled ? "firebase" : "local";
    baselines.clear();
  },
  async demo() {
    mode = "demo";
    await ensureDemo();
    return {uid:"demo",email:"Demonstração"};
  }
};

function readLocal(uid) {
  try { const raw=localStorage.getItem(uidKey(uid)); return raw ? JSON.parse(raw) : defaultData(); }
  catch { return defaultData(); }
}
function writeLocal(uid,data) { localStorage.setItem(uidKey(uid),JSON.stringify(data)); }
async function ensureDemo() {
  if (localStorage.getItem(DEMO_KEY)) return;
  const d=defaultData(), today=new Date(), month=today.getMonth(), year=today.getFullYear();
  d.accounts=[{id:"acc-main",name:"Conta principal",institution:"Banco principal",type:"checking",initialBalance:4200,createdAt:new Date().toISOString()}];
  d.cards=[{id:"card-main",name:"Cartão principal",brand:"Visa",limit:3000,closingDay:20,dueDay:28,accountId:"acc-main"}];
  const date=day=>new Date(year,month,day).toISOString().slice(0,10);
  d.transactions=[
    {id:"demo-1",type:"income",amount:4200,description:"Salário",categoryId:"cat-salario",date:date(5),accountId:"acc-main",status:"paid",createdAt:new Date().toISOString()},
    {id:"demo-2",type:"expense",amount:145,description:"Supermercado",categoryId:"cat-alimentacao",date:date(8),accountId:"acc-main",status:"paid",paymentMethod:"account",createdAt:new Date().toISOString()},
    {id:"demo-3",type:"expense",amount:89.9,description:"Combustível",categoryId:"cat-transporte",date:date(11),cardId:"card-main",status:"pending",paymentMethod:"credit",installmentCount:1,createdAt:new Date().toISOString()},
    {id:"demo-4",type:"expense",amount:120,description:"Internet",categoryId:"cat-contas",date:date(15),accountId:"acc-main",status:"pending",paymentMethod:"account",createdAt:new Date().toISOString()}
  ];
  writeLocal("demo",d);
  localStorage.setItem(DEMO_KEY,"1");
}

const userCollection = (uid,name) => collection(db,"users",uid,name);
const userDoc = (uid,name,id) => doc(db,"users",uid,name,id);
function assertDocId(id) {
  if (typeof id !== "string" || !id.trim() || id.includes("/")) throw new Error("Registro com identificador inválido. Nenhum dado foi gravado.");
}
function cleanRecord(record) {
  const copy={...record};
  delete copy._rev;
  return copy;
}
function same(a,b) { return sameValue(a,b); }

async function commitBatches(uid, entries) {
  for (let i=0;i<entries.length;i+=450) {
    const batch=writeBatch(db);
    for (const entry of entries.slice(i,i+450)) batch.set(userDoc(uid,entry.collection,entry.id),entry.data);
    await batch.commit();
  }
}

async function migrateLegacy(uid, legacy) {
  const source={...defaultData(),...(legacy||{})};
  const entries=[];
  for (const name of DATA_COLLECTIONS) {
    const records=Array.isArray(source[name])?source[name]:[];
    for (const raw of records) {
      if (!raw || !raw.id) throw new Error(`Migração interrompida: há um registro sem ID em ${name}.`);
      assertDocId(String(raw.id));
      entries.push({collection:name,id:String(raw.id),data:{...raw,_rev:1}});
    }
  }
  if (!source.categories?.length) {
    for (const category of defaultCategories()) entries.push({collection:"categories",id:category.id,data:{...category,_rev:1}});
  }
  await commitBatches(uid,entries);
  await setDoc(userDoc(uid,"meta","app"),{
    schemaVersion:SCHEMA_VERSION,
    settings:source.settings||defaultData().settings,
    migratedFrom:legacy?"users/{uid}/private/data":"new-install",
    migratedAt:serverTimestamp(),
    updatedAt:serverTimestamp(),
    _rev:1
  });
}

async function ensureSchema(uid) {
  const metaRef=userDoc(uid,"meta","app");
  const metaSnap=await getDoc(metaRef);
  if (metaSnap.exists()) {
    const version=Number(metaSnap.data().schemaVersion||1);
    if (version!==SCHEMA_VERSION) throw new Error(`Versão de dados ${version} não suportada. É necessária uma migração específica antes de continuar.`);
    return metaSnap.data();
  }
  const legacySnap=await getDoc(userDoc(uid,"private","data"));
  const legacy=legacySnap.exists()?legacySnap.data():null;
  await migrateLegacy(uid,legacy);
  const created=await getDoc(metaRef);
  return created.data();
}

export async function loadData(uid) {
  if (mode==="demo" || !firebaseEnabled) return readLocal(uid);
  const meta=await ensureSchema(uid);
  const snapshots=await Promise.all(DATA_COLLECTIONS.map(name=>getDocs(userCollection(uid,name))));
  const data=defaultData();
  const baseline={collections:{},settings:{data:meta.settings||data.settings,rev:Number(meta._rev)||1}};
  DATA_COLLECTIONS.forEach((name,index)=>{
    const records=[],versions=new Map();
    snapshots[index].forEach(snap=>{
      const raw=snap.data();
      records.push(cleanRecord(raw));
      versions.set(snap.id,Number(raw._rev)||1);
    });
    data[name]=records;
    baseline.collections[name]={records:new Map(records.map(record=>[String(record.id),record])),versions};
  });
  data.settings=meta.settings||data.settings;
  data.version=SCHEMA_VERSION;
  baselines.set(uid,baseline);
  return data;
}

function buildOperations(uid,data,baseline) {
  const operations=[];
  for (const name of DATA_COLLECTIONS) {
    const oldRecords=baseline.collections[name]?.records||new Map();
    const oldVersions=baseline.collections[name]?.versions||new Map();
    const nextRecords=(Array.isArray(data[name])?data[name]:[]).map(record=>{
      assertDocId(String(record.id||""));
      return cleanRecord(record);
    });
    for (const change of diffRecords([...oldRecords.values()],nextRecords)) {
      operations.push({ref:userDoc(uid,name,change.id),expectedRev:oldVersions.get(change.id)||0,kind:change.kind,...(change.data?{data:change.data}:{})});
    }
  }
  const nextSettings=data.settings||{};
  if (!same(baseline.settings.data,nextSettings)) {
    operations.push({ref:userDoc(uid,"meta","app"),expectedRev:baseline.settings.rev||1,kind:"settings",data:nextSettings});
  }
  if (operations.length>400) throw new Error("Esta alteração envolve mais de 400 registros. Divida a operação em etapas para evitar uma gravação excessiva.");
  return operations;
}

export async function saveData(uid,data) {
  if (!uid) throw new Error("Sessão inválida.");
  if (mode==="demo" || !firebaseEnabled) { writeLocal(uid,data); return; }
  const baseline=baselines.get(uid);
  if (!baseline) throw new Error("Os dados ainda não foram carregados do servidor. Atualize a página e tente novamente.");
  const operations=buildOperations(uid,data,baseline);
  if (!operations.length) { writeLocal(uid,data); return; }
  await runTransaction(db,async transaction=>{
    const snapshots=await Promise.all(operations.map(op=>transaction.get(op.ref)));
    operations.forEach((op,index)=>{
      const snap=snapshots[index];
      const actualRev=snap.exists()?Number(snap.data()._rev)||1:0;
      if (actualRev!==op.expectedRev) {
        const error=new Error("Este registro foi alterado em outra sessão. Recarregue o Nexo antes de tentar novamente.");
        error.code="nexo/concurrent-change";
        throw error;
      }
    });
    operations.forEach(op=>{
      if (op.kind==="delete") transaction.delete(op.ref);
      else if (op.kind==="settings") transaction.set(op.ref,{schemaVersion:SCHEMA_VERSION,settings:op.data,updatedAt:serverTimestamp(),_rev:op.expectedRev+1});
      else transaction.set(op.ref,{...op.data,_rev:op.expectedRev+1});
    });
  });
  // Atualiza a linha de base somente depois da confirmação do servidor.
  for (const op of operations) {
    const path=op.ref.path.split("/");
    const collectionName=path[path.length-2];
    const id=path[path.length-1];
    if (op.kind==="settings") {
      baseline.settings={data:op.data,rev:op.expectedRev+1};
    } else if (op.kind==="delete") {
      baseline.collections[collectionName].records.delete(id);
      baseline.collections[collectionName].versions.delete(id);
    } else {
      baseline.collections[collectionName].records.set(id,op.data);
      baseline.collections[collectionName].versions.set(id,op.expectedRev+1);
    }
  }
  writeLocal(uid,data);
}

export async function deleteLocalDemo() {
  localStorage.removeItem(uidKey("demo"));
  localStorage.removeItem(DEMO_KEY);
}
