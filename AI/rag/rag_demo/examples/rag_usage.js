import { SimpleRag } from '../src/index.js';

async function main(text) {
    const rag = new SimpleRag();
    await rag.initialize();
    // const inserted1 = await rag.add('油锅起火别泼水：先关火，再盖上锅盖或湿布隔绝空气。泼水会让热油四处飞溅，火反而烧得更大。');
    // const inserted2 = await rag.add('血渍用冷水洗：热水会让血里的蛋白质凝固，渍就更难洗掉了。');
    // const inserted3 = await rag.add('鸡蛋新不新鲜，放水里看：沉底平躺的比较新鲜；竖起来的放得久了；浮起来的最好别吃。');
    // const inserted4 = await rag.add('剩菜及时放冰箱：熟食在室温下最好不超过 2 小时，放太久细菌会大量繁殖。');
    // const inserted5 = await rag.add('香蕉要和其他水果分开放：香蕉会释放乙烯，让旁边的水果熟得更快、坏得更快。');
    // const inserted6 = await rag.add('除水垢用白醋或柠檬酸：把醋或柠檬酸倒进水壶，加水煮开后泡一会儿，再冲干净就行。');  
    // const inserted7 = await rag.add('冰箱除异味：放一小碗小苏打、晒干的咖啡渣或活性炭，能吸掉不少异味。');
    // const inserted8 = await rag.add('手机电池保持在 20%–80%：不用每次都充满或用光，这样对锂电池寿命更好。');
    // const inserted9 = await rag.add('切洋葱不流泪：先把洋葱放冰箱冷藏十几分钟，再用锋利的刀切，刺激性气体会少很多。');
    // const inserted10 = await rag.add('蚊子包别抓：越抓越痒，还容易抓破感染。冷敷或涂止痒药膏效果更好。');
    const result = await rag.query(text);
    console.log(result);
}


main('香蕉怎么存放');
