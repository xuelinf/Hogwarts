# 给 Agent 的校园手册

[首页与完整离线版](../README.md)　·　[地点、编号与互动](atlas.md)　·　[仓库指引](../AGENTS.md)　·　[引擎目录](development.md)　·　[自己部署](hosting.md)

一位访客想去图书馆，一位作者想在图书馆里留下线索。他们打开同一个仓库，需要的帮助很不同。先弄清对方想**进去走走**、**了解构造**，还是**在副本中续作**。

## 先看手里有什么

| 能找到的文件 | 现在能做的事 |
| --- | --- |
| 只有 GitHub 仓库 | 阅读 [图册索引](../ui/album.html)、查找地点、设计路线、修改程序、跑无资产测试。照片文件和三维校园在分包里。 |
| 完整版的 `Hogwarts/bin/` 和 `Hogwarts/packs/` | [按系统打开启动器](../README.md#下载与启动)，使用启动窗口显示的网址。整包可离线运行，无需先安装分包。 |
| 仓库和已解压的完整包 | 对比两份 `assets.lock.json` 的 `id`。不同版本分开运行。保留完整包，在副本中修改程序。 |
| 已有可访问的资源服务 | 先核对版本和 `ready.json`，按[部署文档](hosting.md)填写资源父目录。网页地址、网盘分享页、资源根目录用途不同。 |

资源缺失时，先告诉访客[去哪里下载](../README.md#下载与启动)。需要登录网盘的操作由访客自己完成。拿到已解压目录的路径就够了。不要索取账号、密码、Cookie 或私人网盘令牌。

### 用现有分包启动开发副本

**19B「钟楼与手稿」**　[下载完整包](../README.md#下载与启动)，复制解压出的 `Hogwarts` 作为开发副本。先确认副本中 `assets.lock.json` 和 `game/Edition.js` 都是 `hc-134ac94c72cd74c7`。在副本里按[源码启动步骤](../README.md#从源码运行)运行。19B 有 27 个基础包和 4 个 BC7 包，完整展开约 4.47 GB。

**GitHub 主分支 2.3**　以下克隆示例配套[旧版 2.3 资源](release-2.3.md#下载与校验)。假设开发仓库和解压后的 2.3 文件夹 `Hogwarts` 放在同一个父目录下。已克隆的仓库直接进入其根目录即可。

~~~sh
git clone https://github.com/xuelinf/Hogwarts.git Hogwarts-dev
cd Hogwarts-dev
python3 tools/assets.py check "../Hogwarts/packs" --gpu
python3 tools/assets.py install "../Hogwarts/packs" --gpu
python3 tools/assets.py verify --gpu
python3 serve.py --no-open --port 59741
~~~

需要 Python 3.8 或更新版本。Windows 使用 `py -3` 代替 `python3`。分包在别处时，将两处 `"../Hogwarts/packs"` 换成实际路径。第一个检查逐包验散列，安装命令将校验过的文件写到开发目录的 `assets/<id>/`，`verify` 会重读安装结果。完整 2.3 资源展开约占 4.33 GB。若只有 26 个基础包，三条命令都去掉 `--gpu`。本机端口被占用时，以终端输出的地址为准。

如果程序提示版本不一致，核对当前 [assets.lock.json](../assets.lock.json)、[game/Edition.js](../game/Edition.js) 和完整包里的 `assets.lock.json`。2.3.0 对应 `hc-de62b37b252976c3`。遇到同名文件内容冲突，保留现场，换一个干净的工作目录验证，不要覆写访客的改动。

## 不下载模型，也能先写一条散步路线

[图册](../ui/album.html)的 `const all=` 保存全部 453 个目的地。下面的只读示例取出三个真实编号。在仓库根目录创建 `scratch/` 文件夹，将代码存为 `scratch/walk.mjs`，用 Node.js 18+ 执行 `node scratch/walk.mjs`。也可以交给 Agent 在内存中执行。

~~~js
import { readFileSync } from 'node:fs'

const html = readFileSync('ui/album.html', 'utf8')
const match = html.match(/^const all=(\[.*\]);$/m)
if (!match) throw new Error('Album index not found')
const stops = new Map(JSON.parse(match[1]).map(stop => [stop.id, stop]))

for (const id of ['library01', 'clock05', 'O']) {
  const stop = stops.get(id)
  if (!stop) throw new Error('Unknown destination ' + id)
  console.log(stop.group, stop.title, './?to=' + encodeURIComponent(id))
}
~~~

### 第一条作品 · 钟声之后

| 站点 | 打开地图的相对地址 | 留给漫游者的一句话 |
| --- | --- | --- |
| 图书馆一层 · 阅览厅 | `./?to=library01` | 唤醒羽毛笔。它落下第一笔的时候，看看纸上的影子。 |
| 钟楼五层 · 报时厅 | `./?to=clock05` | 按 V 开启环境声。拉一下鸣钟绳，等最后一点余响散去再下楼。 |
| 湖岸 · 船屋码头 | `./?to=O` | 走到栈桥尽头，回头找一找刚才那座塔。 |

在 2.3.0 完整离线版里，从南门前庭依次选择这三个地点并实走，地图分段显示约 88 米、132 米和 294 米。第二段要爬高约 33 米。换起点后里程会变。

最后一个编号是大写字母 **O**。把相对地址接在正在运行的校园根目录下，保留部署子路径。地址只预选一个目的地，不能把三个编号串成一个参数。实际距离和通行路线由当前站位、楼层与活动楼梯决定。图册坐标可以帮你认方向，不能用两点间的直线替代步行路线。

**最小续作**　先用三站表格做一份散步手册。若要把它放进界面，可以给地图增加一个可收起的路线栏。在 [main.js](../game/main.js) 中找到 `destination(stop)`，复用它选择下一站，等待玩家按「沿路前往」。到站提示沿用 `t.onArrive`，保留原有保存逻辑。允许跳过一站、按空格停下和退出路线。不要在玩家每次走动时重载网页。

**验证这条路线**　从前庭出发，先测中途停止和手动接管，再走完三站。站在不同楼层重试。输入一个不存在的编号时应留在原位，仍能打开地图。用同一浏览器和地址重开，核对足迹与设定。只读过索引时，将结果标为「已核对编号，尚未实走」。

## 再往里走

### 让已有物件回应玩家

从一支羽毛笔入手。`library01` 的交互名为「唤醒羽毛笔」，动作类型是 `letters`。[Reach.js](../game/Reach.js) 判断是否够得着，[Actuators.js](../game/Actuators.js) 处理动作和重复触发，[WestWing.js](../game/WestWing.js) 更新书写状态。可先增加一条写完后才出现的阅读提示。分别测试连续触发、隔着书桌尝试、走出房间再回来、关闭环境声。若需要新音效，参考 [Foley.js](../game/Foley.js)。

### 调整一种材质

想让石材在雨后更可信，可以先在同一条路上对比拱下干燥面、露天铺地和近处石缝。检查 [Look.js](../src/Look.js) 与 [Weathering.js](../game/Weathering.js)，保留原始贴图、法线方向和世界尺度。只动一种材质，观察逆光、侧光、近看及移动中的反光。固定机位用 **B** 留影，同时用 **P** 检查实际行走表现。留影采用额外采样，不能用静帧质量推断实时帧率。

### 加一间真正能走进去的房间

仅扩展浏览器功能时，可以复用已有房间、材质和机关。新增实体空间还要准备可编辑的几何、光照和通行数据。原始 Blender 场景和全套离线烘焙工具另行维护，当前仓库提供运行端和加载逻辑。

1. 先在自己的副本里用米制坐标确定地面高度、门洞、窗洞和上下层关系。Y 向上，北为负 Z。从走廊内外两个方向检查开口和视线。
2. 对照 [Rooms.js](../game/Rooms.js)、[Workshop.js](../game/Workshop.js) 和 [Stream.js](../game/Stream.js)，核对加载、光照、动作枢轴和离开区域后的释放。避免把细节几何全部放进首屏。
3. 同步 [行走地面](../game/Ground.js)、[寻路](../game/Paths.js)、[楼层目录](../game/Directory.js)、[平面图](../game/Plan.js)和图册。验证去程、回程、窄门、上下楼、交互范围以及从窗外观察时的遮挡。
4. 新资产需要独立的可追溯版本、分包、清单、摘要和实机记录。参考 [部署与回滚](hosting.md)。不要把编辑后的数据塞回原版资源编号，或把大型分包提交到源码仓库。

## 怎样说明自己做到了哪一步

- **代码**　在根目录运行 `node --test` 和 `python3 -B -m unittest discover -s tests`。启动器变更另按[开发指南](development.md)测试。
- **体验**　给出起点、终点和操作步骤。保留同机位前后图，记录设备、浏览器、视口、画质、首次加载与再次进入的差异，注明平均帧率、慢帧和报错。
- **交接**　列出修改文件、如何试用、如何回退、哪些平台和操作没有验证。使用新的外部材料时记录来源及授权。对外发布前核对[原作与第三方材料的使用范围](../CREDITS.md)。
