import { createCover } from '../lib/covers.js';
import { stripHtml } from '../lib/utils.js';

const section = (title, html) => ({
  title,
  html,
  chars: stripHtml(html).length,
});

const flow = (title, blocks) => {
  const sections = blocks.map(([name, html], index) => ({
    ...section(name, html),
    id: `section-${index}`,
  }));
  return {
    sections,
    toc: sections.map((item, index) => ({ title: item.title, sectionIndex: index, level: 1 })),
    charCount: sections.reduce((sum, item) => sum + item.chars, 0),
  };
};

function progressAt(sections, sectionIndex) {
  const total = sections.reduce((sum, item) => sum + item.chars, 0);
  const before = sections.slice(0, sectionIndex).reduce((sum, item) => sum + item.chars, 0);
  return Math.min(0.96, Math.max(0, before / total));
}

function makeBook({
  id,
  title,
  author,
  category,
  palette,
  kicker,
  format = 'EPUB',
  description,
  blocks,
  startSection = 0,
  lastOpenedOffset = null,
  finished = false,
  bookmarks = [],
  sourceName,
}) {
  const flowData = flow(title, blocks);
  const progress = finished ? 1 : progressAt(flowData.sections, startSection);
  const locator = {
    sectionIndex: finished ? flowData.sections.length - 1 : startSection,
    pageIndex: 0,
    scrollTop: 0,
  };
  const cover = createCover({ title, author, palette, kicker, format });
  const enrichedBookmarks = bookmarks.map((bookmark, index) => ({
    id: `${id}-bookmark-${index + 1}`,
    chapter: flowData.sections[bookmark.sectionIndex]?.title || '',
    sectionIndex: bookmark.sectionIndex,
    pageIndex: 0,
    progress: progressAt(flowData.sections, bookmark.sectionIndex),
    excerpt: bookmark.excerpt,
    createdAt: Date.now() - (index + 1) * 86400000 * 2 - 3600000,
  }));
  return {
    meta: {
      id,
      title,
      author,
      category,
      description,
      cover,
      format,
      charCount: flowData.charCount,
      sectionCount: flowData.sections.length,
      addedAt: Date.now() - 86400000 * 40,
      lastOpenedAt: lastOpenedOffset == null ? null : Date.now() - lastOpenedOffset,
      progress,
      finished,
      bookmarks: enrichedBookmarks,
      locator,
      readingMinutes: Math.max(1, Math.round(flowData.charCount / 420)),
      sourceName: sourceName || `${title}.epub`,
      fileSize: null,
      kind: 'flow',
    },
    content: {
      kind: 'flow',
      sections: flowData.sections,
      toc: flowData.toc,
      sectionChars: flowData.sections.map((item) => item.chars),
    },
  };
}

