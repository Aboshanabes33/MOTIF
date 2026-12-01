const langButton=document.getElementById('language');
function setLanguage(lang){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';langButton.textContent=lang==='ar'?'English':'العربية';try{localStorage.setItem('motif-lang',lang)}catch(e){}}
langButton.addEventListener('click',()=>{const n=document.documentElement.lang==='ar'?'en':'ar';if(/^\/(ar|en)\/?$/.test(location.pathname)){location.href='/'+n+'/'}else setLanguage(n)});
(function(){const m=location.pathname.match(/^\/(ar|en)\/?$/);if(m){if(m[1]!==document.documentElement.lang)setLanguage(m[1]);return}let l=null;try{l=localStorage.getItem('motif-lang')}catch(e){}if(!l&&!/^ar/i.test(navigator.language||'ar'))l='en';if(l&&l!==document.documentElement.lang)setLanguage(l)})();

const copyButton=document.getElementById('copyPrompt');
if(copyButton)copyButton.addEventListener('click',async function(){const ar=document.documentElement.lang==='ar',t=document.getElementById('installPrompt').textContent,a=copyButton.querySelector('.ar-only'),e=copyButton.querySelector('.en-only'),oa=a.textContent,oe=e.textContent;try{await navigator.clipboard.writeText(t);a.textContent='تم النسخ';e.textContent='Copied';setTimeout(()=>{a.textContent=oa;e.textContent=oe},1800)}catch(x){window.prompt(ar?'انسخ الرسالة:':'Copy the message:',t)}});
