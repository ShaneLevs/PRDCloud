# AI 标注约束（文档 ↔ 原型联动）

给 AI 写文档/原型时，按此规范打标注，实现双向联动。

**标识符是唯一连接键，所有出现处必须逐字符完全一致**（大小写/连字符敏感）。命名用简短 kebab-case 英文（`search-box`）。

## 三种写法

```
文档：  [文字](原型文件.html#标识符)         例 [查看搜索框](index.html#search-box)
原型：  <el data-prd-doc="文档名.md#标识符">  例 data-prd-doc="需求文档.md#search-box"
弹窗：  触发按钮 data-prd-open="标识符"，与弹窗本体、文档链接三处一致
```

## 规则

1. 原型文件名/文档名必须与真实文件名一致（写 basename）。
2. 标注放元素本体；弹窗标注放**内容盒**，不要放全屏遮罩上。
3. 不需要 id，不加任何配合 JS（纯声明式）。
4. 外链、内部锚点不加标注。
5. 同文件内标识符不重复；不同 HTML 文件可各自独立。
6. 写完自检：同一个需求的内 `#标识符` 不可重复，文档的每个 `#标识符` 在对应原型中存在且一致；原型每个 `data-prd-doc` 的文档名存在。

## 示例

```markdown
交互见 [查看搜索框](index.html#search-box)。
弹窗见 [查看提交弹窗](index.html#submit-modal)。
```

```html
<div class="card" data-prd-doc="需求文档.md#search-box">…</div>
<button data-prd-open="submit-modal">提交</button>
<div class="modal" data-prd-doc="需求文档.md#submit-modal">…</div>
```

