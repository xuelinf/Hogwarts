# 修改与验证

[回到首页](../README.md)　·　[给 Agent 的仓库指引](../AGENTS.md)　·　[可运行的路线示例与续作方法](agent-guide.md)

## 目录

| 入口 | 负责内容 |
| --- | --- |
| [game/main.js](../game/main.js) | 页面启动、键鼠和触摸输入、设置与主循环 |
| [game/World.js](../game/World.js) | 场景、摄影机、反射和帧调度 |
| [game/Stream.js](../game/Stream.js) 与 [Approach.js](../game/Approach.js) | 行进方向、预取与分区可见性 |
| [game/Loch.js](../game/Loch.js) 和 [Cloudbreak.js](../game/Cloudbreak.js) | 湖面倒影、近岸水波、云层和穹顶 |
| [game/Understorey.js](../game/Understorey.js) 与 [Lobes.js](../game/Lobes.js) | 林下植物、枝叶几何和风动 |
| [ui/album.html](../ui/album.html) | 浏览楼层实机照片，从地图交回已核对的地点编号 |
| [game/Rooms.js](../game/Rooms.js) 与 [Workshop.js](../game/Workshop.js) | 二进制房间、离线光照、工作线程 |
| [game/Ground.js](../game/Ground.js) 与 [Paths.js](../game/Paths.js) | 多层行走地面和路线搜索 |
| [game/Directory.js](../game/Directory.js) 与 [Atlas.js](../game/Atlas.js) | 建筑索引、可检索物件和地图 |
| [game/Actuators.js](../game/Actuators.js) | 可操作的机械、灯火和道具 |
| [src/Campus.js](../src/Campus.js) | glTF、meshopt、材质复用、分区生命周期 |
| [src/Look.js](../src/Look.js) | 天空与环境光、地表和建筑材质 |
| [tools/occlusion.c](../tools/occlusion.c) | 实时保守遮挡测试，浏览器加载已编译的 walls.wasm |

## 不需要校园数据的检查

安装 Node.js 18 或更新版本后从根目录运行 `node --test`。用 `python3 -B -m unittest discover -s tests` 验证分包清单、缺包、损坏文件和重复安装。测试在临时目录内生成小样本。无需安装 npm 依赖或访问网络。

## 有校园数据的检查

用 `node serve.mjs --no-open --port 59741` 或 `python3 serve.py --no-open --port 59741` 启动。将浏览器指向 `http://127.0.0.1:59741/`。建议用新的浏览器配置测首进，用已经访问过的配置测回访。记录视口、渲染分辨率、浏览器版本、GPU、加载字节数、行走时的帧时间和进门后最长一帧。不要把静止一秒的帧率当成整段游玩帧率。

三维空间以米为单位，Y 轴向上，北为负 Z。层高、碰撞、物件锚点和地图共同依赖这一约定。增加或替换场景前请先核对版本，不要只替换贴图或单个同名几何文件后复用旧校验值。

本仓库负责运行与浏览器侧开发。原始 Blender 制作文件、离线烘焙工具链、录像与高精资源包由制作方单独维护。

## 桌面启动器

使用 Go 1.26 或更新版本在 `launcher/` 下运行 `go test ./...` 和 `go vet ./...`。只用标准库，默认绑定本机 127.0.0.1 的 59749 端口。端口已占用时会选择临时端口，换端口后浏览器本地进度相互隔离。测试时可传 `--no-open --port 0`。

```sh
mkdir -p bin
cd launcher
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -o ../bin/Hogwarts-x64.exe .
CGO_ENABLED=0 GOOS=windows GOARCH=arm64 go build -trimpath -o ../bin/Hogwarts-arm64.exe .
CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -trimpath -o ../bin/Hogwarts-macOS .
```

Intel Mac 将最后一行的 `GOARCH` 改成 `amd64`。正式分发时可用 macOS 的 `lipo` 合并两种架构。构建命令本身不提供 Windows 发布者签名或 Apple 公证。