const shanhai = makeBook({
  id: 'sample-shanhai',
  title: '山海之间',
  author: '林见鹿',
  category: '文学',
  palette: 'dune',
  kicker: 'YEJIAN ESSAYS',
  format: 'EPUB',
  description: '一本关于潮汐、山路与归途的散文集。写给所有在途中停驻过的人。',
  startSection: 2,
  lastOpenedOffset: 1000 * 60 * 16,
  sourceName: '山海之间.epub',
  bookmarks: [
    {
      sectionIndex: 1,
      excerpt: '山不说话，但它记得每一个走过的人。风把脚印填平，又把新的脚印留下。',
    },
  ],
  blocks: [
    [
      '潮汐来信',
      `<p>我第一次见到海，是在十二岁的夏天。那天的海并不蓝，反而像一块被反复揉皱的铅灰色绸缎。父亲把车停在海堤下面，说，到了。我推开车门，风立刻灌满我的衬衫，带着咸味和一种说不清的、属于远方的腥气。</p>
       <p>我沿着石阶往下走，鞋底踩过潮湿的苔藓。浪一层一层推上来，像有人在地平线之外，不紧不慢地翻着一本很厚的书。每一页都写满了，又每一页都被抹去。</p>
       <p>母亲没有下车。她坐在副驾驶上，把车窗摇下来一半，头发被风吹得贴在脸侧。很多年以后我才明白，有些人的一生都在岸上，而有些人的一生都在练习告别。那天她望着海，没有说一句话。</p>
       <p>后来我收到过很多信。有的从北方来，纸上有煤炉的味道；有的从更南边来，信封里夹着一片干枯的凤凰木叶。只有海从来不写信。它只是每天准时涨潮，把一些东西送上来，再把另一些东西带走。</p>
       <p>我在城里住了十年，窗子朝西。天气好的时候，能看见晚霞一直烧到楼群的尽头。我常常在那样的时刻想起那片灰色的海，想起父亲说“到了”时那种奇怪的、近乎郑重的语气。好像抵达并不是终点，而是允许自己停下来的一个借口。</p>
       <p>今年夏天我又去了一次。海堤还在，石阶被海水磨得更滑。卖贝壳风铃的老人换了面孔，风铃的声音却和记忆里一模一样。我站了很久，直到潮水漫过脚背，才发觉自己一直在等一封信——等海告诉我，这些年它有没有替我保存什么。</p>
       <p>它什么也没说。它只是把一枚白色的、被浪磨得很薄的贝壳，轻轻推到我的脚边。</p>`,
    ],
    [
      '山中来客',
      `<p>山里的雨来得没有预兆。上午还是晴天，午后云就从谷底升起来，像一锅慢慢煮沸的牛奶。我借住在半山的一间木屋里，屋顶是旧瓦，雨落在上面，声音密而轻，像无数细小的脚步从很远的地方赶来。</p>
       <p>屋子的主人姓陈，六十多岁，话不多。他每天清晨上山，傍晚回来，背篓里有时是菌子，有时是一把刚挖的笋。他从不问我为什么住在这里，也不问我什么时候走。我们坐在廊下喝茶，看雾从对面的山腰一寸一寸爬过来。</p>
       <p>“城里人喜欢问山有什么意义。”有一天他忽然说，“山不说话，但它记得每一个走过的人。风把脚印填平，又把新的脚印留下。”</p>
       <p>我问他在这里住了多久。他想了想，说，记不清了。年轻时也出去过，在码头扛过包，在工厂守过夜。后来母亲病了，他回来，就再没走。“人年轻的时候总觉得远方有个答案，”他把茶碗放下，“回来才知道，问题本身会老。”</p>
       <p>那晚雨停了。云散开一条缝，月亮挂在松树后面，光落下来，像一层很薄的霜。我听见屋后有动物踩过落叶，窸窸窣窣，走几步，停一下。陈叔说，是麂子，常来，不伤人。</p>
       <p>我在山上住了十七天。离开那天，陈叔送我到路口，递给我一包晒干的笋。他说，路滑，慢点走。我走出很远，回头，他还站在那里，像山的一部分。</p>
       <p>后来我常常想，所谓故乡，也许并不是一个具体的地方。它只是有一些人，愿意站在路口，看你走远。</p>`,
    ],
    [
      '雾中灯塔',
      `<p>灯塔在岛的北端，白色，塔身有一道生锈的裂缝。守塔人姓周，七十三岁，耳朵不太好，说话声音很大，像在跟海争辩。</p>
       <p>“现在都是自动的了，”他指着塔顶的灯，“不用人守。可我还是每天上来擦一遍。玻璃脏了，光就出不去。”</p>
       <p>我跟着他爬上旋转的铁梯。每一级都窄，扶手冰凉。塔顶的风比下面大得多，能把人的话吹散。周叔把灯罩打开，用一块麂皮慢慢擦，动作像在给一个熟睡的孩子掖被角。</p>
       <p>他说他在这座岛上守了四十年。年轻时有一艘船在雾里触礁，船上七个人，只救回来两个。“那天雾很大，灯也亮着，”他说，“可他们没看见。”他把麂皮叠好，放进口袋，“后来我就想，灯亮不亮是一回事，有没有人愿意一直亮着，是另一回事。”</p>
       <p>我们在塔上待到日落。海面先是银色，然后变成铜色，最后暗下去，只剩灯的光，一圈一圈扫过水面。周叔说，你看，它每转一圈，就替所有回不了家的人，多看一眼。</p>
       <p>下塔的时候，他走在前面，手电筒的光在铁梯上晃。我忽然觉得，那束光也是灯塔的一部分。</p>`,
    ],
    [
      '岛屿的背面',
      `<p>岛不大，骑自行车一个小时就能绕一圈。游客都集中在南面的沙滩，北面是礁石、废弃的养殖场和一大片没人打理的木麻黄。我用了三天时间，把北面走了个遍。</p>
       <p>礁石缝里有寄居蟹，背着比自己大一圈的壳，慌慌张张地横着走。潮池里有一种很小的鱼，透明得能看见骨头。退潮后的海藻贴在石头上，太阳一晒，散发出浓重的咸腥味。这些都不在旅游手册里，却让我觉得，自己终于看见了这座岛本来的样子。</p>
       <p>废弃的养殖场水泥池里积着雨水，池壁上长满青苔。一间平房的门虚掩着，里面剩下一张木桌、一个搪瓷缸和墙上一张褪色的明星海报。桌上有一本翻开的账本，最后一页停在二〇〇九年十一月。字迹很潦草，记着饲料、柴油、人工，最后一行写着：明天降温，记得加网。</p>
       <p>我在那间屋子里站了很久。想象一个从未见过的人，在十几年前的某个夜里，就着昏黄的灯写这些数字，窗外是同一片海。他后来去了哪里？养殖场为什么关了？那批鱼苗有没有熬过那个冬天？没有人能回答。</p>
       <p>离开时我把门重新掩好。风从门缝里灌进去，账本翻了一页，又合上。</p>
       <p>每座岛都有背面。人也是。我们总把最平整的一面朝向别人，把长满青苔、堆着旧物的一面留给自己。可正是那一面，藏着一个人真正活过的证据。</p>`,
    ],
    [
      '归途',
      `<p>回程的船是下午四点半。甲板上堆着渔网、泡沫箱和一筐还在动的螃蟹。一个穿校服的女孩趴在栏杆上写作业，浪把船晃一下，她的笔就歪一下，她也不恼，用橡皮擦掉重写。</p>
       <p>我坐在船尾，看岛一点一点变小。先是北面的灯塔看不见了，然后是山，最后整座岛变成海平线上一个模糊的墨点。太阳落下去，云被烧成一大片橘红色，风里有柴油味，也有海的味道。</p>
       <p>手机有了信号。消息一条一条跳出来，工作群、快递、水电费提醒。那个在岛上走了三天的我，好像被留在了岸上，现在坐在这里的是另一个我，一个需要回复“收到”的人。</p>
       <p>可我并不觉得难过。人大概就是这样的：需要一些远离的时刻，才能重新回到生活里。就像海需要退潮，山需要起雾，我们需要在某个没有信号的地方，确认自己还会被一阵风打动。</p>
       <p>船靠岸时，天已经全黑了。码头的灯一盏一盏亮起来，接客的人举着牌子，卖烤肠的小摊冒着白烟。我背着包往车站走，口袋里那枚白贝壳轻轻碰着钥匙，发出很细的声响。</p>
       <p>我知道明天醒来，一切照旧。但我也知道，有些东西不一样了。海还在那里，山还在那里。它们不说话，只是等着。等下一次，我带着新的问题，再一次抵达。</p>`,
    ],
  ],
});

