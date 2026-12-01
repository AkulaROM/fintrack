const KEY='fintrack-v1-data';
const defaults={accounts:[{id:'a1',name:'HDFC Savings',type:'Bank',balance:0},{id:'a2',name:'Cash',type:'Cash',balance:0},{id:'a3',name:'HDFC Regalia',type:'Credit Card',balance:0,limit:200000,statementDay:15,dueDay:5}],categories:[{id:'c1',name:'Salary',type:'income'},{id:'c2',name:'Dining',type:'expense'},{id:'c3',name:'Groceries',type:'expense'},{id:'c4',name:'Shopping',type:'expense'},{id:'c5',name:'Travel',type:'expense'},{id:'c6',name:'Transport',type:'expense'},{id:'c7',name:'Bills & Utilities',type:'expense'},{id:'c8',name:'Entertainment',type:'expense'},{id:'c9',name:'Investment',type:'expense'},{id:'c10',name:'Other',type:'expense'}],transactions:[]};
let db=JSON.parse(localStorage.getItem(KEY)||'null')||JSON.parse(JSON.stringify(defaults));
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
function renderDashboard(){
  let m=new Date().toISOString().slice(0,7);
  let tx=db.transactions.filter(x=>x.date.startsWith(m));
  let inc=tx.filter(x=>x.type==='income').reduce((a,x)=>a+x.amount,0), exp=tx.filter(x=>x.type==='expense').reduce((a,x)=>a+x.amount,0);
  document.getElementById('income').textContent=money(inc);document.getElementById('expenses').textContent=money(exp);document.getElementById('net').textContent=money(inc-exp);
  let cats=db.categories.filter(c=>c.type==='expense').map(c=>({...c,total:tx.filter(x=>x.type==='expense'&&x.categoryId===c.id).reduce((a,x)=>a+x.amount,0)})).filter(c=>c.total).sort((a,b)=>b.total-a.total);
  let max=cats[0]?.total||1;
  document.getElementById('categoryList').innerHTML=cats.length?cats.slice(0,6).map(c=>`<div class="category"><div class="cat-row"><span>${escapeHtml(c.name)}</span><b>${money(c.total)}</b></div><div class="bar"><i style="width:${c.total/max*100}%"></i></div></div>`).join(''):'<div class="empty">No expenses this month yet.</div>';
  let cards=db.accounts.filter(a=>a.type==='Credit Card');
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
  document.getElementById('importAccount').innerHTML=db.accounts.map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')
}
function showScreen(id){document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===id));document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.screen===id));window.scrollTo(0,0)}
document.querySelectorAll('.nav').forEach(n=>n.onclick=()=>showScreen(n.dataset.screen));document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{document.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));c.classList.add('active');filter=c.dataset.filter;renderTransactions()});
function openAdd(type){
  document.getElementById('modalContent').innerHTML=`<div class="form"><h2>Add transaction</h2><div class="type-toggle"><button class="${type==='expense'?'sel':''}" onclick="openAdd('expense')">Expense</button><button class="${type==='income'?'sel':''}" onclick="openAdd('income')">Income</button><button class="${type==='transfer'?'sel':''}" onclick="openAdd('transfer')">Transfer</button></div><label>Amount</label><input id="fAmount" type="number" inputmode="decimal" placeholder="0"><label>Date</label><input id="fDate" type="date" value="${new Date().toISOString().slice(0,10)}"><label>${type==='transfer'?'From account':'Account'}</label><select id="fAccount">${db.accounts.map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}</select><label>${type==='transfer'?'Description':'Merchant / description'}</label><input id="fMerchant" placeholder="e.g. Swiggy">${type!=='transfer'?`<label>Category</label><select id="fCat">${db.categories.filter(c=>c.type===type).map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}</select>`:`<label>Transfer to</label><select id="fTo">${db.accounts.map(a=>`<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}</select>`}<button class="save" onclick="saveTx('${type}')">Save transaction</button></div>`;
  document.getElementById('modal').classList.remove('hidden')
}
function saveTx(type){
  let amount=Number(document.getElementById('fAmount').value);if(!amount)return alert('Enter an amount.');
  let date=document.getElementById('fDate').value, merchant=document.getElementById('fMerchant').value;
  if(type==='transfer'){
    let from=document.getElementById('fAccount').value,to=document.getElementById('fTo').value;if(from===to)return alert('Choose two different accounts.');
    db.transactions.push({id:crypto.randomUUID(),date,amount,type,fromAccountId:from,toAccountId:to,merchant,description:merchant,source:'manual',reconciled:false});
  }else{
    db.transactions.push({id:crypto.randomUUID(),date,amount,type,accountId:document.getElementById('fAccount').value,merchant,description:merchant,categoryId:document.getElementById('fCat').value,source:'manual',reconciled:false});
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
async function importStatement(){
  let f=document.getElementById('statementFile').files[0];if(!f)return alert('Choose an Excel or CSV file first.');let accountId=document.getElementById('importAccount').value;let data=await f.arrayBuffer();let wb=f.name.toLowerCase().endsWith('.csv')?XLSX.read(new Uint8Array(data),{type:'array'}):XLSX.read(data,{type:'array'});let rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});if(!rows.length)return alert('No rows found.');let headers=Object.keys(rows[0]);let dateKey=headers.find(h=>/date/i.test(h)),descKey=headers.find(h=>/description|narration|merchant|details|particular/i.test(h)),debitKey=headers.find(h=>/debit|withdraw|dr/i.test(h)),creditKey=headers.find(h=>/credit|deposit|cr/i.test(h));if(!dateKey||!descKey)return alert('Could not identify Date and Description columns. Please use columns named Date and Description/Narration.');let added=0,dup=0;rows.forEach(r=>{let rawDebit=debitKey?String(r[debitKey]??''):'';let rawCredit=creditKey?String(r[creditKey]??''):'';let debit=Number(rawDebit.replace(/[^0-9.-]/g,''));let credit=Number(rawCredit.replace(/[^0-9.-]/g,''));let amount=debit||credit;if(!amount)return;let isCredit=!!credit&&!debit;let d=new Date(r[dateKey]);if(isNaN(d))return;let date=d.toISOString().slice(0,10);let desc=String(r[descKey]);let normalized=desc.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,50);let exists=db.transactions.some(x=>x.accountId===accountId&&x.date===date&&Math.abs(x.amount-amount)<0.01&&String(x.description||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,50)===normalized);if(exists){dup++;return}let type=isCredit?'income':'expense';let cat=type==='income'?db.categories.find(c=>c.name==='Salary')?.id:db.categories.find(c=>c.name==='Other')?.id;db.transactions.push({id:crypto.randomUUID(),date,amount,type,accountId,merchant:desc,description:desc,categoryId:cat,source:'bank_import',reconciled:true});added++});save();document.getElementById('importResult').innerHTML=`<div class="card"><b>Import complete</b><p class="muted">${added} new transactions added · ${dup} exact matches skipped.</p></div>`}
function exportData(){let rows=db.transactions.map(x=>({Date:x.date,Description:x.description||x.merchant,Amount:x.amount,Type:x.type,Account:x.type==='transfer'?`${db.accounts.find(a=>a.id===x.fromAccountId)?.name||''} → ${db.accounts.find(a=>a.id===x.toAccountId)?.name||''}`:db.accounts.find(a=>a.id===x.accountId)?.name||'',Category:db.categories.find(c=>c.id===x.categoryId)?.name||'',Source:x.source}));let csv=[Object.keys(rows[0]||{Date:'',Description:'',Amount:'',Type:'',Account:'',Category:'',Source:''}).join(','),...rows.map(r=>Object.values(r).map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(','))].join('\n');download('FinTrack_Transactions.csv',csv,'text/csv')}
function backupData(){download('FinTrack_Backup.json',JSON.stringify(db,null,2),'application/json')}
function restoreData(e){let f=e.target.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{try{db=JSON.parse(r.result);save();alert('Backup restored.')}catch{alert('Invalid backup file.')}};r.readAsText(f)}
function download(name,text,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function clearAll(){if(confirm('Delete all FinTrack data? This cannot be undone.')){localStorage.removeItem(KEY);db=JSON.parse(JSON.stringify(defaults));render()}}
render();
