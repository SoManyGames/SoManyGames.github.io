export const shades = {
  hairColor: [
    ['Чёрный','#29212e'], ['Шоколад','#673c31'], ['Медь','#d46735'], ['Блонд','#f7d79a'],
    ['Жемчуг','#e6e2eb'], ['Сакура','#ff8eb9'], ['Лаванда','#ac86ed'], ['Лагуна','#45baba']
  ],
  browColor: [
    ['Графит','#251d27'], ['Эспрессо','#472a25'], ['Каштан','#704033'], ['Русый','#987253'],
    ['Рыжий','#b65b36'], ['Роза','#cd467e'], ['Слива','#712b88'], ['Синий','#344b95']
  ],
  lashColor: [
    ['Чёрный','#19101b'], ['Коричневый','#543023'], ['Вишня','#9b2150'], ['Фуксия','#e01e84'],
    ['Фиолетовый','#7316bc'], ['Синий','#263fd4'], ['Бирюза','#008b9d'], ['Зелёный','#126e54']
  ],
  lip: [
    ['Без помады',null], ['Нюд','#bc7267'], ['Коралл','#fd634d'], ['Пион','#ee6386'],
    ['Малина','#e71563'], ['Красный','#db132a'], ['Бордо','#8f1938'], ['Слива','#812676']
  ],
  skin: [
    ['Свой тон',null], ['Фарфор','#fff0e4'], ['Ваниль','#ffdbb9'], ['Персик','#fab994'],
    ['Мёд','#e89d63'], ['Карамель','#c37c4e'], ['Корица','#98523c'], ['Какао','#61372c']
  ]
};
const color = (key, index) => shades[key][index][1];
export const bare = {
  hair:0, hairColor:color('hairColor',1), length:1, ombre:false, strands:[],
  brow:0, browColor:color('browColor',1), browSize:1, strokes:[],
  lash:0, lashColor:color('lashColor',0),
  lip:null, lipSize:0, finish:'satin', skin:null, skinAmount:.55
};
export const initial = {
  ...bare, hair:1, hairColor:color('hairColor',5), lip:color('lip',3), finish:'gloss', lash:1
};
export function surprise() {
  const pick = array => array[Math.floor(Math.random()*array.length)];
  const tint = key => pick(shades[key])[1];
  return { ...bare,
    hair:pick([1,2,3,4]), hairColor:tint('hairColor'), length:pick([.9,1,1.15]), ombre:Math.random()<.4,
    brow:pick([1,2,3]), browColor:color('browColor',pick([0,1,2,3,4])),
    lash:pick([1,2,3]), lashColor:pick([bare.lashColor,tint('lashColor')]),
    lip:pick(shades.lip.slice(1))[1], finish:pick(['satin','gloss','matte']),
    lipSize:pick([-.25,0,.25,.5]), skin:tint('skin'), skinAmount:.4
  };
}

// A colour counts only while the matching item is visible.
export const challenges = [
  ['Красная дорожка', [
    ['hair','Каре',l => l.hair===2],
    ['lip','Красная помада',l => l.lip===color('lip',5)],
    ['lash','Кошачьи ресницы',l => l.lash===2]
  ]],
  ['Холодная звезда', [
    ['hair','Лавандовый парик',l => l.hair && l.hairColor===color('hairColor',6)],
    ['lash','Синие ресницы',l => l.lash && l.lashColor===color('lashColor',5)],
    ['lip','Блеск на губах',l => l.lip && l.finish==='gloss']
  ]],
  ['Солнечный свет', [
    ['hair','Локоны',l => l.hair===1],
    ['brow','Прямые брови',l => l.brow===2],
    ['skin','Медовый тон',l => l.skin===color('skin',4) && l.skinAmount>0]
  ]],
  ['Поп-звезда', [
    ['hair','Два пучка',l => l.hair===3],
    ['hair','Омбре',l => l.hair && l.ombre],
    ['lip','Увеличь губы',l => l.lipSize>0],
    ['brow','Нарисуй брови',l => l.brow===4 && l.strokes.length>0]
  ]],
  ['Королева подиума', [
    ['hair','Кудри',l => l.hair===4],
    ['lash','Объёмные ресницы',l => l.lash===3],
    ['lip','Матовая помада',l => l.lip && l.finish==='matte'],
    ['brow','Брови с изломом',l => l.brow===3]
  ]]
];
