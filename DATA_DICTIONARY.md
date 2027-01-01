# OpenHakka 词条与字记录数据字典与来源模型（v2）

本文件定义 `public/data/word_buckets/wNNN.json` 中 `WordRecord` 和
`public/data/core_chars.json` 中 `CharRecord` 的来源字段。机器可读来源表见
[`data/sources.json`](data/sources.json)，TypeScript 类型见
[`src/types.ts`](src/types.ts)。构建产出的 `manifest.json` 记录
`provenanceSchemaVersion = 2`；`WordRecord` 的来源字段沿用 v1，
`CharRecord` 自 v2 起纳入来源模型。

## 来源标识

所有规范来源标识都是 `SourceId`，取值为 [`data/sources.json`](data/sources.json) 中
`sources` 下的键。每个来源登记以下元数据：

| 字段 | 含义 |
| --- | --- |
| `title` | 数据集或作品名称 |
| `author` | 作者 / 维护者 |
| `license` | 内容许可 |
| `licenseUrl` | 许可链接 |
| `url` | 数据集或项目链接 |
| `version` | 固定版本、快照或 `live` |
| `note` | 可选的许可或使用说明 |

与词条和字记录相关的来源标识：

| SourceId | 在词条或字记录中的作用 |
| --- | --- |
| `openhakka_core_glossary` | OpenHakka A 级核心词义库：释义、例句、普通话值、概念 ID、同义词组 |
| `openhakka_pan_glossary` | OpenHakka B 级泛客原创词义库：释义、例句、普通话值 |
| `syndict2026meihui` | 薪典《梅惠客家话词表》：释义、例句、普通话值、同义词组、部分词头和参考音 |
| `wiktionary_zh` | 中文维基词典释义 |
| `wiktionary_en` | 英文维基词典释义、例句 |
| `cc_cedict` | CC-CEDICT 释义 |
| `wikipedia_hak` | 客家语维基百科例句 |
| `to_hakka` | 惠阳标准词表：词头、读音及由其选出的参考音；字记录的惠阳读音 |
| `hakkacl_char_tables` | 方言字表：字记录各腔的读音 |
| `hakkacl_word_tables` | 方言词表：词头、读音及由其选出的参考音 |
| `hakkacl_cldf` | Hakka-CLDF：字记录的广韵音韵地位（`mc`/`mp`/`mcf`/`mce`） |

`data/sources.json` 还登记了历史辞书、受限参考数据和 OpenCC 的标识；这些数据结构尚未全部接入本版来源模型。

### 界面归属分类

界面上的感叹号来源按钮只用于第三方来源，OpenHakka / HakkaCL 自有来源不显示图标：

- **自有来源**：`openhakka_core_glossary`、`openhakka_pan_glossary`、`to_hakka`、`hakkacl_char_tables`、`hakkacl_word_tables`、`hakkacl_cldf`、`hakkacl_hist_dicts`。
- **第三方来源**：其余登记来源，例如 `syndict2026meihui`、`wiktionary_zh`、`wiktionary_en`、`cc_cedict`、`wikipedia_hak` 等。

为避免图标过密，界面按内容区显示来源按钮，不逐值重复：词头、参考音、方言读音表、例句区、普通话对应区、同义词区各最多一个；主要释义按可见的来源组显示；“更多辞书参考”的折叠入口有一个汇总按钮，展开后每个来源条目各有一个按钮；教育部、客委会原文和每部历史辞书各一个。点击感叹号会列出对应的全部相关来源；仅含自有来源的内容区不显示图标。词条页和字页遵循同一规则，归属判断由 `src/engine/sourceRegistry.ts` 统一维护。

## WordRecord 字段

