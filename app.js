const KEY='fintrack-v1-data';

const defaults={
  accounts:[
    {id:'a1',name:'HDFC Savings',type:'Bank',openingBalance:0},
    {id:'a2',name:'Cash',type:'Cash',openingBalance:0},
    {id:'a3',name:'HDFC Regalia',type:'Credit Card',limit:200000,statementDay:1,dueDay:5,openingBalance:0}
  ],
  categories:[
    {id:'c1',name:'Food & Dining',type:'expense'},
    {id:'c2',name:'Shopping',type:'expense'},
    {id:'c3',name:'Transport',type:'expense'},
    {id:'c4',name:'Bills & Utilities',type:'expense'},
    {id:'c5',name:'Entertainment',type:'expense'},
    {id:'c6',name:'Health',type:'expense'},
    {id:'c7',name:'Other',type:'expense'},
    {id:'c8',name:'Salary',type:'income'},
    {id:'c9',name:'Other Income',type:'income'}
  ],
  transactions:[]
};

let db=JSON.parse(localStorage.getItem(KEY)||'null') || structuredClone(defaults);
db.accounts=(db.accounts||[]).map(a=>({
  openingBalance:0,
  ...a,
  openingBalance:Number(a.openingBalance||0)
}));
db.categories=db.categories||defaults.categories;
db.transactions=db.transactions||[];
let filter='all';

function save(){
  localStorage.setItem(KEY,JSON.stringify(db));
}

function money(n){
  return new Intl.NumberFormat('en-IN',{
    style:'currency',
    currency:'INR',
    maximumFractionDigits:0
  }).format(Number(n)||0);
}

function fmtDate(d){
  return new Date(d+'T00:00:00').toLocaleDateString('en-IN',{
    day:'2-digit',month:'short',year:'numeric'
  });
}

function accountBalance(a){
  let total=Number(a.openingBalance||0);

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

function cardOutstanding(a){
  if(a.type!=='Credit Card') return 0;
  // Credit-card purchases increase the outstanding.
  // Payments should be recorded as transfers FROM a bank/cash account TO the card,
  // which reduces the outstanding without creating another expense.
  return Math.max(0,Number(a.openingBalance||0)+db.transactions.reduce((sum,x)=>{
    if(x.type==='expense' && x.accountId===a.id) return sum+Number(x.amount||0);
    if(x.type==='transfer' && x.toAccountId===a.id) return sum-Number(x.amount||0);
    return sum;
  },0));
}

function availableLimit(a){
  if(a.type!=='Credit Card') return null;
  return Math.max(0,Number(a.limit||0)-cardOutstanding(a));
}

function monthKey(d){
  return new Date(d+'T00:00:00').toISOString().slice(0,7);
}

function currentMonth(){
  return new Date().toISOString().slice(0,7);
}

function render(){
  renderDashboard();
  renderTransactions();
  renderAccounts();
  renderCategories();
}

function renderDashboard(){
  const m=currentMonth();
  const tx=db.transactions.filter(x=>monthKey(x.date)===m);
  const inc=tx.filter(x=>x.type==='income').reduce((s,x)=>s+Number(x.amount||0),0);
  const exp=tx.filter(x=>x.type==='expense').reduce((s,x)=>s+Number(x.amount||0),0);

  const incEl=document.getElementById('income')||document.getElementById('inc');
  const expEl=document.getElementById('expenses')||document.getElementById('exp');
  const netEl=document.getElementById('net')||document.getElementById('netCashFlow');

  if(incEl) incEl.textContent=money(inc);
  if(expEl) expEl.textContent=money(exp);
  if(netEl) netEl.textContent=money(inc-exp);

  const catEl=document.getElementById('categoryList');
  if(catEl){
    const totals={};
    tx.filter(x=>x.type==='expense').forEach(x=>{
      const c=db.categories.find(c=>c.id===x.categoryId);
      const name=x.category || (c&&c.name) || 'Other';
      totals[name]=(totals[name]||0)+Number(x.amount||0);
    });
    const names=Object.keys(totals);
    catEl.innerHTML=names.length
      ? names.sort((a,b)=>totals[b]-totals[a]).map(n=>`<div class="row"><span>${esc(n)}</span><strong>${money(totals[n])}</strong></div>`).join('')
      : '<div class="muted">No expenses this month yet.</div>';
  }

  const cardsEl=document.getElementById('cards');
  if(cardsEl){
    const cards=db.accounts.filter(a=>a.type==='Credit Card');
    cardsEl.innerHTML=cards.length
      ? cards.map(a=>`
        <div class="card-row" onclick="openAccount('${a.id}')">
          <div>
            <strong>${esc(a.name)}</strong>
            <small>Due ${a.dueDay||'—'}th · Limit ${money(a.limit||0)}</small>
          </div>
          <strong class="${cardOutstanding(a)>0?'negative':''}">${money(cardOutstanding(a))}</strong>
        </div>`).join('')
      : '<div class="muted">No credit cards added.</div>';
  }

  const recentEl=document.getElementById('recent');
  if(recentEl){
    const recent=[...db.transactions].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,6);
    recentEl.innerHTML=recent.length
      ? recent.map(txHtml).join('')
      : '<div class="muted">Add your first transaction with +</div>';
  }
}

