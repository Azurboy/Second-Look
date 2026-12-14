"""Create portable community contributions from published numeric and literary extracts."""
import csv,io,re,json,sys
from pathlib import Path
from urllib.parse import quote
src=Path(sys.argv[1])
root=Path(__file__).resolve().parents[2]
out=root/'catalog'/'additions'
out.mkdir(parents=True,exist_ok=True)
links={k:(f,h) for k,f,h in list(csv.reader((src/'links.tsv').open(),delimiter='\t'))}
txt=lambda k:(src/'cache'/k).read_text()
art="文学艺术";soc="历史社会";phys="地球环境";tech="科技传播"
def make(id,name,group,org,period,fields,units,rows,question,method,caution,credit,page,direct,plate=21,index=-1,brief=""):
 fields=fields.split(); units=units.split('|')
 assert len(fields)==len(units)
 cleaned=[[str(v).replace(',','，').replace('\n',' ').strip() for v in r] for r in rows]
 assert all(len(r)==len(fields) for r in cleaned)
 m=dict(id=id,name=name,group=group,org=org,period=period,fields=fields,units=units,brief=brief or name+'，保留来源中的有效观测及分组。',question=question,steps=method,caution=caution,credit=credit,page=page,direct=direct,plate=plate,plot=fields[index])
 (out/(id+'.json')).write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
 with open(out/(id+'.csv'),'w') as f:csv.writer(f,lineterminator='\n').writerows([fields]+cleaned)
for file,title,slug,period,question in [
('诗经/shijing.json','《诗经》','shijing','先秦','《诗经》中，哪一部分重复整句最多？'),
('楚辞/chuci.json','《楚辞》','chuci','先秦至汉','篇幅越长，反复出现的句子越多吗？'),
('论语/lunyu.json','《论语》','lunyu','先秦','《论语》哪一篇的平均段落最长？'),
('全唐诗/poet.tang.0.json','唐诗','tang','唐代','唐诗样本里，五字句和七字句谁更常见？'),
('宋词/ci.song.0.json','宋词','song','宋代','同一个词牌，字数能相差多少？'),
('元曲/yuanqu.json','元曲','yuan','元代','元曲中，句子长短的差异和篇幅有关吗？')]:
 a=json.loads(txt(file.split('/')[1]));rows=[]
 for i,r in enumerate(a):
  ps=r.get('content') or r.get('paragraphs') or []
  lines=[s for p in ps for l in re.split('[，。？！；、：]',p) if (s:=re.sub('[^一-鿿]','',l))]
  if not lines:continue
  grp=r.get('rhythmic') or r.get('chapter') or r.get('section') or r.get('author') or '佚名'
  ll=list(map(len,lines))
  rows.append([i+1,grp,len(ps),len(ll),ll.count(5),ll.count(7),len(ll)-len(set(lines)),max(ll)-min(ll),sum(ll)])
 make(slug,title+'句式与篇幅',art,'中华古典文库',period,'id group paragraphs lines five seven repeats spread chars','原表序号|篇章、作者或词牌|原文段落数|标点分句数|五字句数|七字句数|重复句数，扣除首次|最长与最短句字数差|汉字总数',rows,question,'对照各组样本量，比较字数和句长分布。分别按篇等权和按句等权计算，列出最影响结论的原表序号。','原文断句、异体字、归属及版本会影响统计。按标点切句，只计基本汉字，不可推断所有存世作品。','chinese-poetry · '+file,'https://github.com/chinese-poetry/chinese-poetry','https://raw.githubusercontent.com/chinese-poetry/chinese-poetry/master/'+quote(file),21,-1,('使用第一卷文件中的 1,000 条记录。' if slug in ['song','tang'] else '')+'由古籍电子文本逐条计算。group 对应'+{'song':'词牌','tang':'作者','yuan':'作者','shijing':'风、雅、颂等篇章','chuci':'分卷','lunyu':'篇章'}[slug]+'。')
