# 让网页和校园数据分开部署

网页和数据各有一个发布位置。玩家只访问网页。资源服务器按路径返回文件，不运行游戏逻辑，也不保存玩家足迹。建议使用 HTTPS。

作者计划在自己的服务器上开放在线体验。这里是部署说明，示例域名只用来说明目录结构。实际体验地址将公布在[项目首页](../README.md)。

**从 2.3 离线版准备服务器**　从[夸克网盘](https://pan.quark.cn/s/3a0fd8cb017e)下载 `Hogwarts-Offline-bf494850.zip`，核对[首页的 SHA-256](../README.md#下载与启动)。解压最外层后，在 `Hogwarts` 目录直接运行下方步骤。使用单独的 Git 工作副本时，可以把 `check` 和 `install` 的 `packs` 参数换成离线版的分包目录绝对路径。分享页供人下载，浏览器运行时需要按文件访问的 HTTP 目录。

## 1　安装匹配的资源

在项目根目录放好 `packs/` 中的 ZIP。

```sh
python3 tools/assets.py check packs
python3 tools/assets.py install packs
python3 tools/assets.py verify
```

第一条检查压缩包，第二条逐项按清单写出文件，第三条重读校验。安装中断可以重新执行。工具会重用已通过 SHA-256 检查的文件，遇到同路径的意外内容会报告冲突。先把冲突文件移到安全位置，再补装对应分包。若上一版仍在服务，保留原有版本目录。

需要 BC7 时给以上三条命令都加 `--gpu`。只有安装了对应加速包且浏览器报告支持时，才使用这一套显卡纹理。资源包的实际清单和校验值在 [assets.lock.json](../assets.lock.json) 中。

## 2　部署数据

将生成的 `assets/` **里面的版本目录**连同目录名称完整上传到静态存储。2.3.0 的版本目录是 `hc-de62b37b252976c3`。假设存储前缀是 `https://media.example.org/hogwarts/`，则 `ready.json` 的最终位置是 `https://media.example.org/hogwarts/<id>/ready.json`。这里的 `<id>` 等于锁文件中的 `id`。

可将元素位置按下表核对。

| 文件 | 作用 |
| --- | --- |
| `<id>/ready.json` | 网页先检查版本和清单摘要 |
| `<id>/packs/*.json` | 分包安装标记 |
| `<id>/campus.json` | 校园场景分区索引 |
| `<id>/navigation/` | 步行地面、楼层、物件与路线 |
| `<id>/craft/rooms/` | 可交互室内与室外构件 |
| `<id>/craft/views/` | 图册使用的 453 张实机照片，按浏览的地点读取 |
| `<id>/zones/`、`distant/`、`levels/` | 高精区域、远景与层次几何 |
| `<id>/textures/`、`stream/`、`sky/` | 材质、预览资源和环境照明 |

跨域时，资源服务器应允许网页站点读取静态文件。下例适用于网页在 `https://xuelinf.github.io/Hogwarts/` 的情况，部署到其他站点时替换为真实的来源域名。这里的 URL 只演示配置方式。

```http
Access-Control-Allow-Origin: https://xuelinf.github.io
Access-Control-Allow-Methods: GET, HEAD, OPTIONS
Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges
Vary: Origin
```

对版本目录里的不可变文件可以设置长期缓存。对 `index.html`、`site.config.js`、`game/Edition.js` 和其他未带版本的网页文件启用更新校验。静态服务要保留原始字节。已经过 meshopt 或 deflate 编码的二进制文件不能只因为扩展名而额外声明 HTTP `Content-Encoding`。缺失的资源应返回 404，避免被重写为首页。

## 3　发布网页

在 [site.config.js](../site.config.js) 里设置资源目录前缀。保留末尾斜杠，版本目录由代码自动补上。

```js
export const assetBase = 'https://media.example.org/hogwarts/';
export const delivery = 'auto';
```

静态站点只需要 `index.html`、`site.config.js`、`game/`、`src/`、`vendor/` 和 `ui/`。同时保留署名及许可。Worker 和 WebAssembly 跟随网页同源部署。为 `.js` 和 `.mjs` 配置 `text/javascript`，为 `.wasm` 配置 `application/wasm`。不要公开任何部署密钥或私有存储凭据。

如果希望网页和数据共用域名，保留 `assetBase = './assets/'`，让 `assets/` 与 `index.html` 同级即可。完整数据适合独立静态存储，请核对 [GitHub Pages 的站点限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)。

## 4　验收与回滚

先在本机用 `python3 serve.py --no-open --port 59741` 启动。给终端显示的根地址加上 `?delivery=stream&to=library01`，测试按需读取和阅览厅路线。这个参数可以演练加载顺序，实际带宽和跨域行为要在服务器上复核。

从清空站点缓存的浏览器进入，核对第一份 `ready.json`。搜索一栋带楼梯的建筑，进入第二层并操作一件物品，返回庭院，再开声音。检查是否出现 404、跨域限制或 WebGL 错误。

确认公开网址可用后，把首页的在线体验说明换成真实链接，并在仓库 About 的 Website 栏填写站点根地址。保留独立的离线下载入口。

更换数据时先上传并验证新的版本目录，最后发布配套网页代码。保留旧目录和旧代码可以回滚。不要在同一版本路径中混用两套几何、灯光和寻路数据。
