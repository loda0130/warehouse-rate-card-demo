# 海外仓物流价卡 Demo

海外仓商家按国家、物流属性和重量段维护费率，在商品新增、编辑和调价时预览各国运费。价卡管理和商品流程共用当前页面内存中的虚构数据，刷新即恢复演示初始值。

| 资料 | 用途 |
| --- | --- |
| [产品需求](specs/PRD.md) | 业务规则、字段、算例与验收 |
| [视觉与交互](specs/DESIGN.md) | 三张参考图及其实现口径 |
| [开发任务与验收记录](specs/TASK.md) | 实施结果、实测和交接 |
| [组件清单](specs/COMPONENTS.md) · [验收清单](specs/CHECKLIST.md) | 通用组件及验证要求 |
| [工作台](docs/index.html) · [组件页](docs/components.html) | 静态入口 |

母模板 pm-demo-template 1.1.0，main 快照 `d5431c65478795e78a04f35dd925e7a8157c74ab`。本地在根目录运行 `python -m http.server 8000 --bind 127.0.0.1 --directory docs`，打开 [本地工作台](http://127.0.0.1:8000/)。GitHub Pages 的目标来源为 `main` 分支的 `/docs`。
