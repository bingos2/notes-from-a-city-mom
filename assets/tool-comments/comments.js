(()=>{
 const section=document.querySelector('[data-tool-comments]');
 if(!section)return;
 const form=section.querySelector('form'),list=section.querySelector('.comment-list');
 const state=section.querySelector('.comment-list-status'),status=section.querySelector('.comment-status');
 const button=section.querySelector('button[type="submit"]');
 const endpoint='/api/tool-comments/'+encodeURIComponent(section.dataset.toolComments);
 function card(row){
  const a=document.createElement('article');a.className='comment-card';
  const p=document.createElement('p');p.textContent=row.comment;a.append(p);return a;
 }
 async function readComments(){
  try {
   const r=await fetch(endpoint,{headers:{Accept:'application/json'}});
   if(!r.ok)throw Error();
   const data=await r.json();
   list.replaceChildren(...data.comments.map(card));
   state.textContent=data.comments.length?'':'No comments yet. You can be the first.';
  }catch{state.textContent='Comments couldn’t load right now.'}
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const d=new FormData(form),comment=String(d.get('comment')||'').trim();
  status.removeAttribute('data-error');
  if(comment.length<5){status.textContent='Please write at least 5 characters.';status.dataset.error='true';form.elements.comment.focus();return;}
  button.disabled=true;status.textContent='Submitting your comment…';
  try {
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'submit',comment,consent:d.has('consent'),website:String(d.get('website')||'')})});
   const data=await r.json();
   if(r.status!==201||!data.received)throw Error(data.error||'Your comment couldn’t be submitted. Please try again.');
   form.reset();status.textContent='Thank you! Your comment is awaiting moderation.';
  }catch(e){status.textContent=e instanceof TypeError?'Your comment couldn’t be sent. Please try again.':e.message;status.dataset.error='true'}
  finally {button.disabled=false;}
 });
 button.disabled=false;
 readComments();
})();
