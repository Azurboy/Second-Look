"""Optional upstream refresh from a private download cache following feeds.txt."""
from blocks import *
cache=pl.Path(sys.argv[1])
legacy=js(here/'legacy.json');sources=js(root/'lib/sources.json');original=js(root/'lib/samples.json')
for d in legacy:
 k=d['id'];src=sources[k];rows=list(csv.reader(original[k].splitlines()))[1:]
 group={'天文':'天文行星','行星':'天文行星','地球':'地球环境','气候':'气候气象','海洋':'海洋水文'}[d['group']]
 d['group']=group
 d.pop('image',None)
 idx,icon,axis={'whale':(1,'whale','逐日检出比例'),'kepler':(1,'galaxy','校正光通量'),'mars':(1,'mars','光学厚度'),'sun':(1,'sun','年均黑子数'),'lunar':(0,'moon','各年月震记录数'),'quake':(4,'quake','按目录倒序的震级'),'bolide':(1,'globe','辐射能的常用对数，时间倒序'),'saturn':(3,'saturn','按半长轴递增排列的公转周期'),'exo':(2,'galaxy','按周期排序的半径'),'ice':(1,'ice','海冰范围'),'carbon':(1,'cloud','年均浓度'),'argo':(1,'wave','海水温度随压力变化')}[k]
 vals=[r[idx] for r in rows]
 if k=='lunar':vals=list(collections.Counter(vals).values())
 if k=='bolide':vals=[math.log10(float(v)) for v in vals if float(v)>0]
 if k in ('saturn','exo'):vals=[r[idx] for r in sorted(rows,key=lambda x:float(x[1] or 'inf')) if r[1]]
 add(**d,img=icon,fields=src['fields'],direct=src['direct'],rows=rows,small=rows,values=vals,metric=axis)
 assert samples[k]==original[k],k
def read(k):
 return [r for r in list(csv.reader(txt(cache/'other'/k).splitlines()))[1:] if r]
def feature(k,name,group,org,period,img,fields,units,rows,brief,question,steps,caution,idx=-1,metric='',values=None,small=None,slug=None,page=None,credit=None):
 link=urls['other/'+k]
 page=page or urls['other/'+k+'.html']
 if not credit:credit=org+' · '+k+' · Rdatasets, Vincent Arel-Bundock'
 if small is None and len(rows)>320:brief+=' 任务包沿记录顺序等距抽样，完整数据可另行下载。'
 add(slug or k.lower(),name,group,org,period,img,fields.split(),units.split('|'),rows,brief,question,steps,caution,credit,page,link,values if values is not None else [r[idx] for r in rows],metric or units.split('|')[idx],small)