| 字段 | 类型 | 含义与来源 |
| --- | --- | --- |
| `w` | `string` | 词头；登记来源见 `provenance.headword` |
| `s` | `string` | OpenCC 生成的简体显示形，来自 `opencc`（Apache-2.0），不是词义来源 |
| `g` | `"A" \| "B" \| "C" \| "U"` | OpenHakka 编辑质量等级，不是上游内容字段 |
| `p` | `string` | 选定的参考音；来源见 `provenance.referenceReading` |
| `ps` | `string?` | 薪典参考音回退时沿用的旧显示标签 `梅惠綜合`；不是规范来源字段 |
| `d` | `Record<string, WordDialectReading[]>` | 按方言腔分组的读音；每一行都有规范的 `sourceId`，`s` 为原书来源标签（如 `通用詞典·惠欄`） |
| `gl` | `WordGlossSource[]` | 释义；`sourceId` 为规范来源，`src` 和 `license` 是显示快照 |
| `md` | `SourcedValue<string>[]` | 普通话对应词；多个来源提供同一个值时合并，并保留全部 `sources` |
| `cid` | `string?` | OpenHakka 概念 ID；来源见 `provenance.conceptId` |
| `var` | `string[]` | OpenHakka 异形规则根据现有词头生成的异形写法；属于算法派生关系，不是薪典或其他数据集的贡献 |
| `syn` | `SourcedValue<string>[]` | 同义词组成员；来源为 OpenHakka 核心词义库的 `concept_id` 组和薪典 `Key1` 组；同值合并来源；异形写法从 `syn` 剔除后仍保留在 `var` |
| `ex` | `WordExample[]` | 例句；每项都有规范的 `sourceId`，`src` 为显示标签 |
| `provenance` | `WordProvenance` | 标量字段的来源 |

## 子对象

```ts
interface SourcedValue<T> {
  value: T;
  sources: SourceId[];
}

interface WordDialectReading {
  p: string;
  t: string;
  s: string;
  sourceId: SourceId;
  n?: string;
}

interface WordGlossSource {
  grade: "A" | "B" | "C";
  src: string;
  license: string;
  sourceId: SourceId;
  zh?: string;
  en?: string;
  pos?: string;
  reg?: string;
  note?: string;
  py?: string;
  via?: string;
}

interface WordExample {
  hak: string;
  hakS?: string;
  zh?: string;
  en?: string;
  src: string;
  sourceId: SourceId;
}

interface WordProvenance {
  headword: SourceId[];
  referenceReading?: SourceId;
  conceptId?: SourceId;
}
```

## 来源语义

### `provenance.headword`

向词条索引提供词头形式的来源：

- 提供语料词表行的所有词表数据集；
- 由 OpenHakka 核心词义库首次登记词头时，记入
  `openhakka_core_glossary`；
- 由薪典词形首次登记词头时，记入 `syndict2026meihui`。

这是“词头登记/收录来源”，不代表其他数据集不含同一写法。例如，某个词头由
OpenHakka 词义库登记后，即使薪典也有同一词形而用于释义或同义词，词头登记来源
仍只记 OpenHakka 词义库。

### `provenance.referenceReading`

提供所选 `p` 值的数据集，按以下优先级确定：

1. `p` 取自惠阳标准词表时，记 `to_hakka`；
2. 否则取第一笔可用方言读音，并记该读音行的 `sourceId`；
3. 否则使用薪典参考音回退，记 `syndict2026meihui`。

各方言读音的来源以 `d` 数组中的逐行 `sourceId` 为准；行内的 `s` 保留原书来源标签。

### `md`

只有以下来源会贡献普通话对应词：

- `openhakka_core_glossary`：A 级核心词义库；
- `openhakka_pan_glossary`：B 级泛客原创词义库；
- `syndict2026meihui`：薪典普通话对应词。

CC-CEDICT 和维基词典不会贡献 `md`。若两个来源给出同一普通话值，该值只出现一次，
但 `sources` 保留两个来源。

### `syn`

只有以下来源会贡献同义词组成员：

- `openhakka_core_glossary`：`concept_id` 同义组；
- `syndict2026meihui`：薪典 `Key1` 同义组。

泛客词义库、CC-CEDICT 和维基词典不会贡献 `syn`。两个来源提供同一词时，
`sources` 会同时保留两者。被 `var` 判定为异形的词会从 `syn` 剔除，仍保留在 `var`。

台湾教育部原文参考面板内的“近义词”来自该面板本身的原文数据，不属于 `syn`，
也不进入本版词条来源模型。

### 派生字段

以下字段由 OpenHakka 或 OpenCC 生成，不是第三方内容声明：

- `s`：OpenCC 显示字形转换；
- `g`：OpenHakka 编辑质量等级；
- `var`：OpenHakka 异形变体规则。