function txHtml(x){
  const c=db.categories.find(c=>c.id===x.categoryId);
  const name=x.merchant||x.description||x.note||'Transaction';
  const sign=x.type==='income'?'+':x.type==='expense'?'−':'↔';
  return `<div class="tx-row">
    <div><strong>${esc(name)}</strong><small>${fmtDate(x.date)} · ${esc(c?.name||x.category||capitalize(x.type))}</small></div>
    <strong class="${x.type==='expense'?'negative':x.type==='income'?'positive':''}">${sign}${money(x.amount)}</strong>
  </div>`;
}

function renderTransactions(){
  const el=document.getElementById('transactionList');
  if(!el) return;

  let rows=[...db.transactions].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  if(filter!=='all') rows=rows.filter(x=>x.type===filter);

  el.innerHTML=rows.length
    ? rows.map(txHtml).join('')
    : '<div class="muted">No transactions yet.</div>';
}

function renderAccounts(){
  const el=document.getElementById('accountList');
  if(!el) return;

  el.innerHTML=db.accounts.map(a=>{
    const bal=a.type==='Credit Card'?cardOutstanding(a):accountBalance(a);
    const sub=a.type==='Credit Card'
      ? `Credit Card · Limit ${money(a.limit||0)}`
      : esc(a.type||'Account');

    return `<div class="account-row" onclick="openAccount('${a.id}')">
      <div>
        <strong>${esc(a.name)}</strong>
        <small>${sub}</small>
      </div>
      <strong class="${a.type==='Credit Card' && bal>0?'negative':''}">${money(bal)}</strong>
    </div>`;
  }).join('');
}

function openAccount(id){
  const a=db.accounts.find(x=>x.id===id);
  if(!a) return;

  const balance=a.type==='Credit Card'?cardOutstanding(a):accountBalance(a);

  const modal=document.getElementById('modal');
  const content=document.getElementById('modalContent');
  if(!modal||!content){
    // Fallback if the existing HTML uses a different modal class.
    alert(`${a.name}\nCurrent balance: ${money(balance)}\nOpening balance: ${money(a.openingBalance||0)}`);
    return;
  }

  content.innerHTML=`
    <div class="modal-head">
      <div>
        <h2>Edit account</h2>
        <p class="muted">${esc(a.name)}</p>
      </div>
      <button type="button" onclick="closeModal()">×</button>
    </div>

    <label>Account name
      <input id="editAccountName" value="${attr(a.name)}">
    </label>

    <label>Opening balance
      <input id="editOpeningBalance" type="number" inputmode="decimal" step="0.01" value="${Number(a.openingBalance||0)}">
    </label>

    ${a.type==='Credit Card'?`
      <label>Credit limit
        <input id="editLimit" type="number" inputmode="decimal" step="0.01" value="${Number(a.limit||0)}">
      </label>

      <label>Statement generation day
        <input id="editStatementDay" type="number" min="1" max="31" value="${Number(a.statementDay||1)}">
      </label>

      <label>Payment due day
        <input id="editDueDay" type="number" min="1" max="31" value="${Number(a.dueDay||5)}">
      </label>

      <div class="account-summary">
        <div><span>Current outstanding</span><strong class="negative">${money(balance)}</strong></div>
        <div><span>Available limit</span><strong>${money(availableLimit(a))}</strong></div>
      </div>
    `:`
      <div class="account-summary">
        <div><span>Current balance</span><strong>${money(balance)}</strong></div>
      </div>
    `}

    <button class="primary" type="button" onclick="saveAccount('${a.id}')">Save changes</button>
    <button class="secondary" type="button" onclick="closeModal()">Cancel</button>
  `;

  modal.classList.add('open');
  modal.style.display='flex';
}