const changye = makeBook({
  id: 'sample-changye',
  title: '长夜将尽',
  author: '周未',
  category: '小说',
  palette: 'midnight',
  kicker: 'A NOVEL',
  description: '末班车、便利店与一场漫长的夜。两个陌生人在城市将醒未醒时，交换了各自的人生。',
  startSection: 1,
  lastOpenedOffset: 1000 * 60 * 60 * 2,
  sourceName: '长夜将尽.epub',
  bookmarks: [
    {
      sectionIndex: 1,
      excerpt: '凌晨两点的便利店像一座小小的岛，亮着，温暖着，收留所有暂时不想回家的人。',
    },
  ],
  blocks: [
    [
      '第一章 · 末班车',
      `<p>林晚坐上末班车的时候，车厢里只剩下三个人：她自己，一个抱着行李箱打瞌睡的男人，还有坐在最后一排、戴着耳机的少年。</p>
       <p>车窗外，城市的灯一盏一盏往后退。商场关门了，写字楼只剩下零星几格亮着，像谁在黑纸上戳了几个洞。林晚把额头贴在玻璃上，冰凉的触感让她清醒了一点。</p>
       <p>她刚刚结束一场并不体面的告别。对方说，我们都需要冷静一下。她点头，说好。然后她收拾了一个行李箱，在楼下站了十分钟，发现自己没有地方可去。</p>
       <p>出租车太贵，酒店太陌生，朋友家太晚了。她打开地图，看见这条公交线路的终点站叫“望江路”，离她租的房子还有两公里。她想，那就先坐到终点吧。</p>
       <p>车过江的时候，桥上的灯连成两条发亮的线。林晚忽然想起小时候，父亲带她坐夜班火车。她问，火车要开到哪里去？父亲说，开到天亮。</p>
       <p>那时候她觉得这是一句很浪漫的话。现在她才知道，天亮并不难，难的是在天亮之前，找到一个可以坐下来的地方。</p>`,
    ],
    [
      '第二章 · 便利店的光',
      `<p>凌晨两点的便利店像一座小小的岛，亮着，温暖着，收留所有暂时不想回家的人。</p>
       <p>林晚买了一瓶热牛奶，坐在靠窗的位置。店里在放一首很老的粤语歌，收银台后面的男孩跟着哼，调子跑得很远。他看起来不到二十岁，头发染成不太成功的亚麻色，制服袖子卷到手肘。</p>
       <p>“要加热吗？”他问。林晚点头。微波炉嗡嗡响，蓝色的光转啊转，照着他的侧脸。他忽然说：“你今天是不是不太开心？”</p>
       <p>林晚愣了一下，说，有那么明显吗。他说，你进门的时候没有看货架，直接走到最后一排，像在找一个没人看得到的地方。</p>
       <p>她笑了一下，说，你观察得挺仔细。男孩耸耸肩，说，夜班没什么事，就是看人。凌晨来买东西的人，大多有心事。</p>
       <p>他给自己也热了一份关东煮，坐在她对面。他说他白天在准备考试，想考去北方，学电影。母亲不同意，说学这个没出息。他就半夜出来打工，攒路费。“我也不知道自己能不能行，”他说，“但总得试一次。”</p>
       <p>林晚看着他，忽然有点羡慕。那种羡慕很轻，像一根针落在棉花上。她已经很久没有为一件事这样笃定过了。</p>
       <p>三点钟，少年背着书包进来，买了一个饭团和一瓶水。他坐在另一扇窗边，耳机没有摘。林晚想，每个人都在自己的夜里赶路，偶尔在同一个小店停一下，然后继续走。</p>`,
    ],
    [
      '第三章 · 天台',
      `<p>男孩下班是四点半。他说，你要不要上来坐坐，天台可以看到日出。林晚犹豫了一下，跟着他从后门上了楼。</p>
       <p>天台堆着空纸箱和废弃的冰柜，一角种着几盆蔫掉的薄荷。天还是深蓝色，东边有一线很淡的灰白。城市在下面呼吸，偶尔有早班的车驶过，声音传上来，显得很远。</p>
       <p>“我失恋了。”林晚说。这句话在夜里走了很久，终于找到一个出口。</p>
       <p>男孩没有问为什么，也没有说会好起来的。他只是把外套脱下来，铺在水泥台上，说，坐吧，还有二十分钟。风很凉，远处的高楼开始一盏一盏亮起来，像有人在依次唤醒它们。</p>
       <p>“我以前觉得，人生应该是一条一直在上升的线。”林晚说，“后来发现，它更像心电图，起起落落，只要还没变成一条直线，就说明还活着。”</p>
       <p>男孩笑起来，说，你这句话可以写进电影里。她说，那你要记得给我署名。</p>
       <p>天边的灰白渐渐变成浅橙，再变成一种很干净的金色。第一缕阳光落在对面玻璃幕墙上，整栋楼像被点燃了。林晚眯起眼，忽然觉得，那个在昨夜反复问自己“怎么办”的人，好像已经是上辈子的事了。</p>`,
    ],
    [
      '第四章 · 清晨',
      `<p>林晚回到家时，七点不到。楼道里有邻居煎鸡蛋的味道，楼下早点摊的蒸汽升得很高。她打开门，把行李箱放在玄关，没有收拾，先给自己烧了一壶水。</p>
       <p>她给公司发了消息，请了半天假。然后她坐在窗边，把昨晚剩下的半瓶牛奶喝完。阳光照在地板上，尘埃在光里慢慢地飘。</p>
       <p>手机屏幕亮了一下，是那个男孩发来的好友申请，备注写着：电影署名记得找我。她笑着点了通过。</p>
       <p>她打开备忘录，写下一行字：长夜将尽，天亮不是答案，但至少，天亮了。</p>
       <p>后来她搬家、换工作、去了几个城市。她再也没有见过那个便利店男孩，也再也没有坐过那趟末班车。但每当她加班到很晚，看见街边还亮着的便利店，就会想起那个凌晨。</p>
       <p>想起热牛奶，跑调的粤语歌，和天台上那一小片逐渐亮起来的天空。她总觉得，人之所以能够继续走下去，靠的并不是什么宏大的理由，而是这些微小的、在夜里替我们亮了一会儿的光。</p>`,
    ],
  ],
});

