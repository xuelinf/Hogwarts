# 霍格沃茨 · 资产与代码出处

本包由 SnowLeaf 自建的 v10v 高地校园建模工程转换，包含项目自制建筑、道具、景观与灯光，以及下列公开来源的部分素材。这里只记录制作来源。没有附带任何电影、游戏或品牌发行授权。公开发布、收费运营或使用受保护的名称和美术设定前，请单独核清相应权利。

## 运行库

- [Three.js r188](https://github.com/mrdoob/three.js/tree/r188)　[MIT 许可](vendor/three/LICENSE)。附实际使用的构建文件和示例模块。
- [meshoptimizer 1.3.0](https://github.com/zeux/meshoptimizer/tree/master/js)　[MIT 许可](vendor/meshoptimizer/LICENSE.md)。离线解码器包含 WebAssembly。
- [three-mesh-bvh 0.10.1](https://github.com/gkjohnson/three-mesh-bvh)　[MIT 许可](vendor/three-mesh-bvh/LICENSE)。用于局部三角面碰撞。

## 地形与地表

格伦芬南地区高程裁切源为 [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/)，访问日期 2026-12-12。原始 [N56 W006 网格](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N56_00_W006_00_DEM/Copernicus_DSM_COG_10_N56_00_W006_00_DEM.tif) SHA-256 为 `e1817863d2f31ad0e9d16d3ddfc3372266d50ef32664dbdc603e6bf9285246f1`。裁切数据量化为厘米，建模时以希尔湖水位作局部零点，旋转、拉开山谷并重塑近岸地形。格伦科山谷的第二处裁切应用于中景冰斗和前山山脊，缩小并调整方向以适配地形。本项目独立创作，不代表数据提供方，仅用于美术呈现。分发或公开改编高程时请依[第六条](https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf)保留下列声明并告知后续接收者遵守同一要求。

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.


## 高地地表季相

Contains modified Copernicus Sentinel data 2024, 2025.

取自 [Sentinel-2 Cloud-Optimized GeoTIFFs](https://registry.opendata.aws/sentinel-2-l2a-cogs/) 与 [Earth Search](https://earth-search.aws.element84.com/v1/)，访问日期 2026-12-12。[数据许可](https://ewds.climate.copernicus.eu/licences/ec-sentinel)及[署名说明](https://documentation.dataspace.copernicus.eu/FAQ.html)。

利用格伦芬南两季的 B03、B04、B08、B11 地表反射率及 SCL 分类，排除水体、雪、云和被判为阴影的区域。局部估计植被、湿度、转色倾向及有效权重。两次观测来自不同年份，仅作美术分区参考。受云、地形遮阴或人为地形改造影响的地方，以相近植被特征估算或改用坡度、相对高程和山沟分布。


- [S2B_30VUJ_20240906_0_L2A](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/30/V/UJ/2024/9/S2B_30VUJ_20240906_0_L2A/B04.tif)
- [S2C_30VUJ_20251115_0_L2A](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/30/V/UJ/2025/11/S2C_30VUJ_20251115_0_L2A/B04.tif)

## 扫描与天空

下列条目来自原项目的采购和制作记录，包含候选素材。实物、测光、扫描和表面采样的原条目见 [Poly Haven](https://polyhaven.com/license)。项目建模时已对部分岩型做过简化和重建。此次转换以 v10v 的现有几何为准。

### 表面纹理

| 素材 | 作者 | 扫描幅宽 | 采样 |
|---|---|---:|---:|
| [Large Sandstone Blocks](https://polyhaven.com/a/large_sandstone_blocks) | Rob Tuytel | 3.00 m | 2k |
| [Sandstone Blocks 04](https://polyhaven.com/a/sandstone_blocks_04) | Rob Tuytel | 3.00 m | 2k |
| [Castle Wall Variation](https://polyhaven.com/a/castle_wall_varriation) | Rob Tuytel | 2.00 m | 2k |
| [Old Stone Wall 02](https://polyhaven.com/a/old_stone_wall_02) | Charlotte Baglioni | 2.09 m | 2k |
| [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) | Rob Tuytel | 3.00 m | 2k |
| [Roof Slates 03](https://polyhaven.com/a/roof_slates_03) | Rob Tuytel | 3.00 m | 2k |
| [Monastery Stone Floor](https://polyhaven.com/a/monastery_stone_floor) | Amal Kumar | 1.80 m | 2k |
| [Stone Tiles](https://polyhaven.com/a/stone_tiles) | Christopher Melani | 3.17 m | 2k |
| [Dark Wood](https://polyhaven.com/a/dark_wood) | Dario Barresi, Dimitrios Savva, Rico Cilliers | 2.00 m | 2k |
| [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | Jenelle van Heerden | 1.83 m | 2k |
| [Wood Table Large](https://polyhaven.com/a/wood_table_large) | Dimitrios Savva | 1.55 m | 2k |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers | 2.70 m | 2k |
| [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | 3.00 m | 2k |
| [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni | 1.00 m | 1k |
| [Sandstone Cracks](https://polyhaven.com/a/sandstone_cracks) | Rob Tuytel | 2.00 m | 2k |

### 岩体与植被

- [Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05)，Amal Kumar，4k，采集跨度 20.00 米。
- [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)，Rob Tuytel，2k，采集跨度 15.00 米。
- [Forest Floor](https://polyhaven.com/a/forest_floor)，eye-candy.xyz，2k，采集跨度 2.14 米。
- [Rocky Trail](https://polyhaven.com/a/rocky_trail)，Amal Kumar，2k，采集跨度 2.00 米。
- [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02)，Rob Tuytel，2k，采集跨度 3.00 米。
- [Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01)，Rob Tuytel，2k，采集跨度 1.30 米。
- [Coastal Cliff 01](https://polyhaven.com/a/coastal_cliff_01)，Rob Tuytel, Rico Cilliers，2k。
- [Coastal Cliff 02](https://polyhaven.com/a/coastal_cliff_02)，Rob Tuytel，2k。
- [Namaqualand Cliff 01](https://polyhaven.com/a/namaqualand_cliff_01)，Jenelle van Heerden, Rico Cilliers，2k。
- [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02)，Dario Barresi, Rico Cilliers，2k。
- [Rock Face 01](https://polyhaven.com/a/rock_face_01)，Dario Barresi，2k。
- [Rock Face 02](https://polyhaven.com/a/rock_face_02)，Dario Barresi, Rico Cilliers，2k。
- [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)，Kless Gyzen，1k。
- [Fern 02](https://polyhaven.com/a/fern_02)，Rob Tuytel, Rico Cilliers，2k。
- [Grass Medium 02](https://polyhaven.com/a/grass_medium_02)，Rico Cilliers，2k。
- [Moss 01](https://polyhaven.com/a/moss_01)，Rob Tuytel，2k。
- [Pine Tree 01](https://polyhaven.com/a/pine_tree_01)，Rob Tuytel, Rico Cilliers，2k。

### 实物与食材

- [Food Apple 01](https://polyhaven.com/a/food_apple_01)，Oliver Harries，1K glTF。
- [Croissant](https://polyhaven.com/a/croissant)，Greg Zaal, Dario Barresi，1K glTF。
- [Carrot Cake](https://polyhaven.com/a/carrot_cake)，Greg Zaal, James Ray Cock，1K glTF。
- [Brass Candleholders](https://polyhaven.com/a/brass_candleholders)，Tina，1K glTF。
- [Food Pomegranate 01](https://polyhaven.com/a/food_pomegranate_01)，Oliver Harries，1K glTF。
- [Pears Asian 01](https://polyhaven.com/a/food_pears_asian_01)，Amal Kumar，1K glTF。
- [Wooden Bowl 02](https://polyhaven.com/a/wooden_bowl_02)，Kuutti Siitonen，1K glTF。
- [Sweet Potato](https://polyhaven.com/a/sweet_potato)，Jan Martens，1K glTF。
- [Wine Bottles 01](https://polyhaven.com/a/wine_bottles_01)，Rico Cilliers, Jurita Burger，1K glTF。
- [Carved Wooden Plate](https://polyhaven.com/a/carved_wooden_plate)，Jan Martens，1K glTF。
- [Hamburger Buns](https://polyhaven.com/a/hamburger_buns)，Alexander Shulha，1K glTF。
- [Lemon](https://polyhaven.com/a/lemon)，Kuutti Siitonen，1K glTF。
- [Lion Head](https://polyhaven.com/a/lion_head)，Tina，1K glTF。
- [Brass Goblets](https://polyhaven.com/a/brass_goblets)，Tina，1K glTF。
- [Brass Vase 03](https://polyhaven.com/a/brass_vase_03)，Rico Cilliers，1K glTF。
- [Brass Pot 01](https://polyhaven.com/a/brass_pot_01)，Rico Cilliers，1K glTF。
- [Brass Pot 02](https://polyhaven.com/a/brass_pot_02)，Rico Cilliers，1K glTF。
- [Wood Table Worn](https://polyhaven.com/a/wood_table_worn)，Dimitrios Savva, Rico Cilliers，2K 纹理。
- [Dark Wooden Planks](https://polyhaven.com/a/dark_wooden_planks)，Amal Kumar，2K 纹理。
- [Weathered Planks](https://polyhaven.com/a/weathered_planks)，Dario Barresi, Dimitrios Savva，2K 纹理。
- [Old Planks 02](https://polyhaven.com/a/old_planks_02)，Rob Tuytel，2K 纹理。
- [Strawberry Chocolate Cake](https://polyhaven.com/a/strawberry_chocolate_cake)，Kuutti Siitonen，1K glTF。
- [Yellow Onion](https://polyhaven.com/a/yellow_onion)，Kuutti Siitonen，1K glTF。
- [Wooden Cutting Board](https://polyhaven.com/a/wooden_cutting_board)，Kuutti Siitonen，1K glTF。
- [Food Ginger 01](https://polyhaven.com/a/food_ginger_01)，Oliver Harries，1K glTF。
- [Magnifying Glass 01](https://polyhaven.com/a/magnifying_glass_01)，Nazar Borodavka，1K glTF。

### 纯天空与天球

- [Belfast Sunset (Pure Sky)](https://polyhaven.com/a/belfast_sunset_puresky)，Greg Zaal, Dimitrios Savva, Jarod Guest，8k HDR。
- [Kloofendal Overcast (Pure Sky)](https://polyhaven.com/a/kloofendal_overcast_puresky)，Greg Zaal，8k HDR。


星位依据 ESA, *The Hipparcos and Tycho Catalogues*, 1997, ESA SP-1200。数据见 [NASA HEASARC Hipparcos](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/hipparcos.html)。

## 油画、版画与静物

项目选用 [The Metropolitan Museum of Art Open Access](https://www.metmuseum.org/hubs/open-access) 提供的公有领域图像。画框、其余画布与陈设见原始模型。

- [11938 · Still Life: Flowers and Fruit](https://www.metmuseum.org/art/collection/search/11938)　Severin Roesen　1850–55
- [436293 · Still Life with Flowers and Fruit](https://www.metmuseum.org/art/collection/search/436293)　Henri Fantin-Latour　1866
- [335601 · Still Life with Fruit](https://www.metmuseum.org/art/collection/search/335601)　Jan van Huysum　n.d.
- [436292 · Still Life with Roses and Fruit](https://www.metmuseum.org/art/collection/search/436292)　Henri Fantin-Latour　1863
- [888924 · Still Life with a Vase of Flowers, Melon, Peaches, and Grapes](https://www.metmuseum.org/art/collection/search/888924)　Charlotte Eustache Sophie de Fuligny Damas, marquise de Grollier　1780
- [437867 · A Bouquet of Flowers in a Crystal Vase](https://www.metmuseum.org/art/collection/search/437867)　Nicolaes van Veerendael　1662
- [189727 · Flowers in a Blue Vase](https://www.metmuseum.org/art/collection/search/189727)　Willem van Leen　18th century
- [922227 · Bouquet of Flowers in a Roemer](https://www.metmuseum.org/art/collection/search/922227)　Ambrosius Bosschaert the Elder　ca. 1620
- [40353 · Mynah Birds Attacking an Owl](https://www.metmuseum.org/art/collection/search/40353)　Sesson Shūkei　probably 19th century
- [54639 · Owl Mocked by Small Birds](https://www.metmuseum.org/art/collection/search/54639)　Kawanabe Kyōsai 河鍋暁斎　ca. 1887
- [36116 · Ōtsu-e of a Falcon Perched on a Pine Tree](https://www.metmuseum.org/art/collection/search/36116)　　18th century
- [338624 · Bird, Perhaps an Egret, Seen in Profile with One Wing Lifted](https://www.metmuseum.org/art/collection/search/338624)　Count Giorgio Durante (Duranti)　1685–1755
- [453397 · A Heron](https://www.metmuseum.org/art/collection/search/453397)　　late 18th century
- [13313 · Evening in the Woods](https://www.metmuseum.org/art/collection/search/13313)　Worthington Whittredge　1876
- [12845 · Waterfall](https://www.metmuseum.org/art/collection/search/12845)　John Henry Twachtman　ca. 1889–91
- [438643 · Cloud Study (Distant Storm)](https://www.metmuseum.org/art/collection/search/438643)　Simon Denis　ca. 1786–1806
- [21693 · Clouds](https://www.metmuseum.org/art/collection/search/21693)　Thomas Cole　ca. 1838
- [438642 · Cloud Study (Early Evening)](https://www.metmuseum.org/art/collection/search/438642)　Simon Denis　ca. 1786–1806
- [10183 · A Waterfall, Moonlight](https://www.metmuseum.org/art/collection/search/10183)　Ralph Albert Blakelock　by 1886
- [11127 · Moonlight, Wood Island Light](https://www.metmuseum.org/art/collection/search/11127)　Winslow Homer　1894
- [11979 · Moonlight Marine](https://www.metmuseum.org/art/collection/search/11979)　Albert Pinkham Ryder　1870–90
- [697200 · Study of clouds (recto). Study of an elder bush by a fence (verso)](https://www.metmuseum.org/art/collection/search/697200)　David Cox　1820–45

## 学院版

纹理离线编码使用 [bc7enc_rdo](https://github.com/richgel999/bc7enc_rdo)，随附[许可文件](BC7-LICENSE.txt)。额外的纸卷、寝具、林下植物、木桥、门廊及楼梯来自本项目参数化模型。起伏和汇水数据由现有实测地形三角网导出。

## 林地道路的近景表面

- [Rock Path](https://polyhaven.com/a/rock_path) 由 Amal Kumar 扫描，约 2 米见方。
- [Mud Forest](https://polyhaven.com/a/mud_forest) 由 eye-candy.xyz 制作，约 2.35 米见方。

按 [Poly Haven 的 CC0 许可](https://polyhaven.com/license) 取用 2K 漫反射、法线、遮蔽、粗糙度与高度数据。在工程中将其重排为组合纹理。路面起伏、轮辙曲线、散布和贴地遮挡由项目的三维几何和运行时材质共同决定。

## 本项目创作的补充材质

本版使用 OpenAI 图像生成工具制作以下表面素材。文件位于资源包的 `craft/` 目录。它们用于木器、石材和植物的局部纹理，场景中的楼层、岩壁、道路与树木均保留三维结构。表中素材和上面的第三方实测扫描分开标明。

| 文件 | 在场景中的用途 |
| --- | --- |
| `freestone.png` | 切面浅色石材的孔隙和矿物细节 |
| `blown.png` | 吹制玻璃拉丝与气泡的灰度样片。玻璃轮廓、铅条和窗后景物由三维场景提供 |
| `quarterOak.png` | 橡木锯切方向和木纹 |
| `ivies.png`、`autumn.png` | 攀缘植物和秋叶 |
| `botany.png`、`monstera.png` | 温室植物叶面 |
| `heath.png`、`betula.png` | 林下植物和桦叶 |
| `hessian.png` | 粗纺织物 |
| `velour.ray` | 由生成的绒面材料样片提取的明暗纹理，与既有织纹和纤维方向混合。流式版本位于 `stream/grain/` |
| `spurs.png` | 树冠梢端的小枝与薄叶轮廓，近处的独立叶片另用秋叶与植物图层 |
| `ticking.png` | 四间寝室内的细亚麻布面与缝边 |
| `grass/trampled.png` | 球场被压弯的草茎，与实测草地混合 |
| `foliose.png` | 片状地衣、细脉与崩边结构，混合于实测岩石表面 |

以上文件的取用范围以本版清单为准。打算重新发布资源包时，请分别核对项目素材和第三方素材的授权。
