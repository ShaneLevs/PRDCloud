"""
PRD Cloud Deploy Script
Usage: python deploy.py
"""
import subprocess
import sys
import os
import gzip
import paramiko

# ============ Configuration ============
IMAGE_NAME = "prdcloud"
IMAGE_TAG = "latest"
TAR_FILE = "prdcloud-image.tar.gz"
SERVER_IP = "192.168.50.74"
SERVER_PORT = 22
SERVER_USER = "root"
SERVER_PASS = "Tiansu12!@"
SERVER_PATH = "/opt/prdcloud"
# =======================================

# Docker 运行在 WSL2 Ubuntu 中（已卸载 Docker Desktop）。
# wsl.exe 会继承当前 Windows 工作目录（D:\PRDCloud → /mnt/d/PRDCloud），
# 因此 build 上下文和导出文件的相对路径无需改动。
DOCKER = "wsl -d Ubuntu -- docker"

def step(n, total, msg):
    print(f"\n[{n}/{total}] {msg}")

def ssh_exec(command):
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(SERVER_IP, port=SERVER_PORT, username=SERVER_USER, password=SERVER_PASS, timeout=30)
    stdin, stdout, stderr = client.exec_command(command)
    exit_code = stdout.channel.recv_exit_status()
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    client.close()
    if out:
        print(out)
    if err:
        print(err, file=sys.stderr)
    return exit_code

def scp_upload(local_path, remote_path):
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(SERVER_IP, port=SERVER_PORT, username=SERVER_USER, password=SERVER_PASS, timeout=30)
    sftp = client.open_sftp()
    local_size = os.path.getsize(local_path)
    print(f"  Uploading: {os.path.basename(local_path)} ({local_size / 1024 / 1024:.1f} MB)")

    transferred = [0]
    def progress(sent, total):
        pct = sent / total * 100
        if sent - transferred[0] > total * 0.05 or sent == total:
            transferred[0] = sent
            filled = int(pct / 100 * 50)
            bar = "#" * filled + "-" * (50 - filled)
            print(f"\r  [{bar}] {pct:.1f}%", end="", flush=True)

    sftp.put(local_path, remote_path, callback=progress)
    print()
    sftp.close()
    client.close()

def run(cmd, check=True):
    print(f"  $ {cmd}")
    result = subprocess.run(cmd, shell=True)
    if check and result.returncode != 0:
        print(f"\nERROR: Command failed (exit code {result.returncode})")
        sys.exit(result.returncode)
    return result.returncode

def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    print("=" * 40)
    print("  PRD Cloud Deploy")
    print("=" * 40)

    # Preflight: 确认 WSL Ubuntu 中的 Docker 可用
    if run(DOCKER + ' version --format "WSL Docker OK: server {{.Server.Version}}"', check=False) != 0:
        print("\nERROR: 无法调用 WSL Ubuntu 中的 Docker。")
        print("请确认：1) WSL 已安装 Ubuntu 发行版；2) WSL 内已安装并启动 Docker Engine")
        sys.exit(1)

    # Step 1: Build
    step(1, 5, "Building Docker image...")
    run(f"{DOCKER} build --pull=false -t {IMAGE_NAME}:{IMAGE_TAG} .")
    print("  Done.")

    # Step 2: Export
    step(2, 5, "Exporting image...")
    tar_raw = "prdcloud-image.tar"
    run(f"{DOCKER} save {IMAGE_NAME}:{IMAGE_TAG} -o {tar_raw}")
    print(f"  Compressing...")
    with open(tar_raw, "rb") as f_in, gzip.open(TAR_FILE, "wb") as f_out:
        while chunk := f_in.read(1024 * 1024):
            f_out.write(chunk)
    os.remove(tar_raw)
    print("  Done.")

    # Step 3: Create remote directory
    step(3, 5, "Creating server directory...")
    code = ssh_exec(f"mkdir -p {SERVER_PATH}/data")
    if code != 0:
        print("\nERROR: SSH connection failed")
        sys.exit(1)
    print("  Done.")

    # Step 4: Upload
    step(4, 5, "Uploading image...")
    scp_upload(TAR_FILE, f"{SERVER_PATH}/{TAR_FILE}")
    print("  Done.")

    # Step 5: Import and restart
    step(5, 5, "Importing image and restarting container...")
    # docker rm -f 一步完成强制停止+删除旧容器：
    # 旧写法 stop + rm 两步之间有竞态（stop 返回后容器状态可能尚未稳定，rm 静默失败），
    # 且 2>/dev/null 把失败原因吞掉了，最终只在 docker run 时以名称冲突的形式暴露
    cmd = (
        f"cd {SERVER_PATH} && "
        f"docker rm -f prdcloud; "
        f"docker load < {TAR_FILE} && "
        f"docker run -d --name prdcloud --restart unless-stopped "
        f"-p 3456:3456 "
        f"-v {SERVER_PATH}/data:/app/data "
        f"{IMAGE_NAME}:{IMAGE_TAG} && "
        f"rm -f {TAR_FILE}"
    )
    code = ssh_exec(cmd)
    if code != 0:
        print("\nERROR: Container restart failed")
        sys.exit(1)
    print("  Done.")

    # Cleanup
    if os.path.exists(TAR_FILE):
        os.remove(TAR_FILE)

    print()
    print("=" * 40)
    print(f"  Deploy Complete!")
    print(f"  Access: http://{SERVER_IP}:3456")
    print("=" * 40)

if __name__ == "__main__":
    main()
