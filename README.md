# 海外仓物流价卡 Demo

海外仓商家按国家、物流属性和重量段维护费率，在商品新增、编辑和调价时预览各国运费。价卡管理和商品流程共用当前页面内存中的虚构数据，刷新即恢复演示初始值。

| 资料 | 用途 |
| --- | --- |
| [产品需求](specs/PRD.md) | 业务规则、字段、算例与验收 |
| [视觉与交互](specs/DESIGN.md) | 三张参考图及其实现口径 |
| [开发任务与验收记录](specs/TASK.md) | 实施结果、实测和交接 |
| [组件清单](specs/COMPONENTS.md) · [验收清单](specs/CHECKLIST.md) | 通用组件及验证要求 |
| [工作台](docs/index.html) · [组件页](docs/components.html) | 静态入口 |

本分支采用 pm-demo-template [1.2.0](TEMPLATE_VERSION)，来源快照 `dfdafe34c81381234a765a569c815f034f222e99`。布局由 [styles.css](docs/styles.css) 加载，[设计 Token](docs/ui/tokens.css) 和 [公共组件](docs/ui/components.css) 取自同一快照。

在仓库根目录运行 `python -m http.server 8080 --bind 127.0.0.1 --directory docs`，打开 [本地工作台](http://127.0.0.1:8080/)。GitHub Pages 的目标来源为 `main` 分支的 `/docs`。
