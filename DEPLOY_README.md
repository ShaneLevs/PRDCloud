# PRD Cloud 部署脚本说明

## 脚本列表

| 脚本 | 用途 |
|------|------|
| `deploy.bat` | 更新程序代码 |
| `deploy-data.bat` | 更新数据目录 |

## 使用方法

### 更新程序（代码修改后）

```bash
# 双击运行
deploy.bat
```

**执行流程：**
1. 构建 Docker 镜像
2. 导出镜像为 tar.gz
3. 上传到服务器
4. 导入镜像并重启容器
5. 清理临时文件

### 更新数据（data 目录修改后）

```bash
# 双击运行
deploy-data.bat
```

**执行流程：**
1. 压缩 data 目录
2. 上传到服务器
3. 备份旧数据并解压新数据
4. 重启容器
5. 清理临时文件

## 配置信息

如需修改服务器信息，编辑脚本顶部的变量：

```batch
set SERVER_IP=192.168.50.74
set SERVER_USER=root
set SERVER_PASS=Tiansu12!@
```

## 前置要求

- Windows 系统
- Docker Desktop 已安装
- Python 3.x 已安装
- paramiko 库已安装（`pip install paramiko`）

## 访问地址

部署完成后访问：http://192.168.50.74:3456
