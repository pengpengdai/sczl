import {fresh,turn,landing,legal,playable,W,H} from "./cascade.js";
import {unlock,play} from "./audio.js";
const $=id=>document.getElementById(id), board=$("board"), dialog=document.querySelector("dialog");
const key="color-cascade-1";
let data={};
try{data=JSON.parse(localStorage.getItem(key))||{}}catch{}
let s=data.state||fresh(), best=data.best||0, prev=data.prev, x=s.moves?2:1, busy=false, power=false;
function save(){
  best=Math.max(best,s.score);
  try{localStorage.setItem(key,JSON.stringify({state:s,best,prev}))}catch{}
}
const lanes=Array.from({length:W},(_,i)=>{
  const b=document.createElement("button");
  b.className="lane"; b.setAttribute("aria-label","第 "+(i+1)+" 列");
  b.onclick=()=>drop(i);
  b.onpointerenter=()=>{if(!busy){x=i;draw()}};
  board.append(b);
  return b;
});
const tile=(v,cls="")=>v?'<i class="'+cls+'" data-v="'+v+'">'+["","●","◆","■","✦"][v]+'</i>':"<i></i>";
function draw(frame){
  const cols=frame?.cols||s.cols;
  const ghosts=!busy&&!power&&legal(s,x)?landing(s,x):[];
  lanes.forEach((b,c)=>{
    b.classList.toggle("active",!busy&&c===x);
    b.innerHTML=Array.from({length:H},(_,j)=>{
      const y=H-1-j,g=ghosts.find(t=>t.c===c&&t.y===y);
      const hit=frame?.hits.includes(y*W+c);
      return tile(cols[c][y]||g?.v,hit?"hit":g?"ghost":"");
    }).join("");
  });
  const pair=s.pair.slice();
  if([1,2].includes(s.rot)) pair.reverse();
  $("pair").className=s.rot%2?"vertical":"";
  $("pair").innerHTML=pair.map(v=>tile(v)).join("");
  $("next").innerHTML=s.next.map(v=>tile(v)).join("");
  $("best").textContent="最高 "+best;
  $("score").textContent=s.score+" 分";
  $("power").textContent=power?"取消清色":"✦ 全屏清色  "+s.energy+"/18";
  $("power").style.setProperty("--fill",s.energy/18*100+"%");
  $("power").disabled=busy||s.energy<18;
  $("undo").disabled=busy||!prev;
  $("rotate").disabled=busy;
}
const note=t=>$("note").textContent=t;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function ready(message){
  busy=false;
  draw();
  note(message||(s.moves?"第 "+(s.moves+1)+" 手 · 本局最高 "+s.best+" 连锁":"试点第 2 列，看红蓝两次连消"));
  if(!playable(s)){
    $("result").textContent=s.score+" 分";
    $("summary").textContent=s.moves+" 手 · 最高 "+s.best+" 连锁 · 历史 "+best+" 分";
    dialog.showModal();
  }else if(!lanes.some((_,i)=>legal(s,i))) note(s.energy===18?"试试全屏清色":"旋转一下，还有落点");
}
async function drop(i){
  if(busy||dialog.open)return;
  unlock();
  const before=structuredClone(s);
  const frames=turn(s,i,power);
  if(!frames.length){play("deny");note(power?"请选择有方块的列":"这里放不下，试试旋转或换列");return}
  busy=true;prev=before;power=false;save();play("tap",1);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  for(const f of frames){
    draw(f);
    if(f.hits.length){
      note((f.chain?f.chain+" 连锁":"全屏清色")+"　+"+f.points+" 分");
      play("match",f.chain);
      await wait(320);
    }else{
      if(!reduced)lanes.forEach((b,c)=>{
        const start=before.cols[c].length;
        const last=frames[frames.indexOf(f)-1];
        if(last?.hits.length){
          let distance=0;
          last.cols[c].forEach((v,y)=>{
            if(last.hits.includes(y*W+c)) distance++;
            else if(distance) b.children[H-y+distance-1].animate([{transform:"translateY(-"+distance*108+"%)"},{transform:"none"}],{duration:170,easing:"ease-in"});
          });
        }
        if(f===frames[0]) for(let y=start;y<f.cols[c].length;y++)
          b.children[H-y-1].animate([{transform:"translateY(-"+(H-y)*105+"%)"},{transform:"none"}],{duration:170,easing:"ease-in"});
      });
      await wait(190);
    }
  }
  const chain=Math.max(...frames.map(f=>f.chain));
  ready(chain?chain+" 连锁　+"+(s.score-before.score)+" 分"+(s.energy===18?" · 清色就绪":""):undefined);
}
$("rotate").onclick=()=>{unlock();play("tap",3);s.rot=(s.rot+1)%4;power=false;draw();note("点一列投放，虚线是落点")};
$("power").onclick=()=>{power=!power;draw();note(power?"点一列，清除全场与列顶同色的方块":"已取消")};
$("undo").onclick=()=>{s=prev;prev=null;power=false;save();ready("已撤回，可重新选落点")};
$("retry").onclick=()=>{dialog.close();s=fresh();prev=null;x=1;save();ready()};
dialog.oncancel=e=>e.preventDefault();
document.addEventListener("keydown",e=>{
  if(busy||dialog.open||e.repeat)return;
  if(/^[1-6]$/.test(e.key))drop(Number(e.key)-1);
  if(e.key==="ArrowUp")$("rotate").click();
});
ready();
