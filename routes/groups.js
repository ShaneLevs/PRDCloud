import express from 'express';
import fs from 'fs/promises';
import path from 'path';

const router = express.Router();

// 共享的 groups 文件路径：data/.groups.json
function getGroupsFile() {
  return path.resolve(process.cwd(), 'data', '.groups.json');
}

// 读取所有工作区的分组数据
async function readAllGroups() {
  try {
    const content = await fs.readFile(getGroupsFile(), 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

// 写入所有工作区的分组数据
async function writeAllGroups(allGroups) {
  await fs.writeFile(getGroupsFile(), JSON.stringify(allGroups, null, 2), 'utf-8');
}

// 读取指定工作区的分组列表
async function readGroups(workspace) {
  const allGroups = await readAllGroups();
  return allGroups[workspace] || [];
}

// 写入指定工作区的分组列表
async function writeGroups(workspace, groups) {
  const allGroups = await readAllGroups();
  allGroups[workspace] = groups;
  await writeAllGroups(allGroups);
}

// 获取分组列表
router.get('/', async (req, res) => {
  try {
    const groups = await readGroups(req.workspace);
    res.json(groups);
  } catch (error) {
    res.status(500).json({ error: '读取分组列表失败' });
  }
});

// 创建分组
router.post('/', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: '分组名称不能为空' });
    }

    const groups = await readGroups(req.workspace);

    // 检查重名
    if (groups.some(g => g.name === name.trim())) {
      return res.status(400).json({ error: '分组名称已存在' });
    }

    groups.push({ name: name.trim(), items: [] });
    await writeGroups(req.workspace, groups);
    res.json({ success: true, groups });
  } catch (error) {
    res.status(500).json({ error: '创建分组失败' });
  }
});

// 更新分组（重命名、设置 items）
router.put('/:name', async (req, res) => {
  try {
    const oldName = decodeURIComponent(req.params.name);
    const { newName, items } = req.body;

    const groups = await readGroups(req.workspace);
    const group = groups.find(g => g.name === oldName);
    if (!group) {
      return res.status(404).json({ error: '分组不存在' });
    }

    // 重命名检查
    if (newName && newName.trim() && newName.trim() !== oldName) {
      if (groups.some(g => g.name === newName.trim())) {
        return res.status(400).json({ error: '分组名称已存在' });
      }
      group.name = newName.trim();
    }

    // 更新 items
    if (Array.isArray(items)) {
      group.items = items;
    }

    await writeGroups(req.workspace, groups);
    res.json({ success: true, groups });
  } catch (error) {
    res.status(500).json({ error: '更新分组失败' });
  }
});

// 删除分组
router.delete('/:name', async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const groups = await readGroups(req.workspace);
    const index = groups.findIndex(g => g.name === name);
    if (index === -1) {
      return res.status(404).json({ error: '分组不存在' });
    }

    groups.splice(index, 1);
    await writeGroups(req.workspace, groups);
    res.json({ success: true, groups });
  } catch (error) {
    res.status(500).json({ error: '删除分组失败' });
  }
});

// 更新分组排序
router.post('/reorder', async (req, res) => {
  try {
    const { orderedNames } = req.body;
    if (!Array.isArray(orderedNames)) {
      return res.status(400).json({ error: '排序数据格式错误' });
    }

    const groups = await readGroups(req.workspace);

    // 按指定顺序重排
    const reordered = [];
    for (const name of orderedNames) {
      const group = groups.find(g => g.name === name);
      if (group) reordered.push(group);
    }
    // 追加不在排序列表中的分组（理论上不应出现）
    for (const group of groups) {
      if (!reordered.includes(group)) reordered.push(group);
    }

    await writeGroups(req.workspace, reordered);
    res.json({ success: true, groups: reordered });
  } catch (error) {
    res.status(500).json({ error: '排序失败' });
  }
});

export default router;