for k,slug,title,year,n in [('11','alice','《爱丽丝梦游仙境》','1865',12),('2701','moby','《白鲸》','1851',135)]:
 s=txt(k).split('*** END OF')[0]
 heads=list(re.finditer(r'(?m)^CHAPTER ([IVXLC0-9]+)\..*$',s))[-n:]
 assert len(heads)==n
 rows=[]
 for i,h in enumerate(heads):
  t=s[h.end():heads[i+1].start() if i+1<n else len(s)]
  if k=='2701':t=t.split('EPILOGUE')[0]
  words=re.findall("[a-z]+",t.lower());rows.append([i+1,len(words),len(set(words)),t.count('?'),t.count('!')])
 make(slug,title+'章节用词',art,'Project Gutenberg',year,'chapter words types questions exclamations','章节|英文词元数|不同词形数|问号数|叹号数',rows,title+('里，爱丽丝的故事越往后问号越多吗？' if k=='11' else '的长章节里，感叹号也更密集吗？'),'换算每千词标点频率，比较前后半部，再排除最短的两章。','采用电子版章标题分割，英文连续字母算一个词。标点不等于对话次数。','Project Gutenberg eBook #'+k,'https://www.gutenberg.org/ebooks/'+k,'https://www.gutenberg.org/cache/epub/'+k+'/pg'+k+'.txt',0 if k=='2701' else 21,1,'从英文原文提取各章统计量，不含目录。')
def extract(k,slug,name,grp,period,cols,fields,units,q,step,bias,plate=21,idx=-1,transform=None):
 direct,page=links[k];origin=direct.split('/csv/')[1].split('/')[0]
 raw=list(csv.reader((src/(k+'.csv')).open()))[1:]
 rows=[transform(r) if transform else [r[i] for i in cols] for r in raw]
 make(slug,name,grp,origin,period,fields,units,rows,q,step,bias,origin+' · '+k+' · Rdatasets, Vincent Arel-Bundock',page,direct,plate,idx)
extract('ShakeWords','bard','莎士比亚词频',art,'文集统计',[1,2],'occurrences types','单词出现次数|具有该频次的不同词形数','莎士比亚有多少词只用过一次？','比较只出现一次和两次的词形数。计算表内低频词的占比。','表只收录出现一至一百次的词，不是全集的全部词形。')
extract('moma','moma','纽约现代艺术博物馆馆藏',art,'1929–2020',[8,9,10,11],'department works first last','部门|作品计数|最早入藏年|最晚入藏年','哪些部门会在几十年后再次收藏同一人的作品？','以艺术家为单位，比较各部门首末入藏年相距超过二十年的比例。','仅含入藏记录，不能视作创作年份。最后入藏时间受截尾影响。',26,1)
extract('bechdel','bechdel','电影中的女性对话',art,'1970–2013',[1,2,6,7,11,12],'year imdb outcome pass budget gross','年份|影片编号|编码结果|测试结果|预算，2013美元|本土票房，2013美元','电影预算越大，越容易通过贝克德尔测试吗？','按十年和预算分位分组，比较通过率和区间估计。','人工编码有分歧。样本电影不代表市场全体。',21,0)
extract('movies','film','影评与电影票房',art,'2003',[2,3,4,5],'genre score rating gross','类型|影评分|电影分级|票房，百万美元','好评能预测卖座吗？','比较合并与各类型内的秩相关。','样本仅覆盖一年，缺少发行规模。',21,1)
extract('MusicTime','tempo','音乐与时间感',art,'实验记录',[2,5,4,6],'subject condition estimate error','匿名编号|音乐条件|估计秒数|误差秒数','换一首音乐，45 秒会感觉更长吗？','按被试配对比较条件间误差，报告有效对数。','重复测量，不能把每行当作独立的人。',23,2)
extract('spotify','songs','流行音乐声学特征',art,'曲目样本',[10,4,12,13,15,22,23],'genre popularity dance energy loudness bpm duration','流派|流行度|舞动性得分|能量得分|响度，dB|每分钟拍数|时长，毫秒','节拍越快，歌曲就越适合跳舞吗？','分流派计算节拍与舞动性秩相关，复查极端速度。','平台的算法评分不等于个人感受。',23,5)
def chart(r):
 v=[int(a) for a in r[4:] if a.isdigit()]
 return [r[0],r[3],v[0],min(v),v.index(min(v))+1,len(v)]
