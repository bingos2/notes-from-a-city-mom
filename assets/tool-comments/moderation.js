const byId=id=>document.getElementById(id);
const form=byId('comment-admin-form'),keyInput=byId('comment-admin-key'),status=byId('comment-admin-status');
const opener=byId('comment-admin-open'),queue=byId('comment-admin-queue'),tool=byId('comment-tool');
const pending=byId('comment-pending'),published=byId('comment-published'),refresher=byId('comment-admin-refresh');
let key='',busy=false;
const text=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e};
function announce(message,err=false){status.textContent=message;status.dataset.error=String(err);}
async function act(action,id,slug){
 const r=await fetch('/api/tool-comments/'+encodeURIComponent(slug),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({action,id})});
 const d=await r.json();
 if(!r.ok)throw Error(d.error||'That action could not be completed.');
 return d;
}
function card(row,live,slug){
 const n=text('article','');n.className='review-card';
 n.append(text('small',new Date(row.createdAt).toLocaleString()),text('p',row.comment));
 const actions=text('div','');actions.className='review-actions';
 for(const [label,action] of live?[['Remove','remove']]:[['Publish','publish'],['Reject','reject']]){
  const b=text('button',label);b.type='button';b.className='review-button'+(action==='publish'?'':' secondary');
  b.addEventListener('click',()=>{
   if(action==='remove'&&!confirm('Remove this comment from the tool page?'))return;
   if(action==='reject'&&!confirm('Discard this comment?'))return;
   run(async()=>{await act(action,row.id,slug);await load(slug);announce(action==='publish'?'Comment published.':action==='remove'?'Comment removed.':'Comment discarded.');});
  });
  actions.append(b);
 }
 n.append(actions);return n;
}
async function load(slug){
 pending.replaceChildren();published.replaceChildren();
 const rows=await act('commentQueue',undefined,slug);
 pending.replaceChildren(...(rows.pending.length?rows.pending.map(r=>card(r,false,slug)):[text('p','No pending comments.')]));
 published.replaceChildren(...(rows.published.length?rows.published.map(r=>card(r,true,slug)):[text('p','No comments published.')]));
 queue.hidden=false;form.hidden=true;
}
async function run(fn){
 if(busy)return;busy=true;opener.disabled=true;refresher.disabled=true;tool.disabled=true;announce('Loading…');
 try{await fn()}catch(e){announce(e.message,true);}
 finally{busy=false;opener.disabled=false;refresher.disabled=false;tool.disabled=false;}
}
form.addEventListener('submit',e=>{
 e.preventDefault();key=keyInput.value.trim();
 run(async()=>{await load(tool.value);keyInput.value='';announce('Comments loaded.');});
});
function refresh(){run(async()=>{await load(tool.value);announce('Comments refreshed.');});}
refresher.addEventListener('click',refresh);tool.addEventListener('change',refresh);
byId('comment-admin-lock').addEventListener('click',()=>{
 if(busy)return;key='';keyInput.value='';pending.replaceChildren();published.replaceChildren();queue.hidden=true;form.hidden=false;announce('Moderation locked.');keyInput.focus();
});
opener.disabled=false;
