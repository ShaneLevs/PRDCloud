import express from 'express';
import fs from 'fs/promises';
import path from 'path';

const router = express.Router();

// 共享的 stars 文件路径：data/.stars.json
function getStarsFile() {
  return path.resolve(process.cwd(), 'data', '.stars.json');
}

// 读取所有工作区的标星数据
async function readAllStars() {
  try {
    const content = await fs.readFile(getStarsFile(), 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

// 写入所有工作区的标星数据
async function writeAllStars(allStars) {
  await fs.writeFile(getStarsFile(), JSON.stringify(allStars, null, 2), 'utf-8');
}

// 读取指定工作区的标星列表
async function readStars(workspace) {
  const allStars = await readAllStars();
  return allStars[workspace] || [];
}

// 写入指定工作区的标星列表
async function writeStars(workspace, stars) {
  const allStars = await readAllStars();
  allStars[workspace] = stars;
  await writeAllStars(allStars);
}

// 获取标星列表
router.get('/', async (req, res) => {
  try {
    const workspace = req.workspace;
    const stars = await readStars(workspace);
    res.json(stars);
  } catch (error) {
    res.status(500).json({ error: '读取标星列表失败' });
  }
});

// 切换标星状态
router.post('/toggle', async (req, res) => {
  try {
    const workspace = req.workspace;
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: '缺少项目名称' });
    }

    const stars = await readStars(workspace);
    const index = stars.indexOf(name);

    let starred;
    if (index === -1) {
      stars.push(name);
      starred = true;
    } else {
      stars.splice(index, 1);
      starred = false;
    }

    await writeStars(workspace, stars);
    res.json({ starred });
  } catch (error) {
    res.status(500).json({ error: '切换标星失败' });
  }
});

export default router;