extract('billboard','billboard','美国单曲榜走势',art,'2000',[],'id entered debut peak peak_index weeks','曲目编号|上榜日期|首周名次|最佳名次|最佳名次首次出现的有效周序|上榜周数','首周就进前四十的歌，留榜更久吗？','比较首周前四十名和其他单曲的留榜周数中位数，再按最佳名次分层。','空周不计，名次数值越低越好。',23,5,chart)
extract('allbacks','books','纸书的体积与重量',art,'实物测量',[4,1,2,3],'cover volume area weight','封面类型|体积，立方厘米|面积，平方厘米|重量，克','同样大小的书，精装重多少？','比较同体积区间内的重量与密度，逐本剔除。','样本仅十五本。')
extract('Titanicp','titanic','泰坦尼克号乘客记录',soc,'1912',[1,2,3,4],'class survival sex age','舱位|生还情况|记录性别|年龄，年','分年龄看，舱位和生还率的关系还在吗？','按舱位和年龄层列联，单列年龄未知者。','不含船员，年龄缺失可能不随机。',20)
for k,slug,country,year,cols in [('Glass','glass','英国','1954 文献',[1,2,3]),('Hauser79','hauser','美国','1979 文献',[2,1,3]),('occupationalStatus','occupations','英国八级','历史调查',[1,2,3])]:
 extract(k,slug,country+'代际职业流动',soc,year,cols,'father son count','父辈职业组|子辈职业组|频数','哪一组子辈最常留在父辈的职业组？','按父辈职业计算行百分比，再对比边际分布下的预期比例。','样本限父子配对，职业分类有历史局限。',25)
