# 参与 Second Look

一份小而可复核的贡献就足够。提出问题时请附档案 ID、数据版本或文章版本。尊重作者与复核人，具体指出哪一步可能有误。提交自己有权公开的内容。不要上传账号信息、私人对话、密钥、受限原始材料或可识别个人的微观记录。

## 添加数据

1. 在 catalog/additions 放入同名的短文件名 .json 和 .csv。可参考 alice 或 berkeley。每个 id 只使用小写字母、数字、连字符或下划线。为已引证的档案保留原文件和版本。
2. 提供公开的来源页、原始下载地址、署名、实际观测单位、缺失约定、时间范围、分组、一个可验证的问题和一个可能改变答案的条件。PR 中写清上游许可及转换步骤。受限数据仅提交来源说明的 Issue。
3. CSV 用 UTF-8 和 LF，首行与 fields 完全相同，完整遵循 RFC 4180 标准。单元格内如包含逗号、换行或双引号，请使用英文双引号包裹并将内部双引号转义为 `""`。空白代表缺失，不能随意替换为零。plot 指向至少有两个有效值的数值列。plate 是 0 至 31 的插图索引。
4. 在 catalog/profiles.json 为同一 id 添加简介，参考 berkeley 和 whale。brief 说明背景，source 写明资料提供者，collection 说明采集和整理过程，rowUnit 解释一行的含义。measure 用 {n} 统计行数，用 {count} 合计人数，用 {economies} 或 {字段名} 统计不同地区或对象数。sampleNote 记录抽样方法。
5. studies 仅列能核实的研究。每条提供 citation、HTTPS 原文或 DOI 链接 url 和一句话 summary。relation 用 direct 表示论文分析了原始观测，用 related 表示同源但样本或版本不同，用 indicator 表示论文明确引用同一指标。没有查到可靠论文时填写空数组。仅仅话题相同的论文不收录。
6. 在 catalog/reading.json 中用同一个 id 写一小段导读 lead。需要缩短展示名称时另填 title。用 x 和 y 指定原表列名，horizontal 和 vertical 写明轴名和单位。kind 选 dots（散点）、line（有序曲线）、hist（分布）、count（分组计数）、sum（分组求和）或 annual（逐年经济体中位数）。hist 和 count 只需指定 x。图表和数据表都使用同一版本的完整 CSV。
7. 运行 npm run catalog、npm test 和 python3 scripts/verify-skill.py。核对趋势、单位、分组与样本数。提交源文件和更新的索引。冻结的 35 份基础档案在 catalog/frozen.json 中列出，常规重建不需要联系上游。scripts/archive/compile.py 与 more.py 是原始采集转换记录，需要相应的上游缓存。

## 发表文章

选择站内发表或 Git 贡献其中一条渠道。站内直接导入 result.json。通过 Git 贡献时，在 community/findings 添加唯一文件名的 JSON，参考 berkeley.json。去掉 idempotency_key、ticket，增加 date，例如 2026-12-14。保留完整 article、scope、lane、version、proof、code 与来源。使用新文件名发布后续稿，注明引用的原版本。已发表的 PR 稿件不原地覆盖。

运行 python3 scripts/community.py 后，npm test 会验证文章能进入索引。CI 只将投稿中的代码作为文本。人工审阅前不在任何有凭证的环境运行投稿代码。合并并部署后，文章出现在 /articles/paper-文件名?v=1、探索地图和订阅源中。复核请在原稿对应版本下提交，给出方法、输出与分歧范围。

## 维护者

检查贡献者的发布权和样本范围。核对至少一行上游原文和一项重新计算的数字。检查有无信息泄露、重复提交、误导性视觉表达和版本冲突。纠错时保留可回溯的记录。安全问题请私下报告，勿在公开 Issue 中附利用细节、真实个人信息或凭证。
