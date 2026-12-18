# 上架手册（dshmarket / awesome-dsh-plugin）

> 结论先写清楚：**包本身已经按市场规范准备好并打包验证过；真正公开上架还差两件我做不了的事——一个公开可访问的代码仓库（或 npm 包）和你的 GitHub / npm 登录凭据。**
> 公开目录 `awesome-dsh-plugin` 的收录方式是去它自己的仓库提一个只增加单个 YAML 文件的 PR；不是往 `dshmarket` 应用仓库提 PR。

## 0. 现在包里已经就绪的

- `package.json`：`name: dsh-xiaoyu-memory`、`version: 1.0.0`、`type: module`、`dsh.bundle.patch`、`dsh.client`、`exports`（`.` / `./client` / `./locale/*.json` / `./icon`）、`files` 白名单、`engines.dsh: ^0.3.0-rc.3`。
- 运行时文件：`index.js`、`client.js`、`lib/store.mjs`、`cordis.patch.yml`。
- 展示资源：`locale/zh.json`、`locale/en.json`（均有 `meta.title` / `meta.description`）、原创 `icon.svg`。
- 文档：`README.md`、`CHANGELOG.md`、`LICENSE`（MIT）。
- 本地安装已验证：desktop profile 中 `dsh-xiaoyu-memory@1.0.0` 处于运行中，控制面板、工具、命令、摘要注入都实测通过。

## 1. 把代码放到公开 GitHub 仓库

1. 在 GitHub 新建 public 仓库 `dsh-xiaoyu-memory`，把本目录提交并推送到 `main`（不要带运行时记忆数据；那些不在本目录里）。
2. 给仓库加 topic：`dsh-plugin`（另外可以加 `dsh`、`deepseek-harness`、`memory`）。
3. 把 `package.json` 里缺的仓库信息补上（当前故意留空，避免写错你的用户名）：
   ```json
   "homepage": "https://github.com/<你的GitHub用户名>/dsh-xiaoyu-memory#readme",
   "repository": { "type": "git", "url": "git+https://github.com/<你的GitHub用户名>/dsh-xiaoyu-memory.git" },
   "bugs": { "url": "https://github.com/<你的GitHub用户名>/dsh-xiaoyu-memory/issues" }
   ```
4. 确认 `node --check index.js && node --check client.js && node test/store.test.mjs` 通过，打一个 release/tag（例如 `v1.0.0`）。

## 2. 发布到 npm（推荐；dshmarket 可以直接按 npm 包名装）

需要你本机登录过 npm（`npm whoami`）。

```powershell
npm pack --dry-run       # 先检查清单：不应包含 test/、tools/、.reference/、运行数据
npm publish --access public
```

如果 `dsh-xiaoyu-memory` 这个名字已被占用，把 `package.json` 的 `name` 改成你的 scoped 名（如 `@<scope>/dsh-xiaoyu-memory`）再发布，同时保留 `dsh.bundle` / `dsh.client` / `exports` 不变。

> 不想发 npm 也可以：dshmarket 支持直接填 GitHub 仓库/Release tarball 地址安装。

## 3. 提交到精选目录（awesome-dsh-plugin）

来源：[dshmarket README → 提交你的插件](https://github.com/dshmarket/dsh-market)、以及 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 当前的 `pr-body.md` 与 `data/plugins/*.yml` 样例（2026-12-18 查看）。

1. Fork `awesome-dsh-plugin/awesome-dsh-plugin`。
2. 在 `data/plugins/` 新建**一个** YAML 文件，文件名 `<你的GitHub用户名小写>__dsh-xiaoyu-memory.yml`，内容套用 `marketplace-entry.template.yml`（把 `<GITHUB_OWNER>` 替换成你自己的 GitHub 用户名）。
3. 提交一个只包含这个文件的 PR 到该仓库 `main`。PR body 可以照抄 `pr-body.md` 的勾选清单：
   - 我只加了 `data/plugins/<owner>__dsh-xiaoyu-memory.yml` 这一个文件（整个提交就这一个文件）。
   - 我的仓库 `package.json` 声明了 `dsh.bundle.patch`（`./cordis.patch.yml`），客户端半端 `dsh.client` 也在。
   - 我的仓库至少创建了 1 天（CI 门槛，太新就等一天再提）。
   - `category` 填了合适分类；description 说明插件做什么、不注水。
   - 仓库有 `dsh-plugin` topic。
4. 站点和 dshmarket 会自动收录，通常一天内生效。之后在 dshmarket 搜索「小鱼」「记忆」「dsh-xiaoyu-memory」即可一键安装。

## 4. 上架前检查表

- [ ] 公开 GitHub 仓库可访问、有 `dsh-plugin` topic、至少 1 天。
- [ ] `package.json` 的 `repository/homepage/bugs` 已填真实地址。
- [ ] `npm pack --dry-run` 文件列表正确；`icon.svg` 能正常解码（≤256 KiB）；locale JSON 合法。
- [ ] 新 clone 安装后，在 desktop profile 中可见标题、描述、图标和面板。
- [ ] 用全新账号/未登录状态试一次：不崩溃、不泄露前一个账号的记忆。
- [ ] 在干净 profile 中跑一遍本仓库的单元测试。

## 5. 备注

- 插件没有发布脚本、没有 postinstall、没有联网依赖；任何构建步骤都没有。
- 插件运行数据存在 `%USERPROFILE%\.dsh\xiaoyu-memory`，不会随 npm 包发布，也不会被打进 tarball。
- 当前环境没有 `git`、`gh`、`npm` 登录，也没有可用的 GitHub Token，所以本机无法替你把代码推到公开仓库或替你登录 npm —— 这一步需要你的账号授权；有了仓库和 token 后，其余步骤都可以按上表机械执行。
