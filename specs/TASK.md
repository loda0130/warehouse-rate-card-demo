# 开发任务与交接

## 已完成

- [x] 核对母模板 1.1.0、规格、组件代码和 main 快照。交付 PRD、设计说明和三张合成参考图。
- [x] 将计费粒度及存量运费更新时点列为待确认，明确演示口径。

## 实施与验收

| 顺序 | 任务 | 状态 | 实施结果 |
| --- | --- | --- | --- |
| T1 | 对齐样例模型、计价和覆盖校验 | 已完成 | 独立验证 A4–A6 的计价与校验。费率、佣金和临界重量以十进制精确计算，最终按分舍入。 |
| T2 | 搭建店铺价卡管理与费率编辑 | 已完成 | 店铺独立维护佣金率。单模板支持多国、多属性、多档，含隐藏模板的总上限为 10 套。 |
| T3 | 商品新增与编辑复用运费区 | 已完成 | 共用试算与覆盖校验。存量隐藏绑定可回显，国家运费子弹窗先写外层草稿。 |
| T4 | 接入调整价格重量库存 | 已完成 | 当前与试算运费同表对照，申请理由选填，确认后一次写入全部变更。 |
| T5 | 全流程与交付 | 本地已完成 | Windows 双浏览器通过 A1–A8。已检查窄屏、键盘、组件页和本地模拟 Pages 子路径，跨设备及实际部署待核验。 |

## 2026-11-26 实测

在 Windows 使用 Chrome 157.0.8103.80 和 Edge 158.0.4370.45，以 Playwright 驱动真实浏览器访问本地静态 HTTP。两种环境均通过下列用例。

| 用例 | 实测结果 |
| --- | --- |
| A1 | 非海外仓店铺隐藏价卡入口，存量商品按单独指定回显。国家运费支持新增和移除，移除后恢复默认金额。 |
| A2 | 初始 9 套含 2 套隐藏。保存第 10 套后新增按钮禁用，继续隐藏仍为 10/10，编辑可用。 |
| A3 | 隐藏欧洲标准价卡后，商品甲保留绑定和德国 €10.00、法国 €15.00，库存可保存为 88。商品乙的下拉中无该模板，恢复可选后可选。 |
| A4 | 新增、编辑和调价在 0.30 kg、普货、佣金率 15% 时均保存德国 €4.47、法国 €5.18。勾选加拿大显示缺价并拦截提交，移除后提交成功。 |
| A5 | 德国 1 kg 命中 (0,1]，1.01 kg 命中 (1,2]，2.01 kg 无重量段。将第二档下限改为 0.9 后提示重叠并保留输入。同国异属性可并存。 |
| A6 | 液体缺规则、0 kg、空费用、100% 佣金均有对应提示。三项费用为零的规则保存并试算为 €0.00。 |
| A7 | 子弹窗 Esc 放弃输入，确认后只回填草稿。外层取消手填编辑或以 Esc 取消换绑后，重新打开时原绑定、运费、售价和库存均保持原值。 |
| A8 | 隐藏、改名及调高佣金后，只改售价仍保留原绑定与已存运费。显式更新后应用 €4.75、€5.50；换绑并确定后保存新绑定和 €3.00、€4.00。 |

- Node.js 22.14.0 独立验证 A4–A6、超出浮点表示精度的区间边界、半分舍入和接近 100% 的佣金，并通过 JavaScript 语法检查。
- 在 1440 × 900 和 390 × 844 视口验证桌面和窄屏布局，确认横向滚动在表格内，弹窗底部操作可达。验证 Enter 打开商品表单、Esc 关闭、焦点恢复，以及空模板店铺返回商品草稿。
- 本地 HTTP 在 `/warehouse-rate-card-demo/` 子路径验证入口、组件页往返及 CSS、JS 加载。组件页回归覆盖筛选无匹配、清除筛选、分页、跨页选择、批量删除取消和加载提示。业务页按范围使用同步内存数据。
- 公开演示使用虚构店铺、商品和费率，三张参考图沿用合成样例。静态资源使用区分大小写的相对路径，文本采用 LF。

## 费率表格实测

2026-11-26 在同一 Windows Chrome、Edge 环境通过本地 HTTP 验证表格导入、模板下载和表格导出，并回归 A1–A8。