eco='生物生态'; atm='气候气象'; water='海洋水文';earth='地球环境';space='天文行星';soc='城市社会';edu='教育文化';tech='科技传播';power='能源交通'
cherry=[r[:2] for r in list(csv.reader(txt(cache/'other/cherry').splitlines(),delimiter=';'))[1:] if r[1]!='NA']
feature('cherry','京都樱花花期',eco,'Aono et al.','812–2015','blossom','year day','公历年份|花期在年内的日序',cherry,'历史文献和近代观测中的京都樱花花期。只保留有花期记录的年份。','京都的樱花比一千年前早开了几天？','按百年分组计算中位数和四分位距，列出各组记录数。比较 1000 至 1099 年与 1900 至 1999 年，再用 50 年窗口复查。','古代缺失年份多，观测标准与历法转换存在差异。不能单凭本表推断成因。',metric='花期日序，按观测年',small=cherry,page='https://github.com/rmcelreath/rethinking/blob/master/man/cherry_blossoms.Rd',credit='Aono & Kazui (2008), Aono & Saito (2010), Aono (2012) · rethinking / cherry_blossoms')
rows=[[v if v!='NA' else '' for v in r] for r in read('penguins')]
feature('penguins','南极企鹅体型测量',eco,'Palmer LTER','2007–2009','penguin','species island bill_length bill_depth flipper mass sex year','物种|岛屿|喙长，毫米|喙深，毫米|鳍长，毫米|体重，克|性别|年份',rows,'帕尔默群岛三种成年企鹅的身体测量。','同一种企鹅的鳍越长，体重就越大吗？','分物种计算鳍长与体重的相关系数。对照合并样本结果，报告缺失数。','物种和性别可能同时影响两个指标。',idx=5,metric='个体体重，原始记录顺序',small=rows,page='https://allisonhorst.github.io/palmerpenguins/',credit='Gorman, Williams & Fraser, Palmer Station LTER · palmerpenguins, CC0')
for k,name,org,period,img,group,unit,question,step in [
('Nile','尼罗河年径流量','Aswan','1871–1970','wave',water,'年径流量，亿立方米','尼罗河在阿斯旺的流量从哪一年开始变化？','穷举两侧至少各 15 年的分割点，最小化两段残差平方和。报告分段均值和断点敏感性。'),
('LakeHuron','休伦湖水位','Lake Huron','1875–1972','wave',water,'水位，英尺','湖水位的最低点怎样影响长期趋势？','估计线性趋势，去除最低的五年后重算。'),
('lynx','加拿大猞猁捕获量','Hudson’s Bay','1821–1934','tree',eco,'年度捕获数','猞猁捕获量的高峰相隔几年？','对捕获量做 log(1+x) 变换，再计算 2 至 20 年的自相关。区分捕获行为和种群数量。'),
('treering','古树年轮宽度','TSDL · CA535','前6000–1979','tree',eco,'标准化年轮宽度','哪段时期的年轮持续偏窄？','用年份跨度而非行号构造 100 年滑动窗口，筛选观测数足够的区间，检查最小值。'),
('nhtemp','纽黑文年均气温','New Haven','1912–1971','cloud',atm,'年均气温，华氏度','前后三十年的气温差别有多大？','转换为摄氏度并计算两段的平均值和标准差。')]:
 rows=[r[1:3] for r in read(k)]
 feature(k,name,group,org,period,img,'year value','年份|'+unit,rows,name+'的年度记录，保留来源表的时间编码和单位。',question,step,'采样范围和记录方式会影响结果。跨期比较前需核对时间间隔。')
