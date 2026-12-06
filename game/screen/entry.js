// Bookmarked court URLs use the same park and entry sequence as the home page.
const params=new URLSearchParams(location.search);
if(window.parent!==window && params.get('entry')==='park' && params.get('shell')==='1'){
  document.documentElement.classList.add('court-loaded');
  await import('./match.js');
}else{
  const home=new URL('/',location.origin);
  if(location.pathname.startsWith('/m/'))home.searchParams.set('device','touch');
  for(const key of ['mode','online','room','play','format','rank','shot','shots']){
    if(params.has(key))home.searchParams.set(key,params.get(key));
  }
  if(home.searchParams.has('play') || home.searchParams.has('online'))home.searchParams.set('entry','arena');
  location.replace(home);
}
