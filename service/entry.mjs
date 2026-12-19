function require(id) {
  if (!cache[id]) {
    cache[id]={exports:{}};
    modules[id](cache[id],require);
  }
  return cache[id].exports;
}
export default {
  fetch(req,env) {
    const url=new URL(req.url);
    if (url.pathname.startsWith('/api/')) return require('service/api').api(req,env);
    if (!['/','/index.html'].includes(url.pathname)) return new Response('Not found',{status:404});
    return new Response(html,{headers:{
      'Content-Type':'text/html; charset=utf-8',
      'Cache-Control':'no-cache',
      'Permissions-Policy':'camera=(self), microphone=()',
      'Referrer-Policy':'no-referrer'
    }});
  }
};
