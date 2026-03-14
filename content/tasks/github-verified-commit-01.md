# 任务说明

在你自己的公开仓库中完成一次 **本地签名** 的提交，并把提交链接贴到平台里。

## 平台会检查什么

1. 该 commit 在 GitHub 页面上显示 `Verified`
2. `author` 或 `committer` 归属于当前登录用户
3. 提交邮箱为 GitHub 提供的 `@users.noreply.github.com`
4. commit message 精确等于 `SHA256("YYYY-MM-DD-username")`
5. commit 里只允许变更一个源码文件
6. 平台会按文件后缀自动识别语言，并把该文件拉到 Judge0 seedbox 编译/运行
7. 程序标准输出必须等于第 4 条伪代码表达式的实际 SHA256 十六进制结果

## 建议做法

- 为本地 Git 配置 GPG 或 SSH signing key
- 在公共仓库中新建一个小脚本，只改动这一个文件，并输出目标字符串的 sha256
- 使用当天日期和你的 GitHub 用户名拼出 commit message
- 推送后，确认 GitHub 页面展示了 `Verified`

## 输出要求

- 不需要读取标准输入，直接输出 `YYYY-MM-DD-username` 这段字符串的 SHA256 十六进制结果
- 平台当前按后缀识别语言：`.py`、`.c`、`.cpp` / `.cc` / `.cxx`、`.java`

## 提交格式

直接提交 commit URL，例如：

```text
https://github.com/your-name/your-repo/commit/0123abcd...
```
