import assert from "node:assert/strict";
import {fresh,groups,turn,legal,playable,H} from "./cascade.js";
const s=fresh();
assert.equal(groups(s.cols).length,0);
turn(s,1);
assert.equal(s.best,2);
assert.equal(s.score,120);
assert.deepEqual(turn(s,5),[]);
s.rot=1;
assert(legal(s,5));
s.energy=18;
turn(s,2,true);
assert.equal(s.cols[2].length,0);
s.cols=Array.from({length:6},()=>Array(H).fill(1));
assert(!playable(s));
assert.deepEqual(turn(s,1),[]);
s.energy=18;
assert(playable(s));
for(let n=0;n<100;n++){
 const g=fresh();
 for(let i=0;i<100&&playable(g);i++){
  g.rot=i%4;
  turn(g,i%6,g.energy===18);
  assert(g.cols.every(a=>a.length<=H));
  assert(!groups(g.cols).length);
 }
}
console.log("cascade tests passed")
