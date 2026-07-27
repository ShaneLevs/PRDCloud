# PRD Cloud 部署脚本说明

## 使用方法

双击 `deploy.bat` 或运行 `python deploy.py`

## 执行流程

1. 构建 Docker 镜像
2. 导出镜像为 tar.gz（Python 压缩，无需 gzip 命令）
3. SSH 创建远程目录
4. SCP 上传镜像（带进度条）
5. 导入镜像并重启容器
6. 清理本地和远程临时文件

## 配置

编辑 `deploy.py` 顶部的变量：

```python
SERVER_IP = "192.168.50.74"
SERVER_PORT = 22
SERVER_USER = "root"
SERVER_PASS = "Tiansu12!@"
SERVER_PATH = "/opt/prdcloud"
```

## 前置要求

- Windows 系统
- WSL2 + Ubuntu 发行版（`wsl --install -d Ubuntu`），且其中已安装 Docker Engine
  - 脚本通过 `wsl -d Ubuntu -- docker` 调用 WSL 内的 Docker，Windows 侧无需安装 Docker（不使用 Docker Desktop）
  - 首次构建需拉取 `node:20-alpine` 基础镜像，WSL 内已配置国内镜像加速（`/etc/docker/daemon.json`）
- Python 3.x 已安装
- paramiko 库已安装（`pip install paramiko`）

## 访问地址

http://192.168.50.74:3456