const wanwu = makeBook({
  id: 'sample-wanwu',
  title: '万物有灵',
  author: '苏木',
  category: '自然',
  palette: 'sage',
  kicker: 'NATURE NOTES',
  description: '从一棵树的年轮，到一条河流的改道。关于草木、飞鸟与四季的温柔观察。',
  lastOpenedOffset: null,
  sourceName: '万物有灵.epub',
  blocks: [
    [
      '一棵树的年轮',
      `<p>院子里那棵银杏，是祖父年轻时种下的。如今树干要两个人才能合抱，秋天落下叶子，能把半个院子铺成金色。</p>
       <p>有一年台风，它的主枝被劈断。我担心它活不成，祖父却只是把伤口修平，涂上泥，说，树比人想的结实。第二年春天，断口旁边冒出几簇新芽，叶子很小，颜色嫩得发亮。</p>
       <p>后来我读到，树的年轮会因为季节、雨水和光照而宽窄不一。干旱的年份，年轮窄得像一条线；雨水充足的年份，又会宽出许多。原来一棵树把它的每一年都写进了身体里，不声不响，也不遗漏。</p>
       <p>祖父去世那年，银杏没有结果。第二年却结得格外多，风一吹，果子噼里啪啦落在地上。母亲说，树有灵性。我知道那大概只是积蓄与气候的缘故，可我还是愿意相信，它用自己的方式，送了他一程。</p>
       <p>现在我每年秋天回去，都会在树下站一会儿。叶子落在肩上，很轻，像有人从很高的地方，拍了拍我。</p>`,
    ],
    [
      '苔藓',
      `<p>苔藓是最容易被忽略的植物。它不长在花圃里，也不开引人注目的花。它长在石阶的背面、老墙的根脚、溪水边一年四季晒不到太阳的地方。</p>
       <p>可如果你蹲下来，会发现苔藓其实是一座微缩的森林。细细的叶，密密的绒毛，水珠停在上面，像一盏盏透明的小灯。偶尔有极小的虫子从里面穿过，像一头野兽走过草原。</p>
       <p>我曾在一个雨后的清晨，花了半个小时看一片苔藓。阳光从树叶缝里漏下来，落在上面，亮一下，又暗一下。那一刻我忽然觉得，我们所谓“看见”，常常只是扫过。真正看见一样东西，需要时间，需要蹲下，需要允许自己变得很慢。</p>
       <p>苔藓不着急。它一年可能只长几毫米，却能把一块光秃秃的石头，慢慢变成一座有生命的岛。它教会我的事很简单：微小并不等于无用，缓慢也不等于停滞。</p>`,
    ],
    [
      '候鸟',
      `<p>每年十月，村口的芦苇荡会变得很热闹。白鹭、野鸭、还有一些我叫不出名字的鸟，从北方来，在这里停歇。它们会在浅水里站很久，像一群沉默的旅人。</p>
       <p>父亲年轻时打过鸟。后来不打了，改成每天傍晚去芦苇荡边坐一会儿，带一把玉米。他说，鸟记路，也记人。你对它好，它明年还会来。</p>
       <p>我不知道这是不是真的。但我确实见过一只腿上有环志的白鹭，连续三年来同一片水域。它总是站在最靠西的那根木桩上，黄昏时对着太阳梳理羽毛，像一个有固定座位的观众。</p>
       <p>候鸟的迁徙，是把自己交给一个看不见的坐标。它们没有地图，没有导航，只凭一种从祖先那里继承下来的、说不清的东西，飞越几千公里。想到这一点，我总觉得人类所谓的“方向感”，其实还很年轻。</p>`,
    ],
    [
      '雨的声音',
      `<p>雨落在不同的地方，有不同的声音。落在瓦上，是密的，像很多人在小声说话；落在铁皮棚上，是响的，像有人在敲一面不太准的鼓；落在树叶上，是软的，一层一层，像有人在远处翻书。</p>
       <p>小时候我最喜欢下雨。雨一大，就不用去田里帮忙。我可以躺在阁楼的竹席上，听雨从屋檐的缺口滴下来，落进下面的水缸，叮，叮，叮，间隔很均匀，像一只慢吞吞的钟。</p>
       <p>后来住进城里，雨声被车流声盖住。有时候下了一整夜，我第二天看新闻才知道。房子隔音太好，把世界挡在外面，也把一些本该听见的东西挡掉了。</p>
       <p>去年回老家，正赶上梅雨季。夜里醒来，听见雨还在下，屋檐下的水缸还在响。那一刻我忽然很安心，好像中间那些年并没有过去，我只是在阁楼上睡了一觉。</p>`,
    ],
    [
      '河流改道',
      `<p>村东那条河，小时候很宽。夏天我们赤脚蹚过去，水只到小腿。河滩上有大片的白茅，风一吹，像有人从远处推来一层一层的浪。</p>
       <p>后来上游修了水库，河水一年比一年少。再后来，河道改了，从村子的南边绕过去，留下一条干涸的旧河床，长满野草。我们小时候游泳的那个深潭，如今是一片玉米地。</p>
       <p>只有河边的几棵老柳树还在。它们的根扎在旧河岸上，年年发芽，柳条垂下来，离地面很近。风一吹，还是小时候的姿势。</p>
       <p>河流改道，村庄也跟着变了。有人搬走，有人回来盖新房。只有这些树不声不响，替我们记住了一条河原来的位置。它们像一些上了年纪的人，知道很多事，却不再说了。</p>
       <p>每次回去，我都会在柳树下坐一会儿。风从南边来，带着新河道的水汽。我闭上眼睛，还能听见旧河的水声。</p>`,
    ],
  ],
});

