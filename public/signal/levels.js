// Search windows on the full photo at 640px wide: plane, centre x/y,
// window width and optional detector. trace.js finds the actual support.
export const levels = [
  {scene:'city',file:'neon-city',
    palette:{"bg":"#3E403B","secondary":"#F4DC4A","primary":"#E65F4C","accent":"#66ECF4","text":"#ECF2ED"},
    title:'霓虹城市',goal:'跨越三层招牌',crop:125},
  {scene:'concert',file:'concert',
    palette:{"bg":"#222223","secondary":"#C5CAD4","primary":"#4EA1CE","accent":"#5A6C5C","text":"#F1EEE3"},
    title:'演唱会',goal:'沿人浪练习弧线跳跃',crop:110,
    regions:[
      [0,22,374,38],[0,74,312,22],[1,189,262,64],
      [1,215,301,48],[2,302,342,36],[1,340,267,30],
      [1,412,325,32],[0,543,303,34],[0,585,250,32]],
    hints:['按住 D，按空格跳向右边。','下一道亮边在观众头顶。','同一层还有一道人影。','沿着人浪落下。','举起的手就在灯光前。','沿人群向右落下。','看右边的手臂。','最后一跃，跳上举起的手。']},
  {scene:'garage',file:'garage',
    palette:{"bg":"#DEE2E2","secondary":"#828583","primary":"#908009","accent":"#342D2A","text":"#020202"},
    title:'双车车库',goal:'把金色车灯带回对岸',crop:130,
    regions:[
      [0,137,330,56],[1,231,331,48],[1,282,326,36],
      [2,381,327,44],[1,462,280,36,'lamp'],[0,399,235,40],
      [0,272,230,30],[1,223,222,54],[0,172,286,36,'lamp'],
      [1,108,222,62],[2,148,167,68],[2,218,130,64]],
    hints:['右边的车灯里有金色油墨。','沿保险杠向右。','越过两辆车之间的空隙。','踩上亮灯，带走金色。','带着金色，往左跳。','从后视镜跳回左车。','左边的车灯还是空的。','落在灯上，填入金色。','灯亮了，沿光往上跳。','跳上车顶。','跳上卷帘门的金边。']},
  {scene:'dog',file:'dog',
    palette:{"bg":"#030203","secondary":"#645343","primary":"#B1997E","accent":"#232125","text":"#E1CFB9"},
    title:'黑狗',goal:'绕过耳尖，走进眼睛',crop:100,
    regions:[
      [0,257,337,58],[1,178,320,48],[2,105,285,46],
      [2,88,218,40],[1,153,151,44],[0,253,111,50],
      [0,332,107,50],[1,434,106,56],[2,488,165,36],
      [2,461,238,30],[1,420,347,50],[0,385,287,44],
      [1,352,245,30],[1,326,196,32],[2,428,185,28]],
    inspect:[3,8,11],
    hints:['沿左侧的轮廓向上绕。','向左，跳到背后。','弯道在右上方。','沿着脊背向右。','跳回眼前的耳尖。','越过两只耳朵。','沿右耳向下。','转到最远层。','向左收进弯道。','沿下巴往左。','从鼻尖绕回来。','沿鼻梁向上。','左眼映着一点光。','另一只眼睛是终点。']},
  {scene:'blossom',file:'blossom',
    palette:{"bg":"#240C22","secondary":"#739C9C","primary":"#99408F","accent":"#BCDCCC","text":"#E5F6F1"},
    title:'花枝',goal:'侧看花瓣，套印成桥',crop:100,
    regions:[
      [1,44,252,50],[0,127,229,60],[1,213,186,52],
      [2,281,211,48],[1,354,267,48],[0,406,334,44],
      [1,455,300,38],[2,399,244,46],[1,338,200,48],
      [0,286,146,48]],
    align:{1:1,4:-1,7:1},
    hints:['沿枝头靠近第一朵花。','花瓣合上了，跳到新枝。','从枝条背后穿过去。','跳向下方的花瓣。','踩上刚印好的花瓣。','沿右边的枝条向上。','转身，跳到左上方。','沿新枝回到中景。','向左，回到枝头。']},
  {scene:'jelly',file:'jellyfish',
    palette:{"bg":"#0B2C65","secondary":"#9C451A","primary":"#3875DA","accent":"#ED6304","text":"#F4A30A"},
    title:'水母',goal:'折返叠印，还原三色',crop:83}
];

const accents={
  concert:['#fff2c7','#6cdaff','#93f6c7'],
  garage:['#ffda44','#ff9872','#76e5fd'],
  dog:['#ffd891','#ff996d','#96ecf9'],
  blossom:['#fff0f5','#ff86d7','#90f8ec']
};
levels.forEach((level,index)=>{
  level.number=String(index+1).padStart(2,'0');
  level.inks=accents[level.scene];
});
