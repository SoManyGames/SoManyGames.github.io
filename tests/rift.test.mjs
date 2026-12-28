import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Duel, MAX_LIFE} from '../games/rift/duel.js';

const fist={id:0,x:.3,y:.54,pose:'fist'};
const open={...fist,pose:'open'};
function fixture(){
  const events=[];
  const fight=new Duel(name=>events.push(name));
  function run(n,hands,aspect=1.8){
    for(let i=0;i<n;i++)fight.update(.01,hands,aspect);
  }
  function cast(){
    run(85,[fist]);run(40,[open]);
  }
  return {fight,run,cast,events};
}

test('Страж ждёт первый выстрел. Задержка камеры не вызывает самопроизвольных атак',()=>{
  const {fight,run}=fixture();
  run(1500,[open]);
  run(35,[fist]);run(8,undefined);run(10,[{...open,pose:'other'}]);run(50,[open]);
  assert.equal(fight.hp,100);
  assert.equal(fight.casts,1);
  assert.ok(fight.life<MAX_LIFE && fight.life>MAX_LIFE-21);
  run(60,[fist]);run(40,[]);run(40,[open]);
  assert.equal(fight.casts,1);
});

test('Каждая рука может держать заряд независимо, смена порядка не переключает жест',()=>{
  const {fight,run}=fixture();
  run(95,[fist,{...fist,id:1}]);
  run(50,[{...fist,id:1},open]);
  assert.equal(fight.life,MAX_LIFE-21);
  run(50,[open,{...open,id:1}]);
  assert.equal(fight.life,MAX_LIFE-42);
  assert.equal(fight.casts,2);
});

test('Подставленная ладонь отражает снаряд, другая рука может атаковать',()=>{
  const {fight,run,cast}=fixture();
  cast();
  run(350,[{...open,...fight.target(1.8)}, {...fist,id:1}]);
  assert.equal(fight.hp,100);
  assert.equal(fight.saves,1);
  assert.equal(fight.life,MAX_LIFE-21-37);
  assert.equal(fight.hands.get(1).power,1);
});

test('Промах и отсутствие щита наносят урон. После поражения удары прекращаются',()=>{
  const {fight,run,cast,events}=fixture();
  cast();run(400,[{...open,x:.85}]);assert.equal(fight.hp,80);
  run(3000,[]);
  assert.equal(fight.hp,0);
  assert.equal(events.filter(x=>x==='hurt').length,5);
  assert.equal(events.filter(x=>x==='lose').length,1);
});

test('Броня появляется один раз, отражение снимает её. Победа заканчивает бой',()=>{
  const {fight,run,events}=fixture();
  for(let i=0;i<5000&&!fight.ended;i++){
    const shield={id:1,pose:'open',...fight.target(.51)};
    run(1,[i%125<85?fist:open,shield],.51);
  }
  assert.equal(fight.hp,100);
  assert.equal(fight.life,0);
  assert.equal(fight.armor,0);
  assert.deepEqual(events.filter(x=>['armor','break','win'].includes(x)),['armor','break','win']);
  run(120,[]);
  assert.equal(fight.dead,1);
});