extract('UCBAdmissions','berkeley','伯克利研究生招生',soc,'1973',[1,2,3,4],'admission sex department count','录取情况|登记性别|院系代号|人数','把六个系分开看，录取率的差距会反转吗？','按人数加权，比较汇总与分院系录取率，报告方向反转的院系数。','只涵盖六个院系。申请选择与录取标准都可能影响结果。',18)
extract('AustralianElections','australia','澳大利亚众议院选举',soc,'1949–2016',[1,2,4,8],'date seats labor_seats labor_vote','日期|总席位|工党席位|工党得票百分比','哪一届的席位比例最偏离得票率？','计算工党席位百分比减得票百分比并排序。','选区与选举规则随时间变化。',26,3)
extract('presidentialElections','election','美国总统选举州级得票',soc,'1932–2016',[1,3,2],'state year vote','州或特区|年份|民主党候选人得票百分比','同一个州连续两届的得票变化最多有多大？','按州比较相邻四年的变化，列出分位数。','州均值不等于全国得票率。',26)
extract('USJudgeRatings','judges','律师对法官的评分',soc,'1977 文献',[1,2,3,9,10,12],'contacts integrity demeanor oral written retention','接触频率|正直|举止|口头裁决|书面裁决|留任意愿','口头和书面裁决，哪项评分更接近留任意愿？','比较两组相关系数，逐个去掉极端值。','评分可能有共同评价偏差。',19)
extract('presidents','approval','美国总统季度支持率',soc,'1945–1974',[1,2],'year rating','十进制年份|支持率，百分比','相邻季度的支持率，哪段时间波动最大？','按十进制年份排序，比较连续四季的极差。','保留缺失季度，不跨缺口连接。',26)
extract('discoveries','inventions','年鉴里的科学发现',tech,'1860–1959',[1,2],'year count','年份|年鉴条目数','哪一个十年在年鉴中留下的发明最多？','按十年和滚动十年分别统计条目数。','收录标准有编辑偏好，不等于创新数量。')
extract('EquationCitations','equations','论文中的公式与引用',tech,'1998',[1,5,6,7,8,9,10],'journal pages equations main appendix citations self','期刊|页数|公式数|正文公式数|附录公式数|引用次数|自引次数','公式放在附录还是正文，引用情况有差别吗？','分期刊比较每页公式数与非自引次数的相关性。','数学密度可能反映选题差异。',21,5)
extract('PhDPublications','phd','博士生的论文产出',tech,'历史调查',[1,5,6],'articles prestige mentor','最后三年论文数|院系声望|导师论文数','导师发文多，学生零发文的比例更低吗？','按导师发文量分组，比较零值比例。','样本限特定专业，不能推断导师效应。',18,0)
extract('rock','rocks','岩石孔隙形态',phys,'岩样测量',[1,2,3,4],'area perimeter shape permeability','面积，像素|周长，像素|形态指数|渗透率，毫达西','孔隙周长相近的岩石，渗透率相差多大？','按周长分箱，比较渗透率对数范围。','同一岩芯可能有多个截面。',3)
extract('islands','islands','世界陆块面积',phys,'1975 年鉴',[0,1],'name area','陆块|面积，千平方英里','去掉各大洲后，面积排序曲线会怎样变？','绘制双对数排名关系，比较两次拟合。','包含大陆和岛屿，有最低面积门槛。',5)
extract('quakes','fiji','斐济附近地震',phys,'历史目录',[1,2,3,4,5],'latitude longitude depth magnitude stations','纬度|经度|深度，公里|震级|台站数','浅震和深震的震级分布相同吗？','按深度分层，使用直方图和分位数比较。','目录受检测能力影响。',13,2)
extract('rivers','rivers','北美主要河流长度','海洋水文','1975 年鉴',[0,1],'id length','记录号|长度，英里','最长的十条河流会把平均值拉高多少？','比较全样本均值、中位数和截尾均值。','主要河流的定义带有筛选偏好。',7)
extract('airquality','ozone','纽约空气与天气','气候气象','1973',[5,6,1,2,3,4],'month day ozone radiation wind temp','月份|日期|臭氧，ppb|辐射，兰利|风速，英里每小时|气温，华氏度','强风天的臭氧浓度更低吗？','按月份和气温分层比较风速与臭氧分布。','臭氧和辐射存在缺失。',31,2)
extract('nottem','castle','诺丁汉城堡气温','气候气象','1920–1939',[1,2],'year temp','十进制年份|气温，华氏度','哪一个月的年际波动最大？','还原月份，计算月际标准差与四分位距。','小样本，不能外推长期气候变化。',31)
extract('UKgas','gas','英国季度燃气消费','能源交通','1960–1986',[1,2],'year gas','十进制年份|百万撒姆','冬夏用气量的差距逐年变大了吗？','比较每年第一与第三季度的差值和比值。','能源结构发生过变化。',22)
extract('Seatbelts','seatbelts','英国道路安全记录','能源交通','1969–1984',[0,2,5,8],'month drivers km law','1969年1月起月序|驾驶员死伤人数|行驶里程，原表单位|法规生效标记','按行驶里程折算后，驾驶员死伤率如何变化？','算每里程死伤人数，按相同月份比较法规前后。','其他道路安全措施可能同时变化。',27,1)
src=src/'ext'
links={k:(f,h) for k,f,h in list(csv.reader((src/'links.tsv').open(),delimiter='\t'))}
sport="体育竞技";energy="能源交通";eco="生物生态";edu="教育文化";city="城市社会";ag="农业食物";econ="经济贸易";clim="气候气象"
extract('basketball','wnba','女子职业篮球联赛',sport,'2019',[5,7,9,24,25,30],'team games minutes rebounds assists points','队伍|场次|场均分钟|场均篮板|场均助攻|场均得分','按上场时间调整后，得分排名最多能变几位？','比较场均得分与每 36 分钟得分排名差，限制最低出场数再算。','低出场时间会放大比率波动。',25)
extract('SwimRecords','swim','百米游泳世界纪录',sport,'1905–2004',[1,3,2],'year sex time','年份|组别|用时，秒','游快一秒，过去要几年，现在要几年？','分组比较前后两个时期的纪录进步幅度与时间间隔。','某些年份有多次破纪录，泳池标准可能变化。',7)
extract('tennis_events_time','tennis','网球赛场与每分用时',sport,'多届赛事',[2,4,5,3],'surface start end extra','场地|起始年|结束年|每分额外秒数','红土场每一分真的更长吗？','比较不同场地的中位用时增量，限制在同一年代内复查。','数据为赛事层面的汇总。',27)
extract('tennis_serve_time','serve','网球发球间隔',sport,'2015',[7,5,6,4,2],'date set game score seconds','日期|盘序|局序|局内比分|间隔秒数','打到平分时，下一球会等得更久吗？','对照平分和其他比分的发球间隔，按盘分层。','同一场内各分相关，不能视作独立试验。',27)
extract('climbers_sub','summit','喜马拉雅登山记录',sport,'1978–2019',[3,5,6,13,23,12],'peak year season success height highest','山峰代码|年份|季节|是否登顶|山峰海拔，米|最高到达海拔，米','同一座山，春秋登顶比例有多大差距？','选两季均有足够样本的山峰，报告分期登顶比例和样本数。','子样本有选择偏差，一次远征中的成员并不独立。',3)
extract('elo_blatter','football','各地足球队等级分',sport,'1998–2015',[1,4,2,3],'country confederation elo98 elo15','国家或地区|足联|1998年等级分|2015年等级分','十七年后，哪个足联内部的差距缩小了？','分别计算两年的四分位距及绝对中位差，剔除缺测队伍。','队伍构成和参赛机会影响评分。',5)
extract('chess_transfers','chess','国际象棋转会',sport,'2000–2017',[4,3,5],'origin destination date','原协会|新协会|变更年份','棋手转会的主要方向发生过变化吗？','按五年聚合转入、转出并比较净额，标记不完整年份。','登记协会变更不一定表示迁居。',19,2,lambda r:[r[4],r[3],r[5][:4]])
extract('coffee_ratings','coffee','咖啡豆杯测记录',ag,'产区样本',[5,8,11,13,14,17,27],'origin altitude species process aroma acidity score','产地|平均海拔，米|品种组|处理方式|香气评分|酸度评分|杯测总分','高海拔的咖啡，酸度评分也更高吗？','按产地和品种组计算秩相关，核对异常海拔与缺测。','专业送评样本无法代表所有产区。',9,5)
extract('npk','peas','豌豆田间试验',ag,'分区试验',[1,2,3,4,5],'block nitrogen phosphate potassium yield','地块|施氮标记|施磷标记|施钾标记|产量，原表单位','同一种处理在六个区组里方向一致吗？','按区组估计施氮和对照的平均产量差，报告无法独立识别的交互项。','分数因子设计，不能独立估计所有交互作用。',15)
extract('PlantGrowth','plant','植物干重试验',eco,'实验记录',[2,1],'group weight','处理组|干重，原表单位','两种处理相对对照的干重差异方向一致吗？','比较组均值和中位数，用重抽样估计差异区间。','每组只有十个观测。',9)
extract('iris','iris','鸢尾花形态测量',eco,'历史标本',[5,1,2,3,4],'species sepal_length sepal_width petal_length petal_width','种名|萼长，厘米|萼宽，厘米|花瓣长，厘米|花瓣宽，厘米','只量花瓣宽度，能区分哪些鸢尾花？','比较物种之间的取值重叠区间，再对照萼宽。','每个物种的抽样数量固定。',2)
extract('beav1','beaver','河狸体温与活动',eco,'连续观测',[1,2,4,3],'day time active temp','观测日序|时分|活动状态|体温，摄氏度','活动开始前后，体温是先升还是后升？','按日期时分排序，找活动状态转换点，比较前后连续记录。','仅一只河狸，时间序列具有自相关。',9)
extract('mammals','mammals','哺乳动物体重与脑重',eco,'物种样本',[1,2,3],'species body brain','物种|体重，千克|脑重，克','体重翻倍，脑重会跟着翻倍吗？','用双对数回归估计斜率，分别剔除最大和最小物种。','物种有共同祖先，不是独立样本。',0)
extract('crabs','crabs','海蟹甲壳形态','海洋水文','实物测量',[1,2,4,5,6,7,8],'species sex front rear length width depth','颜色组|性别|额叶宽，毫米|后缘宽，毫米|甲长，毫米|甲宽，毫米|体高，毫米','同样的甲长，两组海蟹的甲宽有差异吗？','按性别分层，在甲长重叠区间比较宽长比。','颜色和性别按组平衡抽样。',29,5)
extract('hurricNamed','hurricanes','美国沿海飓风记录',clim,'1950–2012',[1,2,3,4,5],'name year wind pressure landfalls','名称|年份|持续风速，英里每小时|气压，毫巴|登陆次数','气压最低的飓风，风速也最大吗？','按风速和气压分别排名，比较前十名的重合程度。','早年观测条件与现代不同。',22,2)
extract('precip','rainfall','美国七十座城市降水',clim,'1941–1970',[0,1],'id rain','观测序号|年平均降水，英寸','最湿和最干的城市相差多少倍？','比较全距与十分位比，检查异常极值。','为三十年平均，不反映单年变化。',31)
extract('pressure','mercury','温度与汞蒸气压',tech,'物理测量',[1,2],'temperature pressure','摄氏温度|蒸气压，毫米汞柱','温度每升二十度，蒸气压都按同一倍数增长吗？','比较相邻比率，再对照绝对温度倒数和对数压力的拟合。','测量区间有限，不向外推断。',24)
extract('warpbreaks','loom','织机断线记录',tech,'生产试验',[2,3,1],'wool tension breaks','毛纱类型|张力组|断线次数','提高张力后，两类毛纱断线数的变化一致吗？','按毛纱类型比较各张力组的均值与离散度。','实验规模小，注意类型和张力交互。',16)
extract('Journals','journals','经济学期刊订价',edu,'2000',[3,4,5,7,10],'society price pages citations field','学会期刊标记|图书馆订价，原表单位|页数|总被引次数|领域','每一百页的价格，学会期刊和其他期刊相差多少？','计算每百页订价，同领域比较中位价格差。','历史横截面，不能当作当前报价。',21,1)
extract('painters','painters','古典画家四项评分',art,'历史评论',[0,5,1,2,3,4],'painter school composition drawing colour expression','画家|画派组|构图|素描|色彩|表现力','素描分数高的画家，色彩分数也高吗？','比较画派内部和全体的秩相关，报告各组人数。','评分反映特定评论者的审美。',21,4)
extract('CASchools','schools','加州学区与考试成绩',edu,'1998–1999',[5,6,9,10,13,14],'students teachers computers spend reading math','学生数|全时等值教师数|计算机数|生均支出|阅读成绩|数学成绩','生师比更低的学区，阅读成绩差异也更小吗？','计算学区生师比的分位组，对照组内阅读成绩四分位距。','学区生师比不能直接当作班级大小。',18,4)
links['housing-mass']=next((f,h) for k,f,h in csv.reader((src/'links.tsv').open(),delimiter='\t') if '/MASS/housing.csv' in f)
extract('housing-mass','housing','住房与住户满意度',city,'住房调查',[1,2,3,4,5],'satisfaction influence type contact count','满意度|影响力|住房类型|邻里接触|频数','哪种住房类型里，邻里接触和满意度最相关？','按频数加权，分住房类型估计高满意度比例。','分组调查不能识别因果方向。',17)
extract('HousePrices','windsor','温莎住宅成交价',city,'1987',[2,3,4,5,1],'lot bedrooms bathrooms stories price','地块面积，平方英尺|卧室|浴室|层数|成交价，加元','控制地块大小后，多一间卧室差多少钱？','限定地块面积可比区间，比较不同卧室数量的价格中位数。','样本只有三个月，未控制具体地段。',17)
extract('attitude','work','办公室员工意见',city,'部门汇总',[0,1,2,4,5,7],'dept overall complaints learning raises advance','部门编号|总体评价|投诉处理|学习|加薪|晋升','员工总体评价与哪一项部门评分最接近？','按部门比较各分项与总体的相关性，逐个去掉极端部门。','聚合数据不能推断每一名员工。',25,1)
extract('austres','residents','澳大利亚季度人口','人口健康','1971–1994',[1,2],'year population','来源十进制时间|居民人数，千人','人口增长最快的连续四个季度是哪一段？','比较相隔四行的增量与增速，报告日期编码。','季度估算可能事后修订。',25)
extract('uspop','census','美国十年人口普查',soc,'1790–1970',[1,2],'year population','年份|人口，百万人','新增人口最多和增速最快是同一个十年吗？','分别计算十年差和增长率，比较排名。','疆域和统计范围在历史中变化。',25)
extract('TravelMode','travel','悉尼与墨尔本间的出行',energy,'选择调查',[1,2,3,4,5,6],'id mode chosen wait cost travel','出行人编号|方式|是否选用|等候时间|出行成本|车内时间','有多少人没有选最快的交通方式？','按编号比较等候与行程总时长，处理并列最短。','同一人有四个备选方案，不能当作四位乘客。',16,5)
extract('mtcars','cars','汽车重量与油耗',energy,'1974',[0,2,4,6,1],'model cylinders power weight mpg','车型|气缸数|马力|重量，千磅|每加仑英里数','气缸数相同的车，车越重越费油吗？','换算每百英里耗油量，分气缸数比较斜率。','仅三十二款历史车型。',27)
extract('Cars93','cars93','市区与公路燃油效率',energy,'1993',[3,5,7,8],'type price city highway','车型类|价格，千美元|市区每加仑英里数|公路每加仑英里数','哪类车驶上公路后燃油效率改善最多？','逐车计算相对增幅，分组比较中位数。','标准测试工况不等于实际驾驶。',27)
extract('Electricity','plants','美国电力生产成本',energy,'1970',[1,2,4,6,8],'cost output labor capital fuel','总成本，来源单位|总产出，来源单位|劳动成本份额|资本成本份额|燃料成本份额','规模较大的电厂，单位产出成本更低吗？','按产出分组比较成本与产出比，核对成本份额合计。','横截面不能说明规模扩大的实际效果。',22,1)
extract('economics','savings','美国储蓄与失业',econ,'1967–2015',[1,4,5,6],'date saving duration unemployed','月份|个人储蓄率|失业持续周数中位数|失业人数，千人','失业持续时间达到高点时，储蓄率先变还是后变？','对一阶差分计算滞后相关，分年代复查。','季节和宏观冲击均可影响序列。',26,1)
extract('GrowthSW','growth','六十五个经济体长期增长',econ,'1960–1995',[0,1,2,3,4],'economy growth initial trade schooling','经济体|年均增速|初期人均产出|贸易比重|教育年限','初期产出较低的经济体追赶得更快吗？','按初始产出分层，比较增长率中位数和极差。','样本只包含有完整指标的经济体。',26,1)
extract('EuStockMarkets','europe','欧洲四地历史股指',econ,'1991–1998',[0,1,2,3,4],'trading_day dax smi cac ftse','交易日序|DAX|SMI|CAC|FTSE','四个市场的最大单日跌幅发生在同一天吗？','计算各自相邻交易日变化率，比较最小值的位置。','仅含交易日序，不能直接当作公历日期。',26,1)
