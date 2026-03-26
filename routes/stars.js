import express from 'express';
import fs from 'fs/promises';
import path from 'path';

const router = express.Router();
const STARS_FILE = path.resolve(process.cwd(), 'data/.stars.json');

// 读取标星列表
async function readStars() {
  try {
    const content = await fs.readFile(STARS_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

// 写入标星列表
async function writeStars(stars) {
  await fs.writeFile(STARS_FILE, JSON.stringify(stars, null, 2), 'utf-8');
}

// 获取标星列表
router.get('/', async (req, res) => {
  try {
    const stars = await readStars();
    res.json(stars);
  } catch (error) {
    res.status(500).json({ error: '读取标星列表失败' });
  }
});

// 切换标星状态
router.post('/toggle', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: '缺少项目名称' });
    }

    const stars = await readStars();
    const index = stars.indexOf(name);

    let starred;
    if (index === -1) {
      stars.push(name);
      starred = true;
    } else {
      stars.splice(index, 1);
      starred = false;
    }

    await writeStars(stars);
    res.json({ starred });
  } catch (error) {
    res.status(500).json({ error: '切换标星失败' });
  }
});

export default router;