- 下载的 .xlsx 包含七列表头、国家二字码和物流属性三张表，直接导出的当前费率可重新导入。使用独立工作簿工具读取并核对表头、参考值、零费用、小数及高精度值。
- Excel 16.0 打开模板和导出表并核对数据。导出表经 Excel 另存后可在两个浏览器重新导入，保留数值小数和按文本存储的更高精度值。
- 导入通过后整批替换两条旧费率，保存后才更新模板国家汇总。取消后旧费率仍在。商品保留已存运费，并根据更新后的费率试算。
- 无效国家、未知物流属性、空费用、错误表头、重量段重叠、空模板和损坏文件均保留原明细。存在空白行时，错误提示仍对应原工作表行号。
- 在 390 × 844 视口验证三个表格操作按钮、费率表内部滚动和新增模板导入。macOS／Safari 待核验。
- 将「添加规则」移到费率表左下方，缩为 32px 高的次按钮。在 Chrome、Edge 的 1440px 和 390px 视口验证最末行位置、Enter 新增、焦点进入新增行，以及移除全部行后焦点返回按钮。

## V1.2.0 UI 重绘验收

2026-11-26 在 Windows 使用 Chrome 157.0.8103.80 和 Edge 158.0.4370.45，从本地 HTTP 运行已提交业务基线 `d510509` 与新版工作区。母模板版本为 `1.2.0`，来源提交 `dfdafe34c81381234a765a569c815f034f222e99`。

