const WHITE=1, BLACK=-1;
export function newBackgammon(kind='short') {
  const points=Array(24).fill(0);
  if(kind==='long'){points[0]=15;points[23]=-15;}
  else {points[0]=2;points[11]=5;points[16]=3;points[18]=5;points[23]=-2;points[12]=-5;points[7]=-3;points[5]=-5;}
  return {kind,points,bar:{w:0,b:0},off:{w:0,b:0},turn:WHITE,dice:[],rolled:false,finished:false,history:[],sequences:[]};
}
const colorKey=c=>c===WHITE?'w':'b';
const direction=c=>c===WHITE?1:-1;
const home=(s,c)=>c===WHITE?s.points.slice(18).every(v=>v>=0)&&s.bar.w===0:s.points.slice(0,6).every(v=>v<=0)&&s.bar.b===0;
function allHome(s,c){
  if(c===WHITE){for(let i=0;i<18;i++)if(s.points[i]>0)return false;return s.bar.w===0;}
  for(let i=6;i<24;i++)if(s.points[i]<0)return false;return s.bar.b===0;
}
function canBear(s,c,from,die){
  if(!allHome(s,c))return false;
  const dest=from+direction(c)*die;
  if(dest>=0&&dest<24)return false;
  if(c===WHITE){for(let i=from+1;i<24;i++)if(s.points[i]>0)return false;}
  else {for(let i=0;i<from;i++)if(s.points[i]<0)return false;}
  return true;
}
function oneMoves(s,die,c){
  const out=[], key=colorKey(c), dir=direction(c);
  if(s.bar[key]){
    const to=c===WHITE?die-1:24-die, v=s.points[to];
    if(s.kind==='long'&&v*c<0)return out;
    if(v*c<=1)out.push({from:'bar',to,die});
    return out;
  }
  for(let from=0;from<24;from++){
    if(s.points[from]*c<=0)continue;
    const to=from+dir*die;
    if(to<0||to>23){if(canBear(s,c,from,die))out.push({from,to:'off',die});continue;}
    const v=s.points[to];
    if(s.kind==='long' ? v*c<0 : v*c<=-2)continue;
    out.push({from,to,die});
  }
  return out;
}
function applyOne(s,m,c){
  const n={...s,points:s.points.slice(),bar:{...s.bar},off:{...s.off}};
  const k=colorKey(c), enemy=colorKey(-c);
  if(m.from==='bar')n.bar[k]--;
  else n.points[m.from]-=c;
  if(m.to==='off')n.off[k]++;
  else {
    if(n.kind==='short'&&n.points[m.to]===-c){n.points[m.to]=0;n.bar[enemy]++;}
    n.points[m.to]+=c;
  }
  return n;
}
function sequencesFrom(s,dice,c,depth=0){
  if(!dice.length)return [[]];
  const result=[];
  for(let i=0;i<dice.length;i++){
    const die=dice[i], moves=oneMoves(s,die,c);
    for(const m of moves){
      const next=applyOne(s,m,c), rest=dice.slice();rest.splice(i,1);
      const tails=sequencesFrom(next,rest,c,depth+1);
      for(const tail of tails)result.push([m,...tail]);
    }
  }
  return result.length?result:[[]];
}
function legalSequences(s){
  const raw=sequencesFrom(s,s.dice,s.turn);
  const max=Math.max(0,...raw.map(x=>x.length));
  let seq=raw.filter(x=>x.length===max);
  if(max===1&&s.dice.length===2&&s.dice[0]!==s.dice[1]){
    const high=Math.max(...s.dice);
    if(seq.some(x=>x[0]?.die===high))seq=seq.filter(x=>x[0]?.die===high);
  }
  return seq;
}
export function rollBackgammon(s){
  if(s.finished||s.rolled)return s;
  const a=1+Math.floor(Math.random()*6),b=1+Math.floor(Math.random()*6);
  const dice=a===b?[a,a,a,a]:[a,b];
  const next={...s,dice,rolled:true};
  next.sequences=legalSequences(next);
  if(!next.sequences.some(x=>x.length))return finishTurn(next);
  return next;
}
function finishTurn(s){
  const winner=s.off.w===15?'w':s.off.b===15?'b':null;
  return {...s,turn:winner? s.turn : -s.turn,dice:[],rolled:false,finished:!!winner,sequences:[]};
}
export function firstMoves(s){
  if(!s.rolled)return [];
  const found=new Map();
  for(const seq of s.sequences)if(seq.length){const m=seq[0];found.set(JSON.stringify([m.from,m.to,m.die]),m);}
  return [...found.values()];
}
export function playBackgammon(s,from,to){
  const candidates=firstMoves(s).filter(m=>m.from===from&&m.to===to);
  if(!candidates.length)return {state:s,error:'Этот ход сейчас недоступен.'};
  const m=candidates[0], next=applyOne(s,m,s.turn);
  const remaining=s.sequences.filter(seq=>seq.length&&seq[0].from===from&&seq[0].to===to).map(seq=>seq.slice(1));
  next.dice=s.dice.slice();const used=next.dice.indexOf(m.die);if(used>=0)next.dice.splice(used,1);
  next.rolled=true;next.sequences=remaining;
  if(!remaining.some(seq=>seq.length))return {state:finishTurn(next)};
  return {state:next};
}
export function endBackgammonTurn(s){
  if(!s.rolled)return s;
  return finishTurn(s);
}
export function backgammonWinner(s){return s.off.w===15?'Белые':s.off.b===15?'Чёрные':null;}
