import t from"./worker-V23.js";
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const b64d=s=>{const e=atob(s.replace(/-/g,"+").replace(/_/g,"/")),a=new Uint8Array(e.length);for(let i=0;i<e.length;i++)a[i]=e.charCodeAt(i);return JSON.parse(new TextDecoder().decode(a))};
export default{async fetch(e,a){
  const r=new URL(e.url);
  if(r.pathname.startsWith("/api/w/")||"/api/w"===r.pathname)return t.fetch(e);
  const res=await a.ASSETS.fetch(e);
  const p=r.searchParams.get("p"),s=r.searchParams.get("s");
  if((!p&&!s)||!(res.headers.get("content-type")||"").includes("text/html"))return res;
  let info=null;
  try{
    if(p&&/^\d{1,9}$/.test(p)){
      const sr=await Promise.race([t.fetch(new Request(r.origin+"/api/w/song?id="+p)),new Promise((_,rj)=>setTimeout(()=>rj(0),2400))]);
      if(sr&&sr.ok){const d=await sr.json();if(d&&(d.title||d.mp3))info={id:+p,title:d.title||"BODO Song",artist:d.artist||"",album:d.album||"",duration:+d.duration||0,artistId:d.artistId||null,cover:d.cover||""}}
    }else if(s){
      const d=b64d(s);if(d&&d.id&&d.title)info=d;
    }
    if(info&&info.title&&info.title!=="BODO Song"){
      const ar=await Promise.race([t.fetch(new Request(`${r.origin}/api/w/art?type=song&title=${encodeURIComponent(info.title)}&artist=${encodeURIComponent(info.artist||"")}`)),new Promise((_,rj)=>setTimeout(()=>rj(0),1800))]);
      if(ar&&ar.ok){const ad=await ar.json();if(ad&&ad.url)info.cover=ad.url}
    }
  }catch{}
  if(!info)return res;
  const fullTitle=info.title+(info.artist?" — "+info.artist:""),img=info.cover||r.origin+"/icon-512.png";
  const tags=`<meta property="og:type" content="music.song"><meta property="og:title" content="${esc(fullTitle)}"><meta property="og:description" content="Listen on BODO"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image"><script>window.__SH=${JSON.stringify(info).replace(/</g,"\\u003c")};<\/script>`;
  let html=await res.text();
  html=html.replace(/<title>.*?<\/title>/i,`<title>${esc(fullTitle)} | BODO<\/title>`).replace(/<\/head>/i,tags+"</head>");
  const h=new Headers(res.headers);h.delete("content-length");
  return new Response(html,{status:res.status,headers:h});
}};
