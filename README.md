# 港台第一台 节目表（GitHub Actions 版）

用 GitHub 自己的服务器（在境外）开真实浏览器，把《精灵一点》和《讲东讲西》的
历史集数一路翻出来，存成 `data.json`，同时生成一个能直接看的网页 `index.html`。

不用买服务器，不用挂梯子，每天自动跑。

---

## 一、准备

需要一个 GitHub 账号。没有就先去 https://github.com 注册（邮箱验证一下即可，免费）。

---

## 二、建仓库并上传

1. 登录 GitHub，右上角 `+` → `New repository`
2. 名字随便起，比如 `rthk`；选 **Public**（公开仓库的定时任务不扣免费额度）
3. 建好后点 `uploading an existing file`
4. 把这个文件夹里的**全部内容**拖进去（包括 `.github` 这个隐藏文件夹）：
   - `.github/workflows/rthk.yml`
   - `scrape.js`
   - `template.html`
   - `package.json`
   - `README.md`（本文件）
5. 下面点 `Commit changes`

> 提示：如果拖文件夹不成功，就一个个建文件、把内容粘进去。关键是
> `.github/workflows/rthk.yml` 这个路径不能错，GitHub 只认这个位置。

---

## 三、跑第一次

1. 仓库顶部点 **Actions** 标签
2. 左边选 `抓取港台节目表`
3. 右边点 `Run workflow` → 绿色按钮
4. 等 3～10 分钟（要翻两百多页，慢是正常的）
5. 跑完刷新仓库首页，会看到 `data.json` 和 `index.html` 被自动提交上来

想看它翻到哪一步了：点进这次运行 → `开始抓取` 那一步，日志里会一行行打印
"已加载 xx 条""已经翻到 01/01/2026，够了"。

---

## 四、让它变成一个网址（手机上也能看）

1. 仓库 `Settings` → 左边 `Pages`
2. `Source` 选 **Deploy from a branch**
3. 分支选 `main`，目录选 `/ (root)`，保存
4. 等一两分钟，页面上方会出现网址，形如
   `https://你的用户名.github.io/rthk/`

打开就是节目表，带搜索框，手机浏览器也能用。以后每天自动更新。

---

## 五、日常

- 每天北京时间 08:30 自动跑一次，有新集数就自动提交
- 想立刻更新：Actions → Run workflow
- 想改抓取范围：编辑 `scrape.js`
  - 加节目：往 `PROGRAMMES` 数组里加一条（`id` 是网址里 `programme/` 后面那段）
  - 往前多抓几个月：改 `STOP_DATE`

---

## 六、出问题怎么办

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志里"已加载 10 条"后再不动 | 港台改版，按钮的标记变了 | 把日志发我，我改选择器 |
| 报 `Timeout` | 网络抖动或站点慢 | 重新 Run 一次 |
| 提交那步失败 | 仓库没给写权限 | Settings → Actions → General → Workflow permissions 选 `Read and write` |
| 翻到一半停了 | 触发了 `MAX_CLICKS` 上限 | 改大 `scrape.js` 里的 `MAX_CLICKS` |

---

## 七、说明

- 数据来自 rthk.hk 公开页面，仅供个人收听参考
- 抓的是"日期 + 节目标题"，标题本身就是每集主题
- 主持、嘉宾这类提要只出现在最新一集，历史集数页面上没有，抓不到