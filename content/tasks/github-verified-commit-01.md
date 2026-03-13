# 任务说明

在你自己的公开仓库中完成一次 **本地签名** 的提交，并把提交链接贴到平台里。

## 平台会检查什么

1. 该 commit 在 GitHub 页面上显示 `Verified`
2. `author` 或 `committer` 归属于当前登录用户
3. 提交邮箱为 GitHub 提供的 `@users.noreply.github.com`
4. commit message 精确等于 `SHA256("YYYY-MM-DD-username")`
5. diff 中出现与 `sha256` 计算相关的代码片段

## 建议做法

- 为本地 Git 配置 GPG 或 SSH signing key
- 在公共仓库中新建一个小脚本，输出或计算目标字符串的 sha256
- 使用当天日期和你的 GitHub 用户名拼出 commit message
- 推送后，确认 GitHub 页面展示了 `Verified`

## 提交格式

直接提交 commit URL，例如：

```text
https://github.com/your-name/your-repo/commit/0123abcd...
```