rows=[[r[1],r[4]] for r in read('ButterfliesBc')]
feature('ButterfliesBc','格陵兰蝴蝶翅长',eco,'Bowden et al.','1996–2013','butterfly','temp wing sex','上个夏季平均气温，°C|平均翅长，毫米|性别',[r[1:4] for r in read('ButterfliesBc')],'格陵兰 Boloria chariclea 的气温和翅长，来自论文图形数字化。','温暖的夏天过后，蝴蝶的翅膀会变短吗？','按性别拟合温度和平均翅长的关系。比较两组斜率，并报告样本数。','数据为分组均值，数字化引入误差。无法还原每只蝴蝶。',idx=1,metric='平均翅长，原始记录顺序',slug='butterfly')
feature('trees','黑樱桃树材积',eco,'R · datasets','历史样本','tree','diameter height volume','树干直径，英寸|树高，英尺|木材体积，立方英尺',[r[1:] for r in read('trees')],'31 棵黑樱桃树的直径、高度与材积。原始字段 Girth 实指直径。','树高能为材积估算增加多少信息？','分别用直径平方、直径平方乘高度拟合材积，做留一验证并比较绝对误差。','样本只有 31 棵树，不能直接外推到其他树种。')
feature('edcT','南极冰芯古气温',atm,'EPICA','约80万年','ice','age delta_c','距1950年的年数|与近千年平均气温之差，°C',[[r[3],r[5]] for r in read('edcT') if r[5]],'南极 Dome C 冰芯的氘同位素温度重建。','最近八十万年里，冷暖周期的跨度有多稳定？','按距今年龄分箱，每 5000 年计算中位数。寻找局部暖峰并比较相邻峰值间隔。','年代间距不等。数据为代理指标重建，不能当作逐年实测。',slug='epica')
feature('faithful','黄石老忠实间歇泉',earth,'Yellowstone','历史样本','volcano','duration wait','喷发时长，分钟|下一次喷发前等待时间，分钟',[r[1:] for r in read('faithful')],'老忠实间歇泉相邻喷发的等待时间。','一次喷发越久，下次就要等得越久吗？','按 3 分钟分组，比较等待时间的中位数和四分位距，检查分布是否双峰。','相邻喷发可能有依赖，不能视为完全独立。')
v=read('volcano')
feature('volcano','奥克兰伊甸山地形',earth,'Ross Ihaka','历史测绘','mountain','row col elevation','网格行|网格列|原图高程值',[[i+1,j+1,z] for i,r in enumerate(v) for j,z in enumerate(r[1:])],'毛恩加法乌火山地形图，87 行、61 列，网格间距 10 米。任务包取中间一条山体剖面。','剖面上能找到几个主要高点？','画出高程曲线，以相邻点中位数平滑，比较峰之间的高度和距离。使用全表时可重建等高线。','来源为历史地图数字化，位置与高程均有误差。',small=[[i+1,31,r[31]] for i,r in enumerate(v)],values=[r[31] for r in v],metric='第31列地形剖面')
feature('snowfall','雷尼尔山积雪记录',atm,'NPS','1920–2020','mountain','start_year end_year snow','观测季起始年|观测季结束年|累计降雪量，英寸',[r[1:] for r in read('snowfall') if r[3]],'雷尼尔山国家公园天堂地区，每年 7 月至次年 6 月的总降雪量。','极端降雪季变得更频繁了吗？','以较早一半的第 90 百分位为阈值，比较前后两段超阈值比例。','空缺年份不代表零降雪，注意冬季跨年。')
feature('AirPassengers','早期国际航空客运',power,'Box & Jenkins','1949–1960','globe','year month passengers','年份|月份|旅客量，千人',[[1949+i//12,i%12+1,r[2]] for i,r in enumerate(read('AirPassengers'))],'国际航空客运月度总量。','客运量增长时，淡旺季差距会一起扩大吗？','逐年计算月最大值与最小值的差值和比值，比较二者的趋势。','载客量无法单独说明上座率。')
feature('arbuthnot','伦敦婴儿洗礼登记',soc,'Arbuthnot','1629–1710','people','year boys girls','年份|男婴登记数|女婴登记数',[r[1:] for r in read('arbuthnot')],'伦敦教区每年男女婴的洗礼登记汇总。','每一年登记的男婴都比女婴多吗？','用逐年计数验证，再比较按年份等权与按总人数加权的男婴比例。','洗礼记录不含所有出生人口。')
feature('nyc_marathon','纽约马拉松冠军成绩',edu,'OpenIntro','1970–2023','people','year division hours','年份|组别|完赛用时，小时',[[r[1],r[6],round(float(r[5]),5)] for r in read('nyc_marathon') if r[5]],'纽约马拉松男女组冠军的完赛时间，跳过未完赛或停办年份。','两组冠军的时间差在哪个年代缩小最快？','只比较两组都具备的年份，将小时换成分钟，按十年汇总差值。','天气与赛道都会影响成绩，冠军不能代表全部参赛者。',values=[r[5] for r in read('nyc_marathon') if r[6]=='Men' and r[5]],metric='男子组冠军用时')
feature('michelson','迈克耳孙光速测量',tech,'Michelson','1879','scope','experiment run speed','实验组|测量次序|测得光速，千米/秒',[[r[3],r[2],299000+int(r[1])] for r in read('michelson')],'五组空气中光速的测量值，已加回原表减去的 299000 千米/秒。','五组实验的组内波动与组间差异谁更大？','计算每组均值、标准差和重复顺序趋势，比较组内与组间方差。','测量介质为空气，勿直接与真空光速比较。')
feature('galaxies','北冕座星系速度',space,'MASS','历史巡天','galaxy','index speed','排序编号|速度，千米/秒',read('galaxies'),'北冕座方向六个区域的 82 个星系速度。','这些星系速度能分成几个密集区间？','检查相邻排序值的最大间隔，再比较不同箱宽下的峰值数量。','小样本分布会受巡天选择影响。')
for key,slug,title,unit in [('mauna','methane','全球大气甲烷','ppb'),('noaa','nitrous','大气氧化亚氮','ppb'),('sh','sf6','大气六氟化硫','ppt')]:
 rows=list(csv.reader(l for l in txt(cache/'other'/key).splitlines() if l and l[0].isdigit()))
 feature(key,title,atm,'NOAA · GML',rows[0][0]+'–'+rows[-1][0],'cloud','year mean error','年份|干空气摩尔分数，'+unit+'|不确定度，'+unit,rows,'NOAA 全球海洋边界层大气采样站的年度汇总。','哪一个连续十年的增长速度最快？','比较所有连续十年窗口的回归斜率，报告年增量和不确定性。','最近年份可能修订。请区分浓度和排放量。',idx=1,slug=slug,page='https://gml.noaa.gov/ccgg/trends/',credit='NOAA Global Monitoring Laboratory, Global Greenhouse Gas Reference Network')
for k,title,q in [
 ('nina34.anom','赤道太平洋海温距平','哪些年份的暖异常持续了半年以上？'),
 ('pdo','太平洋年代际振荡','正位相与负位相的持续时间有多大差别？'),
 ('tna','热带北大西洋海温距平','一年中哪个月的海温波动最强？'),
 ('tsa','热带南大西洋海温距平','持续偏冷的月份通常成段出现吗？'),
 ('whwp','西半球暖池面积距平','暖池明显扩张时，峰值多出现在哪个月份？'),
 ('nao','北大西洋涛动','冬季和夏季的指数变幅一样吗？'),
 ('pna','太平洋北美遥相关','哪些十年最常出现强负位相？'),
 ('ao','北极涛动','哪些月份最常出现连续负值？'),
 ('aao','南极涛动','南半球冬季与夏季的指数分布有何不同？'),
 ('qbo','赤道平流层风速','东西风转换的间隔是否稳定？'),
 ('solar','太阳射电通量','相邻太阳射电通量峰值相隔多久？'),
 ('soi','南方涛动指数','持续时间最长的负位相发生在哪几年？')]:
 raw=txt(cache/'other'/('psl-'+k)).splitlines()
 missing=next(float(line.strip()) for line in raw[1:] if re.fullmatch(r"-?\d+(?:\.\d+)?",line.strip()))
 unit={'tna':'海温距平，°C','tsa':'海温距平，°C','nina34.anom':'海温距平，°C','whwp':'暖池面积距平，百万平方千米','qbo':'30 hPa 纬向风速，米/秒','solar':'10.7 cm 射电通量，原表数值'}.get(k,'月指数，来源表尺度')
 rows=[]
 for l in raw[1:]:
  a=l.split()
  if len(a)!=13 or not a[0].isdigit():continue
  for n,v in enumerate(a[1:]):
   if float(v)!=missing:rows.append([a[0],n+1,v])
 byyear=collections.defaultdict(list)
 for y,m,v in rows:byyear[y].append(float(v))
 start=rows[0][0];stop=rows[-1][0]
 g=water if k in ['tna','tsa','whwp','pdo','nina34.anom'] else (space if k=='solar' else atm)
 feature('psl-'+k,title,g,'NOAA · PSL',start+'–'+stop,'wave' if g==water else ('sun' if k=='solar' else 'cloud'),'year month value','年份|月份|'+unit,rows,'美国国家海洋和大气管理局整理的'+title+'月度序列。已去除原表中的缺测标记。任务包提供最近 360 个有效月。',q,'先核对缺月，再按年和季节分组。用连续月份计算极值与持续时间，说明所选阈值，换一个阈值复查。','不同指数的参考基准期和量纲不同，月度序列存在自相关。',metric='各年有效月均值',values=[st.mean(v) for v in byyear.values()],small=rows[-360:],slug=k.split('.')[0]+'-index',page='https://psl.noaa.gov/data/climateindices/list/',credit='NOAA Physical Sciences Laboratory · '+k+' · Monthly Atmospheric and Ocean Time Series')
for k,slug,title,org,g,icon,unit,q in [
 ('yearly-number-of-objects-launched-into-outer-space','spaceflight','全球航天器发射入轨数量','UNOOSA',space,'globe','入轨物体数量','哪个十年的年均入轨物体数增长最多？'),
 ('sea-level-rise','sea-level','全球平均海平面','NOAA',water,'wave','海平面变化，毫米','海平面上升的趋势在不同时期是否一样？'),
 ('global-living-planet-index','living-planet','全球脊椎动物种群指数','WWF · ZSL',eco,'fish','指数，1970年为1','指数下降最快的连续十年是哪十年？'),
 ('global-precipitation-anomaly','rain','全球年降水距平','Copernicus',atm,'cloud','年降水距平，毫米','连续偏湿与连续偏干时段谁更长？')]:
 rows=[[r[2],r[-1] if slug=='sea-level' else r[3]] for r in list(csv.reader(txt(cache/'grapher'/(k+'.csv')).splitlines()))[1:] if r[0]=='World' and r[3 if slug!='sea-level' else -1]]
 meta=js(cache/'grapher'/(k+'.metadata.json'))['chart']
 brief={'spaceflight':'按物体计数，一次发射可能携带多个物体。','sea-level':'取两套来源的合并序列，按季度保留可用估计。','living-planet':'反映监测种群的相对变化，不能解释成物种消失的比例。','rain':'全球平均值，可能掩盖不同地区相反的变化。'}[slug]
 add(slug,title,g,org,rows[0][0][:4]+'–'+rows[-1][0][:4],icon,['period','value'],['观测期',unit],rows,'Our World in Data 整理的全球序列。'+brief,q,'比较前后时段，分别估计均值和变化率，改变分段边界验证稳健性。','对齐时间尺度，标记不完整年份。'+brief,meta['citation']+' via Our World in Data',meta['originalChartUrl'],'https://ourworldindata.org/grapher/'+k+'.csv',metric=unit,small=rows)
def panel(slug,name,grp,org,plate,unit,q,records,credit,page,direct,extra=''):
 bycode=collections.defaultdict(list);byyear=collections.defaultdict(list)
 for c,y,v in sorted(records):
  if not c or v is None:continue
  number=float(v)
  if math.isfinite(number):
   bycode[c].append([c,int(y),format(number,'.12g')]);byyear[int(y)].append(number)
 years=sorted(byyear);n=len(bycode)
 if n<2:raise ValueError(slug)
 rows=sum(bycode.values(),[])
 assert len({(r[0],r[1]) for r in rows})==len(rows)
 keys=sorted(bycode,key=lambda c:(-len(bycode[c]),c))
 if len(years)<=4:
  y=max(years,key=lambda y:len(byyear[y]))
  small=[r for r in rows if r[1]==y]
  note='任务包选取覆盖地区最多的 '+str(y)+' 年。'
  method='统计有效经济体数、中位数及四分位距，比较极端记录。先核对指标定义和统计口径。'
  vals=sorted(byyear[y]);metric=str(y)+' 年的数值分布，从低到高'
 else:
  selected=[c for c in ['CHN','USA','JPN','BRA','FRA','IND','KEN','AUS','DEU','GBR'] if c in bycode and len(bycode[c])>=len(bycode[keys[0]])*.75]
  chosen=list(dict.fromkeys(selected+keys))[:6]
  small=sum([bycode[c] for c in chosen],[])
  note='任务包选取 '+', '.join(chosen)+' 的有效观测。'
  if len(small)>600:
   small=[r for r in small if r[1]%5==0]
   note+='只取年份为 5 的倍数的记录。'
  method='按经济体分组并按年份排序，报告可比区间与缺口。'+('对比首尾水平和逐年变化，并用不同的起止年检验结果。' if len(years)>15 else '列出各地区的可比年份，避免用插值代替观测。')
  if slug=='book-titles':method='按地区统计每个世纪的中位数和覆盖年份。用各地区都有记录的年份复查差距。'
  vals=[st.median(byyear[t]) for t in years];metric='各年有记录经济体的中位数'
 caution='样本按数据覆盖选择，不能外推为全球估计。缺测不等于零。'+extra
 if slug.startswith('en-') and 'thrd' in slug:caution+='物种可能跨境分布，各地数量不可累加为独立物种总数。'
 add(slug,name,grp,org,str(years[0])+('–'+str(years[-1]) if len(years)>1 else ''),plate,['economy','year','value'],['来源表三位经济体代码','年份',unit],rows,f'共 {n} 个经济体，按地区和年份整理，剔除缺测与汇总地区。'+note,q,method,caution,credit,page,direct,vals,metric,small)
countries={x['id'] for x in js(cache/'other/country')[1] if x['region']['id']!='NA'}
key='book-titles-per-capita';meta=js(cache/'grapher'/(key+'.metadata.json'))['chart']
panel('book-titles','人均新书出版量',edu,'IISH','books','每百万人新出版书目数','不同地区的出版密度何时开始明显分化？',[[r[1],int(r[2]),r[3]] for r in list(csv.reader(txt(cache/'grapher'/(key+'.csv')).splitlines()))[1:] if r[1] in countries],meta['citation']+' via Our World in Data',meta['originalChartUrl'],'https://ourworldindata.org/grapher/'+key+'.csv','早期数据稀疏，书目数与印刷册数不同。')
meta={r['id']:r for r in js(cache/'other/metadata')[1]}
for l in txt(here/'variables.txt').splitlines():
 if l[0]=='#':g=l[1:];continue
 k,title,u,icon,q=l.split(maxsplit=4)
 data=[]
 if (cache/'wdi'/k).exists():
  f=js(cache/'wdi'/k)
  assert f[0]['pages']==1 and len(f[1])==f[0]['total']
  data=[(r['countryiso3code'],int(r['date']),r['value']) for r in f[1] if r['countryiso3code'] in countries and r['value']!=None]
 else:
  z=zipfile.ZipFile(cache/'z'/k);elem=next(n for n in z.namelist() if n.startswith('API_'))
  f=list(csv.reader(io.StringIO(z.read(elem).decode('utf-8-sig'))))
  head=next(i for i,r in enumerate(f) if r and r[0]=='Country Name')
  for row in f[head+1:]:
   if len(row)<4 or row[1] not in countries:continue
   assert row[3]==k
   data.extend([(row[1],int(yr),v) for yr,v in zip(f[head],row) if yr.isdigit() and int(yr)<=2025 and v])
 if not data:print('skipping empty',k);continue
 if k=='ST.INT.ARVL':q='2019 至 2020 年国际旅游入境人次如何变化？'
 m=meta[k];ct='World Bank · World Development Indicators · '+k+' · '+m['name']+' · '+m['sourceOrganization'][:460]
 panel(k.lower().replace('.','-'),title,g,'World Bank',icon,u,q,data,ct,'https://data.worldbank.org/indicator/'+k,urls['wdi/'+k])
import append_data
