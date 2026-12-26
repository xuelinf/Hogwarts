# Hogwarts · 霍格沃茨

一座可以步行探索的高地魔法学校。雨停之后，沿石桥走到前庭，循着钟声爬上塔楼，或在图书馆里找一张还有烛火的书桌。

**[运行方法](#运行方法)　[独立部署](docs/hosting.md)　[修改项目](docs/development.md)　[素材出处](CREDITS.md)　[English](docs/english.md)**

![雨后前庭。游戏引擎实机画面](docs/courtyard.jpg)

浏览器使用 Three.js 和 WebGL 2 绘制校园。地图收录 100 个建筑与分区，共 409 个可达楼层和平台。室内和室外共用坐标与步行地面。沿楼梯上楼，穿过门廊或走到船屋，都可以自己控制路线与视角。

| 钟楼机芯 | 旧图书馆 |
| --- | --- |
| ![钟楼内的机械结构](docs/clock.jpg) | ![翻开的书和羽毛笔](docs/reading.jpg) |
| **石砌回廊** | **悬烛礼堂** |
| ![雨后的石廊](docs/stair.jpg) | ![礼堂的长桌与烛光](docs/hall.jpg) |

以上为项目实时渲染器取景画面。设备、画质选项和观察位置会影响实际显示效果。

## 运行方法

**当前仓库提供网页源代码、运行库、启动程序源码和版本清单。完整校园数据单独分发。** 仅克隆本仓库可以运行代码测试。进入校园还需要维护者提供与 [资源清单](assets.lock.json) 配套的 ZIP 分包，或已经部署好的资源服务。仓库内没有公共下载服务器的凭据或地址。

### 已有完整离线版

将完整文件夹解压到本机，保留相对目录。Windows 打开 `Open-Windows.cmd`，macOS 打开 `打开校园漫游.command`。在浏览器中游玩时让启动窗口保持开启。不要直接双击 `index.html`。若离线版带有 `bin/` 和 `packs/`，启动程序可以直接读取分包，无需安装 Python 或 Node.js，也不用再次解压每个 ZIP。

### 拿到分包的开发者

准备 Python 3.8 或更新版本。将匹配的 ZIP 放进本仓库的 `packs/` 文件夹，无需手动解压。Windows 使用 `py -3` 替代以下命令中的 `python3`。

```sh
git clone https://github.com/xuelinf/Hogwarts.git
cd Hogwarts
python3 tools/assets.py list
python3 tools/assets.py install packs
python3 tools/assets.py verify
python3 serve.py --port 59741
```

打开 [本机校园](http://127.0.0.1:59741/)。如果端口已占用，请使用终端显示的地址。已安装 Node.js 18 或更新版本时，也可用 `npm start` 启动。运行所需的三方浏览器模块已随源码附带。

可选的 BC7 加速包适用于支持 BPTC 的显卡。将这些分包和基础包放在一起，再执行 `python3 tools/assets.py install packs --gpu`。可用 `python3 tools/assets.py verify --gpu` 检查全套资源。

### 使用现有资源服务

将 [site.config.js](site.config.js) 中的 `assetBase` 指向资源服务器的父目录，例如 `https://media.example.org/hogwarts/`。网页根据版本号自动拼接子目录。资源和网页可使用不同域名，具体见[部署方法](docs/hosting.md)。

## 第一次散步

站在前庭，按 **M** 打开地图。搜索「图书馆」，选中一层，可以查看平面图或选择「沿路前往」。带路途中依然可以转动视角，按空格随时停下。靠近有提示的物件，按 **R** 或单击与它互动。

| 操作 | 输入 |
| --- | --- |
| 行走与跑步 | WASD，按住 Shift 跑步，也可双击可达地面 |
| 环顾 | 鼠标拖动，右键启用指针锁定，Esc 释放 |
| 观察细节 | 按住 C |
| 环境声与脚步声 | V |
| 地图与足迹 | M 与 J |
| 隐藏界面与全屏 | H 与 F |
| 查看帧率和绘制量 | P |

推荐使用已开启硬件加速的桌面 Chrome 或 Edge。场景包含透明植被、真实几何和高分辨率材质，旧显卡或内存不足的设备请先试用较低画质。浏览进度保存在当前浏览器本地。

## 项目与权利

本项目为独立制作的非官方三维探索作品。建筑、房间和路线按本项目空间设计，不代表电影曾公布过完整的校园平面图。仓库不提供电影片段、电影原声或商业游戏提取物。相关名称与作品权益属于各自权利人。

第三方依赖与数据来源见 [CREDITS.md](CREDITS.md)。公开仓库暂未为原创代码和场景单独授予通用开源许可。请在再分发前分别核对代码、素材与名称的授权范围。
