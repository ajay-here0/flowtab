// Local relevance engine. Swap score()/buildProfile() for a Sentence-Transformer backed version if desired.
const STOP=new Set(('a an the and or of to in on for with is are was were be been this that these those i we you it my our your as at by from about into over under how what which who will would can could should need needs want working work project projects using use used get make research existing also such other more most some any like just than then them they their there here college university assignment study involving system systems method methods technique techniques implementation implement related topic topics information site page home new one two com www http https').split(' '));
const CONCEPTS={'machine learning':'model training dataset classifier neural network algorithm feature supervised prediction scikit tensorflow pytorch','phishing':'malware url spoofing fraud scam cybersecurity attack blacklist','cybersecurity':'security threat vulnerability malware encryption attack','python':'pandas numpy jupyter script library','javascript':'react node typescript css html','database':'sql query schema index postgres mongodb','math':'equation algebra calculus theorem proof','biology':'cell gene protein dna organism','design':'figma typography layout interface','history':'war empire century revolution ancient'};
export const stem=w=>w.length<5||w.endsWith('ss')?w:w.replace(/ies$/,'y').replace(/(ing|ion|ed|s)$/,'');
const words=t=>(String(t||'').toLowerCase().match(/[a-z][a-z0-9]{2,}/g)||[]).filter(w=>!STOP.has(w));
const toks=t=>words(t).map(stem);
const count=a=>a.reduce((m,w)=>(m[w]=(m[w]||0)+1,m),{});
export function buildProfile(task){
  const f=count(toks(task)),terms={},rel={},orig={},low=task.toLowerCase();
  for(const t in f)terms[t]=1+.5*Math.log(f[t]);
  words(task).forEach(w=>orig[stem(w)]??=w);
  for(const[k,v]of Object.entries(CONCEPTS))if(k.split(' ').every(w=>low.includes(w)))toks(v).forEach(t=>{if(!terms[t])rel[t]=.35});
  const keywords=Object.entries(terms).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([t])=>orig[t]||t);
  return{topic:keywords.slice(0,3).join(' '),keywords,related:Object.keys(rel).slice(0,12),terms,rel};
}
export function score(P,pg){
  const T=count(toks(pg.title)),D=count(toks((pg.desc||'')+' '+(pg.url||'').replace(/[\/\-_.?=&]/g,' '))),H=count(toks(pg.headings)),B=count(toks(pg.text));
  const hit=t=>1-Math.exp(-(4*(T[t]||0)+2.5*((D[t]||0)+(H[t]||0))+(B[t]||0))/3);
  let c=0,tot=0;for(const t in P.terms){c+=P.terms[t]*hit(t);tot+=P.terms[t]}
  for(const t in P.rel)c+=P.rel[t]*hit(t)*.5;
  return tot?Math.round(100*Math.min(1,1.6*c/tot)):0;
}
export const labelOf=(sc,st)=>sc==null?'unknown':sc>=st.rel?'relevant':sc>=st.pos?'possible':'irrelevant';