const xin = makeBook({
  id: 'sample-xin',
  title: '给时间的一封信',
  author: '沈青',
  category: '文学',
  palette: 'vermilion',
  kicker: 'LETTERS',
  description: '四封没有寄出的信，写给少年、夜晚、远方和十年后的自己。',
  finished: true,
  lastOpenedOffset: 1000 * 60 * 60 * 24 * 3,
  sourceName: '给时间的一封信.epub',
  bookmarks: [
    {
      sectionIndex: 2,
      excerpt: '所谓远方，不是地图上的某个点，而是你终于愿意出发的那一刻。',
    },
  ],
  blocks: [
    [
      '第一封 · 写给十七岁',
      `<p>你好。</p>
       <p>我不知道你现在在做什么。也许在晚自习的最后一排，把小说藏在课本下面；也许在操场上绕圈，假装散步，其实是在等一个人经过。</p>
       <p>我想告诉你，那些当时觉得过不去的坎，后来都过去了。成绩单、排名、一次没考好的试、一句没说出口的话，它们在你的人生里，最后都会变得很轻。轻到你甚至想不起具体的分数。</p>
       <p>但有一件事，我希望你记住：不要那么快学会“懂事”。懂事是一层很硬的壳，穿上它，别人会夸你，可你会慢慢听不见自己的声音。你可以任性一点，可以喜欢一些没用东西，可以在该哭的时候哭。</p>
       <p>还有，那个你觉得永远过不去的夏天，其实只有三个月。三个月以后，会有新的风、新的座位、新的人。你会长大，会离开，会去到一个更宽的世界。到那时你会明白，十七岁不是一个需要被拯救的年纪，它只是有点疼，但它很好。</p>
       <p>替我抱抱那时候的你。</p>`,
    ],
    [
      '第二封 · 写给失眠的夜',
      `<p>你又睡不着了。</p>
       <p>墙上的钟走到两点十七分，你翻了个身，枕头还是热的。手机屏幕亮起来，又暗下去。你想找个人说话，翻了翻通讯录，又觉得这个时间打扰谁都不合适。</p>
       <p>我想告诉你，没关系的。不是每一个夜晚都需要被填满。有些夜，就是用来醒着的。你可以起来喝一杯水，看看窗外，听听楼下有没有晚归的人。城市在夜里会露出另一张脸，安静，疲惫，但还在呼吸。</p>
       <p>那些让你睡不着的事，我一件一件替你想过了。它们大部分不会发生。剩下的小部分，即使发生了，你也能应付。你比自己以为的更有力气，只是一到夜里就忘了。</p>
       <p>天快亮的时候，你会困的。那时候再睡，哪怕只睡一个小时，也没关系。明天可以过得潦草一点。人不是机器，不需要每一天都满格运转。</p>
       <p>晚安。或者早安。</p>`,
    ],
    [
      '第三封 · 写给远方',
      `<p>远方是什么？</p>
       <p>小时候我以为，远方是火车窗外不断后退的电线杆，是地图上那些名字很好听的地方。后来我去了很多地方，发现远方其实没有想象中那么远。飞机三个小时，高铁五个小时，睡一觉就到了。</p>
       <p>可有些远方，一辈子也到不了。比如一个人的心里，比如一种你向往却说不清的生活。它们不在任何一张地图上，只能靠猜，靠走，靠一次次走错再回来。</p>
       <p>我现在慢慢明白，所谓远方，不是地图上的某个点，而是你终于愿意出发的那一刻。是你收拾好行李，关上门，明知道不会一帆风顺，还是决定去看一看。</p>
       <p>如果你正在犹豫，我想说，去吧。不是所有的出发都需要意义。有些路，只是为了让你知道，世界比你住的那条街大得多。</p>
       <p>记得带一件厚外套。远方也会冷。</p>`,
    ],
    [
      '第四封 · 写给十年后的你',
      `<p>展信安。</p>
       <p>写这封信的时候，我坐在窗边。外面在下雨，楼下有人在收衣服，动作很快。我不知道十年后的你，会在哪里读到这些字。也许在另一个城市，也许已经不再用纸写信。</p>
       <p>我想问你几个问题，又怕答案让你为难。所以还是说点别的吧。</p>
       <p>希望你还有一两样没有用的爱好。希望你还会为一场好看的晚霞停下来。希望你身边有一两个可以说真话的人，不必很多，一两个就够。希望你还记得怎么笑，不是礼貌的那种，是从心里跑出来的那种。</p>
       <p>如果这十年里，你失去了什么重要的人，我很难过。但请相信，爱不会因为告别而消失，它只是换了一种存在方式。你身上一定有他们的影子，在你说话的语气里，在你做某道菜的手法里，在你偶尔发愣的瞬间。</p>
       <p>如果这十年里，你没有成为很厉害的人，也没关系。你不需要向任何人证明什么。你已经很努力地活到了这里，这本身就值得一顿好吃的晚饭。</p>
       <p>就写到这里吧。雨小了，我要去收衣服了。</p>
       <p>祝好。</p>`,
    ],
  ],
});