## CharRecord 字段与来源

`public/data/core_chars.json` 中的每个 `CharRecord` 都包含 `provenance`，用于记录该字记录逐字段的规范来源。`zs`/`es` 等旧显示标签仍保留作界面兼容快照，不能替代规范来源。

| 字段 | 类型 | 含义与来源 |
| --- | --- | --- |
| `mc` / `mp` / `mcf` / `mce` | `string` / `string[]` / `string` / `Array<[string, string]>` | 广韵音韵地位、反切；来源见 `provenance.guangyun`（`hakkacl_cldf`） |
| `r` | `Record<string, string[]>` | 按方言腔分组的读音；每个方言的来源见 `provenance.readings[slug]`（`huiyang` 为 `to_hakka`，其余核心腔为 `hakkacl_char_tables`） |
| `zh` / `en` | `string?` | 字义；规范来源分别为 `provenance.zh` / `provenance.en` |
| `ex` | `object?` | OpenHakka 例句；来源见 `provenance.ex` |
| `zs` / `es` | `string?` | 旧式显示标签，是显示快照，不是规范来源字段 |
| `rmc` | `Record<string, string[]>` | 与读音对齐的广韵位置；是 `r` 与 `hakkacl_cldf` 的派生对齐结果 |
| `s` / `t` / `ts` / `v` | `string` / `string` / `string[]` / `string[]` | OpenCC 简繁显示形、异体候选等派生字段 |
| `g` | `QualityGrade?` | OpenHakka 编辑质量等级，是派生字段 |
| `cw` / `cws` | `string[]` / `Record<string, string>` | 组词交叉引用及其读音位置，由词条数据派生 |
| `cwsrc` | `string[]` | 组词仓库来源标签；旧式粗粒度字段，不是规范来源字段 |
| `pos` / `reg` | `string?` | 词性与区域标签；与对应字义同源 |
| `provenance` | `CharProvenance` | 该字记录的规范来源对象 |

```ts
interface CharProvenance {
  readings?: Record<string, SourceId>;
  guangyun?: SourceId;
  zh?: SourceId;
  en?: SourceId;
  ex?: SourceId;
}
```

字记录来源约定：

- `zh`/`en`/`ex`：A 级字义和 OpenHakka 例句来自 `openhakka_core_glossary`；B/C 级字义按构建结果使用 `wiktionary_zh`、`wiktionary_en` 或 `cc_cedict`。
- `readings`：每个有读音的方言都必须有一个规范来源；键集合必须与 `r` 一致。
- `guangyun`：存在 `mc`/`mp`/`mcf`/`mce` 时指向 `hakkacl_cldf`。
- `rmc`、`s`、`t`、`ts`、`v`、`g`、`cw`、`cws` 属于派生字段；`zs`/`es`/`cwsrc` 是显示或旧式标签，不进入规范来源判定。

## 合并与校验规则

1. 一个 `SourcedValue` 保留提供该值的全部来源；合并相同值时应向 `sources` 追加新来源。
2. 所有来源标识在构建时对照 `data/sources.json` 校验。
3. 构建逐一校验生成的 `WordRecord`：词头来源、每一条读音、释义和例句的来源，以及每一个 `md`/`syn` 条目都必须有有效来源；缺失即构建失败。
4. 构建也逐一校验 `CharRecord`：有 `zh`/`en`/`ex` 时必须提供对应来源；`r` 的方言键必须与 `provenance.readings` 的键一致；有广韵字段时必须关联 `provenance.guangyun`；所有来源 ID 必须已在 `data/sources.json` 登记。
5. `src`、`license`、`zs`、`es`、`s`、`ps` 因现有界面兼容而保留，是显示快照，不是规范标识。
6. `search_*`、`md_pipe` 和 SEO 预览是词条分片的派生索引，不作为来源记录。

## v2 覆盖范围

本版覆盖 `WordRecord` 与 `CharRecord` 及其来源。CLDF 方言读音分片、教育部/客委会隔离原文、
历史辞书分片和其他数据文件仍使用原有结构及许可隔离，不在 `provenanceSchemaVersion = 2`
的范围内，后续应分别迁移。
