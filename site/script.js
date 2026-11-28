const langButton=document.getElementById('language');
function setLanguage(lang){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';langButton.textContent=lang==='ar'?'English':'العربية';try{localStorage.setItem('motif-lang',lang)}catch(e){}}
langButton.addEventListener('click',()=>setLanguage(document.documentElement.lang==='ar'?'en':'ar'));
(function(){let l=null;try{l=localStorage.getItem('motif-lang')}catch(e){}if(!l&&!/^ar/i.test(navigator.language||'ar'))l='en';if(l&&l!==document.documentElement.lang)setLanguage(l)})();

document.getElementById('copyPrompt').addEventListener('click',async function(){const b=this,ar=document.documentElement.lang==='ar',t=document.getElementById('installPrompt').textContent,a=b.querySelector('.ar-only'),e=b.querySelector('.en-only'),oa=a.textContent,oe=e.textContent;try{await navigator.clipboard.writeText(t);a.textContent='تم النسخ';e.textContent='Copied';setTimeout(()=>{a.textContent=oa;e.textContent=oe},1800)}catch(x){window.prompt(ar?'انسخ الرسالة:':'Copy the message:',t)}});
