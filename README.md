# Hogwarts · 霍格沃茨

**[夸克下载 2.3](https://pan.quark.cn/s/3a0fd8cb017e "Windows 和 Mac 完整离线版 · 约 3.60 GB")** [启动](#下载与启动) [Agent](docs/agent-guide.md) [部署](docs/hosting.md) [English](docs/english.md)

从礼堂到图书馆，在书里只消翻过一页。

可从长桌旁起身，走到图书馆靠窗的座位，究竟要踏过多少级石阶？要是楼梯在脚下转了个方向，下一扇窗外，会是钟楼，还是黑湖？

我们把书页间省略的那段路，留给你走。

[![雨后的南门前庭，喷泉、石拱与远处亮起灯的塔楼](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/courtyard.jpg)](docs/courtyard.jpg)

深秋，雨刚停。前庭的石板还映着天光，风把几片落叶赶到拱廊下。推门进礼堂，晚餐的盘子还摆在长桌上，烛火一簇簇悬在半空。图书馆里，一支羽毛笔在摊开的书页上方等你。再往远处走，沿着崖壁下到船屋，回头就能看见方才走过的塔楼。

这是一座用 **Three.js 和 WebGL 2** 搭建的非官方三维校园。室内外共用同一套坐标，地图连接 **100 个建筑与分区、409 个楼层和平台**。你可以自己认路，也可以请地图带路。半路看见一条喜欢的回廊，随时可以改变主意。

**在线体验筹备中**　后续将在作者自己的服务器开放浏览器试玩，入口会放在这里。现在可以下载 Windows 与 macOS 共用的完整离线版。

## 下载与启动

**[从夸克网盘下载完整离线版](https://pan.quark.cn/s/3a0fd8cb017e)**　约 **3.60 GB**

`Hogwarts-Offline-bf494850.zip`　[2.3.0「雨后过桥」更新与实测](docs/release-2.3.md)

1. 下载完整 ZIP，预留约 **8 GB** 空间。解压最外面一层，进入 `Hogwarts` 文件夹。保留 `bin/` 和 `packs/` 的原样，里面的 30 个 ZIP 不需要逐一解压。
2. 双击与你的电脑对应的启动文件。
   - **Windows**（x64 或 ARM64）<br>`Open-Windows.cmd`
   - **Mac**（Apple 芯片或 Intel）<br>`打开校园漫游.command`
3. 启动器会打开浏览器。漫游时保留启动窗口，结束后按 `Ctrl+C`。若浏览器没有自动打开，把窗口显示的本机网址粘贴到启用硬件加速的 Chrome 或 Edge。

完整包内置启动器和校园数据，解压后可断网使用，无需安装 Python 或 Node.js。请从启动器进入，直接打开 `index.html` 无法读取完整校园。GitHub 绿色 **Code → Download ZIP** 下载的是开发源码，里面没有模型和纹理分包。

<details>
<summary>核对版本、下载完整性和系统提示</summary>

| 核对项 | 2.3 完整版 |
| --- | --- |
| 对应程序 | [bf494850](https://github.com/xuelinf/Hogwarts/tree/bf494850073390ad8a90b6da4266b09d56056896) |
| 配套资源 | `hc-de62b37b252976c3`，26 个基础包和 4 个可选 BC7 纹理包 |
| 外层 ZIP 大小 | 3,597,206,490 字节 |

**外层 ZIP 的 SHA-256**

~~~text
3e0b8a40140b0dca2fb3a750285a84c4765738ca1d3a9f8165efe2a4c7c28578
~~~

在 ZIP 所在目录打开终端，核对结果是否与上方一致。Windows 的哈希可能以大写显示。

~~~powershell
Get-FileHash -Algorithm SHA256 .\Hogwarts-Offline-bf494850.zip
~~~

~~~sh
shasum -a 256 Hogwarts-Offline-bf494850.zip
~~~

本版启动器没有 Windows 发布者签名或 Apple 公证。若系统策略阻止运行，可用下方的 Python 方式启动，保留现有安全设置。设置和足迹保存在浏览器本地，换浏览器或端口后可能看不到原来的进度。

</details>

## 第一晚，去哪里？

按 **M → 图册**，从 453 张实机照片里挑一处。点 **在校园中寻路 → 沿路前往**，向导会从你站着的地方开始带路。按空格停下，靠近带有提示的物件，按 **R** 或单击。

| 大礼堂 · 长桌 | 图书馆 · 阅览厅 |
| --- | --- |
| [![从长桌之间望向彩窗和悬浮的蜡烛](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/hall.jpg)](docs/hall.jpg) | [![书桌上的羽毛笔、封蜡和烛台](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/reading.jpg)](docs/reading.jpg) |
| 在长桌旁找一找「点亮礼堂星穹」，然后抬头。 | 按「唤醒羽毛笔」，看它在纸上写字。 |
| **钟楼 · 下轮室** | **学院塔 · 行李间** |
| [![木架之间的黄铜齿轮与钟楼高窗](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/clock.jpg)](docs/clock.jpg) | [![螺旋梯旁的铅条彩窗和一张小书桌](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/stair.jpg)](docs/stair.jpg) |
| 在三层转动校时齿轮，再上五层拉动鸣钟绳。 | 沿着螺旋梯绕半圈，按住 C 看彩窗上的铅条。 |

临走前，在地图里搜「东栈桥」。走到木板尽头，转过身，看看这一路究竟有多远。

[![从湖边望向覆着薄雾的高地，木栈桥外的水面泛起细波](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@bf494850073390ad8a90b6da4266b09d56056896/docs/loch.jpg)](docs/loch.jpg)

*以上画面均取自 2.3 的实时三维场景。点图可看仓库原图，也可直接浏览 [六张实机照片](docs/)。*

## 漫游与拍照

| 想做什么 | 操作 |
| --- | --- |
| 行走 / 跑步 | WASD / 按住 Shift，也可双击可达地面 |
| 环顾 / 近看 | 拖动鼠标，右键锁定视角，Esc 释放，按住 C 近看 |
| 地图 / 足迹 | M / J，空格停止带路 |
| 互动 / 提灯 / 环境声 | R / L / V |
| 留影 / 隐藏界面 / 全屏 | B 拍摄长边 3840 像素的照片，H / F 切换界面与全屏 |
| 查看性能 | P 显示帧率、渲染分辨率和绘制量 |

## 和 Agent 一起续写

把仓库地址和下面这段话交给你的编程 Agent。若已下载离线版，再告诉它解压后的 `Hogwarts` 文件夹在哪里。

> 请先读仓库根目录的 AGENTS.md，检查当前版本和本地资源。能运行时，启动校园，帮我从图书馆的阅览厅走到钟楼报时厅，再到船屋码头。没有资源时，先从图册核对三个地点，给我一份可以照做的路线和缺少的文件。
>
> 我想在自己的副本里做一条「钟声之后」的黄昏散步路线。请沿用现有寻路和交互，写三段简短的观察提示，允许中途停下。完成后告诉我改了什么、怎样体验、哪些步骤实际测过。

[Agent 入口](AGENTS.md)　[续作示例](docs/agent-guide.md)　[开发与测试](docs/development.md)

## 从源码运行

需要 Python 3.8 或更新版本。已解压完整离线版时，可以直接把它的 `packs` 目录作为来源。下例在仓库根目录读取 `packs/`，也可以将前两条命令中的 `packs` 换成带引号的实际路径。Windows 将 `python3` 换成 `py -3`。

~~~sh
python3 tools/assets.py check packs --gpu
python3 tools/assets.py install packs --gpu
python3 tools/assets.py verify --gpu
python3 serve.py --port 59741
~~~

打开终端打印的网址。安装时会在 `assets/` 下另写出约 4.33 GB 的资源。仅有基础分包时，去掉三处 `--gpu`。资源安装完成后，也可用 Node.js 18+ 执行 `npm start`。仅做代码测试可直接运行 `node --test` 和 `python3 -B -m unittest discover -s tests`。

**自己部署**　网页与资源可同域或分开托管。夸克链接用于下载完整离线包。网页需要能按路径读取的静态资源目录，详见[服务器部署与回滚](docs/hosting.md)。

## 关于这座校园

这是独立制作的非官方探索作品。建筑布局、房间与路线按本项目的空间设计重新编排。项目不提供电影片段、电影原声或商业游戏提取物。相关名称和作品权益属于各自权利人。

第三方依赖与素材见 [CREDITS.md](CREDITS.md)。原创代码和场景尚未授予通用开源许可。公开发布改编作品或重新分发素材前，请分别核对适用的授权范围。
