// Left halves of the sprites, including the centre column.
// Lowercase pixels use darker shades of the same colour.
const ink={
 W:'#ffffff',w:'#c4d2ff',s:'#8797c9',n:'#373869',k:'#130e38',
 C:'#66ffff',c:'#0ecaf9',b:'#1755c9',B:'#368bff',
 Y:'#fff59d',y:'#ffb629',O:'#ff7221',R:'#ff3420',r:'#9b1246',
 P:'#ff9bdc',p:'#ff3097',m:'#cd0c7a',M:'#77096f',
 V:'#d5b3ff',v:'#9354fa',u:'#4e28ba',
 G:'#d6ff9a',g:'#71fa58',t:'#09c492',T:'#14799d'
};
const art={
 ship:[
  '............W',
  '...........wW',
  '...........WW',
  '..........sWW',
  '..........sWW',
  '.........rRWW',
  '.........wWRR',
  '.........WWkk',
  '........wWnCC',
  '........WskCW',
  '.......sWWkcC',
  '......sWWWkbc',
  '.....sWWwWnkb',
  '....sWWwnWwkk',
  '...sWWWknsWwR',
  '..rRWwsnnwWWR',
  '.rROWWRWWswWR',
  'rROWwROnnnsWs',
  'rRRwrRkssskwn',
  'rrnswnkkkkkns',
  'n....sROORs.n'
 ],
 wing:[
  'PP........',
  '.pPP......',
  '.mpWPP...p',
  '..mpPPp.pp',
  'P..mpmprRP',
  'pPPpmmrPPp',
  '.mmpppWppp',
  '...mMpkkkm',
  '...prkWYyk',
  '..pm.rOyOr',
  '.pp..MmmmM',
  '.m..MpM..M',
  '....p.....'
 ],
 bug:[
  '.......g.',
  '..g...g..',
  '..Gg.gGgg',
  '..GggGGGG',
  '.gGgtgggg',
  '.gtTkTTTT',
  'ggtkWWYYk',
  'GgTkYyyOk',
  'gt.tkkkkt',
  't..TtgggT',
  '..gtT.T..',
  '..g...t..'
 ],
 tank:[
  '..v.......Y',
  '.Vv......VO',
  '.Vvu...VVVv',
  'vVVvuuVvvuV',
  'VvvVvVVVvVv',
  'vuuvVvnnuuu',
  'uYyunkkkknu',
  'vYOunkYWOkk',
  'vROunkyyORk',
  'uuununkkkkn',
  'vvv.uuvVVvu',
  'uuu..uvvuvu',
  '.u...u...u.'
 ],
 boss:[
  '.................V......',
  '.P...............pV.....',
  '.pP...............pV....',
  '..pPP.............mp...P',
  '..mpPPV.......pP..mpmPPP',
  '...mpPPVV....ppppmpPPppp',
  '....mpPPVVV.ppPppmpppmmm',
  '...PMmpPppVmpPPVpmppmuuv',
  '..PpPpmpVVVpmppmpmpuvVVV',
  '.PpmpVpmupppmppmpmuVVvvv',
  '.pmppVvuMpppmppmmuvvuuuu',
  'pmmpvVvuMmmMmpppmunnnnnn',
  'pMmpvvuukkmmMmpPmnnkkkkk',
  'mMpVvuukkkkmmMmmnkkrOyyy',
  'MMpVvukYyykMmmMmnkryYWYY',
  '.MpvukYWYOknMmmMnkOYWWWW',
  '.MpuukyyOrknuMmmnkrOYYWY',
  '..muukrRrknuuumMnkkrOyyy',
  '..MmuukkkkuuvmMmmnnkkkkk',
  '...MmpVVvuuvpmMmmmnuuuuu',
  '....MmpvuuupmMpmMmpVvvvu',
  '.....MpmmMpm.Mp.MmpPPVVV',
  '.....MpmMpm..Mp..Mmmpppp',
  '....pm..mp...Mp...MmMMM.',
  '...pm...p...pM.....M..M.',
  '...P.......P.......M....'
 ],
 shield:['.CCC','CCWC','CWCc','CCcb','Cccb','.Ccb','..Cc','...C'],
 triple:['...W','Y..W','W..Y','W..y','Y..y','y..O','O...']
};
function sprite(rows,flap=false){
 const image=document.createElement('canvas');
 const width=rows[0].length*2-1;
 image.width=width;image.height=rows.length;
 const paint=image.getContext('2d');
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;x++){
   if(row[x]==='.')continue;
   const offset=flap&&x<width*.26?(y<rows.length*.45?2:-1):0;
   paint.fillStyle=ink[row[x]];
   paint.fillRect(x,y+offset,1,1);
   paint.fillRect(width-1-x,y+offset,1,1);
  }
 });
 return image;
}
export const sprites={};
for(const [kind,rows] of Object.entries(art)){
 sprites[kind]=sprite(rows);
 if(kind==='wing'||kind==='bug'||kind==='boss')sprites[kind+'2']=sprite(rows,true);
}
