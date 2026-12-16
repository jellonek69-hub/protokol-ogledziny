/* drp.js – odczyt kodu Aztec z dowodu rejestracyjnego (PL).
   Treść kodu: Base64 → 4 bajty długości (LE) + dane NRV2E (8-bit) → UTF-16LE, pola rozdzielone „|”.
   Do protokołu trafiają WYŁĄCZNIE dane pojazdu; dane posiadacza i właściciela są odrzucane od razu. */
(function(){
function nrv2e(src,outLen){const out=new Uint8Array(outLen);let ip=0,op=0,bb=0,last=1;
 const bit=()=>{bb=(bb&0x7f)?(bb<<1)&0x1ff:((src[ip++]<<1)|1);return (bb>>8)&1};
 for(;;){while(bit()){if(op>=outLen||ip>=src.length)throw new Error('dane uszkodzone');out[op++]=src[ip++]}
  let m=1;for(;;){m=m*2+bit();if(bit())break;m=(m-1)*2+bit();if(m>0x2000000)throw new Error('dane uszkodzone')}
  let len;if(m===2){m=last;len=bit()}else{if(ip>=src.length)throw new Error('dane uszkodzone');m=(m-3)*256+src[ip++];if(m===0xffffffff)break;len=(m&1)^1;m=Math.floor(m/2)+1;last=m}
  if(len)len=1+bit();else if(bit())len=3+bit();else{len++;do{len=len*2+bit()}while(!bit());len+=3}
  if(m>0x500)len++;let p=op-m;if(p<0||op+len+1>outLen)throw new Error('dane uszkodzone');
  out[op++]=out[p++];do out[op++]=out[p++];while(--len>0)}
 return out.subarray(0,op)}
const NEW={seria:1,rej:7,marka:8,typ:9,wariant:10,wersja:11,model:12,vin:13,data_dr:14,dmc:39,masa:41,kat:42,poj:48,moc:49,paliwo:50,data_1rej:51,miejsca:52,rodzaj:54,przezn:55,rok_prod:56,karta:59};
const OLD={seria:0,rej:5,marka:6,model:10,vin:11,data_dr:12,dmc:23,masa:25,poj:32,moc:33,paliwo:34,data_1rej:36,miejsca:37,rodzaj:39,przezn:40,rok_prod:41,karta:44};
const FUEL={P:'benzyna',D:'olej napędowy',M:'mieszanka',LPG:'LPG',CNG:'CNG',H:'wodór',LNG:'LNG',BD:'biodiesel',E85:'etanol E85',EE:'energia elektryczna','999':'inne'};
function decode(text){const b=Uint8Array.from(atob(String(text).replace(/\s+/g,'')),c=>c.charCodeAt(0));if(b.length<8)throw new Error('za krótki kod');
 const n=b[0]|b[1]<<8|b[2]<<16|b[3]<<24;if(n<=0||n>200000)throw new Error('to nie jest kod z dowodu');
 const raw=nrv2e(b.subarray(4),n);const s=new TextDecoder('utf-16le').decode(raw);const F=s.split(/\||\r?\n/);
 const map=F[0].startsWith('XX')?NEW:OLD;const r={};for(const k in map){const v=(F[map[k]]||'').trim();if(v)r[k]=v}
 if(r.paliwo)r.paliwo_txt=r.paliwo.split(/[\s,/]+/).filter(Boolean).map(x=>FUEL[x]||x).join(' + ');
 if(!r.vin&&!r.rej)throw new Error('nie rozpoznano pól dowodu');return r}
let zx=null;
function loadZX(){if(window.ZXingWASM)return Promise.resolve();if(zx)return zx;zx=new Promise((res,rej)=>{const s=document.createElement('script');s.src='vendor/zxing_reader.js';s.onload=()=>{ZXingWASM.prepareZXingModule({overrides:{locateFile:(p)=>new URL('vendor/'+p,location.href).href},fireImmediately:true});res()};s.onerror=()=>{zx=null;rej(new Error('brak biblioteki'))};document.head.appendChild(s)});return zx}
function canvasFrom(img,max){const W=img.naturalWidth||img.width,H=img.naturalHeight||img.height,k=Math.min(1,max/Math.max(W,H));const c=document.createElement('canvas');c.width=Math.round(W*k);c.height=Math.round(H*k);const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,c.width,c.height);return x.getImageData(0,0,c.width,c.height)}
async function readText(img){
 if('BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes('aztec')){const r=await new BarcodeDetector({formats:['aztec']}).detect(img);if(r.length&&r[0].rawValue)return r[0].rawValue}}catch(e){}}
 await loadZX();
 for(const max of [2000,1200,3000]){try{const r=await ZXingWASM.readBarcodes(canvasFrom(img,max),{formats:['Aztec'],tryHarder:true,tryRotate:true,tryInvert:false,tryDownscale:true,maxNumberOfSymbols:1});const ok=r.find(x=>x.isValid&&x.text);if(ok)return ok.text}catch(e){console.warn('DRP zxing',e)}}
 return null}
async function fromFile(file){const url=URL.createObjectURL(file);try{const img=new Image();await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});const t=await readText(img);return t?decode(t):null}finally{URL.revokeObjectURL(url)}}
window.DRP={decode,fromFile,nrv2e,loadZX};
})();
