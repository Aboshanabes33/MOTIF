const langButton=document.getElementById('language');
function setLanguage(lang){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';langButton.textContent=lang==='ar'?'English':'العربية';try{localStorage.setItem('motif-lang',lang)}catch(e){}}
langButton.addEventListener('click',()=>setLanguage(document.documentElement.lang==='ar'?'en':'ar'));
(function(){let l=null;try{l=localStorage.getItem('motif-lang')}catch(e){}if(!l&&!/^ar/i.test(navigator.language||'ar'))l='en';if(l&&l!==document.documentElement.lang)setLanguage(l)})();
