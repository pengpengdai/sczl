export const W=6, H=9;
export function fresh() {
  return {cols:[[2,1,1,2],[2,1],[2,3,3],[],[1,3],[3,2]],pair:[1,3],next:[2,3],rot:0,score:0,moves:0,energy:0,best:0};
}
export function landing(s,x) {
  const pair=s.rot>=2?[...s.pair].reverse():s.pair;
  const vertical=s.rot%2;
  return pair.map((v,i)=>{
    const c=x+(vertical?0:i);
    return {c,y:(s.cols[c]?.length??H)+(vertical?i:0),v};
  });
}
export function legal(s,x) {
  return landing(s,x).every(t=>t.y<H);
}
export function playable(s) {
  return s.energy>=18 || s.cols.some((a,i)=>a.length<=H-2 || (a.length<H && s.cols[i+1]?.length<H));
}
export function groups(cols) {
  const seen=new Set(), hits=[];
  for(let c=0;c<W;c++) for(let y=0;y<cols[c].length;y++){
    const id=y*W+c;
    if(seen.has(id)) continue;
    const group=new Set([id]);
    for(const k of group){
      seen.add(k);
      const x=k%W, row=Math.floor(k/W);
      for(const [a,b] of [[x-1,row],[x+1,row],[x,row-1],[x,row+1]])
        if(cols[a]?.[b]===cols[c][y]) group.add(b*W+a);
    }
    if(group.size>=4) hits.push(...group);
  }
  return hits;
}
export function turn(s,x,power=false,rng=Math.random) {
  if(x<0||x>=W||!Number.isInteger(x)) return [];
  if(power ? s.energy<18||!s.cols[x].length : !legal(s,x)) return [];
  const frames=[];
  const snap=(hits=[],chain=0,points=0)=>frames.push({cols:s.cols.map(a=>a.slice()),hits,chain,points});
  const random=()=>1+Math.floor(rng()*(s.moves>=12?4:3));
  if(power) {
    const color=s.cols[x].at(-1);
    s.energy=0;
    const hits=s.cols.flatMap((a,c)=>a.flatMap((v,y)=>v===color?[y*W+c]:[]));
    snap(hits,0,hits.length*10);
    s.score+=hits.length*10;
    s.cols=s.cols.map(a=>a.filter(v=>v!==color));
  } else {
    for(const {c,v} of landing(s,x)) s.cols[c].push(v);
    s.moves++;
    s.pair=s.next;
    s.next=[random(),random()];
    s.rot=0;
    snap();
  }
  let chain=0;
  for(let hits=groups(s.cols);hits.length;hits=groups(s.cols)){
    chain++;
    const points=hits.length*10*chain;
    s.score+=points;
    s.energy=Math.min(18,s.energy+hits.length);
    snap(hits,chain,points);
    s.cols=s.cols.map((a,c)=>a.filter((_,y)=>!hits.includes(y*W+c)));
    snap();
  }
  s.best=Math.max(s.best,chain);
  return frames;
}
