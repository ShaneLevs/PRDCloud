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
- Docker Desktop 已安装
- Python 3.x 已安装
- paramiko 库已安装（`pip install paramiko`）

## 访问地址

http://192.168.50.74:3456
