const KEY='fintrack-v1-data';
const defaults={accounts:[{id:'a1',name:'HDFC Savings',type:'Bank',balance:0},{id:'a2',name:'Cash',type:'Cash',balance:0},{id:'a3',name:'HDFC Regalia',type:'Credit Card',balance:0,limit:200000,statementDay:15,dueDay:5}],categories:[{id:'c1',name:'Salary',type:'income'},{id:'c2',name:'Dining',type:'expense'},{id:'c3',name:'Groceries',type:'expense'},{id:'c4',name:'Shopping',type:'expense'},{id:'c5',name:'Travel',type:'expense'},{id:'c6',name:'Transport',type:'expense'},{id:'c7',name:'Bills & Utilities',type:'expense'},{id:'c8',name:'Entertainment',type:'expense'},{id:'c9',name:'Investment',type:'expense'},{id:'c10',name:'Other',type:'expense'}],transactions:[]};
let db=JSON.parse(localStorage.getItem(KEY)||'null')||JSON.parse(JSON.stringify(defaults));
db.merchantRules=Array.isArray(db.merchantRules)?db.merchantRules:[];
let filter='all';
function save(){localStorage.setItem(KEY,JSON.stringify(db));render()}
function money(n){return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n||0)}
function fmtDate(d){return new Date(d+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'})}
function accountBalance(a){
  let opening=Number(a.openingBalance ?? a.balance ?? 0);
  let total=opening;
  db.transactions.forEach(x=>{
    if(x.type==='transfer'){
      if(x.fromAccountId===a.id) total-=Number(x.amount)||0;
      if(x.toAccountId===a.id) total+=Number(x.amount)||0;
      return;
    }
    if(x.accountId!==a.id) return;
    if(x.type==='income') total+=Number(x.amount)||0;
    if(x.type==='expense') total-=Number(x.amount)||0;
  });
  return total;
}
function cardOutstanding(a){return Math.max(0,accountBalance(a)*-1)}
function availableLimit(a){return Math.max(0,(Number(a.limit)||0)-cardOutstanding(a))}
function render(){renderDashboard();renderTransactions();renderAccounts()}
function localMonthKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function monthLabel(key){let [y,m]=key.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-IN',{month:'short',year:'numeric'})}
function monthTx(key){return db.transactions.filter(x=>String(x.date||'').startsWith(key))}
function renderDashboard(){
  let m=localMonthKey(), tx=monthTx(m);
  let inc=tx.filter(x=>x.type==='income').reduce((a,x)=>a+Number(x.amount||0),0);
  let exp=tx.filter(x=>x.type==='expense').reduce((a,x)=>a+Number(x.amount||0),0);
  let net=inc-exp, rate=inc?Math.round(net/inc*100):0;
  document.getElementById('income').textContent=money(inc);document.getElementById('expenses').textContent=money(exp);document.getElementById('net').textContent=money(net);document.getElementById('savingRate').textContent=`${rate}%`;
  document.getElementById('monthLabel').textContent=monthLabel(m);

  let cats=db.categories.filter(c=>c.type==='expense').map(c=>({...c,total:tx.filter(x=>x.type==='expense'&&x.categoryId===c.id).reduce((a,x)=>a+Number(x.amount||0),0)})).filter(c=>c.total).sort((a,b)=>b.total-a.total);
  let max=cats[0]?.total||1;
  document.getElementById('categoryList').innerHTML=cats.length?cats.slice(0,7).map(c=>`<div class="category"><div class="cat-row"><span>${escapeHtml(c.name)}</span><b>${money(c.total)}</b></div><div class="bar"><i style="width:${Math.max(4,c.total/max*100)}%"></i></div></div>`).join(''):'<div class="empty">No expenses this month yet.</div>';

  let maxCompare=Math.max(inc,exp,1);
  document.getElementById('incomeExpenseChart').innerHTML=`<div class="compare-row"><div><span>Income</span><b>${money(inc)}</b></div><div class="compare-track"><i class="income-fill" style="width:${inc/maxCompare*100}%"></i></div></div><div class="compare-row"><div><span>Expenses</span><b>${money(exp)}</b></div><div class="compare-track"><i class="expense-fill" style="width:${exp/maxCompare*100}%"></i></div></div><div class="compare-net ${net>=0?'positive':'negative'}">${net>=0?'You are saving':'You are spending more than income'} · ${money(Math.abs(net))}</div>`;

  let months=[]; let base=new Date(); base.setDate(1); for(let i=5;i>=0;i--){let d=new Date(base.getFullYear(),base.getMonth()-i,1);months.push(localMonthKey(d));}
  let vals=months.map(k=>({key:k,label:new Date(Number(k.slice(0,4)),Number(k.slice(5))-1,1).toLocaleDateString('en-IN',{month:'short'}),value:monthTx(k).filter(x=>x.type==='expense').reduce((a,x)=>a+Number(x.amount||0),0)}));
  let trendMax=Math.max(...vals.map(v=>v.value),1);
  document.getElementById('trendChart').innerHTML=`<div class="trend-bars">${vals.map(v=>`<div class="trend-col"><div class="trend-value">${v.value?money(v.value).replace('₹','₹'):''}</div><div class="trend-track"><i style="height:${v.value?Math.max(6,v.value/trendMax*100):0}%"></i></div><span>${v.label}</span></div>`).join('')}</div>`;

  let nonCards=db.accounts.filter(a=>a.type!=='Credit Card');
  let cash=nonCards.reduce((a,x)=>a+accountBalance(x),0);
  let cards=db.accounts.filter(a=>a.type==='Credit Card');
  let outstanding=cards.reduce((a,x)=>a+cardOutstanding(x),0);
  document.getElementById('positionSummary').innerHTML=`<div><span>Available cash</span><b>${money(cash)}</b></div><div><span>Card outstanding</span><b class="${outstanding?'red':'green'}">${money(outstanding)}</b></div><div><span>Net liquid position</span><b>${money(cash-outstanding)}</b></div>`;

  let top=[...tx].filter(x=>x.type==='expense').sort((a,b)=>Number(b.amount)-Number(a.amount)).slice(0,5);
  document.getElementById('topExpenses').innerHTML=top.length?top.map(x=>`<div class="top-expense"><div><b>${escapeHtml(x.merchant||x.description||'Expense')}</b><span>${escapeHtml(db.categories.find(c=>c.id===x.categoryId)?.name||'Other')} · ${fmtDate(x.date)}</span></div><strong>${money(x.amount)}</strong></div>`).join(''):'<div class="empty">No expenses this month yet.</div>';

  document.getElementById('cards').innerHTML=cards.length?cards.map(c=>`<div class="card" role="button" tabindex="0" onclick="openAccountDetails('${c.id}')" onkeydown="if(event.key==='Enter')openAccountDetails('${c.id}')"><div class="card-top"><b>${escapeHtml(c.name)}</b><span class="money">${money(cardOutstanding(c))}</span></div><div class="muted">Due ${c.dueDay||'—'}th · Limit ${money(c.limit||0)}</div></div>`).join(''):'<div class="empty">No credit cards added.</div>';
  let recent=[...tx].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);document.getElementById('recent').innerHTML=recent.length?recent.map(txHtml).join(''):'<div class="empty">Add your first transaction with +</div>'
}
function txHtml(x){
  let cat=db.categories.find(c=>c.id===x.categoryId);let acc=db.accounts.find(a=>a.id===x.accountId);
  let sign=x.type==='income'?'+':x.type==='expense'?'−':'';
  let meta=x.type==='transfer'?`${fmtDate(x.date)} · ${db.accounts.find(a=>a.id===x.fromAccountId)?.name||''} → ${db.accounts.find(a=>a.id===x.toAccountId)?.name||''}`:`${fmtDate(x.date)} · ${cat?.name||x.type} · ${acc?.name||''}`;
  return `<div class="tx"><div class="tx-top"><div><div class="desc">${escapeHtml(x.merchant||x.description||'Transaction')}</div><div class="meta muted">${meta}</div></div><div class="money ${x.type==='income'?'green':x.type==='expense'?'red':''}">${sign}${money(x.amount)}</div></div><div style="display:flex;gap:8px;margin-top:10px"><button class="save" style="padding:7px 12px;font-size:13px" onclick="editTx('${x.id}')">Edit</button><button class="save" style="padding:7px 12px;font-size:13px;background:#fee2e2;color:#991b1b" onclick="deleteTx('${x.id}')">Delete</button></div></div>`
}
function editTx(id){
  let x=db.transactions.find(t=>t.id===id); if(!x)return;
  let type=x.type;
  let accountOptions=db.accounts.map(a=>`<option value="${a.id}" ${a.id===(x.accountId||x.fromAccountId)?'selected':''}>${escapeHtml(a.name)}</option>`).join('');
  let toOptions=db.accounts.map(a=>`<option value="${a.id}" ${a.id===x.toAccountId?'selected':''}>${escapeHtml(a.name)}</option>`).join('');
  let catOptions=db.categories.filter(c=>c.type===type).map(c=>`<option value="${c.id}" ${c.id===x.categoryId?'selected':''}>${escapeHtml(c.name)}</option>`).join('');
  document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Edit transaction</h2><div class="type-toggle"><button class="sel" disabled>${type.charAt(0).toUpperCase()+type.slice(1)}</button></div><label>Amount</label><input id="etAmount" type="number" inputmode="decimal" value="${Number(x.amount)||0}"><label>Date</label><input id="etDate" type="date" value="${x.date||''}"><label>${type==='transfer'?'From account':'Account'}</label><select id="etAccount">${accountOptions}</select><label>${type==='transfer'?'Description':'Merchant / description'}</label><input id="etMerchant" value="${escapeHtml(x.merchant||x.description||'')}">${type!=='transfer'?`<label>Category</label><select id="etCat">${catOptions}</select>`:`<label>Transfer to</label><select id="etTo">${toOptions}</select>`}<button class="save" onclick="saveTxEdit('${id}')">Save changes</button><button class="save" style="background:#fee2e2;color:#991b1b" onclick="deleteTx('${id}')">Delete transaction</button></div>`;
  document.getElementById('modal').classList.remove('hidden')
}
function saveTxEdit(id){
  let x=db.transactions.find(t=>t.id===id); if(!x)return;
  let amount=Number(document.getElementById('etAmount').value); if(!amount)return alert('Enter an amount.');
  let account=document.getElementById('etAccount').value;
  x.amount=amount; x.date=document.getElementById('etDate').value; x.merchant=document.getElementById('etMerchant').value; x.description=x.merchant;
  if(x.type==='transfer'){
    let to=document.getElementById('etTo').value; if(account===to)return alert('Choose two different accounts.');
    x.fromAccountId=account; x.toAccountId=to;
  }else{
    x.accountId=account; x.categoryId=document.getElementById('etCat').value;
  }
  save();closeModal()
}
function deleteTx(id){
  let x=db.transactions.find(t=>t.id===id); if(!x)return;
  if(!confirm(`Delete this ${x.type} of ${money(x.amount)}? This will permanently remove the transaction.`))return;
  db.transactions=db.transactions.filter(t=>t.id!==id); save(); closeModal()
}
function renderTransactions(){let arr=[...db.transactions].sort((a,b)=>b.date.localeCompare(a.date));if(filter!=='all')arr=arr.filter(x=>x.type===filter);document.getElementById('txCount').textContent=`${arr.length} transaction${arr.length!==1?'s':''}`;document.getElementById('txList').innerHTML=arr.length?arr.map(txHtml).join(''):'<div class="empty">No transactions found.</div>'}
function renderAccounts(){
  document.getElementById('accountList').innerHTML=db.accounts.map(a=>{
    let bal=accountBalance(a);let display=a.type==='Credit Card'?cardOutstanding(a):bal;
    return `<div class="account-row" role="button" tabindex="0" onclick="openAccountDetails('${a.id}')" onkeydown="if(event.key==='Enter')openAccountDetails('${a.id}')"><div><div class="account-name">${escapeHtml(a.name)}</div><div class="account-type">${escapeHtml(a.type)}${a.type==='Credit Card'&&a.limit?' · Limit '+money(a.limit):''}</div></div><div class="account-balance ${a.type==='Credit Card'?'red':''}">${money(display)}</div></div>`
  }).join('');
}
function showScreen(id){document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===id));document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.screen===id));window.scrollTo(0,0)}
document.querySelectorAll('.nav').forEach(n=>n.onclick=()=>showScreen(n.dataset.screen));document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{document.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));c.classList.add('active');filter=c.dataset.filter;renderTransactions()});
function openAdd(type){
  document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Add transaction</h2><div class="type-toggle"><button class="${type==='expense'?'sel':''}" onclick="openAdd('expense')">Expense</button><button class="${type==='income'?'sel':''}" onclick="openAdd('income')">Income</button><button class="${type==='transfer'?'sel':''}" onclick="openAdd('transfer')">Transfer</button></div><label>Amount</label><input id="fAmount" type="number" inputmode="decimal" placeholder="0"><label>Date</label><input id="fDate" type="date" value="${new Date().toISOString().slice(0,10)}"><label>${type==='transfer'?'From account':'Account'}</label><select id="fAccount">${db.accounts.map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}</select><label>${type==='transfer'?'Description':'Merchant / description'}</label><input id="fMerchant" placeholder="e.g. Swiggy">${type!=='transfer'?`<label>Category</label><select id="fCat">${db.categories.filter(c=>c.type===type).map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}</select>`:`<label>Transfer to</label><select id="fTo">${db.accounts.map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}</select>`}<button class="save" onclick="saveTx('${type}')">Save transaction</button></div>`;
  document.getElementById('modal').classList.remove('hidden')
}
function saveTx(type){
  let amount=Number(document.getElementById('fAmount').value);if(!amount)return alert('Enter an amount.');
  let date=document.getElementById('fDate').value, merchant=document.getElementById('fMerchant').value.trim();
  if(type==='transfer'){
    let from=document.getElementById('fAccount').value,to=document.getElementById('fTo').value;if(from===to)return alert('Choose two different accounts.');
    db.transactions.push({id:crypto.randomUUID(),date,amount,type,fromAccountId:from,toAccountId:to,merchant,description:merchant,source:'manual',reconciled:false});
  }else{
    let categoryId=document.getElementById('fCat').value;
    db.transactions.push({id:crypto.randomUUID(),date,amount,type,accountId:document.getElementById('fAccount').value,merchant,description:merchant,categoryId,source:'manual',reconciled:false});
    rememberMerchantRule(merchant,categoryId);
  }
  save();closeModal()
}
function openAccount(){document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Add account</h2><label>Name</label><input id="aName" placeholder="e.g. ICICI Savings"><label>Type</label><select id="aType"><option>Bank</option><option>Cash</option><option>Investment</option><option>Credit Card</option><option>Loan</option></select><label id="openingLabel">Opening balance</label><input id="aBal" type="number" inputmode="decimal" placeholder="0"><label>Credit limit (credit cards only)</label><input id="aLimit" type="number" inputmode="decimal" placeholder="200000"><label>Statement day</label><input id="aStmt" type="number" min="1" max="31" placeholder="15"><label>Payment due day</label><input id="aDue" type="number" min="1" max="31" placeholder="5"><button class="save" onclick="saveAccount()">Save account</button></div>`;document.getElementById('aType').onchange=()=>{document.getElementById('openingLabel').textContent=document.getElementById('aType').value==='Credit Card'?'Opening outstanding':'Opening balance'};document.getElementById('modal').classList.remove('hidden')}
function saveAccount(){let type=document.getElementById('aType').value;let entered=Number(document.getElementById('aBal').value)||0;let a={id:crypto.randomUUID(),name:document.getElementById('aName').value||'New Account',type,openingBalance:type==='Credit Card'?-Math.abs(entered):entered};if(type==='Credit Card'){a.limit=Number(document.getElementById('aLimit').value)||0;a.statementDay=Number(document.getElementById('aStmt').value)||15;a.dueDay=Number(document.getElementById('aDue').value)||5}db.accounts.push(a);save();closeModal()}
function editAccount(id){let a=db.accounts.find(x=>x.id===id);if(!a)return;let current=a.type==='Credit Card'?cardOutstanding(a):accountBalance(a);let label=a.type==='Credit Card'?'Opening outstanding':'Opening balance';let val=a.type==='Credit Card'?Math.max(0,-Number(a.openingBalance||0)):Number(a.openingBalance||0);let extra=a.type==='Credit Card'?`<label>Credit limit</label><input id="eLimit" type="number" inputmode="decimal" value="${Number(a.limit)||0}"><label>Statement day</label><input id="eStmt" type="number" min="1" max="31" value="${Number(a.statementDay)||15}"><label>Payment due day</label><input id="eDue" type="number" min="1" max="31" value="${Number(a.dueDay)||5}">`:'';document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Edit account</h2><label>Name</label><input id="eName" value="${escapeHtml(a.name)}"><label>${label}</label><input id="eBal" type="number" inputmode="decimal" value="${val}">${extra}<button class="save" onclick="saveAccountEdit('${id}')">Save changes</button></div>`;document.getElementById('modal').classList.remove('hidden')}
function saveAccountEdit(id){let a=db.accounts.find(x=>x.id===id);if(!a)return;a.name=document.getElementById('eName').value.trim()||a.name;let entered=Number(document.getElementById('eBal').value)||0;a.openingBalance=a.type==='Credit Card'?-Math.abs(entered):entered;if(a.type==='Credit Card'){a.limit=Number(document.getElementById('eLimit').value)||0;a.statementDay=Number(document.getElementById('eStmt').value)||15;a.dueDay=Number(document.getElementById('eDue').value)||5}save();openAccountDetails(id)}
function openAccountDetails(id){
  let a=db.accounts.find(x=>x.id===id);if(!a)return;
  let bal=accountBalance(a);let recent=db.transactions.filter(x=>x.type==='transfer'?(x.fromAccountId===id||x.toAccountId===id):x.accountId===id).sort((x,y)=>y.date.localeCompare(x.date)).slice(0,8);
  let title=a.type==='Credit Card'?'Credit card details':'Account details';
  let display=a.type==='Credit Card'?cardOutstanding(a):bal;
  let body=`<div class="form"><h2>${title}</h2><div class="account-row" style="margin:0 0 12px"><div><div class="account-name">${escapeHtml(a.name)}</div><div class="account-type">${escapeHtml(a.type)}</div></div><div class="account-balance ${a.type==='Credit Card'?'red':''}">${money(display)}</div></div>`;
  if(a.type==='Credit Card') body+=`<div class="card"><div class="cat-row"><span>Credit limit</span><b>${money(a.limit||0)}</b></div><div class="cat-row"><span>Current outstanding</span><b>${money(cardOutstanding(a))}</b></div><div class="cat-row"><span>Available limit</span><b>${money(availableLimit(a))}</b></div><div class="cat-row"><span>Opening outstanding</span><b>${money(Math.max(0,-Number(a.openingBalance||0)))}</b></div><div class="cat-row"><span>Statement generation</span><b>${a.statementDay||'—'}th</b></div><div class="cat-row"><span>Payment due</span><b>${a.dueDay||'—'}th</b></div></div>`;
  else body+=`<div class="card"><div class="cat-row"><span>Opening balance</span><b>${money(Number(a.openingBalance||0))}</b></div><div class="cat-row"><span>Current balance</span><b>${money(bal)}</b></div></div>`;
  body+=`<h3 style="margin:18px 0 8px">Recent activity</h3>${recent.length?recent.map(x=>`<div class="account-row"><div><div class="account-name">${escapeHtml(x.merchant||x.description||'Transaction')}</div><div class="account-type">${fmtDate(x.date)} · ${x.type==='transfer'?'Transfer':db.categories.find(c=>c.id===x.categoryId)?.name||x.type}</div></div><div class="account-balance">${money(x.amount)}</div></div>`).join(''):'<div class="empty">No activity yet.</div>'}<button class="save" onclick="editAccount('${id}')">Edit account</button><button class="save" onclick="closeModal()">Done</button></div>`;
  document.getElementById('modalContent').innerHTML=body;document.getElementById('modal').classList.remove('hidden')
}
function openCategories(){document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Categories</h2>${db.categories.map(c=>`<div class="account-row"><div><b>${escapeHtml(c.name)}</b><div class="account-type">${escapeHtml(c.type)}</div></div></div>`).join('')}<label>New category</label><input id="newCat" placeholder="e.g. Coffee"><select id="newCatType"><option value="expense">Expense</option><option value="income">Income</option></select><button class="save" onclick="addCategory()">Add category</button></div>`;document.getElementById('modal').classList.remove('hidden')}
function addCategory(){let name=document.getElementById('newCat').value.trim();if(!name)return;db.categories.push({id:crypto.randomUUID(),name,type:document.getElementById('newCatType').value});save();openCategories()}
function closeModal(){document.getElementById('modal').classList.add('hidden')}
function escapeHtml(s){return String(s||'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
let pendingImport=null;
function normalizeMerchant(s){
  return String(s||'').toLowerCase()
    .replace(/upi\/[a-z0-9]+/gi,' ')
    .replace(/ref(?:erence)?[\s:_-]*\d+/gi,' ')
    .replace(/txn(?:\s*id)?[\s:_-]*[a-z0-9-]+/gi,' ')
    .replace(/[^a-z0-9]+/g,' ')
    .trim()
    .replace(/\s+/g,' ')
    .slice(0,80);
}
function merchantKey(s){return normalizeMerchant(s).replace(/\b\d+\b/g,'').replace(/\s+/g,' ').trim()}
const builtInMerchantRules=[
  {match:/\bswiggy\b/i,category:'Dining'},
  {match:/\bzomato\b/i,category:'Dining'},
  {match:/\bamazon\b/i,category:'Shopping'},
  {match:/\bflipkart\b/i,category:'Shopping'},
  {match:/\bmyntra\b/i,category:'Shopping'},
  {match:/\bnykaa\b/i,category:'Shopping'},
  {match:/\buber\b/i,category:'Transport'},
  {match:/\bola\b/i,category:'Transport'},
  {match:/\brapido\b/i,category:'Transport'},
  {match:/\bhpcl\b|\bindian oil\b|\biocl\b|\bbpcl\b|\breliance petroleum\b/i,category:'Transport'},
  {match:/\bnetflix\b|\bspotify\b|\bprime video\b|\bhotstar\b/i,category:'Entertainment'},
  {match:/\bblinkit\b|\bzepto\b|\bbigbasket\b|\bgrofers\b/i,category:'Groceries'}
];
function builtInMerchantRule(desc){
  let text=String(desc||'');
  let hit=builtInMerchantRules.find(r=>r.match.test(text));
  if(!hit)return null;
  let category=db.categories.find(c=>c.type==='expense'&&c.name.toLowerCase()===hit.category.toLowerCase());
  return category?{categoryId:category.id,source:'built-in'}:null;
}
function rememberMerchantRule(desc,categoryId){
  let key=merchantKey(desc);if(!key||!categoryId)return;
  db.merchantRules=db.merchantRules||[];
  let existing=db.merchantRules.find(x=>x.key===key);
  if(existing)existing.categoryId=categoryId;else db.merchantRules.push({key,merchant:desc,categoryId});
}
function parseAmount(v){
  if(v===null||v===undefined||v==='') return 0;
  if(typeof v==='number') return Math.abs(v);
  let s=String(v).trim().replace(/₹|INR|Rs\.?/gi,'').replace(/,/g,'');
  let n=Number(s.replace(/[^0-9.-]/g,''));
  return Number.isFinite(n)?Math.abs(n):0;
}
function parseStatementDate(v){
  if(typeof v==='number' && XLSX?.SSF){
    let d=XLSX.SSF.parse_date_code(v); if(d?.y&&d?.m&&d?.d) return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;
  }
  let s=String(v??'').trim(); if(!s)return '';
  // HDFC statements commonly use DD,MM,YYYY (for example 01,11,2026).
  let m=s.match(/^(\d{1,2})[,\/\-](\d{1,2})[,\/\-](\d{2,4})$/);
  if(m){let day=+m[1],mon=+m[2],yr=+m[3];if(yr<100)yr+=2000;return `${yr}-${String(mon).padStart(2,'0')}-${String(day).padStart(2,'0')}`}
  let d=new Date(s); if(!isNaN(d)) return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return '';
}
function findStatementHeader(sheet){
  let matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true});
  let aliases={
    date:/^(transaction\s*date|value\s*date|date)$/i,
    desc:/transaction\s*remarks?|narration|description|merchant|details|particulars?|transaction\s*details/i,
    debit:/withdrawal\s*amount|debit\s*amount|debit|dr\b/i,
    credit:/deposit\s*amount|credit\s*amount|credit|cr\b/i,
    amount:/^amount$|transaction\s*amount|value/i
  };
  for(let i=0;i<matrix.length;i++){
    let row=matrix[i].map(x=>String(x??'').trim());
    let dateIdx=row.findIndex(x=>aliases.date.test(x));
    let descIdx=row.findIndex(x=>aliases.desc.test(x));
    if(dateIdx>=0&&descIdx>=0){
      let debitIdx=row.findIndex(x=>aliases.debit.test(x));
      let creditIdx=row.findIndex(x=>aliases.credit.test(x));
      let amountIdx=row.findIndex(x=>aliases.amount.test(x));
      return {matrix,headerIndex:i,headers:row,dateIdx,descIdx,debitIdx,creditIdx,amountIdx};
    }
  }
  return null;
}
function textSimilarity(a,b){
  let A=new Set(merchantKey(a).split(' ').filter(Boolean)), B=new Set(merchantKey(b).split(' ').filter(Boolean));
  if(!A.size||!B.size)return 0;
  let inter=[...A].filter(x=>B.has(x)).length, union=new Set([...A,...B]).size;
  return union?inter/union:0;
}
function findMerchantRule(desc){
  let key=merchantKey(desc); if(!key)return null;
  let rules=Array.isArray(db.merchantRules)?db.merchantRules:[];
  let exact=rules.find(r=>r.key===key); if(exact)return exact;
  let learned=rules.find(r=>r.key && (key.includes(r.key)||r.key.includes(key))); if(learned)return learned;
  return builtInMerchantRule(desc);
}
function importCategoryOptions(type, selected){
  return db.categories.filter(c=>c.type===type).map(c=>`<option value="${c.id}" ${c.id===selected?'selected':''}>${escapeHtml(c.name)}</option>`).join('');
}
function importAccountOptions(selected){
  return db.accounts.map(a=>`<option value="${a.id}" ${a.id===selected?'selected':''}>${escapeHtml(a.name)}</option>`).join('');
}
function renderImportReview(){
  if(!pendingImport)return;
  let {accountId,rows,headers}=pendingImport;
  let already=rows.filter(r=>r.status==='already'), possible=rows.filter(r=>r.status==='possible'), fresh=rows.filter(r=>r.status==='new');
  let rowHtml=(r,i)=>{
    let disabled=r.status==='already';
    let checked=r.status==='new'?'checked':'';
    let rule=findMerchantRule(r.description); if(rule && r.categoryId===undefined)r.categoryId=rule.categoryId;
    return `<div class="card import-row" data-index="${i}" style="margin-bottom:10px;${disabled?'opacity:.72':''}">
      <div class="cat-row"><span><b>${escapeHtml(r.description||'Transaction')}</b><br><small class="muted">${escapeHtml(r.date)} · ${r.sourceLabel||''}</small></span><b>${money(r.amount)}</b></div>
      <div class="meta muted" style="margin-top:5px">${r.status==='already'?'Already Recorded':r.status==='possible'?'Possible Duplicate':'New Transaction'}${r.matchReason?' · '+escapeHtml(r.matchReason):''}</div>
      ${!disabled?`<div style="display:grid;gap:8px;margin-top:10px">
        <label style="display:flex;align-items:center;gap:8px"><input class="import-check" type="checkbox" ${checked}> Add this transaction</label>
        <label>Type<select class="import-type" onchange="changeImportType(${i},this.value)"><option value="expense" ${r.type==='expense'?'selected':''}>Expense</option><option value="income" ${r.type==='income'?'selected':''}>Income</option></select></label>
        <label>Category<select class="import-cat">${importCategoryOptions(r.type,r.categoryId)}</select></label>
        <label>Merchant / description<input class="import-desc" value="${escapeHtml(r.description||'')}"></label>
      </div>`:''}
    </div>`;
  };
  document.getElementById('importResult').innerHTML=`<div class="card"><h3 style="margin-top:0">Review statement</h3><p class="muted">${escapeHtml(headers.join(' · '))}</p><div class="cat-row"><span>Already Recorded</span><b>${already.length}</b></div><div class="cat-row"><span>New</span><b>${fresh.length}</b></div><div class="cat-row"><span>Possible Duplicates</span><b>${possible.length}</b></div></div>
    <h3 style="margin:18px 0 8px">New transactions</h3>${fresh.length?fresh.map(rowHtml).join(''):'<div class="empty">No new transactions.</div>'}
    ${possible.length?`<h3 style="margin:18px 0 8px">Possible duplicates — review carefully</h3>${possible.map(rowHtml).join('')}`:''}
    ${already.length?`<h3 style="margin:18px 0 8px">Already recorded</h3>${already.map(rowHtml).join('')}`:''}
    ${fresh.length||possible.length?`<button class="save" onclick="commitImport()">Add selected transactions</button>`:''}
    <button class="save" style="background:#f3f4f6;color:#111827" onclick="cancelImportReview()">Cancel</button>`;
}
function changeImportType(i,type){
  if(!pendingImport?.rows[i])return;
  pendingImport.rows[i].type=type;
  let r=pendingImport.rows[i];
  let rule=findMerchantRule(r.description);
  r.categoryId=rule?.categoryId || db.categories.find(c=>c.type===type)?.id;
  renderImportReview();
}
async function importStatement(){
  let f=document.getElementById('statementFile')?.files?.[0];
  if(!f)return alert('Choose an Excel or CSV statement first.');
  let accountId=document.getElementById('importAccount')?.value;
  try{
    let data=await f.arrayBuffer();
    let wb=XLSX.read(new Uint8Array(data),{type:'array',cellDates:false});
    let sheet=wb.Sheets[wb.SheetNames[0]];
    let found=findStatementHeader(sheet);
    if(!found)return alert('I could not identify the statement header row. I need a Date/Transaction Date and a Description/Narration/Transaction Remarks column.');
    let {matrix,headerIndex,headers,dateIdx,descIdx,debitIdx,creditIdx,amountIdx}=found;
    if(debitIdx<0&&creditIdx<0&&amountIdx<0)return alert('I could not identify an Amount column or Debit/Credit columns.');

    // Read rows below the detected header. Some bank exports wrap long remarks
    // onto the following line; those continuation lines are appended to the
    // previous transaction description instead of becoming separate transactions.
    let rawRows=[];
    for(let i=headerIndex+1;i<matrix.length;i++){
      let row=matrix[i]||[];
      let nonEmpty=row.some(v=>String(v??'').trim()!=='');
      if(!nonEmpty)continue;
      let date=parseStatementDate(row[dateIdx]);
      let hasTxnNo=row.some(v=>/^\d+$/.test(String(v??'').trim()));
      let amountVals=[debitIdx,creditIdx,amountIdx].filter(j=>j>=0).map(j=>row[j]);
      let hasAmount=amountVals.some(v=>parseAmount(v)>0);
      if(date && (hasAmount || hasTxnNo)){
        rawRows.push({rowIndex:i,row});
      }else if(rawRows.length && descIdx>=0){
        let extra=String(row[descIdx]??'').trim();
        if(extra){
          rawRows[rawRows.length-1].row[descIdx]=String(rawRows[rawRows.length-1].row[descIdx]??'').trim()+' '+extra;
        }
      }
    }

    if(!rawRows.length)return alert('No transaction rows were found below the statement header.');
    let existing=db.transactions||[];
    let out=[];
    rawRows.forEach(item=>{
      let r=item.row;
      let debit=debitIdx>=0?parseAmount(r[debitIdx]):0;
      let credit=creditIdx>=0?parseAmount(r[creditIdx]):0;
      let amount=debit||credit||parseAmount(amountIdx>=0?r[amountIdx]:''); if(!amount)return;
      let date=parseStatementDate(r[dateIdx]); if(!date)return;
      let description=String(r[descIdx]??'').trim(); if(!description)return;
      let type=credit&&!debit?'income':'expense';
      let rule=findMerchantRule(description);
      let categoryId=rule?.categoryId || db.categories.find(c=>c.type===type)?.id;
      let exact=existing.find(x=>x.accountId===accountId && x.date===date && Math.abs(Number(x.amount)-amount)<0.01 && x.type===type && textSimilarity(x.merchant||x.description,description)>=0.85);
      let amountDate=existing.find(x=>x.accountId===accountId && x.date===date && Math.abs(Number(x.amount)-amount)<0.01 && x.type===type);
      let status=exact?'already':amountDate?'possible':'new';
      out.push({rowIndex:item.rowIndex,date,amount,description,type,categoryId,status,matchReason:exact?'Date + amount + merchant match':amountDate?'Date + amount match':'',sourceLabel:debit?'Debit':credit?'Credit':'Amount'});
    });
    pendingImport={accountId,rows:out,headers:headers.filter(Boolean)};
    renderImportReview();
  }catch(e){console.error(e);alert('I could not read this statement. Please check that it is a valid Excel or CSV file.');}
}

function commitImport(){
  if(!pendingImport)return;
  let cards=[...document.querySelectorAll('#importResult .import-row')];
  let added=0, skipped=0;
  cards.forEach(card=>{
    let i=Number(card.dataset.index),r=pendingImport.rows[i]; if(!r||r.status==='already')return;
    let check=card.querySelector('.import-check'); if(!check?.checked){skipped++;return;}
    let type=card.querySelector('.import-type')?.value||r.type;
    let cat=card.querySelector('.import-cat')?.value;
    let desc=card.querySelector('.import-desc')?.value.trim()||r.description;
    let tx={id:crypto.randomUUID(),date:r.date,amount:r.amount,type,accountId:pendingImport.accountId,merchant:desc,description:desc,categoryId:cat,source:'statement_import',reconciled:false};
    db.transactions.push(tx); added++;
    rememberMerchantRule(desc,cat);
  });
  save();
  let total=pendingImport.rows.length,already=pendingImport.rows.filter(r=>r.status==='already').length,possible=pendingImport.rows.filter(r=>r.status==='possible').length;
  pendingImport=null;
  document.getElementById('importResult').innerHTML=`<div class="card"><b>Import complete</b><p class="muted">${added} transactions added · ${already} already recorded · ${possible} possible duplicates left unadded · ${skipped} unchecked.</p><p class="muted">Merchant/category choices have been remembered for future imports.</p></div>`;
}
function cancelImportReview(){pendingImport=null;document.getElementById('importResult').innerHTML='<div class="empty">Import cancelled. No transactions were changed.</div>'}

function exportData(){let rows=db.transactions.map(x=>({Date:x.date,Description:x.description||x.merchant,Amount:x.amount,Type:x.type,Account:x.type==='transfer'?`${db.accounts.find(a=>a.id===x.fromAccountId)?.name||''} → ${db.accounts.find(a=>a.id===x.toAccountId)?.name||''}`:db.accounts.find(a=>a.id===x.accountId)?.name||'',Category:db.categories.find(c=>c.id===x.categoryId)?.name||'',Source:x.source}));let csv=[Object.keys(rows[0]||{Date:'',Description:'',Amount:'',Type:'',Account:'',Category:'',Source:''}).join(','),...rows.map(r=>Object.values(r).map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(','))].join('\n');download('FinTrack_Transactions.csv',csv,'text/csv')}
function backupData(){download('FinTrack_Backup.json',JSON.stringify(db,null,2),'application/json')}
function restoreData(e){let f=e.target.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{try{db=JSON.parse(r.result);save();alert('Backup restored.')}catch{alert('Invalid backup file.')}};r.readAsText(f)}
function download(name,text,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function clearAll(){if(confirm('Delete all FinTrack data? This cannot be undone.')){localStorage.removeItem(KEY);db=JSON.parse(JSON.stringify(defaults));render()}}
render();