function saveAccount(id){
  const a=db.accounts.find(x=>x.id===id);
  if(!a) return;

  const name=document.getElementById('editAccountName')?.value.trim();
  const opening=Number(document.getElementById('editOpeningBalance')?.value||0);

  if(name) a.name=name;
  a.openingBalance=opening;

  if(a.type==='Credit Card'){
    a.limit=Number(document.getElementById('editLimit')?.value||0);
    a.statementDay=Number(document.getElementById('editStatementDay')?.value||1);
    a.dueDay=Number(document.getElementById('editDueDay')?.value||5);
  }

  save();
  closeModal();
  render();
}

function closeModal(){
  const modal=document.getElementById('modal');
  if(modal){
    modal.classList.remove('open');
    modal.style.display='none';
  }
}

function openAdd(type){
  const modal=document.getElementById('modal');
  const content=document.getElementById('modalContent');
  if(!modal||!content) return;

  const isTransfer=type==='transfer';

  content.innerHTML=`
    <div class="modal-head">
      <h2>Add ${capitalize(type)}</h2>
      <button type="button" onclick="closeModal()">×</button>
    </div>

    <label>Amount
      <input id="amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0">
    </label>

    <label>Date
      <input id="date" type="date" value="${new Date().toISOString().slice(0,10)}">
    </label>

    ${isTransfer?`
      <label>From account
        <select id="fromAccount">${db.accounts.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>
      </label>
      <label>To account
        <select id="toAccount">${db.accounts.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>
      </label>
      <label>Description
        <input id="description" placeholder="e.g. Credit card bill payment">
      </label>
    `:`
      <label>Account
        <select id="account">${db.accounts.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>
      </label>

      <label>Category
        <select id="category">
          ${db.categories.filter(c=>c.type===type).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}
        </select>
      </label>

      <label>Description
        <input id="description" placeholder="e.g. Swiggy, Salary, Rent">
      </label>
    `}

    <button class="primary" type="button" onclick="saveTx('${type}')">Save transaction</button>
    <button class="secondary" type="button" onclick="closeModal()">Cancel</button>
  `;

  modal.classList.add('open');
  modal.style.display='flex';
}

function saveTx(type){
  const amount=Number(document.getElementById('amount')?.value||0);
  const date=document.getElementById('date')?.value;
  if(!amount || amount<0 || !date){
    alert('Please enter an amount and date.');
    return;
  }

  if(type==='transfer'){
    const from=document.getElementById('fromAccount')?.value;
    const to=document.getElementById('toAccount')?.value;
    if(!from||!to||from===to){
      alert('Choose two different accounts.');
      return;
    }

    db.transactions.push({
      id:crypto.randomUUID(),
      type:'transfer',
      amount,
      date,
      fromAccountId:from,
      toAccountId:to,
      description:document.getElementById('description')?.value.trim()||'Transfer'
    });
  }else{
    db.transactions.push({
      id:crypto.randomUUID(),
      type,
      amount,
      date,
      accountId:document.getElementById('account')?.value,
      categoryId:document.getElementById('category')?.value,
      description:document.getElementById('description')?.value.trim()||capitalize(type)
    });
  }

  save();
  closeModal();
  render();
}

function openCategories(){
  const modal=document.getElementById('modal');
  const content=document.getElementById('modalContent');
  if(!modal||!content) return;

  content.innerHTML=`
    <div class="modal-head">
      <h2>Categories</h2>
      <button type="button" onclick="closeModal()">×</button>
    </div>

    <div class="category-list">
      ${db.categories.map(c=>`
        <div class="row">
          <span>${esc(c.name)}</span>
          <small>${capitalize(c.type)}</small>
        </div>`).join('')}
    </div>

    <button class="primary" onclick="addCategory()">+ Add category</button>
  `;

  modal.classList.add('open');
  modal.style.display='flex';
}

function addCategory(){
  const name=prompt('Category name');
  if(!name?.trim()) return;

  const type=(prompt('Type: expense or income','expense')||'expense').toLowerCase();
  if(!['expense','income'].includes(type)){
    alert('Type must be expense or income.');
    return;
  }

  db.categories.push({
    id:crypto.randomUUID(),
    name:name.trim(),
    type
  });

  save();
  openCategories();
  render();
}

async function importStatement(){
  const input=document.getElementById('statementFile');
  if(!input?.files?.length){
    alert('Choose an Excel or CSV statement first.');
    return;
  }

  // This keeps the existing V1.2 import hook intact.
  // Full XLSX column mapping/reconciliation is the next module.
  alert('Statement import is ready for the next upgrade. We will add column mapping and duplicate matching next.');
}

function exportData(){
  const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});
  downloadBlob(blob,'fintrack-backup.json');
}

function exportCSV(){
  const rows=[['Date','Type','Amount','Account','From Account','To Account','Category','Description']];

  db.transactions.forEach(x=>{
    const account=db.accounts.find(a=>a.id===x.accountId)?.name||'';
    const from=db.accounts.find(a=>a.id===x.fromAccountId)?.name||'';
    const to=db.accounts.find(a=>a.id===x.toAccountId)?.name||'';
    const cat=db.categories.find(c=>c.id===x.categoryId)?.name||x.category||'';

    rows.push([
      x.date,x.type,x.amount,account,from,to,cat,x.description||''
    ]);
  });

  const csv=rows.map(r=>r.map(csvCell).join(',')).join('\n');
  downloadBlob(new Blob([csv],{type:'text/csv'}),'fintrack-transactions.csv');
}

function restoreBackup(input){
  const file=input?.files?.[0];
  if(!file) return;

  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(!data.accounts||!data.transactions) throw new Error('Invalid backup');
      db=data;
      save();
      render();
      alert('Backup restored.');
    }catch(e){
      alert('This is not a valid FinTrack backup.');
    }
  };
  reader.readAsText(file);
}