给定的 [GitHub Pages 根路径](https://loda0130.github.io/warehouse-rate-card-demo/) 返回 HTTP 200，正文是 Jekyll 渲染的仓库说明。下表的原版截图由 `d510509` 的交互 Demo 生成，前后均使用同一组虚构数据。

### 前后对照

| 视口及页面 | 业务正文宽度 | 实际运行截图 |
| --- | --- | --- |
| 1920×1080 · 物流价卡模板管理 | 1034px → 1706px | [重绘前](references/ui-template-v2/before-rates-1920.png) · [重绘后](references/ui-template-v2/after-rates-1920.png) |
| 1440×900 · 调价与国家运费对比 | 1034px → 1234px | [重绘前](references/ui-template-v2/before-adjust-1440.png) · [重绘后](references/ui-template-v2/after-adjust-1440.png) |
| 1280×800 · 费率编辑与 Excel 操作 | 1010px → 1074px | [重绘前](references/ui-template-v2/before-rules-1280.png) · [重绘后](references/ui-template-v2/after-rules-1280.png) |

补充截图：[商品列表](references/ui-template-v2/after-products-1920.png) · [编辑商品](references/ui-template-v2/after-product-edit-1440.png) · [国家运费](references/ui-template-v2/after-country-1440.png) · [佣金率校验](references/ui-template-v2/after-commission-1280.png) · [组件库与筛选](references/ui-template-v2/after-components-1280.png) · [二次确认](references/ui-template-v2/after-confirm-1280.png)

| 检查项 | 重绘前 | 重绘后 |
| --- | --- | --- |
| 导航与页面 | 深蓝渐变顶栏，居中工作区和独立店铺侧栏 | 52px 白色顶栏，全宽浅灰工作区，152px 左侧业务菜单，店铺选择位于正文页首 |
| 列表密度 | 标题 36.4px，面板圆角 13px，表格 14px | 标题 20px，面板圆角 6px，表格 12px，表头内边距 11×10px、表体 12×10px |
| 表单与操作 | 主按钮最小高 36px，输入框最小高 38px | 常规最小高 32px、圆角 4px，行内按钮使用文字操作 |
| 弹窗结构 | 平铺表单区，运费和 SKU 段落垂直排列 | 带独立标题的面板、紧凑参数网格、固定底部操作及独立表格滚动 |

### 母模板复用与业务回归

- `docs/ui/tokens.css`、`docs/ui/components.css`、`docs/styles.css`、`docs/components.html` 与母模板逐字节一致。原 `docs/app.js` 已与新版母模板相同，继续提供筛选、分页、批量操作、确认和抽屉交互。
- 业务页复用顶栏、面包屑、页首上下文、标题、面板、四列字段网格、按钮、状态标签、表格、空状态、反馈和有标题的原生弹窗。业务样式负责宽表、弹窗内容滚动及费率、SKU 和运费区的排布。
- 两个浏览器在三个桌面尺寸均实测顶栏、正文宽度、标题与表格字号、内边距、输入及按钮最小高度、组件页筛选网格和数值对齐。检查费率编辑、佣金配置、商品新增和编辑、国家运费、调价及组件页二次确认的边界和底部操作。
- 两个浏览器均通过 A1–A8 及 Excel 导入、模板下载、费率导出和 Excel 另存文件的重新导入。另检验 390×844 窄屏、键盘焦点、空状态、筛选、分页、批量取消及本地模拟 Pages 子路径。
- 补测佣金率无效输入、取消和保存，以及调价时下架并修改 SKU 重量后的回显。组件库通过展开筛选、记录新增与编辑、批量确认删除、重置、抽屉与语义反馈。
- 左侧菜单在 Chrome 和 Edge 的三个桌面视口均通过页面切换、选中高亮及键盘导航。390×844 视口下菜单在正文上方横排。切换到非海外仓店铺会隐藏价卡入口，切回海外仓后恢复。
- UI 重绘阶段核对计价模型、Excel 读写、商品与模板脚本、组件交互脚本及业务 PRD 与 `d510509` 逐字节一致。冻结列验收适用于使用冻结列的页面，当前 Demo 的宽表采用容器内横向滚动。

### 修改文件

- 业务页面与布局：`docs/index.html`、`docs/warehouse.css`。
- 公共样式与组件：`docs/styles.css`、`docs/ui/tokens.css`、`docs/ui/components.css`、`docs/components.html`。
- 版本与规范：`TEMPLATE_VERSION`、`AGENTS.md`、`README.md`、`specs/DESIGN.md`、`specs/COMPONENTS.md`、`specs/CHECKLIST.md`、`specs/LESSONS.md`。
- 验收交付：`specs/TASK.md`、`specs/CHANGELOG.md`、`specs/references/ui-template-v2/` 内的 12 张运行截图。

## 价卡管理价格试算

在 `ui-template-v2` 新增入口与原生弹窗。独立试算使用现有报价函数及店铺佣金率，按需返回未舍入的费用明细，最终运费仍按原规则舍入到分。

- Windows Chrome 和 Edge 通过 A9。德国 €4.47、法国 €5.18、小计与代入公式均已核对。另验证国家未覆盖、物流属性缺失、0 kg、重量段边界、已隐藏模板、空模板店铺及佣金变更。
- 两款浏览器均验证 390px 单列布局、Esc 及焦点恢复，并通过 A1–A8 和 Excel 导入导出回归。Node.js 额外验证高精度中间费用和原商品报价的返回字段。
- 修改 `docs/index.html`、`docs/warehouse.css`、`docs/warehouse.js`、`docs/rate-card-model.js`、`specs/PRD.md`、`specs/DESIGN.md`、`specs/TASK.md`、`specs/CHANGELOG.md`。

## 商品批量换绑与试算操作

- Windows Chrome 和 Edge 通过 A10、A11。勾选换绑验证全选、选中计数、补填商品计费重量、取消和提交。商品乙换绑后保存德国 €3.18、法国 €4.24，SKU 重量仍为 0.30 kg。
- .xlsx 验证逐行不同模板、列顺序互换、空白行、行号、重选文件、重复及缺失 ID、跨店商品、未知或隐藏模板、国家未覆盖和整批提交。已有相同绑定时保留已存运费。
- 检查「计算运费」位于商品重量下方以及物流模板ID实列。通过 390px 预览、A1–A9 和原价卡 Excel 导入导出回归。
- 在 Chrome 验证挂起商品编辑期间完成批量换绑，再返回草稿保存库存时，新的物流绑定和原草稿库存修改都能保留。
- 修改 `docs/index.html`、`docs/warehouse.css`、`docs/warehouse.js`、`docs/rate-card-xlsx.js` 及 PRD、DESIGN、TASK 和 CHANGELOG。

## 数字物流模板 ID

- 在 `ui-template-v2` 将演示模板编号转换为 `100001` 至 `100009` 的正整数，同步更新演示商品绑定。新增模板从所有店铺的最大编号继续递增。
- Windows Chrome 和 Edge 通过 A12。在两店交替创建获得 `100010`、`100011`、`100012`。改名和隐藏保留编号，Excel 数值及纯数字文本均可导入。小数、旧字母编号和其他店铺的模板 ID 均被拦截。
- A1–A11 和价卡 Excel 导入导出回归通过。修改 `docs/index.html`、`docs/rate-card-model.js`、`docs/warehouse.js`、`docs/rate-card-xlsx.js` 及 PRD、DESIGN、TASK 和 CHANGELOG。

## 2026-11-27 合并前复查

在 `ui-template-v2` 以 `7597b9c` 为 B 基线开始，工作区起始干净。Windows 实测使用 Chrome 157.0.8103.80 和 Edge 158.0.4370.45，截图由 Chrome 本地 HTTP 运行生成。下列尺寸为 CSS 像素。

### 修复和实测

| 检查项 | B 基线 | 修复后及实测 |
| --- | --- | --- |
| P1-01 · 价卡操作命中区 | 编辑、隐藏 24×22，取消隐藏 48×22 | 编辑、隐藏 36×30，取消隐藏 60×30。按钮间隔 8，Tab 焦点描边 2。 |
| P1-01 · 价卡列表密度 | 操作列 110，1440 和 1280 宽度下末行底部 y=727 | 操作列 128，价卡操作单元格垂直内边距由 12 调为 8。两种视口末行底部仍为 y=727，九行完整可见。模板 ID 列分别为 271 和 236，前后同宽且无裁切。 |
| P1-01 · 商品列表操作 | 编辑 24×22，单独调价 48×22 | 编辑 36×30，单独调价 60×30。测试按钮边缘触发及 Esc 后焦点回位。 |
| P2-01 · 佣金率与国家运费 | 桌面宽度 650 | 桌面宽度 470，在 390×844 视口中实测为 358。字段、错误提示及底部动作均在视口内。国家运费子弹窗 Esc 返回父表原按钮，确认修改后回到该国运费行。 |
| P2-02 · Excel 读取失败 | 两种导入均提示检查文件 | 损坏工作簿在费率导入额外提示上方「模板下载」。商品换绑仍显示通用读取错误。合法费率导出文件可导回，损坏文件保留当前费率条目和未保存的模板名称。 |
| P2-03 · 费率控件边界 | 数值输入和下拉的默认边界 `#E6EBF2` | 默认边界 `#8592A5`，控件字号仍为 13px，焦点描边仍为 2px。两种桌面视口的数值框和下拉均能与静态文本区分。 |

P1-01 在每个浏览器的 1440×900 与 1280×800 视口，分别对首行、中部行及末行做两轮编辑、隐藏和取消隐藏。点击按钮下边缘内侧，核对编辑弹窗回显对应模板名、状态只改变目标行，以及关闭或复原后焦点回到相应按钮。

模板编辑与商品调价弹窗在两个桌面尺寸下宽度均为 1000px。1440×900 调价首屏保留德国与法国当前、试算运费。1280×800 与 B 基线一样，需要滚动弹窗内容查看运费行。A1–A12、费率 Excel 往返、价格试算和批量换绑回归通过。

### 对照截图

| 场景 | 1440×900 | 1280×800 |
| --- | --- | --- |
| 价卡列表与首行键盘焦点 | [B 基线](references/ui-template-v2-review/before-rates-1440.png) · [修复后](references/ui-template-v2-review/after-rates-1440.png) | [B 基线](references/ui-template-v2-review/before-rates-1280.png) · [修复后](references/ui-template-v2-review/after-rates-1280.png) |
| 费率编辑数值框和下拉 | [B 基线](references/ui-template-v2-review/before-rules-1440.png) · [修复后](references/ui-template-v2-review/after-rules-1440.png) | [B 基线](references/ui-template-v2-review/before-rules-1280.png) · [修复后](references/ui-template-v2-review/after-rules-1280.png) |

390×844 校验截图：[佣金率](references/ui-template-v2-review/after-commission-390.png) · [国家运费](references/ui-template-v2-review/after-country-390.png)。

### P2-04 发布交接

公开 [演示入口 /docs/](https://loda0130.github.io/warehouse-rate-card-demo/docs/) 及其 CSS、业务 JS、计价脚本和 Excel 脚本均返回 HTTP 200。[根地址](https://loda0130.github.io/warehouse-rate-card-demo/) 返回 Jekyll 渲染的仓库说明。公开 [部署记录](https://api.github.com/repos/loda0130/warehouse-rate-card-demo/deployments/8100339764) 指向 `main` 的 `7597b9c`，与根页资源标注的提交一致。

README 约定由 `main` 的 `/docs` 发布。匿名 Pages 设置接口返回 404，请发布负责人在 Settings → Pages 核对实际 Source、分支和目录，并确认期望根地址还是 `/docs/` 作为长期演示落地页。

### 母模板候选建议（另报）

- 紧凑行按钮可增加命中区变体，参考本次桌面最小 36×30、粗指针设备最小高 40，并验证表格行密度。
- 短表单可增加响应式 470px 宽度变体，供佣金率、国家运费等少字段场景使用。

本轮修改 `docs/warehouse.css`、`docs/warehouse.js`、`docs/rate-card-xlsx.js`、`specs/TASK.md`、`specs/CHANGELOG.md`，并新增上述 10 张截图。改动留在实验分支工作区，待确认后提交。

## 交接

业务仓库 `loda0130/warehouse-rate-card-demo`，实验分支 `ui-template-v2`，基线提交 `d510509`。重绘、截图和验收记录留在工作区，等待用户验收。待核验项为 macOS／Safari、移动真机，以及 GitHub Pages 发布目录配置和部署后的交互入口。

PRD 中两项待产品确认仍保留。本轮按商品级独立计费重量计算每个国家的运费。改费率或佣金后，已存运费在下次主动保存运费时更新，同一模板可勾选「更新已保存的运费」应用新试算。