const gatsby = makeBook({
  id: 'sample-gatsby',
  title: 'The Great Gatsby',
  author: 'F. Scott Fitzgerald',
  category: '经典',
  palette: 'deco',
  kicker: 'A NOVEL · 1925',
  format: 'EPUB',
  description: '“So we beat on, boats against the current, borne back ceaselessly into the past.” 节选。',
  startSection: 0,
  lastOpenedOffset: null,
  sourceName: 'The Great Gatsby.epub',
  blocks: [
    [
      'Chapter One',
      `<p>In my younger and more vulnerable years my father gave me some advice that I’ve been turning over in my mind ever since.</p>
       <p>“Whenever you feel like criticizing any one,” he told me, “just remember that all the people in this world haven’t had the advantages that you’ve had.”</p>
       <p>He didn’t say any more, but we’ve always been unusually communicative in a reserved way, and I understood that he meant a great deal more than that. In consequence, I’m inclined to reserve all judgments, a habit that has opened up many curious natures to me and also made me the victim of not a few veteran bores.</p>
       <p>And, after boasting this way of my tolerance, I come to the admission that it has a limit. Conduct may be founded on the hard rock or the wet marshes, but after a certain point I don’t care what it’s founded on. When I came back from the East last autumn I felt that I wanted the world to be in uniform and at a sort of moral attention forever; I wanted no more riotous excursions with privileged glimpses into the human heart.</p>
       <p>Only Gatsby, the man who gives his name to this book, was exempt from my reaction—Gatsby, who represented everything for which I have an unaffected scorn. If personality is an unbroken series of successful gestures, then there was something gorgeous about him, some heightened sensitivity to the promises of life, as if he were related to one of those intricate machines that register earthquakes ten thousand miles away.</p>
       <p>It was on a warm windy evening that I drove over to East Egg to see two old friends whom I scarcely knew at all. Their house was even more elaborate than I expected, a cheerful red-and-white Georgian Colonial mansion, overlooking the bay. The lawn started at the beach and ran toward the front door for a quarter of a mile, jumping over sun-dials and brick walks and burning gardens—finally when it reached the house drifting up the side in bright vines as though from the momentum of its run.</p>
       <p>“I’m glad to see you,” said Daisy. “Sit down.”</p>
       <p>I looked at her. She was an old friend of mine, and I had a faint impression that she had been very kind to me once. Her face was sad and lovely with bright things in it, bright eyes and a bright passionate mouth, but there was an excitement in her voice that men who had cared for her found difficult to forget: a singing compulsion, a whispered “Listen,” a promise that she had done gay, exciting things just a while since and that there were gay, exciting things hovering in the next hour.</p>
       <p>“You live in West Egg,” she remarked contemptuously. “I know somebody there.”</p>
       <p>“I don’t know a single—”</p>
       <p>“You must know Gatsby.”</p>
       <p>“Gatsby?” demanded Daisy. “What Gatsby?”</p>
       <p>Before I could reply that he was my neighbour, dinner was announced; wedging his tense arm imperatively under mine, Tom Buchanan compelled me from the room as though he were moving a checker to another square.</p>`,
    ],
    [
      'Chapter One · The Green Light',
      `<p>When I came home to West Egg that night I was afraid for a moment that my house was on fire. Two o’clock and the whole corner of the peninsula was blazing with light, which fell unreal on the shrubbery and made thin elongating glints upon the roadside wires. Turning a corner, I saw that it was Gatsby’s house, lit from tower to cellar.</p>
       <p>At first I thought it was another party, a wild rout that had resolved itself into “hide-and-go-seek” or “sardines-in-the-box” with all the house thrown open to the game. But there wasn’t a sound. Only wind in the trees, which blew the wires and made the lights go off and on again as if the house had winked into the darkness.</p>
       <p>I decided to call to him. Miss Baker had mentioned him at dinner, and that would do for an introduction. But I didn’t call to him, for he gave a sudden intimation that he was content to be alone—he stretched out his arms toward the dark water in a curious way, and, far as I was from him, I could have sworn he was trembling. Involuntarily I glanced seaward—and distinguished nothing except a single green light, minute and far away, that might have been the end of a dock.</p>
       <p>When I looked once more for Gatsby he had vanished, and I was alone again in the unquiet darkness.</p>
       <p>And so it happened that on a warm windy evening I drove over to East Egg to see two old friends whom I scarcely knew at all. Their house was even more elaborate than I expected... And I hope she’ll be a fool—that’s the best thing a girl can be in this world, a beautiful little fool.</p>`,
    ],
  ],
});