function resetAll(){
  if(!confirm('Delete all FinTrack data on this device?')) return;
  localStorage.removeItem(KEY);
  db=structuredClone(defaults);
  save();
  render();
}

function clearAll(){
  resetAll();
}

function setFilter(v){
  filter=v;
  renderTransactions();
}

function downloadBlob(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function csvCell(v){
  const s=String(v??'');
  return `"${s.replaceAll('"','""')}"`;
}

function esc(v){
  return String(v??'')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#039;");
}

function attr(v){ return esc(v); }

function capitalize(v){
  const s=String(v||'');
  return s.charAt(0).toUpperCase()+s.slice(1);
}

window.openAccount=openAccount;
window.saveAccount=saveAccount;
window.openAdd=openAdd;
window.saveTx=saveTx;
window.closeModal=closeModal;
window.openCategories=openCategories;
window.addCategory=addCategory;
window.importStatement=importStatement;
window.exportData=exportData;
window.exportCSV=exportCSV;
window.restoreBackup=restoreBackup;
window.resetAll=resetAll;
window.clearAll=clearAll;
window.setFilter=setFilter;

document.addEventListener('DOMContentLoaded',()=>{
  // Close modal when tapping outside it, if supported by the existing HTML.
  const modal=document.getElementById('modal');
  if(modal){
    modal.addEventListener('click',e=>{
      if(e.target===modal) closeModal();
    });
  }
  render();
});
