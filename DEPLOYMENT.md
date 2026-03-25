# 生产环境部署指南

## 快速开始

### 首次部署
```bash
# 1. 克隆代码
git clone <repo-url>
cd JOJ

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env 填入真实配置（特别是 NEXTAUTH_URL=https://你的域名）

# 3. 启动服务
docker compose -f docker-compose.prod.yml up -d --build

# 4. 初始化数据库
docker compose -f docker-compose.prod.yml exec -T app npx prisma migrate deploy

# 5. 设置定时备份
chmod +x backup.sh
crontab -e  # 添加：0 2 * * * /path/to/backup.sh
```

### 日常更新
```bash
./deploy.sh
```

## 一、数据持久化

### Docker Volumes（已配置）
数据存储在 Docker volumes 中，**不会因为容器重启而丢失**：
- `postgres_data`: 主数据库数据
- `judge0_data`: Judge0 数据库数据

查看 volumes：
```bash
docker compose -f docker-compose.prod.yml config --volumes
docker volume ls | grep -E "postgres_data|judge0_data"
# 实际 volume 名会带 Compose project 前缀，例如 joj_postgres_data
docker volume inspect joj_postgres_data
```

### 数据备份
每天自动备份数据库：
```bash
# 添加到 crontab
chmod +x backup.sh
crontab -e
# 添加：0 2 * * * /path/to/backup.sh
```

手动备份：
```bash
./backup.sh
```

恢复备份：
```bash
gunzip < backup.sql.gz | docker exec -i geek_oj_db psql -U postgres -d geek_oj
```

## 二、进程守护

### 方案1：Docker restart policy（推荐）
`docker-compose.prod.yml` 已配置 `restart: always`，容器会自动重启。

### 方案2：systemd 服务
创建 `/etc/systemd/system/geek-oj.service`：
```ini
[Unit]
Description=Geek OJ Platform
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/path/to/JOJ
ExecStart=/usr/bin/docker compose -f docker-compose.prod.yml up -d
ExecStop=/usr/bin/docker compose -f docker-compose.prod.yml down

[Install]
WantedBy=multi-user.target
```

启用服务：
```bash
sudo systemctl enable geek-oj
sudo systemctl start geek-oj
sudo systemctl status geek-oj
```

## 三、Docker Compose 维护

### 镜像管理
Docker Compose **不会每次重新拉取镜像**，除非：
- 使用 `docker compose pull`
- 使用 `--pull always` 参数

查看当前镜像：
```bash
docker images | grep -E "postgres|judge0|geek"
```

### 更新策略
```bash
# 1. 拉取最新代码
git pull

# 2. 重建并更新服务（会有短暂重启，不是零停机）
docker compose -f docker-compose.prod.yml up -d --build

# 3. 运行数据库迁移
docker compose -f docker-compose.prod.yml exec -T app npx prisma migrate deploy
```

或使用部署脚本：
```bash
chmod +x deploy.sh
./deploy.sh
```

## 四、监控与日志

### 查看日志
```bash
# 所有服务
docker compose -f docker-compose.prod.yml logs -f

# 特定服务
docker compose -f docker-compose.prod.yml logs -f app
docker compose -f docker-compose.prod.yml logs -f postgres
docker compose -f docker-compose.prod.yml logs -f judge0-worker
```

### 健康检查
```bash
# 查看容器状态
docker compose -f docker-compose.prod.yml ps

# 查看资源使用
docker stats
```

## 五、停止与删除

### 仅停止生产环境
```bash
docker compose -f docker-compose.prod.yml stop
```

这会停止 `app`、`postgres`、`judge0`、`judge0-worker`、`judge0_db`、`redis`，但不会删除容器和 volumes。

### 停止后重新启动
```bash
docker compose -f docker-compose.prod.yml start
```

### 删除容器但保留数据
```bash
docker compose -f docker-compose.prod.yml down
```

这会删除容器和默认网络，但保留 Docker volumes，数据库数据不会丢失。

### 完全删除生产环境（含数据）
```bash
docker compose -f docker-compose.prod.yml down -v --remove-orphans
```

这会删除：

- 所有生产环境容器
- 默认网络
- `postgres_data` 和 `judge0_data` 对应的 Docker volumes
- 由当前 compose 管理的孤儿容器

如需连本地构建出来的应用镜像也一起删除，可额外执行：

```bash
docker compose -f docker-compose.prod.yml down -v --remove-orphans --rmi local
```

注意：`down -v` 会永久删除生产数据库和 Judge0 数据库，请先确认已经完成备份。

## 六、故障排查

### 容器无法启动
```bash
docker compose -f docker-compose.prod.yml logs app
docker compose -f docker-compose.prod.yml restart app
```

### 数据库连接失败
```bash
# 检查数据库是否就绪
docker exec geek_oj_db pg_isready -U postgres

# 重启数据库
docker compose -f docker-compose.prod.yml restart postgres
```

### 清理并重启
```bash
# 会造成整站短暂停机，仅在需要彻底重建容器时使用
docker compose -f docker-compose.prod.yml down
docker compose -f docker-compose.prod.yml up -d --build
```

## 七、安全建议

1. 修改默认密码（`.env` 中的 `DB_PASSWORD`）
2. 使用 HTTPS（配置 Nginx 反向代理）
3. 限制数据库端口仅内网访问
4. 定期更新镜像版本
5. 启用防火墙规则

## 八、当前生产拓扑约定

- `app` 暴露 `3000`
- `postgres` 只通过 Docker 内网提供 `5432`
- `judge0` 只通过 Docker 内网提供 `2358`
- `judge0-worker` 为常驻评测进程，当前限制为最多 `4` 个 worker
- `judge0_db` 仅供 Judge0 使用
- `redis` 仅供 Judge0 队列使用
- 生产环境建议通过 `.env` 或 `docker compose --env-file <file>` 注入密钥
- 生产环境的 `NEXTAUTH_URL` 应配置为正式的 HTTPS 域名