const tang = makeBook({
  id: 'sample-tang',
  title: '唐诗选',
  author: '张若虚 等',
  category: '经典',
  palette: 'ink',
  kicker: 'TANG POETRY',
  format: 'EPUB',
  description: '从春江花月夜到将进酒，一册适合慢慢读的唐诗选本。',
  startSection: 1,
  lastOpenedOffset: 1000 * 60 * 60 * 30,
  sourceName: '唐诗选.epub',
  blocks: [
    [
      '春江花月夜 · 张若虚',
      `<p class="poem">春江潮水连海平，<br/>海上明月共潮生。<br/>滟滟随波千万里，<br/>何处春江无月明。</p>
       <p class="poem">江流宛转绕芳甸，<br/>月照花林皆似霰。<br/>空里流霜不觉飞，<br/>汀上白沙看不见。</p>
       <p class="poem">江天一色无纤尘，<br/>皎皎空中孤月轮。<br/>江畔何人初见月？<br/>江月何年初照人？</p>
       <p class="poem">人生代代无穷已，<br/>江月年年望相似。<br/>不知江月待何人，<br/>但见长江送流水。</p>
       <p class="poem">白云一片去悠悠，<br/>青枫浦上不胜愁。<br/>谁家今夜扁舟子？<br/>何处相思明月楼？</p>
       <p class="poem">可怜楼上月徘徊，<br/>应照离人妆镜台。<br/>玉户帘中卷不去，<br/>捣衣砧上拂还来。</p>
       <p class="poem">此时相望不相闻，<br/>愿逐月华流照君。<br/>鸿雁长飞光不度，<br/>鱼龙潜跃水成文。</p>
       <p class="poem">昨夜闲潭梦落花，<br/>可怜春半不还家。<br/>江水流春去欲尽，<br/>江潭落月复西斜。</p>
       <p class="poem">斜月沉沉藏海雾，<br/>碣石潇湘无限路。<br/>不知乘月几人归，<br/>落月摇情满江树。</p>`,
    ],
    [
      '山居秋暝 · 王维',
      `<p class="poem">空山新雨后，天气晚来秋。<br/>明月松间照，清泉石上流。</p>
       <p class="poem">竹喧归浣女，莲动下渔舟。<br/>随意春芳歇，王孙自可留。</p>
       <h2>静夜思 · 李白</h2>
       <p class="poem">床前明月光，疑是地上霜。<br/>举头望明月，低头思故乡。</p>
       <h2>春望 · 杜甫</h2>
       <p class="poem">国破山河在，城春草木深。<br/>感时花溅泪，恨别鸟惊心。</p>
       <p class="poem">烽火连三月，家书抵万金。<br/>白头搔更短，浑欲不胜簪。</p>`,
    ],
    [
      '将进酒 · 李白',
      `<p class="poem">君不见黄河之水天上来，<br/>奔流到海不复回。<br/>君不见高堂明镜悲白发，<br/>朝如青丝暮成雪。</p>
       <p class="poem">人生得意须尽欢，<br/>莫使金樽空对月。<br/>天生我材必有用，<br/>千金散尽还复来。</p>
       <p class="poem">烹羊宰牛且为乐，<br/>会须一饮三百杯。<br/>岑夫子，丹丘生，<br/>将进酒，杯莫停。</p>
       <p class="poem">与君歌一曲，<br/>请君为我倾耳听。<br/>钟鼓馔玉不足贵，<br/>但愿长醉不复醒。</p>
       <p class="poem">古来圣贤皆寂寞，<br/>惟有饮者留其名。<br/>陈王昔时宴平乐，<br/>斗酒十千恣欢谑。</p>
       <p class="poem">主人何为言少钱，<br/>径须沽取对君酌。<br/>五花马，千金裘，<br/>呼儿将出换美酒，<br/>与尔同销万古愁。</p>
       <h2>登高 · 杜甫</h2>
       <p class="poem">风急天高猿啸哀，渚清沙白鸟飞回。<br/>无边落木萧萧下，不尽长江滚滚来。</p>
       <p class="poem">万里悲秋常作客，百年多病独登台。<br/>艰难苦恨繁霜鬓，潦倒新停浊酒杯。</p>`,
    ],
    [
      '琵琶行（节选） · 白居易',
      `<p class="poem">浔阳江头夜送客，枫叶荻花秋瑟瑟。<br/>主人下马客在船，举酒欲饮无管弦。</p>
       <p class="poem">醉不成欢惨将别，别时茫茫江浸月。<br/>忽闻水上琵琶声，主人忘归客不发。</p>
       <p class="poem">寻声暗问弹者谁，琵琶声停欲语迟。<br/>移船相近邀相见，添酒回灯重开宴。</p>
       <p class="poem">千呼万唤始出来，犹抱琵琶半遮面。<br/>转轴拨弦三两声，未成曲调先有情。</p>
       <p class="poem">大弦嘈嘈如急雨，小弦切切如私语。<br/>嘈嘈切切错杂弹，大珠小珠落玉盘。</p>
       <p class="poem">间关莺语花底滑，幽咽泉流冰下难。<br/>冰泉冷涩弦凝绝，凝绝不通声暂歇。</p>
       <p class="poem">别有幽愁暗恨生，此时无声胜有声。<br/>银瓶乍破水浆迸，铁骑突出刀枪鸣。</p>
       <p class="poem">曲终收拨当心画，四弦一声如裂帛。<br/>东船西舫悄无言，唯见江心秋月白。</p>`,
    ],
  ],
});

export const SEED_VERSION = 3;

export const SAMPLE_BOOKS = [shanhai, changye, wanwu, xin, gatsby, tang];
